"use client";
// Evento: abas Configurações, Editor visual, Inscritos e Certificados na mesma página (?aba=...).
// Resumo e Presença são páginas próprias. Arquivar (v1) e Excluir (lixeira de 7 dias) no menu do topo.

import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { BotaoLink, MenuMais, Situacao, TopoPagina } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, NaoEncontrado } from "@/components/v2/estados";
import { AbasEvento, statusEvento, useAcoesEvento, type AbaEvento, type EventoLista } from "../../eventos-comum";
import Configuracoes from "./Configuracoes";
import EditorVisual from "./EditorVisual";
import Inscritos from "./Inscritos";
import CertificadosEvento from "./CertificadosEvento";
import "./evento.css";

type Aba = Exclude<AbaEvento, "resumo" | "presenca">;
const ABAS: Aba[] = ["configuracoes", "editor", "inscritos", "certificados"];

export default function Page({ params }: { params: Promise<{ _id: string }> }) {
  const eventoId = use(params)._id;
  const router = useRouter();
  const [evento, setEvento] = useState<IEventCertificate | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<"nao" | "falha" | null>(null);
  const [aba, setAba] = useState<Aba>("configuracoes");
  const acoes = useAcoesEvento(() => router.push("/todosEventos"));

  useEffect(() => {
    const a = new URLSearchParams(window.location.search).get("aba") as Aba | null;
    if (a && ABAS.includes(a)) setAba(a);
  }, []);

  const trocar = (a: AbaEvento) => {
    if (!ABAS.includes(a as Aba)) return;
    setAba(a as Aba);
    const u = new URL(window.location.href);
    if (a === "configuracoes") u.searchParams.delete("aba");
    else u.searchParams.set("aba", a);
    window.history.replaceState(null, "", u.pathname + u.search);
  };

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await fetch(`/api/get/eventById/${eventoId}`, { cache: "no-store" });
      if (r.status === 404 || r.status === 400) {
        setErro("nao");
        return;
      }
      if (!r.ok) throw new Error();
      const d: { data: IEventCertificate } = await r.json();
      if (!d.data) setErro("nao");
      else setEvento(d.data);
    } catch {
      setErro("falha");
    } finally {
      setCarregando(false);
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (carregando)
    return (
      <div className="pagina">
        <TopoPagina titulo="Evento" trilha={[["Painel", "/"], ["Eventos", "/todosEventos"]]} semLinha />
        <AbasEvento id={eventoId} ativa={aba} />
        <Esqueleto texto="Carregando dados do evento…" linhas={6} />
      </div>
    );
  if (erro === "nao" || (!evento && !erro))
    return (
      <div className="pagina">
        <NaoEncontrado titulo="Evento não encontrado" texto="O link pode estar errado ou o evento foi excluído. Evento excluído fica 7 dias em Sistema > Lixeira." voltar={["Voltar para Eventos", "/todosEventos"]} />
      </div>
    );
  if (erro || !evento)
    return (
      <div className="pagina">
        <TopoPagina titulo="Evento" trilha={[["Painel", "/"], ["Eventos", "/todosEventos"]]} />
        <ErroCarregar titulo="Não foi possível carregar os dados do evento" texto="O servidor não respondeu. Nada foi perdido." codigo="DADG-EVT-102" aoTentar={carregar} voltar={() => router.push("/todosEventos")} />
      </div>
    );

  const s = statusEvento(evento as EventoLista);
  const larga = aba === "editor";
  return (
    <div className={`pagina${larga ? " pagina--larga" : ""}`}>
      <TopoPagina
        titulo={evento.eventName}
        aoLado={<Situacao tipo={s.tipo}>{s.rotulo}</Situacao>}
        trilha={[["Painel", "/"], ["Eventos", "/todosEventos"], [evento.eventName, `/todosEventos/${eventoId}`]]}
        semLinha
        acoes={
          <>
            <BotaoLink href={`/todosEventos/${eventoId}/presenca`} icone="qrcode">
              Lista de presença
            </BotaoLink>
            {aba === "certificados" ? (
              <BotaoLink href={`/createCertificate/create/${eventoId}`} tipo="primario" icone="adicionar">
                Emitir certificados
              </BotaoLink>
            ) : null}
            <MenuMais
              itens={[
                { rotulo: "Ver certificados (nova aba)", icone: "externo", href: `/todosCertificados/${eventoId}` },
                { rotulo: "Pagamentos do evento", icone: "pagamentos", href: `/event-payments?eventId=${eventoId}` },
                "-",
                { rotulo: "Arquivar evento", icone: "arquivo", aoClicar: () => acoes.pedirArquivar(evento as EventoLista), desabilitado: !!(evento as EventoLista).archivedAt, nota: (evento as EventoLista).archivedAt ? "já arquivado" : undefined },
                { rotulo: "Excluir evento", icone: "excluir", perigo: true, aoClicar: () => acoes.pedirExcluir(evento as EventoLista) },
              ]}
            />
          </>
        }
      />
      <AbasEvento id={eventoId} ativa={aba} aoTrocar={trocar} />
      {aba === "configuracoes" ? <Configuracoes key={String(evento._id)} evento={evento} aoSalvar={setEvento} /> : null}
      {aba === "editor" ? <EditorVisual evento={evento} aoSalvar={(st) => setEvento((e) => (e ? { ...e, ...st } : e))} /> : null}
      {aba === "inscritos" ? <Inscritos eventoId={eventoId} vagas={evento.maxParticipants} ehPago={!!evento.isPaid} /> : null}
      {aba === "certificados" ? <CertificadosEvento eventoId={eventoId} evento={evento} /> : null}
      {acoes.dialogos}
    </div>
  );
}
