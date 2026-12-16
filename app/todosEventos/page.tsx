"use client";
import { useRouter } from "next/navigation";
// Lista de eventos: busca (nome, descrição, tipo ou ID), filtros salvos, ordenação, Carregar mais,
// atalhos por linha e menu com Arquivar e Excluir (lixeira de 7 dias).

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AbasBotao, Botao, BotaoLink, Busca, Icone, MenuMais, Segmentado, Situacao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import "./eventos.css";
import { dataOuCriacao } from "@/lib/v2/texto-busca";
import { quandoEvento, statusEvento, useAcoesEvento, valorEvento, type EventoLista } from "./eventos-comum";

const PAGE_SIZE = 48;
type Resp = { data: EventoLista[]; total: number; page: number; limit: number; hasMore: boolean };
type Filtro = "todos" | "abertas" | "acontecendo" | "rascunho" | "arquivado";

export default function Page() {
  const router = useRouter();
  const [isLoading, setLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [erro, setErro] = useState(false);
  const [data, setData] = useState<EventoLista[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [ordem, setOrdem] = useState<"recentes" | "az">("recentes");

  const recarregar = useCallback(() => {
    setPage(1);
    setTentativa((n) => n + 1);
  }, []);
  const acoes = useAcoesEvento(recarregar);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1);
      setActiveQuery(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      if (page === 1) setLoading(true);
      else setIsLoadingMore(true);
      setErro(false);
      const sp = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (activeQuery) sp.set("search", activeQuery);
      try {
        const res = await fetch(`/api/get/allEvents/?${sp.toString()}`, { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error();
        const json: Resp = await res.json();
        setData((prev) => (page === 1 ? json.data : [...prev, ...json.data]));
        setTotal(json.total);
        setHasMore(json.hasMore);
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) setErro(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setIsLoadingMore(false);
        }
      }
    })();
    return () => controller.abort();
  }, [page, activeQuery, tentativa]);

  const contagem = useMemo(() => {
    const c: Record<Filtro, number> = { todos: 0, abertas: 0, acontecendo: 0, rascunho: 0, arquivado: 0 };
    for (const ev of data) {
      const s = statusEvento(ev).chave;
      if (s !== "arquivado") c.todos++;
      if (s === "abertas") c.abertas++;
      if (s === "acontecendo") c.acontecendo++;
      if (s === "rascunho") c.rascunho++;
      if (s === "arquivado") c.arquivado++;
    }
    return c;
  }, [data]);

  const linhas = useMemo(() => {
    const l = data.filter((ev) => {
      const s = statusEvento(ev).chave;
      return filtro === "todos" ? s !== "arquivado" : s === filtro;
    });
    return ordem === "az" ? [...l].sort((a, b) => a.eventName.localeCompare(b.eventName, "pt-BR")) : l;
  }, [data, filtro, ordem]);

  const texto = activeQuery ? `${numBR(total)} resultado${total === 1 ? "" : "s"}` : `${numBR(data.length)} de ${numBR(total)} eventos`;

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo="Eventos"
        trilha={[["Painel", "/"], ["Eventos"]]}
        acoes={
          <BotaoLink href="/criarEvento" tipo="primario" icone="adicionar">
            Criar evento
          </BotaoLink>
        }
      />
      <AbasBotao
        itens={[
          { valor: "todos", rotulo: "Todos", n: contagem.todos },
          { valor: "abertas", rotulo: "Inscrições abertas", n: contagem.abertas },
          { valor: "acontecendo", rotulo: "Acontecendo", n: contagem.acontecendo },
          { valor: "rascunho", rotulo: "Rascunhos", n: contagem.rascunho },
          { valor: "arquivado", rotulo: "Arquivados", n: contagem.arquivado },
        ]}
        ativa={filtro}
        aoMudar={setFiltro}
      />
      <div className="filtros">
        <Busca valor={searchQuery} aoMudar={setSearchQuery} ph="Buscar por nome, descrição ou ID" />
        <span className="cresce" />
        <Segmentado
          itens={[
            { valor: "recentes", rotulo: "Mais recentes" },
            { valor: "az", rotulo: "A a Z" },
          ]}
          valor={ordem}
          aoMudar={setOrdem}
        />
      </div>

      {isLoading ? (
        <Esqueleto texto="Carregando eventos…" linhas={7} />
      ) : erro && !data.length ? (
        <ErroCarregar titulo="Não foi possível carregar os eventos" texto="O servidor não respondeu. Nada foi perdido." codigo="DADG-EVT-101" aoTentar={recarregar} />
      ) : !linhas.length ? (
        <Vazio
          icone="eventos"
          titulo="Nenhum evento encontrado"
          texto={
            activeQuery
              ? `Nada com “${activeQuery}” no nome, na descrição ou no ID. Confira a grafia ou limpe os filtros. Eventos arquivados ficam na aba Arquivados.`
              : filtro !== "todos"
                ? "Nenhum evento neste filtro entre os carregados."
                : "Crie o primeiro evento para abrir inscrições e emitir certificados."
          }
          acoes={
            <>
              {activeQuery || filtro !== "todos" ? (
                <Botao
                  onClick={() => {
                    setSearchQuery("");
                    setFiltro("todos");
                  }}
                >
                  Limpar busca
                </Botao>
              ) : null}
              <BotaoLink href="/criarEvento" tipo="primario" icone="adicionar">
                Criar evento
              </BotaoLink>
            </>
          }
        />
      ) : (
        <Tabela
          aoAbrir={(ev) => router.push(`/todosEventos/${ev._id}`)}
          rotuloAbrir={(ev) => `Abrir ${ev.eventName}`}
          linhas={linhas}
          chave={(ev) => String(ev._id)}
          colunas={[
            {
              titulo: "Evento",
              celCls: "cel-titulo",
              celula: (ev) => (
                <>
                  <Link className="principal" href={`/todosEventos/${ev._id}`}>
                    {ev.eventName}
                  </Link>
                  <span className="sub">
                    {dataOuCriacao(ev) ? <b>{dataOuCriacao(ev)} · </b> : null}
                    {ev.eventType} · <span className="mono">ID {String(ev._id)}</span>
                  </span>
                  {ev.eventDescription ? (
                    <span className="sub desc-evento">
                      {ev.eventDescription}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              titulo: "Status",
              celCls: "cel-canto",
              celula: (ev) => {
                const s = statusEvento(ev);
                return <Situacao tipo={s.tipo}>{s.rotulo}</Situacao>;
              },
            },
            { titulo: "Quando", rotulo: "Quando", celula: (ev) => <span className="num">{quandoEvento(ev)}</span> },
            {
              titulo: "Inscritos",
              rotulo: "Inscritos",
              cls: "direita",
              celCls: "direita",
              celula: (ev) => (
                <span className="num">
                  {numBR(ev.registrationCount || 0)} <span className="fraco">/ {numBR(ev.maxParticipants || 0)}</span>
                </span>
              ),
            },
            { titulo: "Valor", rotulo: "Valor", cls: "direita", celCls: "direita", celula: (ev) => valorEvento(ev) },
            {
              titulo: "",
              cls: "col-acoes",
              celCls: "col-acoes",
              celula: (ev) => {
                const id = String(ev._id);
                return (
                  <div className="linha">
                    <a className="botao botao--fantasma botao--pequeno botao--icone" href={`/todosEventos/${id}/presenca`} target="_blank" rel="noopener noreferrer" title="Lista de presença" aria-label="Lista de presença">
                      <Icone nome="qrcode" tam={16} />
                      <span className="sr">Lista de presença</span>
                    </a>
                    <a className="botao botao--fantasma botao--pequeno botao--icone" href={`/todosCertificados/${id}`} target="_blank" rel="noopener noreferrer" title="Certificados do evento" aria-label="Certificados do evento">
                      <Icone nome="certificados" tam={16} />
                      <span className="sr">Certificados do evento</span>
                    </a>
                    <MenuMais
                      itens={[
                        { rotulo: "Abrir resumo", icone: "eventos", href: `/todosEventos/${id}` },
                        { rotulo: "Configurações", icone: "configuracoes", href: `/todosEventos/modificar/${id}` },
                        { rotulo: "Inscritos", icone: "usuarios", href: `/todosEventos/${id}/presenca` },
                        { rotulo: "Certificados do evento", icone: "certificados", href: `/todosCertificados/${id}` },
                        "-",
                        { rotulo: "Arquivar evento", icone: "arquivo", aoClicar: () => acoes.pedirArquivar(ev), desabilitado: !!ev.archivedAt, nota: ev.archivedAt ? "já arquivado" : undefined },
                        { rotulo: "Excluir evento", icone: "excluir", perigo: true, aoClicar: () => acoes.pedirExcluir(ev) },
                      ]}
                    />
                  </div>
                );
              },
            },
          ]}
          rodape={
            <>
              <span>{texto}</span>
              {hasMore ? (
                <Botao pequeno icone="seta-baixo" ocupado={isLoadingMore} onClick={() => setPage((p) => p + 1)}>
                  {isLoadingMore ? "Carregando mais…" : "Carregar mais eventos"}
                </Botao>
              ) : null}
            </>
          }
        />
      )}
      {acoes.dialogos}
    </div>
  );
}
