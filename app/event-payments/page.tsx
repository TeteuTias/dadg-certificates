"use client";
// Pagamentos de eventos: cobranças com totais por situação e "Conferir no Mercado Pago" em cada linha.
// Mesmas rotas do v1: GET /api/v1/admin/event-payments (aceita ?eventId= na URL) e POST .../reconcile.

import { useCallback, useEffect, useMemo, useState } from "react";
import { AbasBotao, Aviso, Botao, Busca, Etiqueta, Numeros, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";

type Pedido = { _id: string; eventId: string; title: string; status: string; amountCents: number; expiresAt?: string; reviewReason?: string };
type Filtro = "todos" | "REVIEW" | "PENDING" | "PAID" | "CANCELLED";

const SITUACAO: Record<string, [string, "" | "ok" | "atencao" | "perigo" | "acento"]> = {
  CREATING: ["Criando", ""],
  PENDING: ["Pendente", ""],
  PAID: ["Aprovado", "ok"],
  CANCELLED: ["Expirado", "perigo"],
  REVERSED: ["Estornado", "acento"],
  REVIEW: ["Em revisão", "atencao"],
};
const VEREDITO: Record<string, string> = {
  PAID: "aprovado. A inscrição foi confirmada.",
  PENDING: "o pedido continua pendente no Mercado Pago.",
  REVERSED: "estornado no Mercado Pago.",
  REVIEW_REQUIRED: "precisa de revisão manual.",
  CANCELLED: "o Mercado Pago não recebeu o pagamento no prazo. A vaga voltou a ficar livre.",
};
const moeda = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const quando = (v?: string) => (v ? new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-");

export default function Pagamentos() {
  const toast = useToast();
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [conferindo, setConferindo] = useState<string | null>(null);
  const [eventoUrl, setEventoUrl] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await fetch("/api/v1/admin/event-payments" + window.location.search, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Falha ao carregar cobranças");
      setPedidos(j.data || []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao carregar cobranças");
    }
  }, []);

  useEffect(() => {
    setEventoUrl(new URLSearchParams(window.location.search).get("eventId"));
    void carregar();
  }, [carregar]);

  const conferir = async (p: Pedido) => {
    setConferindo(p._id);
    try {
      const r = await fetch(`/api/v1/events/${p.eventId}/payments/${p._id}/reconcile`, { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const v = String(j.verdict || "");
        if (v === "CANCELLED" || v === "EXPIRED") toast.ok("O pedido expirou e a inscrição foi cancelada", `${p.title}: ${VEREDITO.CANCELLED}`);
        else if (v === "PENDING") toast.ok("Sem mudança", `${p.title}: ${VEREDITO.PENDING}`);
        else toast.ok("Pagamento conferido com o Mercado Pago", `${p.title}: ${VEREDITO[v] || "situação atualizada."}`);
      } else toast.erro(j.error || "Conciliação indisponível. Tente novamente.", { texto: "Nada mudou na inscrição.", codigo: r.status >= 500 || r.status === 409 ? "DADG-PAG-131" : null, acao: { rotulo: "Tentar de novo", aoClicar: () => void conferir(p) } });
      await carregar();
    } catch {
      toast.erro("Conciliação indisponível. Tente novamente.", { texto: "O Mercado Pago não respondeu. Nada mudou na inscrição.", codigo: "DADG-PAG-131", acao: { rotulo: "Tentar de novo", aoClicar: () => void conferir(p) } });
    } finally {
      setConferindo(null);
    }
  };

  const conta = useMemo(() => {
    const n = (s: string) => (pedidos || []).filter((p) => p.status === s);
    const pagos = n("PAID");
    return { pagos: pagos.length, recebido: pagos.reduce((t, p) => t + (p.amountCents || 0), 0), pendentes: n("PENDING").length + n("CREATING").length, revisao: n("REVIEW").length, expirados: n("CANCELLED").length };
  }, [pedidos]);

  const linhas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (pedidos || []).filter((p) => (filtro === "todos" || p.status === filtro || (filtro === "PENDING" && p.status === "CREATING")) && (!t || `${p.title} ${p._id}`.toLowerCase().includes(t)));
  }, [pedidos, filtro, busca]);

  const evento = eventoUrl ? pedidos?.find((p) => p.eventId === eventoUrl)?.title : null;

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Pagamentos"
        trilha={eventoUrl ? [["Painel", "/"], ["Eventos", "/todosEventos"], [evento || "Evento", `/todosEventos/${eventoUrl}`], ["Pagamentos"]] : [["Painel", "/"], ["Pagamentos"]]}
        desc={eventoUrl ? "Cobranças deste evento." : "Cobranças das inscrições pagas, das mais novas para as mais antigas (até 100)."}
      />
      {erro ? (
        <ErroCarregar titulo="Falha ao carregar cobranças" texto={`${erro}. Os pagamentos continuam registrados no Mercado Pago.`} codigo="DADG-PAG-130" aoTentar={carregar} />
      ) : !pedidos ? (
        <Esqueleto texto="Carregando cobranças…" numeros={4} linhas={5} />
      ) : !pedidos.length ? (
        <Vazio icone="pagamentos" titulo={eventoUrl ? "Nenhuma cobrança neste evento" : "Nenhuma cobrança ainda"} texto="O evento é gratuito ou ainda não teve inscrição paga. As cobranças aparecem aqui assim que alguém se inscrever pelo Mercado Pago." />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            itens={[
              { rotulo: "Aprovados", valor: numBR(conta.pagos), nota: `${moeda(conta.recebido)} recebidos` },
              { rotulo: "Pendentes", valor: numBR(conta.pendentes), nota: "aguardando o aluno pagar" },
              { rotulo: "Em revisão", valor: numBR(conta.revisao), nota: "precisam de conferência", icone: conta.revisao ? "alerta" : undefined },
              { rotulo: "Expirados", valor: numBR(conta.expirados), nota: "inscrição cancelada" },
            ]}
          />
          <Aviso tipo="atencao" icone="alerta">
            <strong>Conferir no Mercado Pago</strong> consulta o pedido na hora e encerra reservas vencidas: se o pedido expirou, a inscrição é cancelada. Estorno é feito direto no Mercado Pago; depois do estorno, confira aqui. Presença e certificados de quem foi estornado precisam de revisão manual.
          </Aviso>
          <div>
            <AbasBotao
              itens={[
                { valor: "todos", rotulo: "Todos", n: pedidos.length },
                { valor: "REVIEW", rotulo: "Em revisão", n: conta.revisao },
                { valor: "PENDING", rotulo: "Pendentes", n: conta.pendentes },
                { valor: "PAID", rotulo: "Aprovados", n: conta.pagos },
                { valor: "CANCELLED", rotulo: "Expirados", n: conta.expirados },
              ]}
              ativa={filtro}
              aoMudar={setFiltro}
            />
            <div className="filtros">
              <Busca valor={busca} aoMudar={setBusca} ph="Evento ou número do pedido" />
            </div>
            {linhas.length ? (
              <Tabela<Pedido>
                colunas={[
                  {
                    titulo: "Cobrança",
                    celCls: "cel-titulo",
                    celula: (p) => (
                      <>
                        <span className="principal">{p.title}</span>
                        {p.reviewReason ? (
                          <span className="sub" style={{ color: "var(--atencao)" }}>
                            {p.reviewReason}
                          </span>
                        ) : null}
                      </>
                    ),
                  },
                  { titulo: "Pedido", rotulo: "Pedido", celula: (p) => <span className="mono">{p._id}</span> },
                  { titulo: "Valor", cls: "direita", celCls: "direita num", rotulo: "Valor", celula: (p) => moeda(p.amountCents || 0) },
                  {
                    titulo: "Status",
                    celCls: "cel-canto",
                    celula: (p) => {
                      const [r, t] = SITUACAO[p.status] || [p.status, ""];
                      return <Etiqueta tipo={t}>{r}</Etiqueta>;
                    },
                  },
                  { titulo: "Expira", rotulo: "Expira", celula: (p) => <span className="num">{quando(p.expiresAt)}</span> },
                  {
                    titulo: "",
                    cls: "col-acoes",
                    celCls: "col-acoes",
                    celula: (p) => (
                      <Botao pequeno icone="atualizar" ocupado={conferindo === p._id} disabled={!!conferindo} onClick={() => void conferir(p)}>
                        Conferir no Mercado Pago
                      </Botao>
                    ),
                  },
                ]}
                linhas={linhas}
                chave={(p) => p._id}
                rodape={<span className="pequeno fraco">{numBR(linhas.length)} de {numBR(pedidos.length)} pedidos</span>}
              />
            ) : (
              <Vazio icone="buscar" titulo="Nenhuma cobrança neste filtro" texto={busca ? `Nada com “${busca}”.` : undefined} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
