"use client";
import { useRouter } from "next/navigation";
// Lista de certificados (v2): busca com Enter, filtro por evento (vindo da URL) e por modelo (?modelo=),
// excluir manda para a lixeira de 7 dias do próprio certificado, com Desfazer.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ICertificateWithEventPopulate } from "@/lib/models/CertificateModel";
import { BotaoLink, Botao, Confirmar, Entrada, Etiqueta, Icone, Marcar, MenuMais, Paginacao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";
import { dataOuCriacao } from "@/lib/v2/texto-busca";
import { CertificateWithLifecycle, formatDateBR, postCertificateAction, revokeConfirmText } from "@/components/certificates/CertificateLifecycleApi";

const PAGE_SIZE = 60;
const SITE = "https://www.dadg.com.br/certificados/meuCertificado/";
// ZIP: a página de lote do site monta cada PDF com o mesmo desenho do botão "Baixar" do aluno.
const LOTE = "https://www.dadg.com.br/certificados/lote";
type ItemZip = { id: string; nome: string; evento: string };

type CertificatesResponse = {
  data: ICertificateWithEventPopulate[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
};

type Cert = CertificateWithLifecycle & { isReady?: boolean; createdAt?: string | Date };

const emissao = (c: Cert) => {
  if (c.createdAt) return formatDateBR(c.createdAt);
  const id = String(c._id);
  return /^[0-9a-f]{24}$/i.test(id) ? new Date(parseInt(id.slice(0, 8), 16) * 1000).toLocaleDateString("pt-BR") : "";
};

export default function ListaCertificados({ filtroInicial = "" }: { filtroInicial?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [isLoading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [data, setData] = useState<Cert[]>([]);
  const [searchQuery, setSearchQuery] = useState(filtroInicial);
  const [activeQuery, setActiveQuery] = useState(filtroInicial);
  const [modelo, setModelo] = useState("");
  const [modeloAtivo, setModeloAtivo] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<Cert | null>(null);
  // Download em ZIP: seleção por linha (vale entre páginas) e "Baixar todos" com o filtro atual.
  const [selecionados, setSelecionados] = useState<Map<string, ItemZip>>(new Map());
  const [baixando, setBaixando] = useState<{ feitos: number; total: number } | null>(null);
  const [confirmarTodos, setConfirmarTodos] = useState(false);

  // ?modelo= vem da tela Modelos ("Ver certificados com este modelo"); ?q= vem de links antigos da busca global.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const m = sp.get("modelo") || "";
    const q = (sp.get("q") || "").trim();
    setModelo(m);
    setModeloAtivo(m);
    if (q && !filtroInicial) {
      setSearchQuery(q);
      setActiveQuery(q);
    }
    setPronto(true);
  }, [filtroInicial]);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    const sp = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (activeQuery) sp.set("search", activeQuery);
    if (modeloAtivo) sp.set("modelo", modeloAtivo);
    try {
      const r = await api<CertificatesResponse>(`/api/get/allCertificates/?${sp.toString()}`);
      setData(r.data as Cert[]);
      setTotal(r.total);
      setHasMore(r.hasMore);
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-CRT-106");
    } finally {
      setLoading(false);
    }
  }, [page, activeQuery, modeloAtivo]);

  useEffect(() => {
    if (pronto) void carregar();
  }, [pronto, carregar]);

  const recarregarUm = async (id: string) => {
    const res = await fetch(`/api/get/CertificateWithPopulateByEvent/${id}`, { cache: "no-store" });
    if (!res.ok) throw Object.assign(new Error("Ação concluída, mas não foi possível recarregar o certificado. Atualize a página."), { recarregar: true });
    const novo = (await res.json()).data as Cert;
    setData((l) => l.map((c) => (String(c._id) === id ? novo : c)));
  };

  const runAction = async (c: Cert, action: "revoke" | "restore", silencioso = false) => {
    const id = String(c._id);
    const eventId = String(c?.eventId?._id);
    setOcupado(id);
    try {
      await postCertificateAction(eventId, { action, certificateIds: [id] });
      try {
        await recarregarUm(id);
      } catch {
        toast.erro(action === "revoke" ? "Certificado excluído, mas não foi possível recarregar a lista" : "Certificado restaurado, mas não foi possível recarregar a lista", {
          texto: "A ação deu certo. Atualize a página para ver a lista nova.",
          codigo: "DADG-CRT-107",
          acao: { rotulo: "Atualizar", aoClicar: () => void carregar() },
        });
        return;
      }
      if (silencioso) return;
      if (action === "revoke") {
        const purge = new Date(Date.now() + 7 * 86400000);
        toast.ok("Certificado excluído", `Some de vez em ${purge.toLocaleDateString("pt-BR")}.`, { rotulo: "Desfazer", aoClicar: () => void runAction(c, "restore", true).then(() => toast.ok("Certificado restaurado", c.ownerName)) });
      } else toast.ok("Certificado restaurado", c.ownerName);
    } catch (error) {
      toast.erro(action === "revoke" ? "Erro na ação: o certificado não foi excluído" : "Erro na ação: o certificado não foi restaurado", {
        texto: error instanceof Error ? error.message : "Ocorreu um erro inesperado.",
        codigo: "DADG-CRT-108",
        acao: { rotulo: "Tentar de novo", aoClicar: () => void runAction(c, action) },
      });
    } finally {
      setOcupado(null);
    }
  };

  const itemZip = (c: Cert): ItemZip => ({ id: String(c._id), nome: String(c.ownerName || "").trim(), evento: String(c.eventName || "").trim() });
  const podeBaixar = (c: Cert) => !c.revokedAt;
  const alternar = (c: Cert, v: boolean) =>
    setSelecionados((m) => {
      const n = new Map(m);
      if (v) n.set(String(c._id), itemZip(c));
      else n.delete(String(c._id));
      return n;
    });
  const daPagina = data.filter(podeBaixar);
  const marcadosNaPagina = daPagina.filter((c) => selecionados.has(String(c._id))).length;
  const marcarPagina = (v: boolean) =>
    setSelecionados((m) => {
      const n = new Map(m);
      for (const c of daPagina) {
        if (v) n.set(String(c._id), itemZip(c));
        else n.delete(String(c._id));
      }
      return n;
    });

  // Abre a página de lote do site com os ids no fragmento (não vai ao servidor, sem limite de tamanho).
  const abrirLote = (ids: string[], nome: string, janela?: Window | null) => {
    const url = `${LOTE}#${new URLSearchParams({ ids: ids.join(","), nome }).toString()}`;
    if (janela && !janela.closed) janela.location.href = url;
    else window.open(url, "_blank", "noopener");
    toast.ok("Gerando o ZIP em outra aba", `${numBR(ids.length)} certificado${ids.length === 1 ? "" : "s"}. Deixe a aba aberta até o download começar.`);
  };

  const baixarSelecionados = () => abrirLote([...selecionados.keys()], "selecionados");

  // Todos com o filtro atual: percorre as páginas da mesma busca (100 por vez).
  const baixarTodos = async () => {
    setConfirmarTodos(false);
    const janela = window.open("about:blank", "_blank"); // abre já no clique (senão o navegador bloqueia)
    setBaixando({ feitos: 0, total });
    const ids: string[] = [];
    try {
      for (let p = 1; p <= 50; p++) {
        const sp = new URLSearchParams({ page: String(p), limit: "100" });
        if (activeQuery) sp.set("search", activeQuery);
        if (modeloAtivo) sp.set("modelo", modeloAtivo);
        const r = await api<CertificatesResponse>(`/api/get/allCertificates/?${sp.toString()}`);
        for (const c of r.data as Cert[]) if (podeBaixar(c)) ids.push(String(c._id));
        setBaixando({ feitos: ids.length, total });
        if (!r.hasMore) break;
      }
    } catch (e) {
      janela?.close();
      toast.erro("Não foi possível listar os certificados", { texto: "Nada foi baixado. Tente de novo.", codigo: erroDe(e).codigo || "DADG-CRT-106" });
      return;
    } finally {
      setBaixando(null);
    }
    if (!ids.length) {
      janela?.close();
      return toast.erro("Nenhum certificado para baixar", { texto: "Os do filtro estão excluídos.", codigo: "DADG-CRT-120" });
    }
    abrirLote(ids, [activeQuery, modeloAtivo].filter(Boolean).join(" ") || "todos", janela);
  };

  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtrando = !!(activeQuery || modeloAtivo);
  const resultsLabel = total === 0 ? "Nenhum certificado encontrado" : !filtrando ? `Mostrando ${numBR(data.length)} de ${numBR(total)} certificados` : `${numBR(total)} resultado${total === 1 ? "" : "s"} encontrado${total === 1 ? "" : "s"}`;

  const limpar = () => {
    setSearchQuery("");
    setActiveQuery("");
    setModelo("");
    setModeloAtivo("");
    setPage(1);
    window.history.replaceState(null, "", "/todosCertificados");
  };

  const filtros = (
    <form
      role="search"
      className="filtros"
      onSubmit={(e) => {
        e.preventDefault();
        setPage(1);
        setActiveQuery(searchQuery.trim());
        setModeloAtivo(modelo.trim());
        const u = new URL(window.location.href);
        if (modelo.trim()) u.searchParams.set("modelo", modelo.trim());
        else u.searchParams.delete("modelo");
        window.history.replaceState(null, "", u.pathname + u.search);
      }}
    >
      <div className="com-icone cresce">
        <Icone nome="buscar" />
        <input className="entrada" type="search" enterKeyHint="search" placeholder="Nome, CPF, e-mail, código ou evento (tecle Enter)" aria-label="Buscar certificados" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
      </div>
      <div className="com-icone" style={{ minWidth: 200 }}>
        <Icone nome="modelos" />
        <Entrada type="search" enterKeyHint="search" placeholder="Modelo (ex.: LAPA)" aria-label="Filtrar por modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} />
      </div>
      <Botao tipo="primario" type="submit" icone="filtrar">
        Filtrar
      </Botao>
      {filtrando ? (
        <Botao tipo="fantasma" onClick={limpar}>
          Limpar filtros
        </Botao>
      ) : null}
    </form>
  );

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo="Certificados"
        trilha={[["Painel", "/"], ["Certificados"]]}
        desc={isLoading ? undefined : resultsLabel}
        acoes={
          <>
            {selecionados.size ? (
              <Botao icone="baixar" onClick={baixarSelecionados} disabled={!!baixando}>
                Baixar selecionados ({numBR(selecionados.size)})
              </Botao>
            ) : null}
            <Botao icone="baixar" onClick={() => setConfirmarTodos(true)} disabled={!!baixando || !total}>
              {baixando ? `Listando ${numBR(baixando.feitos)} de ${numBR(baixando.total)}…` : filtrando ? "Baixar todos do filtro" : "Baixar todos"}
            </Botao>
            <BotaoLink href="/createCertificate" tipo="primario" icone="adicionar">
              Emitir certificados
            </BotaoLink>
          </>
        }
      />
      {filtros}
      {modeloAtivo ? (
        <p className="pequeno apoio" style={{ margin: "0 0 12px" }}>
          Certificados emitidos com o modelo <b>{modeloAtivo}</b>.{" "}
          <Link href="/modelos" style={{ color: "var(--acento-texto)" }}>
            Ver nos modelos
          </Link>
        </p>
      ) : null}

      {isLoading ? (
        <Esqueleto texto="Carregando certificados…" linhas={7} />
      ) : erro ? (
        <ErroCarregar titulo="Não foi possível carregar os certificados" texto="O servidor não respondeu. Nenhum certificado foi alterado." codigo={erro} aoTentar={carregar} />
      ) : data.length === 0 ? (
        <Vazio
          icone="certificados"
          titulo="Nenhum certificado encontrado"
          texto={filtrando ? `Nada com “${[activeQuery, modeloAtivo].filter(Boolean).join(" · ")}”. Tire um filtro ou procure pelo CPF completo.` : "Os certificados aparecem aqui quando forem emitidos."}
          acoes={filtrando ? <Botao onClick={limpar}>Limpar filtros</Botao> : undefined}
        />
      ) : (
        <Tabela
          aoAbrir={(c) => router.push(`/todosCertificados/modificar/${c._id}`)}
          linhas={data}
          chave={(c) => String(c._id)}
          linhaCls={(c) => [c.revokedAt ? "apagada" : "", ocupado === String(c._id) ? "linha-ocupada" : ""].join(" ")}
          colunas={[
            {
              titulo: <Marcar rotulo="Selecionar todos desta página" marcado={marcadosNaPagina === 0 ? false : marcadosNaPagina === daPagina.length ? true : "mixed"} aoMudar={marcarPagina} />,
              cls: "col-marcar",
              celCls: "col-marcar",
              celula: (c) => (podeBaixar(c) ? <Marcar rotulo={`Selecionar ${c.ownerName}`} marcado={selecionados.has(String(c._id))} aoMudar={(v) => alternar(c, v)} /> : null),
            },
            {
              titulo: "Titular",
              celCls: "cel-titulo",
              celula: (c) => (
                <>
                  {c.revokedAt ? (
                    <Link className="principal" href={`/todosCertificados/modificar/${c._id}`}>
                      {c.ownerName}
                    </Link>
                  ) : (
                    <a className="principal" href={`${SITE}${c._id}`} target="_blank" rel="noopener noreferrer" title="Abrir o certificado como o aluno vê (nova aba)">
                      {c.ownerName}
                    </a>
                  )}
                  <span className="sub">{c.ownerEmail}</span>
                </>
              ),
            },
            {
              titulo: "Evento",
              rotulo: "Evento",
              celula: (c) => (
                <>
                  <span className="corta" style={{ display: "block", maxWidth: 220 }} title={c.eventName}>
                    {c.eventName}
                  </span>
                  {dataOuCriacao(c?.eventId) ? <span className="sub">{dataOuCriacao(c?.eventId)}</span> : null}
                  <span className="sub mono" style={{ fontSize: 11 }}>
                    ID {String(c?.eventId?._id ?? "")}
                  </span>
                </>
              ),
            },
            { titulo: "Horas", cls: "direita", rotulo: "Horas", celCls: "direita num", celula: (c) => c.certificateHours },
            {
              titulo: "Status",
              celCls: "cel-canto",
              celula: (c) => (c.revokedAt ? <Etiqueta tipo="perigo">Excluído</Etiqueta> : c.isReady === false ? <Etiqueta>Rascunho</Etiqueta> : <Etiqueta tipo="ok">Liberado</Etiqueta>),
            },
            {
              titulo: "Emissão e código",
              rotulo: "Emissão",
              celula: (c) =>
                c.revokedAt ? (
                  <span className="num" style={{ color: "var(--perigo)" }}>
                    {c.purgeAfter ? `apaga em ${formatDateBR(c.purgeAfter)}` : "Excluído"}
                  </span>
                ) : (
                  <>
                    <span className="num">{emissao(c)}</span>
                    <span className="sub mono">{String(c._id)}</span>
                  </>
                ),
            },
            {
              titulo: "",
              cls: "col-acoes",
              celula: (c) => {
                const id = String(c._id);
                const busy = ocupado === id;
                return (
                  <div className="linha">
                    {c.revokedAt ? (
                      <Botao pequeno icone="restaurar" ocupado={busy} onClick={() => void runAction(c, "restore")}>
                        {busy ? "Restaurando…" : "Restaurar"}
                      </Botao>
                    ) : (
                      <>
                        <a className="botao botao--fantasma botao--pequeno botao--icone" href={`${SITE}${id}`} target="_blank" rel="noopener noreferrer" title="Ver no site" aria-label="Ver no site">
                          <Icone nome="olho" />
                        </a>
                        <Link className="botao botao--fantasma botao--pequeno botao--icone" href={`/todosCertificados/modificar/${id}`} title="Editar" aria-label="Editar">
                          <Icone nome="editar" />
                        </Link>
                      </>
                    )}
                    <MenuMais
                      itens={[
                        { rotulo: "Ver no site", icone: "externo", aoClicar: () => window.open(`${SITE}${id}`, "_blank", "noopener") },
                        { rotulo: "Editar certificado", icone: "editar", href: `/todosCertificados/modificar/${id}` },
                        { rotulo: "Certificados do evento", icone: "certificados", href: `/todosCertificados/${String(c?.eventId?._id ?? "")}` },
                        "-",
                        c.revokedAt
                          ? { rotulo: "Restaurar", icone: "restaurar", aoClicar: () => void runAction(c, "restore") }
                          : { rotulo: busy ? "Excluindo…" : "Excluir certificado", icone: "excluir", perigo: true, desabilitado: busy, aoClicar: () => setExcluir(c) },
                      ]}
                    />
                  </div>
                );
              },
            },
          ]}
          rodape={<Paginacao texto={resultsLabel} pagina={page} total={hasMore ? Math.max(totalPaginas, page + 1) : totalPaginas} aoMudar={setPage} />}
        />
      )}

      <Confirmar
        aberto={confirmarTodos}
        aoFechar={() => setConfirmarTodos(false)}
        icone="baixar"
        titulo={filtrando ? `Baixar os ${numBR(total)} certificados do filtro em ZIP?` : `Baixar todos os ${numBR(total)} certificados em ZIP?`}
        texto={
          total > 300
            ? `São muitos arquivos: pode levar vários minutos. O ZIP é montado em outra aba; deixe-a aberta até o download começar. Certificados excluídos ficam de fora.${filtrando ? "" : " Dica: filtre por evento ou nome para baixar menos."}`
            : "O ZIP é montado em outra aba, e cada PDF sai igual ao que o aluno baixa. Certificados excluídos ficam de fora."
        }
        botao="Baixar ZIP"
        aoConfirmar={() => void baixarTodos()}
      />

      <Confirmar
        aberto={!!excluir}
        aoFechar={() => setExcluir(null)}
        perigo
        titulo={`Excluir o certificado de ${excluir?.ownerName ?? ""}?`}
        texto={excluir ? `${revokeConfirmText(excluir.ownerName)} Vai para a lixeira por 7 dias.` : undefined}
        botao="Excluir certificado"
        aoConfirmar={() => {
          const c = excluir;
          setExcluir(null);
          if (c) void runAction(c, "revoke");
        }}
      >
        {excluir ? (
          <dl className="detalhes" style={{ gridTemplateColumns: "90px 1fr" }}>
            <dt>Evento</dt>
            <dd>{excluir.eventName}</dd>
            <dt>Código</dt>
            <dd className="mono">{String(excluir._id)}</dd>
          </dl>
        ) : null}
      </Confirmar>
    </div>
  );
}
