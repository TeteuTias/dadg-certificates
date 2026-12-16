"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Aviso, Etiqueta, Icone, TopoPagina } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { api, erroDe } from "@/lib/v2/api";

interface AttendanceEvent {
  _id: string;
  eventName: string;
  eventType: string;
  startDate: string;
  endDate: string;
  stages: number;
  finished: boolean;
}

function formatPeriod(event: AttendanceEvent) {
  const start = new Date(event.startDate);
  const end = new Date(event.endDate);
  const date: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  const sameDay = start.toDateString() === end.toDateString();
  return sameDay
    ? `${start.toLocaleDateString("pt-BR", date)}, ${start.toLocaleTimeString("pt-BR", time)} às ${end.toLocaleTimeString("pt-BR", time)}`
    : `${start.toLocaleDateString("pt-BR", date)} a ${end.toLocaleDateString("pt-BR", date)}`;
}

/** Acontecendo agora: entre o início e o fim da programação. */
const acontecendo = (e: AttendanceEvent) => {
  const agora = Date.now();
  return !e.finished && new Date(e.startDate).getTime() <= agora && agora <= new Date(e.endDate).getTime();
};

/**
 * Entrada da operação de presença: lista os eventos publicados para o
 * administrador ou o operador escolher onde vai ler os QR Codes.
 */
export default function PresencaEventosPage() {
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<{ mensagem: string; codigo: string } | null>(null);

  const carregar = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api<{ data?: AttendanceEvent[] }>("/api/v1/events/attendance");
      setEvents(data.data || []);
    } catch (e) {
      const x = erroDe(e);
      setError({ mensagem: x.mensagem || "Não foi possível carregar os eventos.", codigo: x.codigo || "DADG-PRE-101" });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // O evento acontecendo agora vem primeiro.
  const ordenados = [...events].sort((a, b) => Number(acontecendo(b)) - Number(acontecendo(a)));

  return (
    <div className="pagina pagina--estreita">
      <TopoPagina titulo="Presença" trilha={[["Painel", "/"], ["Presença"]]} desc="Escolha o evento para ler os QR Codes e registrar entradas e saídas." />
      {isLoading ? (
        <Esqueleto texto="Carregando eventos…" linhas={3} />
      ) : error ? (
        <ErroCarregar titulo="Não foi possível carregar os eventos." texto="O servidor não respondeu. Tente de novo em alguns segundos." codigo={error.codigo} aoTentar={carregar} />
      ) : events.length === 0 ? (
        <Vazio
          icone="qrcode"
          titulo="Nenhum evento publicado com cronograma."
          texto="A lista de presença aparece para eventos com etapas cadastradas e status Inscrições abertas ou Inscrições fechadas. Rascunhos não aparecem aqui."
          acoes={
            <Link className="botao" href="/todosEventos">
              Ver eventos
            </Link>
          }
        />
      ) : (
        <div className="pilha">
          {ordenados.map((event) => {
            const agora = acontecendo(event);
            return (
              <Link key={event._id} href={`/todosEventos/${event._id}/presenca`} className={`cartao evento-presenca${agora ? " evento-presenca--agora" : ""}`}>
                <span className="lista__icone">
                  <Icone nome={agora ? "qrcode" : "eventos"} tam={20} />
                </span>
                <div className="cresce">
                  <div className="linha quebra">
                    <span className="medio">{event.eventName}</span>
                    {agora ? <Etiqueta tipo="ok">Acontecendo agora</Etiqueta> : event.finished ? <Etiqueta>Encerrado</Etiqueta> : null}
                  </div>
                  <div className="pequeno apoio" style={{ marginTop: 4 }}>
                    {formatPeriod(event)} · {event.stages} {event.stages === 1 ? "etapa" : "etapas"}
                  </div>
                  <div className="pequeno fraco">{event.eventType}</div>
                </div>
                <span className={`botao${agora ? " botao--primario" : ""}`}>
                  Abrir lista
                  <Icone nome="seta-direita" />
                </span>
              </Link>
            );
          })}
          <Aviso tipo="info">Só aparecem eventos com etapas cadastradas e status Inscrições abertas ou Inscrições fechadas. Rascunhos não aparecem aqui.</Aviso>
        </div>
      )}
    </div>
  );
}
