"use client";
// Início: números do momento, "Pede sua atenção" (cada pendência leva à tela certa), próximos eventos,
// atividade recente e atalhos para as áreas que o v1 mostrava em cartões.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { BotaoLink, Cartao, Icone, Numeros, Situacao, TopoPagina, numBR } from "@/components/v2/ui";
import type { NomeIcone } from "@/components/v2/sprite";
import { CodigoErro, Esqueleto } from "@/components/v2/estados";
import { api } from "@/lib/v2/api";
import { statusEvento, type EventoLista } from "./todosEventos/eventos-comum";

type Contadores = { vinculos: number; ouvidoria: number; lixeira: number };
type Pedido = { _id: string; eventId: string; title: string; status: string };
type Registro = { _id: string; modificationDate: string; description: string; userName: string; modifiedDocumentType: string; modifiedElementId: string };
type Dados = {
  contadores: Contadores | null;
  eventos: EventoLista[] | null;
  certMes: number | null;
  rascunhos: number | null;
  pedidos: Pedido[] | null;
  atividade: Registro[] | null;
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

function quandoFoi(d: Date) {
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60 && new Date().toDateString() === d.toDateString()) return `há ${Math.round(min / 60)} h`;
  const ontem = new Date(Date.now() - 86400000);
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (ontem.toDateString() === d.toDateString()) return `ontem, ${h}`;
  return `${d.toLocaleDateString("pt-BR")}, ${h}`;
}

const etapasDe = (ev: IEventCertificate) =>
  (ev.statusDetails?.timeLine || []).map((t) => ({ ini: new Date(t.startDate).getTime(), fim: new Date(t.endDate).getTime() })).sort((a, b) => a.ini - b.ini);

export default function Inicio({ nome, operador }: { nome: string; operador: boolean }) {
  const [d, setD] = useState<Dados | null>(null);
  const [falhas, setFalhas] = useState(0);

  const carregar = useCallback(async () => {
    setD(null);
    const hoje = new Date();
    const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    let erros = 0;
    const tenta = async <T,>(p: Promise<T>): Promise<T | null> => {
      try {
        return await p;
      } catch {
        erros++;
        return null;
      }
    };
    const json = async <T,>(url: string): Promise<T> => {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const [contadores, eventos, dash, pedidos, atividade] = await Promise.all([
      operador ? Promise.resolve(null) : tenta(api<Contadores>("/api/v2/contadores")),
      tenta(json<{ data: EventoLista[] }>("/api/get/allEvents/?page=1&limit=100").then((r) => r.data || [])),
      operador ? Promise.resolve(null) : tenta(api<{ numeros: { certificados: number }; certificados: { rascunho: number } }>(`/api/v2/dashboard?de=${iso(inicioMes)}&ate=${iso(hoje)}`)),
      operador ? Promise.resolve(null) : tenta(json<{ data: Pedido[] }>("/api/v1/admin/event-payments").then((r) => r.data || [])),
      operador
        ? Promise.resolve(null)
        : tenta(
            json<{ data: Registro[] }>("/api/get/allModificationHistory/").then((r) =>
              [...(r.data || [])].sort((a, b) => new Date(b.modificationDate).getTime() - new Date(a.modificationDate).getTime()).slice(0, 5),
            ),
          ),
    ]);
    setFalhas(erros);
    setD({ contadores, eventos, certMes: dash?.numeros?.certificados ?? null, rascunhos: dash?.certificados?.rascunho ?? null, pedidos, atividade });
  }, [operador]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const agora = Date.now();
  const ev = useMemo(() => {
    const lista = (d?.eventos || []).filter((e) => !e.archivedAt);
    // Só certificados não tem programação nem inscrição: fica fora de "ativos" e da agenda.
    const comAgenda = lista.filter((e) => e.statusDetails?.status !== "CERTIFICATE_ONLY");
    const acontecendo = lista.filter((e) => statusEvento(e).chave === "acontecendo");
    const abertas = lista.filter((e) => e.statusDetails?.status === "PUBLISHED_OPEN");
    const ativos = comAgenda.filter((e) => e.statusDetails?.status !== "DRAFT" && etapasDe(e).some((t) => t.fim >= agora));
    const proximos = comAgenda
      .map((e) => ({ e, prox: etapasDe(e).find((t) => t.fim >= agora) }))
      .filter((x) => x.prox)
      .sort((a, b) => a.prox!.ini - b.prox!.ini)
      .slice(0, 4);
    // Terminou (última etapa no passado), publicado e ainda sem liberação: pede para liberar os certificados.
    const liberar = lista.filter((e) => {
      const t = etapasDe(e);
      return e.statusDetails?.status !== "DRAFT" && t.length > 0 && t[t.length - 1].fim < agora && !e.certificateReleased && (e.registrationCount || 0) > 0;
    });
    return { acontecendo, abertas, ativos, proximos, liberar };
  }, [d, agora]);

  const hoje = new Date();
  const h = hoje.getHours();
  const saudacao = `${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}${nome ? `, ${nome}` : ""}`;
  const desc = `${DIAS[hoje.getDay()]}, ${hoje.getDate()} de ${hoje.toLocaleDateString("pt-BR", { month: "long" })}. Isto é o que está acontecendo no painel agora.`;

  if (operador)
    return (
      <div className="pagina pagina--estreita">
        <TopoPagina titulo={saudacao} desc="Escolha o evento para ler os QR Codes e registrar entradas e saídas." />
        {!d ? (
          <Esqueleto texto="Carregando eventos…" linhas={3} />
        ) : (
          <div className="pilha">
            {ev.acontecendo.length ? (
              ev.acontecendo.map((e) => (
                <Link key={String(e._id)} className="cartao evento-presenca evento-presenca--agora" href={`/todosEventos/${e._id}/presenca`}>
                  <span className="lista__icone">
                    <Icone nome="qrcode" tam={20} />
                  </span>
                  <div className="cresce">
                    <div className="medio">{e.eventName}</div>
                    <div className="pequeno fraco">Acontecendo agora</div>
                  </div>
                </Link>
              ))
            ) : (
              <p className="apoio">Nenhum evento acontecendo agora.</p>
            )}
            <BotaoLink href="/presenca" tipo="primario" icone="presenca">
              Ver todos os eventos da presença
            </BotaoLink>
          </div>
        )}
      </div>
    );

  const atencao: { icone: NomeIcone; titulo: string; meta: string; botao: string; href: string }[] = [];
  if (d?.contadores?.vinculos) atencao.push({ icone: "vinculos", titulo: `${numBR(d.contadores.vinculos)} pedido(s) de vínculo esperando revisão`, meta: "Alunos pedindo para ligar certificados antigos ao perfil", botao: "Revisar", href: "/certificate-claims" });
  if (d?.contadores?.ouvidoria) atencao.push({ icone: "ouvidoria", titulo: `${numBR(d.contadores.ouvidoria)} manifestação(ões) aberta(s) na Ouvidoria`, meta: "Recebidas ou em análise", botao: "Abrir", href: "/ouvidoria" });
  for (const e of ev.liberar.slice(0, 3))
    atencao.push({ icone: "certificados", titulo: `Liberar certificados: ${e.eventName}`, meta: `O evento terminou · ${numBR(e.registrationCount || 0)} inscritos`, botao: "Liberar", href: `/todosEventos/${e._id}/presenca` });
  const revisao = (d?.pedidos || []).filter((p) => p.status === "REVIEW").length;
  if (revisao) atencao.push({ icone: "pagamentos", titulo: `${numBR(revisao)} pagamento(s) em revisão`, meta: "Conferir no provedor antes de confirmar a inscrição", botao: "Conferir", href: "/event-payments" });
  if (d?.rascunhos) atencao.push({ icone: "certificados", titulo: `${numBR(d.rascunhos)} certificado(s) em rascunho no mês`, meta: "Ainda não aparecem para os alunos", botao: "Ver", href: "/todosCertificados" });

  return (
    <div className="pagina">
      <TopoPagina
        titulo={saudacao}
        desc={desc}
        acoes={
          <>
            <BotaoLink href="/criarEvento" icone="adicionar">
              Criar evento
            </BotaoLink>
            <BotaoLink href="/createCertificate" tipo="primario" icone="certificados">
              Emitir certificado
            </BotaoLink>
          </>
        }
      />
      {!d ? (
        <Esqueleto texto="Carregando o painel…" numeros={5} linhas={4} />
      ) : (
        <div className="pilha pilha--6">
          {falhas ? (
            <div className="aviso aviso--atencao" role="status">
              <Icone nome="alerta" />
              <div className="cresce">
                Parte dos números não carregou. O resto da tela está certo. <CodigoErro codigo="DADG-SIS-101" />
              </div>
              <button type="button" className="botao botao--pequeno" onClick={() => void carregar()}>
                Tentar de novo
              </button>
            </div>
          ) : null}
          <Numeros
            itens={[
              { rotulo: "Eventos ativos", valor: d.eventos ? numBR(ev.ativos.length) : "-", nota: `${numBR(ev.abertas.length)} com inscrições abertas` },
              { rotulo: "Certificados no mês", valor: d.certMes != null ? numBR(d.certMes) : "-", nota: d.rascunhos ? `${numBR(d.rascunhos)} em rascunho` : "emitidos desde o dia 1º" },
              { rotulo: "Acontecendo agora", valor: d.eventos ? numBR(ev.acontecendo.length) : "-", nota: ev.acontecendo[0]?.eventName || "nenhum evento agora" },
              { rotulo: "Manifestações abertas", valor: d.contadores ? numBR(d.contadores.ouvidoria) : "-", nota: "na Ouvidoria" },
              { rotulo: "Vínculos pendentes", valor: d.contadores ? numBR(d.contadores.vinculos) : "-", nota: "esperando revisão" },
            ]}
          />
          <div className="colunas">
            <div className="pilha pilha--6">
              <Cartao titulo="Pede sua atenção" acoes={<span className="fraco pequeno">{atencao.length} itens</span>}>
                {atencao.length ? (
                  <ul className="lista lista--sem-borda">
                    {atencao.map((a) => (
                      <li key={a.titulo} className="lista__item">
                        <span className="lista__icone">
                          <Icone nome={a.icone} />
                        </span>
                        <div className="cresce">
                          <div className="lista__titulo">{a.titulo}</div>
                          <div className="lista__meta">{a.meta}</div>
                        </div>
                        <Link className="botao botao--pequeno" href={a.href}>
                          {a.botao}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="apoio" style={{ margin: 0 }}>
                    Nada pendente agora.
                  </p>
                )}
              </Cartao>
              <Cartao titulo="Estatísticas">
                <div className="linha" style={{ gap: 16, flexWrap: "wrap" }}>
                  <p className="cresce apoio" style={{ minWidth: 220, margin: 0 }}>
                    Gráficos de certificados, presença, pagamentos, vínculos e ouvidoria ficam no Dashboard, com filtro de período e comparação com o período anterior.
                  </p>
                  <BotaoLink href="/dashboard" icone="dashboard">
                    Abrir Dashboard
                  </BotaoLink>
                </div>
              </Cartao>
              <Cartao titulo="Atividade recente" acoes={<Link className="pequeno apoio" href="/historicoDeModificacoes">Histórico</Link>}>
                {d.atividade?.length ? (
                  <ol className="tempo">
                    {d.atividade.map((r, k) => (
                      <li key={r._id} className={k === 0 ? "atual" : undefined}>
                        {r.userName ? `${r.userName}: ` : ""}
                        {r.description}
                        <time>{quandoFoi(new Date(r.modificationDate))}</time>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="apoio" style={{ margin: 0 }}>
                    {d.atividade ? "Nenhuma alteração registrada ainda." : "A atividade recente não carregou."}
                  </p>
                )}
              </Cartao>
            </div>
            <div className="pilha pilha--6">
              <Cartao titulo="Próximos eventos" acoes={<Link className="pequeno apoio" href="/todosEventos">Ver todos</Link>}>
                {ev.proximos.length ? (
                  <ul className="lista lista--sem-borda">
                    {ev.proximos.map(({ e, prox }) => {
                      const dt = new Date(prox!.ini);
                      const s = statusEvento(e);
                      const n = etapasDe(e).length;
                      return (
                        <li key={String(e._id)} className="lista__item">
                          <span className="lista__icone" style={{ flexDirection: "column", width: 40, height: 40, lineHeight: 1, gap: 2 }}>
                            <b className="num" style={{ fontSize: 15, color: "var(--texto)" }}>
                              {String(dt.getDate()).padStart(2, "0")}
                            </b>
                            <small style={{ fontSize: 10 }}>{MESES[dt.getMonth()]}</small>
                          </span>
                          <div className="cresce">
                            <Link className="lista__titulo corta" href={`/todosEventos/${e._id}`}>
                              {e.eventName}
                            </Link>
                            <div className="lista__meta">
                              {n} etapa{n === 1 ? "" : "s"} · {numBR(e.registrationCount || 0)} de {numBR(e.maxParticipants || 0)} vagas
                            </div>
                            <div style={{ marginTop: 6 }}>
                              <Situacao tipo={s.tipo}>{s.rotulo}</Situacao>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="apoio" style={{ margin: 0 }}>
                    Nenhum evento com etapa marcada daqui para frente.
                  </p>
                )}
              </Cartao>
              <Cartao titulo="Atalhos">
                <div className="pilha pilha--2">
                  {(
                    [
                      ["qrcode", "Abrir lista de presença", "/presenca"],
                      ["planilha", "Emitir por planilha", "/createCertificate"],
                      ["certificados", "Ver certificados", "/todosCertificados"],
                      ["usuarios", "Usuários", "/usuarios"],
                      ["avisos", "Enviar aviso", "/Avisos"],
                      ["clam", "CLAM", "/selective-processes"],
                      ["historico", "Histórico", "/historicoDeModificacoes"],
                    ] as [NomeIcone, string, string][]
                  ).map(([ic, t, href]) => (
                    <Link key={href + t} className="linha" href={href} style={{ height: 36, padding: "0 8px", margin: "0 -8px", borderRadius: 6 }}>
                      <Icone nome={ic} tam={16} className="fraco" />
                      <span className="cresce">{t}</span>
                    </Link>
                  ))}
                </div>
              </Cartao>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
