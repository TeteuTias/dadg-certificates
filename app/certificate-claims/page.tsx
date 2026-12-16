"use client";
// Vínculos de certificados: fila de alunos à esquerda e os pedidos do aluno escolhido à direita.
// Mesmas rotas do v1: GET /api/v1/admin/certificate-claims e PATCH por pedido (status + fundamento de 10 a 1000).

import { useCallback, useEffect, useMemo, useState } from "react";
import { AbasBotao, AreaTexto, Avatar, Botao, Busca, Campo, Dialogo, Entrada, Etiqueta, Icone, Selecao, TopoPagina } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import "./vinculos.css";

const ORIGENS: Record<string, string> = {
  manual: "Pedido do aluno",
  automatic: "Automático: CPF e e-mail",
  "automatic-name-cpf": "Automático: CPF e nome",
  "automatic-email-name": "Automático: sem CPF, com nome e e-mail",
  "automatic-name": "Automático: só nome",
  "automatic-name-unknown-email": "Automático: e-mail desconhecido",
  "automatic-suggestion": "Sugestão: confere o nome",
};
const ORIGEM_LONGA: Record<string, string> = {
  manual: "Pedido do aluno",
  automatic: "Automático: CPF e e-mail",
  "automatic-name-cpf": "Automático: CPF e nome completo (e-mail diferente)",
  "automatic-email-name": "Automático: sem CPF, nome completo e e-mail do aluno",
  "automatic-name": "Automático: sem CPF nem e-mail, nome ligado só ao CPF do aluno",
  "automatic-name-unknown-email": "Automático: sem CPF, e-mail desconhecido, nome ligado só ao CPF do aluno",
  "automatic-suggestion": "Sugestão automática: confere o nome",
};
const ROTULO: Record<string, string> = { APPROVED: "Aprovar", REJECTED: "Rejeitar", REVOKED: "Revogar vínculo", KEEP: "Manter vínculo" };
const FEITO: Record<string, string> = { APPROVED: "aprovado(s)", REJECTED: "rejeitado(s)", REVOKED: "revogado(s)", KEEP: "mantido(s)" };
const REMOCAO = "REMOVAL";
type Aba = "PENDING" | "REMOVAL" | "APPROVED" | "REJECTED" | "REVOKED";

type Pedido = {
  _id: string;
  profileId: string;
  status?: string;
  message?: string;
  evidenceEmail?: string;
  evidenceEmailMatches?: boolean | null;
  source?: string;
  reason?: string;
  createdAt?: string;
  reviewedAt?: string;
  removal?: { message?: string; requestedAt?: string };
  profile?: { name: string; registrationNumber?: string; period?: string };
  certificate?: { ownerName: string; eventName: string; ownerEmail: string; ownerCpf: string };
};

const dia = (v?: string) => (v ? new Date(v).toLocaleDateString("pt-BR") : "");
const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const valido = (t?: string) => (t || "").trim().length >= 10;

export default function Vinculos() {
  const toast = useToast();
  const [aba, setAba] = useState<Aba>("PENDING");
  const [origem, setOrigem] = useState("");
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<Pedido[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [fund, setFund] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [revogar, setRevogar] = useState<{ ids: string[]; nome: string; evento: string; chave: string } | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    setItens(null);
    try {
      const r = await fetch(aba === REMOCAO ? "/api/v1/admin/certificate-claims?removal=pending" : `/api/v1/admin/certificate-claims?status=${aba}${origem ? `&source=${origem}` : ""}`, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Falha ao carregar solicitações");
      setItens(j.data || []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao carregar solicitações");
    }
  }, [aba, origem]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const grupos = useMemo(() => {
    const m = new Map<string, Pedido[]>();
    for (const c of itens || []) m.set(c.profileId, [...(m.get(c.profileId) || []), c]);
    const t = norm(busca.trim());
    return [...m.entries()].filter(([, cs]) => !t || norm(`${cs[0].profile?.name || ""} ${cs[0].profile?.registrationNumber || ""}`).includes(t));
  }, [itens, busca]);

  const atual = grupos.find(([id]) => id === escolhido) || grupos[0];
  const decisoes = aba === REMOCAO ? ["KEEP", "REVOKED"] : aba === "PENDING" ? ["REJECTED", "APPROVED"] : aba === "APPROVED" ? ["REVOKED"] : [];
  const leitura = !decisoes.length;

  // Revisão agrupada por pessoa: a mesma decisão e fundamento valem para cada pedido do grupo.
  const revisar = async (ids: string[], decisao: string, texto: string, chave: string) => {
    setOcupado(true);
    const falhas: string[] = [];
    for (const id of ids) {
      const r = await fetch(`/api/v1/admin/certificate-claims/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: decisao, reason: texto }),
      }).catch(() => null);
      const b = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) falhas.push(b.error || "Falha de conexão.");
    }
    setOcupado(false);
    if (falhas.length)
      toast.erro(`${falhas.length} de ${ids.length} não foram salvos`, {
        texto: `Motivo: ${falhas[0]} ${ids.length - falhas.length ? `${ids.length - falhas.length} já foram salvos; ` : ""}os outros continuam como estavam.`,
        codigo: ids.length > 1 ? "DADG-VIN-101" : null,
        acao: { rotulo: "Tentar de novo", aoClicar: () => void carregar() },
      });
    else {
      toast.ok(`${ids.length} ${ids.length === 1 ? "pedido" : "pedidos"} ${FEITO[decisao]}`);
      setFund((f) => ({ ...f, [chave]: "" }));
    }
    await carregar();
  };

  const decidir = (ids: string[], d: string, chave: string, evento: string) => {
    const texto = (fund[chave] || "").trim();
    if (d === "REVOKED") return setRevogar({ ids, nome: atual?.[1][0].profile?.name || "", evento, chave });
    void revisar(ids, d, texto, chave);
  };

  const fundamento = (chave: string, rotulo: string, ph: string) => {
    const v = fund[chave] || "";
    const curto = v.length > 0 && !valido(v);
    return (
      <Campo rotulo={rotulo} className="cresce" erro={curto ? "Escreva de 10 a 1000 caracteres." : undefined}>
        <Entrada value={v} maxLength={1000} placeholder={ph} erro={curto} onChange={(e) => setFund((f) => ({ ...f, [chave]: e.target.value }))} />
      </Campo>
    );
  };

  const provas = (c: Pedido) => {
    const out: [string, "ok" | "atencao"][] = [];
    const cert = c.certificate;
    if (cert && !cert.ownerCpf) out.push(["Sem CPF no certificado", "atencao"]);
    if (c.evidenceEmailMatches === true) out.push(["E-mail igual", "ok"]);
    if (c.evidenceEmailMatches === false) out.push(["E-mail diferente", "atencao"]);
    if (cert && c.profile?.name && norm(cert.ownerName) === norm(c.profile.name)) out.push(["Nome igual", "ok"]);
    else if (cert && c.profile?.name) out.push(["Nome diferente", "atencao"]);
    return out;
  };

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo="Vínculos de certificados"
        trilha={[["Painel", "/"], ["Vínculos"]]}
        desc="Decida se o certificado é mesmo do aluno. Nome igual não prova nada sozinho: confira CPF, e-mail ou registro de presença. Os pedidos aparecem agrupados por pessoa; cada certificado precisa ter evidência própria antes de aprovar o grupo."
      />
      <AbasBotao
        itens={[
          { valor: "PENDING", rotulo: "Pendentes", n: aba === "PENDING" ? itens?.length : undefined },
          { valor: "REMOVAL", rotulo: "Pedidos de remoção", n: aba === "REMOVAL" ? itens?.length : undefined },
          { valor: "APPROVED", rotulo: "Aprovados", n: aba === "APPROVED" ? itens?.length : undefined },
          { valor: "REJECTED", rotulo: "Rejeitados", n: aba === "REJECTED" ? itens?.length : undefined },
          { valor: "REVOKED", rotulo: "Revogados", n: aba === "REVOKED" ? itens?.length : undefined },
        ]}
        ativa={aba}
        aoMudar={(v) => {
          setAba(v);
          setEscolhido(null);
          setAberto(false);
        }}
      />
      <div className="filtros">
        <Busca valor={busca} aoMudar={setBusca} ph="Nome do aluno ou RA" />
        {aba !== REMOCAO ? (
          <Selecao aria-label="Origem" value={origem} onChange={(e) => setOrigem(e.target.value)} style={{ maxWidth: 320 }}>
            <option value="">Origem: todas</option>
            {Object.entries(ORIGEM_LONGA).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Selecao>
        ) : null}
      </div>
      {leitura ? (
        <p className="pequeno apoio linha" style={{ gap: 6, margin: "0 0 12px" }}>
          <Icone nome="info" tam={16} />
          Só leitura: decisões já tomadas não têm botões aqui. Para mudar, o aluno faz um pedido novo.
        </p>
      ) : null}

      {erro ? (
        <ErroCarregar titulo="Não foi possível carregar os pedidos" texto={`${erro}. Nenhum pedido foi alterado.`} codigo="DADG-VIN-102" aoTentar={carregar} />
      ) : !itens ? (
        <Esqueleto texto="Carregando pedidos…" linhas={6} />
      ) : !grupos.length ? (
        <Vazio
          icone="vinculos"
          titulo={busca ? "Ninguém encontrado" : aba === "PENDING" ? "Nenhum pedido pendente" : aba === REMOCAO ? "Nenhum pedido de remoção" : "Nada neste filtro"}
          texto={busca ? `Nenhum aluno com “${busca}” nesta aba.` : aba === "PENDING" ? "Quando um aluno pedir para ligar um certificado ao perfil, ou o sistema achar um certificado provável, o pedido aparece aqui." : undefined}
        />
      ) : (
        <div className={`dois-paineis${aberto ? " dois-paineis--aberto" : ""}`}>
          <div className="dois-paineis__lista">
            {grupos.map(([id, cs]) => (
              <a
                key={id}
                className="fila-item"
                href="#"
                aria-current={atual?.[0] === id ? "true" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setEscolhido(id);
                  setAberto(true);
                }}
              >
                <div className="linha">
                  <Avatar nome={cs[0].profile?.name || "?"} />
                  <div className="cresce">
                    <div className="fila-item__titulo" style={{ margin: 0 }}>
                      {cs[0].profile?.name || "Perfil sem nome"}
                    </div>
                    <div className="pequeno fraco">RA {cs[0].profile?.registrationNumber || "não informado"}</div>
                  </div>
                  <span className="lateral__contador">{cs.length}</span>
                </div>
              </a>
            ))}
          </div>
          {atual ? (
            <div className="dois-paineis__detalhe">
              <div className="linha linha--entre quebra" style={{ padding: "16px 20px", borderBottom: "1px solid var(--borda)", gap: 12 }}>
                <div className="linha">
                  <button type="button" className="botao botao--fantasma botao--pequeno so-celular" onClick={() => setAberto(false)}>
                    <Icone nome="voltar" />
                    Fila
                  </button>
                  <Avatar nome={atual[1][0].profile?.name || "?"} />
                  <div>
                    <div className="medio">{atual[1][0].profile?.name || "Perfil sem nome"}</div>
                    <div className="pequeno fraco">
                      RA {atual[1][0].profile?.registrationNumber || "não informado"} · {atual[1].length} {atual[1].length === 1 ? "certificado" : "certificados"}
                    </div>
                  </div>
                </div>
              </div>
              <div style={{ padding: 20 }} className="pilha">
                {atual[1].map((c) => (
                  <div key={c._id} className="cartao">
                    <div className="cartao__corpo pilha" style={{ gap: 12 }}>
                      <div className="linha linha--entre quebra">
                        <div>
                          <div className="medio">{c.certificate?.eventName || "Certificado não encontrado"}</div>
                          <div className="pequeno fraco">
                            Titular: {c.certificate?.ownerName || "-"} · {c.certificate?.ownerEmail || "sem e-mail"} · {c.certificate?.ownerCpf || "sem CPF"}
                          </div>
                        </div>
                        {aba === REMOCAO ? (
                          <Etiqueta tipo="atencao">Pedido de remoção</Etiqueta>
                        ) : aba === "APPROVED" ? (
                          <Etiqueta tipo="ok" icone="visto">
                            Aprovado
                          </Etiqueta>
                        ) : aba === "REJECTED" ? (
                          <Etiqueta>Rejeitado</Etiqueta>
                        ) : aba === "REVOKED" ? (
                          <Etiqueta tipo="perigo">Revogado</Etiqueta>
                        ) : (
                          <Etiqueta tipo={c.source === "automatic-suggestion" ? "atencao" : c.source && c.source !== "manual" ? "acento" : ""}>{ORIGENS[c.source || "manual"] || c.source}</Etiqueta>
                        )}
                      </div>
                      <div className="linha quebra">
                        {provas(c).map(([t, s]) => (
                          <Etiqueta key={t} tipo={s} icone={s === "ok" ? "visto" : "alerta"}>
                            {t}
                          </Etiqueta>
                        ))}
                        <span className="pequeno fraco">Origem: {ORIGEM_LONGA[c.source || "manual"] || c.source}</span>
                      </div>
                      {c.evidenceEmail ? (
                        <div className="citacao">
                          <span className="pequeno fraco">E-mail informado pelo aluno</span>
                          <p>
                            {c.evidenceEmail} ·{" "}
                            <span style={{ color: c.evidenceEmailMatches ? "var(--ok)" : "var(--atencao)" }}>{c.evidenceEmailMatches ? "confere com o do certificado" : "diferente do certificado"}</span>
                          </p>
                        </div>
                      ) : null}
                      {c.removal?.requestedAt ? (
                        <div className="citacao">
                          <span className="pequeno fraco">O aluno diz que este certificado não é dele</span>
                          <p>
                            {c.removal.message ? `“${c.removal.message}”` : "Sem mensagem."} · pedido em {dia(c.removal.requestedAt)}
                          </p>
                        </div>
                      ) : null}
                      {c.message ? (
                        <div className="citacao">
                          <span className="pequeno fraco">Mensagem do aluno</span>
                          <p>“{c.message}”</p>
                        </div>
                      ) : null}
                      {c.reason ? (
                        <div className="citacao">
                          <span className="pequeno fraco">{leitura ? "Fundamento" : "Decisão anterior"}</span>
                          <p>
                            {c.reason}
                            {c.reviewedAt ? ` · ${dia(c.reviewedAt)}` : ""}
                          </p>
                        </div>
                      ) : null}
                      {!leitura ? (
                        <div className="linha quebra" style={{ gap: 8, alignItems: "flex-end" }}>
                          {fundamento(c._id, "Fundamento da decisão", "Escreva de 10 a 1000 caracteres")}
                          {decisoes.map((d, k) => (
                            <Botao
                              key={d}
                              tipo={k === decisoes.length - 1 ? (d === "REVOKED" && aba === "APPROVED" ? "perigo-leve" : "primario") : ""}
                              disabled={ocupado || (d !== "REVOKED" && !valido(fund[c._id]))}
                              onClick={() => decidir([c._id], d, c._id, c.certificate?.eventName || "")}
                            >
                              {ROTULO[d]}
                            </Botao>
                          ))}
                        </div>
                      ) : null}
                      {aba === REMOCAO ? <span className="campo__ajuda">Revogar tira o certificado do perfil do aluno. O certificado continua existindo e pode ser ligado à pessoa certa.</span> : null}
                    </div>
                  </div>
                ))}
                {atual[1].length > 1 && !leitura ? (
                  <div className="bloco bloco--suave pilha" style={{ gap: 10 }}>
                    <div className="medio">Decidir os {atual[1].length} de uma vez</div>
                    <div className="linha quebra" style={{ gap: 8, alignItems: "flex-end" }}>
                      {fundamento(`grupo:${atual[0]}`, "Fundamento para todos desta pessoa", `Vale para os ${atual[1].length} pedidos`)}
                      {decisoes.map((d, k) => (
                        <Botao
                          key={d}
                          tipo={d === "REJECTED" || d === "REVOKED" ? "perigo-leve" : k === decisoes.length - 1 ? "primario" : ""}
                          icone={d === "APPROVED" ? "visto" : undefined}
                          disabled={ocupado || (d !== "REVOKED" && !valido(fund[`grupo:${atual[0]}`]))}
                          onClick={() => decidir(atual[1].map((c) => c._id), d, `grupo:${atual[0]}`, `${atual[1].length} certificados`)}
                        >
                          {d === "APPROVED" ? `Aprovar os ${atual[1].length}` : d === "REJECTED" ? "Rejeitar todos desta pessoa" : d === "REVOKED" ? "Revogar todos desta pessoa" : "Manter todos"}
                        </Botao>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}

      <Dialogo
        aberto={!!revogar}
        aoFechar={() => setRevogar(null)}
        icone="vinculos"
        perigo
        titulo={`Revogar o vínculo de ${revogar?.nome ?? ""}?`}
        texto={`O certificado (${revogar?.evento ?? ""}) sai do perfil do aluno. O certificado continua existindo e pode ser ligado a outra pessoa.`}
        rodape={
          <>
            <Botao onClick={() => setRevogar(null)}>Voltar</Botao>
            <Botao
              tipo="perigo"
              ocupado={ocupado}
              disabled={!revogar || !valido(fund[revogar.chave])}
              onClick={() => {
                if (!revogar) return;
                const r = revogar;
                setRevogar(null);
                void revisar(r.ids, "REVOKED", (fund[r.chave] || "").trim(), r.chave);
              }}
            >
              Revogar vínculo
            </Botao>
          </>
        }
      >
        {revogar ? (
          <Campo rotulo="Motivo" ajuda="Obrigatório, de 10 a 1000 caracteres. Fica no histórico do vínculo.">
            <AreaTexto rows={3} maxLength={1000} value={fund[revogar.chave] || ""} onChange={(e) => setFund((f) => ({ ...f, [revogar.chave]: e.target.value }))} />
          </Campo>
        ) : null}
      </Dialogo>
    </div>
  );
}
