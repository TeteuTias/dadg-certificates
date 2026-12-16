"use client";
// Emitir certificados, passo 1: escolher o evento (busca por nome ou ID, carregar mais).

import Link from "next/link";
import { useEffect, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { Botao, Busca, Icone, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";

const PAGE_SIZE = 48;

type EventsResponse = { data: IEventCertificate[]; total: number; page: number; limit: number; hasMore: boolean };

export default function Page() {
  const [isLoading, setLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [erro, setErro] = useState(false);
  const [data, setData] = useState<IEventCertificate[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [tentativa, setTentativa] = useState(0);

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
        const res = await fetch(`/api/get/allEvents/?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) throw new Error("Não foi possível carregar os eventos.");
        const json: EventsResponse = await res.json();
        setData((prev) => (page === 1 ? json.data : [...prev, ...json.data]));
        setTotal(json.total);
        setHasMore(json.hasMore);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setErro(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setIsLoadingMore(false);
        }
      }
    })();
    return () => controller.abort();
  }, [page, activeQuery, tentativa]);

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Emitir certificados"
        trilha={[["Painel", "/"], ["Certificados", "/todosCertificados"], ["Emitir"]]}
        desc="Escolha o evento e o jeito de emitir: um certificado, vários por planilha ou com frente e verso."
      />
      <div className="filtros">
        <Busca valor={searchQuery} aoMudar={setSearchQuery} ph="Nome do evento ou ID" />
      </div>
      {isLoading ? (
        <Esqueleto texto="Carregando eventos…" linhas={4} />
      ) : erro && !data.length ? (
        <ErroCarregar titulo="Não foi possível carregar os eventos" texto="O servidor não respondeu. Nenhum certificado foi criado." codigo="DADG-EVT-101" aoTentar={() => setTentativa((n) => n + 1)} />
      ) : data.length === 0 ? (
        <Vazio titulo="Nenhum evento encontrado" texto={activeQuery ? `Nada com “${activeQuery}” no nome ou no ID.` : "Crie um evento para emitir certificados."} acoes={<Link className="botao" href="/criarEvento">Criar evento</Link>} />
      ) : (
        <>
          <p className="pequeno fraco" style={{ margin: "0 0 8px" }}>
            {activeQuery ? `Foram encontrados ${numBR(total)} resultados` : `Mostrando ${numBR(data.length)} de ${numBR(total)} eventos`}
          </p>
          <div className="pilha pilha--2">
            {data.map((event) => {
              const id = String(event._id);
              return (
                <div key={id} className="escolha-evento" style={{ marginBottom: 0 }}>
                  <span className="lista__icone">
                    <Icone nome="eventos" />
                  </span>
                  <div className="cresce">
                    <div className="pequeno fraco">
                      <span className="mono">ID {id}</span>
                    </div>
                    <div className="medio">{event.eventName}</div>
                    {event.eventDescription ? <div className="pequeno apoio corta">{String(event.eventDescription)}</div> : null}
                    <a className="pequeno link-ver" href={`/todosCertificados/${id}`} target="_blank" rel="noopener noreferrer">
                      Certificados do evento
                      <Icone nome="externo" tam={12} />
                    </a>
                  </div>
                  <Link className="botao botao--primario botao--pequeno" href={`/createCertificate/create/${id}`}>
                    Usar este evento
                  </Link>
                </div>
              );
            })}
          </div>
          {hasMore ? (
            <div style={{ marginTop: 16 }}>
              <Botao icone="seta-baixo" ocupado={isLoadingMore} onClick={() => setPage((p) => p + 1)}>
                {isLoadingMore ? "Carregando mais…" : "Carregar mais eventos"}
              </Botao>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
