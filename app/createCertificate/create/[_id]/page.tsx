"use client";
// Emitir certificados de um evento: um certificado, por planilha ou frente e verso (abas na mesma página).

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { Etiqueta, Icone, TopoPagina } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto } from "@/components/v2/estados";
import type { Problema } from "@/lib/v2/conferencia";
import { conferirNoServidor, soFundo } from "./conferencia-emissao";
import UmCertificado from "./UmCertificado";
import Planilha from "./Planilha";
import FrenteVerso from "./FrenteVerso";

type Modo = "um" | "planilha" | "frente-verso";
const MODOS: { valor: Modo; rotulo: string; icone: "certificados" | "planilha" | "copiar" }[] = [
  { valor: "um", rotulo: "Um certificado", icone: "certificados" },
  { valor: "planilha", rotulo: "Por planilha", icone: "planilha" },
  { valor: "frente-verso", rotulo: "Frente e verso", icone: "copiar" },
];

const moeda = (v?: number) => (typeof v === "number" ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v) : "valor não informado");

export default function Page({ params }: { params: Promise<{ _id: string }> }) {
  const eventoId = use(params)._id;
  const [evento, setEvento] = useState<IEventCertificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>("um");
  const [fundo, setFundo] = useState<Problema[]>([]);

  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("modo");
    if (m === "planilha" || m === "frente-verso") setModo(m);
  }, []);

  const trocarModo = (m: Modo) => {
    setModo(m);
    const u = new URL(window.location.href);
    if (m === "um") u.searchParams.delete("modo");
    else u.searchParams.set("modo", m);
    window.history.replaceState(null, "", u.pathname + u.search);
  };

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const response = await fetch(`/api/get/eventById/${eventoId}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar os detalhes do evento.");
      const json: { data: IEventCertificate } = await response.json();
      if (!json.data) throw new Error("Evento não encontrado.");
      setEvento(json.data);
      // Fundo da frente/verso no armazenamento: conferido logo ao abrir, trava o Emitir se faltar.
      conferirNoServidor({ fundo: { frente: json.data.templatePath || null, verso: json.data.templateVersePath || null }, linhas: [] })
        .then((r) => setFundo(soFundo(r.problemas)))
        .catch(() => undefined);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado ao carregar o evento.");
    } finally {
      setLoading(false);
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const topo = (
    <TopoPagina
      titulo="Emitir certificados"
      trilha={[["Painel", "/"], ["Certificados", "/todosCertificados"], ["Emitir"]]}
      desc="Escolha o evento e o jeito de emitir: um certificado, vários por planilha ou com frente e verso."
    />
  );

  if (loading)
    return (
      <div className="pagina">
        {topo}
        <Esqueleto texto="Carregando dados do evento…" linhas={5} />
      </div>
    );

  if (erro || !evento)
    return (
      <div className="pagina">
        {topo}
        <ErroCarregar
          titulo="Não foi possível abrir esta tela"
          texto={`${erro || "Evento não encontrado."} Nenhum certificado foi criado.`}
          codigo="DADG-EMI-101"
          aoTentar={carregar}
          voltar={() => (window.location.href = "/createCertificate")}
        />
      </div>
    );

  const resumo = [evento.eventType || "Tipo não informado", `${evento.maxParticipants || 0} vagas`, evento.isPaid ? moeda(evento.price) : "gratuito"].join(" · ");
  const sair = () => trocarModo("um");

  return (
    <div className="pagina">
      {topo}
      <div className="escolha-evento">
        <span className="lista__icone">
          <Icone nome="eventos" />
        </span>
        <div className="cresce">
          <div className="pequeno fraco">
            Evento · <span className="mono">ID {String(evento._id)}</span>
          </div>
          <div className="medio">{evento.eventName}</div>
          {evento.eventDescription ? <div className="pequeno apoio corta">{String(evento.eventDescription)}</div> : null}
          <a className="pequeno link-ver" href={`/todosCertificados/${eventoId}`} target="_blank" rel="noopener noreferrer">
            Ver certificados do evento
            <Icone nome="externo" tam={12} />
          </a>
        </div>
        <div className="pilha pilha--2 so-computador" style={{ alignItems: "flex-end" }}>
          <span className="pequeno apoio">{resumo}</span>
          <span className="linha" style={{ gap: 6 }}>
            {evento.templatePath ? <Etiqueta tipo="ok">Modelo da frente configurado</Etiqueta> : <Etiqueta tipo="atencao">Modelo da frente pendente</Etiqueta>}
            {evento.templateVersePath ? <Etiqueta>Verso disponível</Etiqueta> : <Etiqueta>Sem verso cadastrado</Etiqueta>}
          </span>
        </div>
        <Link className="botao botao--pequeno" href="/createCertificate">
          Trocar evento
        </Link>
      </div>

      <nav className="abas" role="tablist">
        {MODOS.map((m) => (
          <a
            key={m.valor}
            href={`?modo=${m.valor}`}
            role="tab"
            aria-selected={modo === m.valor}
            onClick={(e) => {
              e.preventDefault();
              trocarModo(m.valor);
            }}
          >
            <Icone nome={m.icone} />
            {m.rotulo}
          </a>
        ))}
      </nav>

      {modo === "um" ? <UmCertificado evento={evento} fundoProblemas={fundo} aoSair={() => (window.location.href = "/createCertificate")} /> : null}
      {modo === "planilha" ? <Planilha evento={evento} fundoProblemas={fundo} aoSair={sair} /> : null}
      {modo === "frente-verso" ? <FrenteVerso evento={evento} fundoProblemas={fundo} aoSair={sair} /> : null}
    </div>
  );
}
