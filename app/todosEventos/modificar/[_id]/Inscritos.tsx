"use client";
// Inscritos do evento (antes um modal): busca, filtros por situação e tabela que vira cartões no celular.
// Cancelar inscrição e registrar presença continuam na Lista de presença.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { IEventParticipant } from "@/lib/models/EventParticipant";
import { AbasBotao, BotaoLink, Busca, Etiqueta, Icone, MenuMais, Numeros, Paginacao, Segmentado, Tabela, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";

type P = IEventParticipant & { _id: string };
type Filtro = "todas" | "confirmadas" | "pendentes" | "canceladas";
const POR_PAGINA = 50;

const situacao = (p: P): { rotulo: string; tipo: "ok" | "atencao" | "perigo" | "" } => {
  if (p.status === "CANCELLED" || p.cancelledAt) return { rotulo: "Cancelada", tipo: "perigo" };
  if (p.status === "PENDING") return { rotulo: "Aguardando pagamento", tipo: "atencao" };
  if (p.status === "REVIEW") return { rotulo: "Pagamento em revisão", tipo: "atencao" };
  return { rotulo: "Confirmada", tipo: "ok" };
};
const grupo = (p: P): Filtro => {
  const s = situacao(p).rotulo;
  return s === "Cancelada" ? "canceladas" : s === "Confirmada" ? "confirmadas" : "pendentes";
};
const dataHora = (v?: Date | string) => (v ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(v)) : "Não informada");
const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function Inscritos({ eventoId, vagas, ehPago }: { eventoId: string; vagas: number; ehPago: boolean }) {
  const toast = useToast();
  const [lista, setLista] = useState<P[] | null>(null);
  const [erro, setErro] = useState(false);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [ordem, setOrdem] = useState<"recentes" | "az">("recentes");
  const [pagina, setPagina] = useState(1);

  const carregar = useCallback(async () => {
    setErro(false);
    try {
      const r = await fetch(`/api/get/events/${eventoId}/participants/`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const d: { data: P[] } = await r.json();
      setLista(d.data || []);
    } catch {
      setErro(true);
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const contagem = useMemo(() => {
    const c = { todas: 0, confirmadas: 0, pendentes: 0, canceladas: 0, certificados: 0 };
    for (const p of lista || []) {
      c.todas++;
      c[grupo(p)]++;
      if (p.certificateId) c.certificados++;
    }
    return c;
  }, [lista]);

  const linhas = useMemo(() => {
    const t = norm(busca.trim());
    const l = (lista || []).filter((p) => (filtro === "todas" || grupo(p) === filtro) && (!t || norm(`${p.ownerName} ${p.ownerEmail || ""} ${p._id}`).includes(t)));
    return ordem === "az" ? [...l].sort((a, b) => a.ownerName.localeCompare(b.ownerName, "pt-BR")) : [...l].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [lista, busca, filtro, ordem]);
  const totalPaginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
  const pg = Math.min(pagina, totalPaginas);

  if (erro && !lista) return <ErroCarregar titulo="Não foi possível carregar os participantes" texto="O servidor não respondeu. Nenhuma inscrição foi alterada." codigo="DADG-INS-101" aoTentar={carregar} />;
  if (!lista) return <Esqueleto texto="Carregando participantes…" linhas={7} />;
  if (!lista.length)
    return (
      <Vazio
        icone="usuarios"
        titulo="Nenhum participante inscrito ainda."
        texto="Quem se inscrever pelo site aparece aqui. Para registrar alguém na hora, use Novo sem QR na Lista de presença."
        acoes={
          <BotaoLink href={`/todosEventos/${eventoId}/presenca`} tipo="primario" icone="qrcode">
            Abrir lista de presença
          </BotaoLink>
        }
      />
    );

  const livres = Math.max(0, (vagas || 0) - (contagem.todas - contagem.canceladas));
  return (
    <div className="pilha pilha--6">
      <Numeros
        compacto
        itens={[
          { rotulo: "Inscrições", valor: <>{numBR(contagem.todas)} <small>/ {numBR(vagas || 0)}</small></>, nota: `${numBR(livres)} vagas livres` },
          { rotulo: "Confirmadas", valor: numBR(contagem.confirmadas), nota: ehPago ? "pagamento aprovado" : "inscrição confirmada" },
          { rotulo: "Aguardando pagamento", valor: numBR(contagem.pendentes), nota: "pendentes ou em revisão" },
          { rotulo: "Canceladas", valor: numBR(contagem.canceladas) },
        ]}
      />
      <div>
        <AbasBotao
          itens={[
            { valor: "todas", rotulo: "Todas", n: contagem.todas },
            { valor: "confirmadas", rotulo: "Confirmadas", n: contagem.confirmadas },
            { valor: "pendentes", rotulo: "Aguardando pagamento", n: contagem.pendentes },
            { valor: "canceladas", rotulo: "Canceladas", n: contagem.canceladas },
          ]}
          ativa={filtro}
          aoMudar={(v) => {
            setFiltro(v);
            setPagina(1);
          }}
        />
        <div className="filtros">
          <Busca
            valor={busca}
            aoMudar={(v) => {
              setBusca(v);
              setPagina(1);
            }}
            ph="Nome, e-mail ou ID da inscrição"
          />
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
        {!linhas.length ? (
          <Vazio titulo="Ninguém encontrado" texto="Nenhuma inscrição com essa busca neste filtro." semCartao />
        ) : (
          <Tabela
            linhas={linhas.slice((pg - 1) * POR_PAGINA, pg * POR_PAGINA)}
            chave={(p) => String(p._id)}
            linhaCls={(p) => (grupo(p) === "canceladas" ? "apagada" : "")}
            colunas={[
              {
                titulo: "Participante",
                celCls: "cel-titulo",
                celula: (p) => (
                  <>
                    <span className="principal">{p.ownerName}</span>
                    {p.ownerEmail ? <span className="sub">{p.ownerEmail}</span> : null}
                    <span className="sub mono" style={{ fontSize: 11 }}>
                      ID {String(p._id)}
                    </span>
                  </>
                ),
              },
              {
                titulo: "Inscrição",
                celCls: "cel-canto",
                celula: (p) => {
                  const s = situacao(p);
                  return <Etiqueta tipo={s.tipo}>{s.rotulo}</Etiqueta>;
                },
              },
              { titulo: "Data", rotulo: "Data", celula: (p) => <span className="num">{dataHora(p.createdAt)}</span> },
              {
                titulo: "Presença",
                rotulo: "Presença",
                cls: "direita",
                celCls: "direita",
                celula: (p) => (
                  <span className="linha" style={{ justifyContent: "flex-end", gap: 8 }}>
                    {p.certificateId ? (
                      <span title="Certificado emitido">
                        <Icone nome="certificados" tam={16} />
                      </span>
                    ) : null}
                    <span className="num">{p.checkedIn ? (p.checkedOut ? "Entrada e saída" : "Entrada") : "-"}</span>
                  </span>
                ),
              },
              {
                titulo: "",
                cls: "col-acoes",
                celCls: "col-acoes",
                celula: (p) => (
                  <MenuMais
                    largura={250}
                    itens={[
                      { rotulo: "Abrir na lista de presença", icone: "qrcode", href: `/todosEventos/${eventoId}/presenca` },
                      ...(ehPago ? [{ rotulo: "Ver pagamento", icone: "pagamentos" as const, href: `/event-payments?eventId=${eventoId}` }] : []),
                      {
                        rotulo: "Copiar ID da inscrição",
                        icone: "copiar",
                        aoClicar: () => {
                          void navigator.clipboard?.writeText(String(p._id));
                          toast.ok("ID copiado", String(p._id));
                        },
                      },
                    ]}
                  />
                ),
              },
            ]}
            rodape={<Paginacao texto={`${numBR(linhas.length)} de ${numBR(lista.length)} inscrições`} pagina={pg} total={totalPaginas} aoMudar={setPagina} />}
          />
        )}
      </div>
      <p className="pequeno fraco linha" style={{ gap: 6 }}>
        <Icone nome="certificados" tam={16} />
        Certificado emitido. Para cancelar uma inscrição, use o menu da pessoa na Lista de presença (com motivo).
      </p>
    </div>
  );
}
