"use client";
// Perfil do aluno: correção dos dados cadastrais (GET/PATCH /api/v1/admin/profiles/<id>, igual ao v1),
// privacidade (o administrador não aceita a LGPD pelo aluno) e histórico de alterações da auditoria.
import { useCallback, useEffect, useState } from "react";
import { api, erroDe, ErroApi } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Aviso, Botao, Campo, Cartao, Entrada, Etiqueta, Icone, Secao, Selecao, TopoPagina } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, NaoEncontrado } from "@/components/v2/estados";

type Perfil = { id: string; name: string; cpf: string; period: number; registrationNumber?: string; birthDate?: string; phone?: string; contactEmail?: string; updatedAt: string; privacy: { accepted: boolean; noticeVersion: string; acceptedAt: string | null } };
type Auditoria = { id: string; action: string; changedFields: string[]; actorSubject: string; createdAt: string };
type Form = { name: string; cpf: string; period: string; registrationNumber: string; birthDate: string; phone: string; contactEmail: string };

const ROTULO: Record<string, string> = { name: "nome", cpf: "CPF", period: "período", registrationNumber: "matrícula", birthDate: "nascimento", phone: "telefone", contactEmail: "e-mail de contato", privacy: "privacidade" };
const ACAO: Record<string, string> = { "profile.created": "Criou o perfil", "profile.updated": "Alteração pelo próprio aluno", "profile.admin_updated": "Correção pelo painel", "profile.operator_granted": "Recebeu acesso ao painel", "profile.operator_revoked": "Perdeu o acesso ao painel" };
const paraForm = (p: Perfil): Form => ({ name: p.name, cpf: p.cpf, period: String(p.period || ""), registrationNumber: p.registrationNumber || "", birthDate: p.birthDate || "", phone: p.phone || "", contactEmail: p.contactEmail || "" });
const dataHora = (d: string) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function Usuario({ id }: { id: string }) {
  const toast = useToast();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [audit, setAudit] = useState<Auditoria[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [erro, setErro] = useState<{ codigo: string; status: number } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [falha, setFalha] = useState<{ texto: string; codigo: string | null } | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await api<{ profile: Perfil; audit: Auditoria[] }>(`/api/v1/admin/profiles/${encodeURIComponent(id)}`);
      setPerfil(r.profile);
      setAudit(r.audit || []);
      setForm(paraForm(r.profile));
    } catch (e) {
      const ea = erroDe(e);
      setErro({ codigo: ea.status === 404 || ea.status === 400 ? "DADG-USR-004" : ea.codigo || "DADG-USR-102", status: ea.status });
    }
  }, [id]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const original = perfil ? paraForm(perfil) : null;
  const alterados = form && original ? (Object.keys(form) as (keyof Form)[]).filter((k) => form[k] !== original[k]) : [];

  async function salvar() {
    if (!form) return;
    setSalvando(true);
    setErros({});
    setFalha(null);
    try {
      await api(`/api/v1/admin/profiles/${encodeURIComponent(id)}`, { method: "PATCH", json: { ...form, period: Number(form.period) } });
      toast.ok("Alterações salvas e registradas na auditoria.", "Valem para as próximas exportações da CLAM.");
      await carregar();
    } catch (e) {
      const ea = e instanceof ErroApi ? e : erroDe(e);
      const campos = (ea.dados?.fields as Record<string, string> | undefined) || {};
      if (Object.keys(campos).length) {
        setErros(campos);
        setFalha({ texto: "Confira o campo marcado.", codigo: campos.cpf ? "DADG-USR-001" : "DADG-USR-003" });
      } else if (ea.status >= 400 && ea.status < 500 && ea.status !== 401 && ea.status !== 403) {
        setFalha({ texto: ea.mensagem, codigo: ea.codigo || "DADG-USR-003" });
      } else {
        toast.erro("Não foi possível salvar.", { texto: "A conexão falhou. A correção continua na tela.", codigo: ea.codigo || "DADG-USR-103", acao: { rotulo: "Tentar de novo", aoClicar: salvar } });
      }
    } finally {
      setSalvando(false);
    }
  }

  if (erro?.codigo === "DADG-USR-004")
    return (
      <div className="pagina">
        <NaoEncontrado titulo="Perfil não encontrado" texto="O link pode estar errado ou o perfil foi apagado pelo próprio aluno." voltar={["Voltar a Usuários", "/usuarios"]} codigo="DADG-USR-004" />
      </div>
    );

  const nome = perfil?.name || "Perfil do aluno";
  const campo = (k: keyof Form, rotulo: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) =>
    form ? (
      <div className={alterados.includes(k) ? "alterado" : undefined}>
        <Campo rotulo={rotulo} erro={erros[k] ? <>{erros[k]} <CodigoErro codigo={k === "cpf" ? "DADG-USR-001" : "DADG-USR-003"} /></> : undefined}>
          <Entrada value={form[k]} erro={!!erros[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />
        </Campo>
      </div>
    ) : null;

  return (
    <div className="pagina">
      <TopoPagina
        titulo={nome}
        trilha={[["Painel", "/"], ["Usuários", "/usuarios"], [nome]]}
        aoLado={perfil ? <Etiqueta tipo={perfil.privacy.accepted ? "ok" : "atencao"}>{perfil.privacy.accepted ? "LGPD em dia" : "Novo aceite"}</Etiqueta> : undefined}
      />
      {erro ? (
        <ErroCarregar titulo="Não foi possível carregar o perfil." texto="A conexão com o servidor falhou. Nada foi perdido." codigo={erro.codigo} aoTentar={carregar} />
      ) : !perfil || !form ? (
        <div className="colunas" style={{ ["--lado" as string]: "340px" }} aria-busy="true">
          <div className="pilha">
            {[0, 1, 2, 3, 4].map((k) => (
              <div className="pilha pilha--2" key={k}>
                <span className="esqueleto" style={{ width: "30%" }} />
                <span className="esqueleto" style={{ width: "100%", height: 34 }} />
              </div>
            ))}
            <span className="pequeno fraco">Carregando perfil…</span>
          </div>
          <div className="pilha">
            {[0, 1].map((k) => (
              <div key={k} className="cartao" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="esqueleto" style={{ width: "40%" }} />
                <span className="esqueleto" style={{ width: "90%" }} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="colunas" style={{ ["--lado" as string]: "340px" }}>
          <div>
            {falha ? (
              <Aviso tipo="perigo" icone="alerta">
                <strong>Não foi possível salvar.</strong> {falha.texto} <CodigoErro codigo={falha.codigo} />
              </Aviso>
            ) : (
              <Aviso icone="info">Correções valem para as próximas exportações da CLAM. Certificados e participações antigos continuam como foram emitidos.</Aviso>
            )}
            <div style={{ marginTop: 24 }}>
              <Secao titulo="Dados cadastrais" texto="Mudar o CPF devolve os vínculos automáticos para revisão.">
                {campo("name", "Nome completo", { minLength: 5, maxLength: 120 })}
                <div className="grade-campos">
                  {campo("cpf", "CPF", { inputMode: "numeric", className: "num", maxLength: 14 })}
                  <div className={alterados.includes("period") ? "alterado" : undefined}>
                    <Campo rotulo="Período" erro={erros.period ? <>{erros.period} <CodigoErro codigo="DADG-USR-003" /></> : undefined}>
                      <Selecao value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })}>
                        {Array.from({ length: 12 }, (_, i) => (
                          <option key={i + 1} value={i + 1}>
                            {i + 1}º período
                          </option>
                        ))}
                      </Selecao>
                    </Campo>
                  </div>
                  {campo("registrationNumber", "Matrícula (RA)", { className: "num", maxLength: 30 })}
                  {campo("birthDate", "Nascimento", { type: "date" })}
                  {campo("phone", "Telefone", { type: "tel", className: "num", maxLength: 20 })}
                  {campo("contactEmail", "E-mail de contato", { type: "email", maxLength: 120 })}
                </div>
              </Secao>
            </div>
            <div className="barra-salvar">
              <span>{Object.keys(erros).length ? <span className="barra-erro">{`${alterados.length} ${alterados.length === 1 ? "alteração não salva" : "alterações não salvas"} · ${Object.keys(erros).length} campo com erro`}</span> : alterados.length ? `${alterados.length} ${alterados.length === 1 ? "alteração não salva" : "alterações não salvas"} · fica registrada na auditoria` : "Nenhuma alteração"}</span>
              <Botao tipo="fantasma" disabled={!alterados.length || salvando} onClick={() => (setForm(paraForm(perfil)), setErros({}), setFalha(null))}>
                Descartar
              </Botao>
              <Botao tipo="primario" disabled={!alterados.length} ocupado={salvando} onClick={salvar}>
                {salvando ? "Salvando correção…" : "Salvar correção"}
              </Botao>
            </div>
          </div>
          <div className="pilha">
            <Cartao titulo="Privacidade">
              <div className="pilha pilha--2">
                <div className="linha">
                  <Icone nome="cadeado" tam={16} className="fraco" />
                  <span className="medio">{perfil.privacy.accepted ? `Aceite vigente${perfil.privacy.acceptedAt ? ` desde ${new Date(perfil.privacy.acceptedAt).toLocaleDateString("pt-BR")}` : ""}` : "Novo aceite necessário"}</span>
                </div>
                <dl className="detalhes detalhes--curto">
                  <dt>{perfil.privacy.accepted ? "Versão aceita" : "Versão atual"}</dt>
                  <dd>{perfil.privacy.noticeVersion}</dd>
                  <dt>Atualizado</dt>
                  <dd>{dataHora(perfil.updatedAt)}</dd>
                </dl>
                <p className="pequeno fraco">O administrador não pode aceitar a LGPD pelo aluno.</p>
              </div>
            </Cartao>
            <Cartao titulo="Histórico de alterações">
              {audit.length ? (
                <ul className="lista lista--sem-borda">
                  {audit.map((a) => (
                    <li className="lista__item" key={a.id} style={{ alignItems: "flex-start" }}>
                      <span className="lista__icone">
                        <Icone nome="historico" tam={16} />
                      </span>
                      <div className="cresce" style={{ minWidth: 0 }}>
                        <div className="lista__titulo">{ACAO[a.action] || a.action}</div>
                        <div className="lista__meta">
                          {dataHora(a.createdAt)} · {a.actorSubject}
                        </div>
                        {a.changedFields?.length ? <div className="lista__meta">Campos: {a.changedFields.map((c) => ROTULO[c] || c).join(", ")}</div> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="vazio" style={{ padding: "20px 8px" }}>
                  <span className="vazio__icone">
                    <Icone nome="historico" />
                  </span>
                  <p>Nenhuma alteração registrada.</p>
                </div>
              )}
            </Cartao>
          </div>
        </div>
      )}
    </div>
  );
}
