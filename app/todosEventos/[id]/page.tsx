"use client";
// Resumo do evento: números, próximo passo, cronograma com a etapa de agora, últimas inscrições, detalhes e prévia do fundo.

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useInscritos } from "../useInscritos";
import { Aviso, Botao, BotaoLink, Cartao, Icone, MenuMais, Numeros, Situacao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, NaoEncontrado } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { AbasEvento, statusEvento, useAcoesEvento, valorEvento, type EventoLista } from "../eventos-comum";

const hm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = use(params).id;
  const router = useRouter();
  const toast = useToast();
  const [evento, setEvento] = useState<EventoLista | null>(null);
  const { lista: inscritos, erro: erroInscritos, tentarNovamente } = useInscritos(id);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<"nao" | "falha" | null>(null);
  // Total real de certificados do evento (inclui os emitidos por planilha, sem inscrição: eventos "Apenas certificados").
  const [certsEvento, setCertsEvento] = useState<{ total: number; liberados: number } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/v1/admin/events/${id}/certificates`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { certificates?: { isReady?: boolean; revokedAt?: string | null }[] } | null) => {
        if (!vivo || !d?.certificates) return;
        const validos = d.certificates.filter((c) => !c.revokedAt);
        setCertsEvento({ total: validos.length, liberados: validos.filter((c) => c.isReady).length });
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [id]);
  const acoes = useAcoesEvento(() => router.push("/todosEventos"));

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await fetch(`/api/get/eventById/${id}`, { cache: "no-store" });
      if (r.status === 404 || r.status === 400) return setErro("nao");
      if (!r.ok) throw new Error();
      const d: { data: EventoLista } = await r.json();
      if (!d.data) return setErro("nao");
      setEvento(d.data);
    } catch {
      setErro("falha");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const etapas = useMemo(
    () =>
      [...(evento?.statusDetails?.timeLine || [])]
        .map((t) => ({ ...t, ini: new Date(t.startDate), fim: new Date(t.endDate) }))
        .sort((a, b) => a.ini.getTime() - b.ini.getTime()),
    [evento],
  );

  if (carregando)
    return (
      <div className="pagina">
        <TopoPagina titulo="Evento" trilha={[["Painel", "/"], ["Eventos", "/todosEventos"]]} semLinha />
        <AbasEvento id={id} ativa="resumo" />
        <Esqueleto texto="Carregando dados do evento…" numeros={4} linhas={4} />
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

  const s = statusEvento(evento);
  const agora = Date.now();
  const atual = etapas.find((t) => t.ini.getTime() <= agora && t.fim.getTime() >= agora);
  const ultima = etapas[etapas.length - 1];
  const terminou = !!ultima && ultima.fim.getTime() < agora;
  const ativos = (inscritos || []).filter((p) => p.status !== "CANCELLED" && !p.cancelledAt);
  const comCert = ativos.filter((p) => p.certificateId).length;
  const presentesAgora = atual ? ativos.filter((p) => p.attendance?.some((a) => String(a.stageId) === String(atual.id) && a.checkedInAt)).length : 0;
  const vagas = evento.maxParticipants || 0;
  const total = inscritos ? ativos.length : evento.registrationCount;
  const recentes = [...ativos].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).slice(0, 3);
  const minimo = evento.minAttendancePercent ?? 100;
  // "Apenas certificados": não aparece no site nem recebe inscrição; o resumo mostra só os certificados.
  const soCert = evento.statusDetails?.status === "CERTIFICATE_ONLY";

  return (
    <div className="pagina">
      <TopoPagina
        titulo={evento.eventName}
        aoLado={<Situacao tipo={s.tipo}>{s.rotulo}</Situacao>}
        trilha={[["Painel", "/"], ["Eventos", "/todosEventos"], [evento.eventName]]}
        semLinha
        acoes={
          <>
            {soCert ? (
              <BotaoLink href={`/createCertificate/create/${id}`} tipo="primario" icone="certificados">
                Emitir certificados
              </BotaoLink>
            ) : (
              <BotaoLink href={`/todosEventos/${id}/presenca`} tipo="primario" icone="qrcode">
                Lista de presença
              </BotaoLink>
            )}
            <MenuMais
              itens={[
                { rotulo: "Configurações", icone: "configuracoes", href: `/todosEventos/modificar/${id}` },
                { rotulo: "Emitir certificados", icone: "certificados", href: `/createCertificate/create/${id}` },
                { rotulo: "Ver certificados (nova aba)", icone: "externo", href: `/todosCertificados/${id}` },
                ...(evento.isPaid ? [{ rotulo: "Pagamentos do evento", icone: "pagamentos" as const, href: `/event-payments?eventId=${id}` }] : []),
                "-",
                { rotulo: "Arquivar evento", icone: "arquivo", aoClicar: () => acoes.pedirArquivar(evento), desabilitado: !!evento.archivedAt, nota: evento.archivedAt ? "já arquivado" : undefined },
                { rotulo: "Excluir evento", icone: "excluir", perigo: true, aoClicar: () => acoes.pedirExcluir(evento) },
              ]}
            />
          </>
        }
      />
      <AbasEvento id={id} ativa="resumo" />
      <div className="pilha pilha--6">
        {soCert ? (
          <Aviso tipo="info" icone="info">
            <strong>Evento só de certificados.</strong> Não aparece no site e não recebe inscrições. Emita os certificados por planilha ou um a um em <Link href={`/createCertificate/create/${id}`}>Emitir certificados</Link>.
          </Aviso>
        ) : null}
        <Numeros
          itens={soCert ? [
            { rotulo: "Certificados", valor: certsEvento ? numBR(certsEvento.total) : "—", nota: "emitidos neste evento" },
            { rotulo: "Liberados", valor: certsEvento ? numBR(certsEvento.liberados) : "—", nota: "visíveis para os alunos" },
            { rotulo: "Etapas", valor: numBR(etapas.length), nota: ultima ? `até ${dm(ultima.fim)}` : "sem etapas" },
          ] : [
            { rotulo: "Inscritos", valor: <>{total == null ? "—" : numBR(total)} <small>/ {numBR(vagas)}</small></>, nota: total == null ? "vagas livres indisponíveis" : `${numBR(Math.max(0, vagas - total))} vagas livres` },
            { rotulo: "Presentes agora", valor: atual && inscritos ? numBR(presentesAgora) : "—", nota: atual ? `${atual.description || "etapa"}, ${hm(atual.ini)} às ${hm(atual.fim)}` : "nenhuma etapa acontecendo" },
            { rotulo: "Etapas", valor: numBR(etapas.length), nota: `presença mínima ${minimo}%` },
            { rotulo: "Certificados", valor: certsEvento ? numBR(certsEvento.total) : inscritos ? numBR(comCert) : "—", nota: certsEvento && certsEvento.total ? `${numBR(certsEvento.liberados)} liberado(s)` : terminou ? "evento encerrado" : ultima ? `liberar após ${dm(ultima.fim)} às ${hm(ultima.fim)}` : "sem etapas" },
          ]}
        />
        <div className="colunas">
          <div className="pilha pilha--6">
            {soCert ? null : ultima && !terminou ? (
              <Aviso tipo="info" icone="info">
                <strong>Próximo passo:</strong> os certificados poderão ser liberados quando a última etapa terminar, em {dm(ultima.fim)} às {hm(ultima.fim)}. Quem tiver {minimo}% de presença recebe na hora.
              </Aviso>
            ) : terminou && ativos.length > comCert ? (
              <Aviso tipo="atencao" icone="alerta">
                <strong>O evento terminou.</strong> {numBR(ativos.length - comCert)} inscrito(s) ainda sem certificado. Libere pela{" "}
                <Link href={`/todosEventos/${id}/presenca`}>Lista de presença</Link>.
              </Aviso>
            ) : null}
            <Cartao titulo="Cronograma" acoes={<Link className="pequeno apoio" href={`/todosEventos/modificar/${id}`}>Editar</Link>}>
              {etapas.length ? (
                <ol className="tempo">
                  {etapas.map((t, k) => (
                    <li key={String(t.id ?? k)} className={t === atual || t.fim.getTime() < agora ? "atual" : undefined}>
                      <div className="linha linha--entre">
                        <span className="medio">{t.description || `Etapa ${k + 1}`}</span>
                        <span className="pequeno fraco">{soCert ? "" : t === atual ? "acontecendo agora" : t.fim.getTime() < agora ? "feita" : ""}</span>
                      </div>
                      <time>
                        {dm(t.ini)} · {hm(t.ini)} às {hm(t.fim)}
                      </time>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="pequeno fraco" style={{ margin: 0 }}>
                  Nenhuma etapa cadastrada. Adicione em Configurações.
                </p>
              )}
            </Cartao>
            {soCert ? null : (
            <Cartao titulo="Últimas inscrições" acoes={<Link className="pequeno apoio" href={`/todosEventos/modificar/${id}?aba=inscritos`}>Ver todos</Link>}>
              {erroInscritos ? (
                <ErroCarregar titulo="Não foi possível carregar as inscrições" texto="Tente novamente para atualizar a lista e os indicadores." codigo="DADG-INS-101" aoTentar={tentarNovamente} />
              ) : inscritos === null ? (
                <p className="pequeno fraco">Carregando…</p>
              ) : recentes.length ? (
                <Tabela
                  linhas={recentes}
                  chave={(p) => String(p._id)}
                  colunas={[
                    {
                      titulo: "Participante",
                      celCls: "cel-titulo",
                      celula: (p) => (
                        <>
                          <span className="principal">{p.ownerName}</span>
                          {p.ownerEmail ? <span className="sub">{p.ownerEmail}</span> : null}
                        </>
                      ),
                    },
                    { titulo: "Inscrição", rotulo: "Inscrição", celula: (p) => <span className="num">{p.createdAt ? `${dm(new Date(p.createdAt))} ${hm(new Date(p.createdAt))}` : "-"}</span> },
                    { titulo: "Presença", rotulo: "Presença", cls: "direita", celCls: "direita", celula: (p) => <span className="num">{p.attendance?.filter((a) => a.checkedInAt && a.checkedOutAt).length ?? 0} de {etapas.length}</span> },
                  ]}
                />
              ) : (
                <p className="pequeno fraco" style={{ margin: 0 }}>
                  Nenhuma inscrição ainda.
                </p>
              )}
            </Cartao>
            )}
          </div>
          <div className="pilha pilha--6">
            <Cartao titulo="Detalhes">
              <dl className="detalhes" style={{ gridTemplateColumns: "120px 1fr" }}>
                <dt>ID</dt>
                <dd>
                  <span className="linha">
                    <span className="mono">{id}</span>
                    <Botao
                      so
                      pequeno
                      tipo="fantasma"
                      icone="copiar"
                      onClick={() => {
                        void navigator.clipboard?.writeText(id);
                        toast.ok("ID copiado");
                      }}
                    >
                      Copiar ID
                    </Botao>
                  </span>
                </dd>
                <dt>Descrição</dt>
                <dd>{evento.eventDescription || "-"}</dd>
                <dt>Tipo</dt>
                <dd>{evento.eventType || "-"}</dd>
                <dt>Pagamento</dt>
                <dd>{valorEvento(evento)}</dd>
                <dt>Carga horária</dt>
                <dd>{evento.certificateHours ? `${evento.certificateHours}` : "Não preenchida"}</dd>
                <dt>Presença mínima</dt>
                <dd>{minimo}% das etapas</dd>
                <dt>Modelo</dt>
                <dd className="mono" style={{ overflowWrap: "anywhere" }}>
                  {evento.templatePath || "Sem modelo da frente"}
                </dd>
                <dt>Verso</dt>
                <dd className="mono" style={{ overflowWrap: "anywhere" }}>
                  {evento.templateVersePath || "Sem verso"}
                </dd>
                <dt>Modo Declaração</dt>
                <dd>{evento.useStatementFormat ? "Ligado" : "Desligado"}</dd>
              </dl>
            </Cartao>
            <Cartao titulo="Certificado" acoes={<Link className="pequeno apoio" href={`/todosEventos/modificar/${id}?aba=editor`}>Editor visual</Link>}>
              <div className="cert-palco" style={{ padding: 16 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/v1/admin/events/${id}/template`} alt="Fundo do certificado do evento" style={{ width: "100%", display: "block" }} />
              </div>
              <p className="pequeno fraco" style={{ margin: "8px 0 0" }}>
                <Icone nome="info" tam={12} /> Fundo do evento; os textos aparecem no Editor visual.
              </p>
            </Cartao>
          </div>
        </div>
      </div>
      {acoes.dialogos}
    </div>
  );
}
