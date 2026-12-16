"use client";
// Peças comuns das telas de evento: status, datas, valor e as ações Arquivar (v1) e Excluir (lixeira v2) com Desfazer.

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { Botao, Campo, ConfirmarFrase, Dialogo, Entrada, Aviso } from "@/components/v2/ui";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";

export type EventoLista = IEventCertificate & { archivedAt?: string | Date };

type Tipo = "ok" | "atencao" | "perigo" | "neutro";

/** Status como o aluno vê: Arquivado, Rascunho, Acontecendo, Inscrições abertas/fechadas, Apenas certificados. */
export function statusEvento(ev: EventoLista): { rotulo: string; tipo: Tipo; chave: "arquivado" | "rascunho" | "acontecendo" | "abertas" | "fechadas" | "certificados" } {
  if (ev.archivedAt) return { rotulo: "Arquivado", tipo: "neutro", chave: "arquivado" };
  const st = ev.statusDetails?.status;
  if (st === "DRAFT") return { rotulo: "Rascunho", tipo: "neutro", chave: "rascunho" };
  const agora = Date.now();
  const etapas = ev.statusDetails?.timeLine || [];
  if (etapas.some((t) => new Date(t.startDate).getTime() <= agora && new Date(t.endDate).getTime() >= agora)) return { rotulo: "Acontecendo", tipo: "ok", chave: "acontecendo" };
  if (st === "PUBLISHED_OPEN") return { rotulo: "Inscrições abertas", tipo: "ok", chave: "abertas" };
  if (st === "CERTIFICATE_ONLY") return { rotulo: "Apenas certificados", tipo: "atencao", chave: "certificados" };
  return { rotulo: "Inscrições fechadas", tipo: "atencao", chave: "fechadas" };
}

const d2 = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** "16/12 a 18/12/2026", "16/12/2026" ou "Sem etapas". */
export function quandoEvento(ev: IEventCertificate) {
  const etapas = (ev.statusDetails?.timeLine || []).filter((t) => t.startDate).map((t) => [new Date(t.startDate), new Date(t.endDate || t.startDate)] as const);
  if (!etapas.length) return "Sem etapas";
  const ini = new Date(Math.min(...etapas.map(([a]) => a.getTime())));
  const fim = new Date(Math.max(...etapas.map(([, b]) => b.getTime())));
  if (ini.toDateString() === fim.toDateString()) return ini.toLocaleDateString("pt-BR");
  return `${d2(ini)} a ${fim.toLocaleDateString("pt-BR")}`;
}

export const moeda = (v?: number) => (typeof v === "number" ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v) : "Valor não informado");
export const valorEvento = (ev: IEventCertificate) => (ev.isPaid ? moeda(ev.price) : "Gratuito");

/** Arquivar (rota v1, mantém tudo) e Excluir (lixeira v2, 7 dias, recusado com DADG-EVT-004 se houver certificados). */
export function useAcoesEvento(aoMudar: () => void) {
  const toast = useToast();
  const [arquivar, setArquivar] = useState<EventoLista | null>(null);
  const [excluir, setExcluir] = useState<EventoLista | null>(null);
  const [nome, setNome] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const fazerArquivar = async (ev: EventoLista) => {
    setOcupado(true);
    try {
      const fd = new FormData();
      fd.append("eventId", String(ev._id));
      const r = await fetch("/api/delete/eventAndAllCertificates", { method: "DELETE", body: fd });
      const j: { message?: string; codigo?: string } = await r.json().catch(() => ({}));
      if (!r.ok) {
        toast.erro("Não foi possível arquivar o evento", { texto: j.message || "O servidor não respondeu. Nada mudou.", codigo: j.codigo || "DADG-EVT-103" });
        return;
      }
      setArquivar(null);
      toast.ok("Evento arquivado", j.message || "Certificados e participantes foram preservados.");
      aoMudar();
    } catch {
      toast.erro("Não foi possível arquivar o evento", { texto: "A conexão caiu. Nada mudou.", codigo: "DADG-SIS-101" });
    } finally {
      setOcupado(false);
    }
  };

  const desfazer = async (entrada: string) => {
    try {
      await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: entrada } });
      toast.ok("Evento restaurado", "Voltou para a lista com tudo como estava.");
      aoMudar();
    } catch (e) {
      toast.falhou("Não foi possível restaurar o evento", e);
    }
  };

  const fazerExcluir = async (ev: EventoLista) => {
    setOcupado(true);
    try {
      const r = await api<{ entrada?: string; dias?: number }>("/api/v2/lixeira", { method: "POST", json: { tipo: "evento", id: String(ev._id) } });
      setExcluir(null);
      toast.ok("Evento excluído", `${ev.eventName} foi para a lixeira por ${r.dias ?? 7} dias.`, r.entrada ? { rotulo: "Desfazer", aoClicar: () => void desfazer(r.entrada as string) } : undefined);
      aoMudar();
    } catch (e) {
      const err = erroDe(e);
      setExcluir(null);
      if (err.codigo === "DADG-EVT-004")
        toast.erro("Este evento não pode ser excluído", {
          texto: `${err.mensagem} Arquive o evento: ninguém perde o certificado.`,
          codigo: err.codigo,
          acao: { rotulo: "Arquivar", aoClicar: () => setArquivar(ev) },
        });
      else toast.erro("Não foi possível excluir o evento", { texto: err.mensagem, codigo: err.codigo || "DADG-LIX-104" });
    } finally {
      setOcupado(false);
    }
  };

  const dialogos: ReactNode = (
    <>
      <Dialogo
        aberto={!!arquivar}
        aoFechar={() => {
          setArquivar(null);
          setNome("");
        }}
        icone="arquivo"
        titulo={`Arquivar ${arquivar?.eventName ?? ""}?`}
        texto="O evento sai do site e da lista de presença e fecha para inscrições. Nada é apagado."
        rodape={
          <>
            <Botao onClick={() => setArquivar(null)}>Cancelar</Botao>
            <Botao tipo="primario" icone="arquivo" ocupado={ocupado} disabled={nome.trim().toUpperCase() !== (arquivar?.eventName || "").trim().toUpperCase()} onClick={() => arquivar && void fazerArquivar(arquivar)}>
              Arquivar evento
            </Botao>
          </>
        }
      >
        <dl className="detalhes" style={{ gridTemplateColumns: "150px 1fr" }}>
          <dt>Continuam valendo</dt>
          <dd>Certificados, inscrições e o histórico de presença</dd>
          <dt>Alunos</dt>
          <dd>Continuam vendo e baixando o certificado no perfil</dd>
        </dl>
        <Campo rotulo="Para confirmar, digite o nome do evento">
          <Entrada value={nome} autoComplete="off" onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <p className="pequeno apoio" style={{ margin: 0 }}>
          Quer apagar em vez de arquivar? Use <b>Excluir evento</b>: vai para a lixeira por 7 dias.
        </p>
      </Dialogo>
      <ConfirmarFrase
        aberto={!!excluir}
        aoFechar={() => setExcluir(null)}
        titulo={`Excluir ${excluir?.eventName ?? ""}?`}
        texto="O evento vai para a lixeira por 7 dias. Dá para restaurar nesse prazo; depois some de vez."
        frase={excluir?.eventName || "EXCLUIR"}
        botao="Excluir evento"
        ocupado={ocupado}
        aoConfirmar={() => excluir && void fazerExcluir(excluir)}
      >
        <dl className="detalhes" style={{ gridTemplateColumns: "150px 1fr" }}>
          <dt>Vai junto</dt>
          <dd>Cronograma, inscrições, modelo e textos do certificado</dd>
        </dl>
        <Aviso tipo="info">Evento com certificados emitidos não pode ser excluído: arquive. Assim ninguém perde o certificado.</Aviso>
      </ConfirmarFrase>
    </>
  );

  return {
    pedirArquivar: (ev: EventoLista) => {
      setNome("");
      setArquivar(ev);
    },
    pedirExcluir: (ev: EventoLista) => setExcluir(ev),
    dialogos,
  };
}

export type AbaEvento = "resumo" | "configuracoes" | "editor" | "inscritos" | "certificados" | "presenca";

export const hrefAba = (id: string, aba: AbaEvento) =>
  aba === "resumo" ? `/todosEventos/${id}` : aba === "presenca" ? `/todosEventos/${id}/presenca` : `/todosEventos/modificar/${id}${aba === "configuracoes" ? "" : `?aba=${aba}`}`;

/** Abas fixas do evento. Dentro de Configurações, trocar entre as abas da mesma página não recarrega (aoTrocar). */
export function AbasEvento({ id, ativa, aoTrocar }: { id: string; ativa: AbaEvento; aoTrocar?: (a: AbaEvento) => void }) {
  const itens: [AbaEvento, string][] = [
    ["resumo", "Resumo"],
    ["configuracoes", "Configurações"],
    ["editor", "Editor visual"],
    ["inscritos", "Inscritos"],
    ["certificados", "Certificados"],
    ["presenca", "Presença"],
  ];
  const mesmaPagina = (a: AbaEvento) => !!aoTrocar && a !== "resumo" && a !== "presenca";
  return (
    <nav className="abas" role="tablist">
      {itens.map(([a, rotulo]) => (
        <Link
          key={a}
          href={hrefAba(id, a)}
          role="tab"
          aria-selected={a === ativa}
          onClick={(e) => {
            if (!mesmaPagina(a)) return;
            e.preventDefault();
            aoTrocar?.(a);
          }}
        >
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}
