"use client";
// Configurações do evento: um Salvar para a página toda (só os campos alterados vão ao servidor, como no v1),
// status e cronograma, regras, modelo da frente/verso e estilos em JSON no "Avançado".

import { useEffect, useMemo, useState } from "react";
import { ObjectId } from "bson";
import StatusScheduleManager, { erroDasEtapas } from "@/components/EventStatusManager";
import type { EventStatusConfig, IEventCertificate, TimelineItem } from "@/lib/models/EventCertificateModel";
import { toDateTimeLocalValue } from "@/lib/events/formDates";
import { AreaTexto, Botao, Campo, Chave, Entrada, Icone, Secao, Segmentado } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";
import { ListaConferencia } from "@/components/v2/Liberar";
import { useToast } from "@/components/v2/toasts";
import { api } from "@/lib/v2/api";
import type { Problema } from "@/lib/v2/conferencia";

type Form = {
  eventName: string;
  eventDescription: string;
  eventType: string;
  documentVersion: string;
  maxParticipants: number | "";
  registrationCount: number | "";
  isPaid: boolean;
  price: number | "";
  templatePath: string;
  templateVersePath: string;
  styleContainer: string;
  styleContainerVerse: string;
  styleFrontTopperText: string;
  styleFrontBottomText: string;
  styleNameText: string;
  useStatementFormat: boolean;
  certificateHours: string;
  minAttendancePercent: number | "";
};
type Chv = keyof Form;
type StatusForm = { status: EventStatusConfig["status"]; registrationStartDate: string; registrationEndDate: string; timeLine: TimelineItem[] };

const ESTILOS: { k: Chv; rotulo: string }[] = [
  { k: "styleContainer", rotulo: "Posição geral (styleContainer)" },
  { k: "styleNameText", rotulo: "Nome (styleNameText)" },
  { k: "styleFrontTopperText", rotulo: "Texto de cima (styleFrontTopperText)" },
  { k: "styleFrontBottomText", rotulo: "Texto de baixo (styleFrontBottomText)" },
  { k: "styleContainerVerse", rotulo: "Verso (styleContainerVerse)" },
];
const ROTULOS: Record<Chv, string> = {
  eventName: "nome",
  eventDescription: "descrição",
  eventType: "tipo",
  documentVersion: "versão do documento",
  maxParticipants: "vagas",
  registrationCount: "quantidade de inscritos",
  isPaid: "pagamento",
  price: "preço",
  templatePath: "modelo da frente",
  templateVersePath: "verso",
  styleContainer: "styleContainer",
  styleContainerVerse: "styleContainerVerse",
  styleFrontTopperText: "styleFrontTopperText",
  styleFrontBottomText: "styleFrontBottomText",
  styleNameText: "styleNameText",
  useStatementFormat: "Modo Declaração",
  certificateHours: "carga horária",
  minAttendancePercent: "presença mínima",
};

export const formDoEvento = (e: IEventCertificate): Form => ({
  eventName: e.eventName || "",
  eventDescription: e.eventDescription || "",
  eventType: e.eventType || "",
  documentVersion: e.documentVersion || "",
  maxParticipants: e.maxParticipants || 0,
  registrationCount: e.registrationCount || 0,
  price: e.isPaid ? (e.price ?? 0) : 0,
  templatePath: e.templatePath || "",
  templateVersePath: e.templateVersePath || "",
  styleContainer: JSON.stringify(e.styleContainer || {}, null, 2),
  styleContainerVerse: JSON.stringify(e.styleContainerVerse || {}, null, 2),
  styleFrontTopperText: JSON.stringify(e.styleFrontTopperText || {}, null, 2),
  styleFrontBottomText: JSON.stringify(e.styleFrontBottomText || {}, null, 2),
  styleNameText: JSON.stringify(e.styleNameText || {}, null, 2),
  useStatementFormat: JSON.stringify(e.useStatementFormat) === "true",
  isPaid: e.isPaid === true,
  certificateHours: e.certificateHours || "",
  minAttendancePercent: e.minAttendancePercent ?? 100,
});

const statusDoEvento = (s?: EventStatusConfig): StatusForm =>
  s
    ? {
        status: s.status,
        registrationStartDate: toDateTimeLocalValue(s.registrationStartDate),
        registrationEndDate: toDateTimeLocalValue(s.registrationEndDate),
        timeLine: (s.timeLine ?? []).map((i) => ({ id: i.id ?? new ObjectId(), startDate: new Date(i.startDate), endDate: new Date(i.endDate), description: i.description || "" })),
      }
    : { status: "DRAFT", registrationStartDate: "", registrationEndDate: "", timeLine: [] };

const serializarStatus = (s: StatusForm) => ({
  status: s.status,
  registrationStartDate: s.registrationStartDate,
  registrationEndDate: s.registrationEndDate,
  // O id identifica a etapa na presença: sem ele o servidor trataria como etapa nova.
  timeLine: s.timeLine.map((i) => ({ id: i.id ? String(i.id) : undefined, startDate: i.startDate, endDate: i.endDate, description: i.description })),
});

/** Erro de JSON com a linha (para "o painel aponta a linha com erro"). */
function erroJson(texto: string): string | null {
  try {
    const v = JSON.parse(texto);
    return v && typeof v === "object" && !Array.isArray(v) ? null : "Precisa ser um objeto JSON: { ... }.";
  } catch (e) {
    const m = /position (\d+)/.exec(e instanceof Error ? e.message : "");
    if (m) {
      const linha = texto.slice(0, Number(m[1])).split("\n").length;
      return `JSON inválido na linha ${linha}. Confira vírgulas, aspas e chaves.`;
    }
    return "JSON inválido. Confira vírgulas, aspas e chaves.";
  }
}

type ModeloBib = { id: string; nome: string; arquivo: string; tipo: "frente" | "verso" };

export default function Configuracoes({ evento, aoSalvar }: { evento: IEventCertificate; aoSalvar: (e: IEventCertificate) => void }) {
  const toast = useToast();
  const [orig, setOrig] = useState<Form>(() => formDoEvento(evento));
  const [f, setF] = useState<Form>(() => formDoEvento(evento));
  const [origStatus, setOrigStatus] = useState<StatusForm>(() => statusDoEvento(evento.statusDetails));
  const [st, setSt] = useState<StatusForm>(() => statusDoEvento(evento.statusDetails));
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<{ titulo: string; mensagem: string; codigo: string } | null>(null);
  const [jsonAberto, setJsonAberto] = useState(false);
  const [modelos, setModelos] = useState<ModeloBib[]>([]);
  const [fundo, setFundo] = useState<Problema[]>([]);

  useEffect(() => {
    api<{ modelos: ModeloBib[] }>("/api/v2/modelos")
      .then((r) => setModelos(r.modelos || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!f.templatePath.trim()) return;
    const t = window.setTimeout(() => {
      api<{ problemas: Problema[] }>("/api/v2/conferencia", { method: "POST", json: { fundo: { frente: f.templatePath, verso: f.templateVersePath || null }, linhas: [] } })
        .then((r) => setFundo((r.problemas || []).filter((p) => p.campo === "fundo" || p.campo === "verso")))
        .catch(() => setFundo([]));
    }, 600);
    return () => window.clearTimeout(t);
  }, [f.templatePath, f.templateVersePath]);

  const alterados = useMemo(() => (Object.keys(f) as Chv[]).filter((k) => f[k] !== orig[k]), [f, orig]);
  const statusAlterado = JSON.stringify(serializarStatus(st)) !== JSON.stringify(serializarStatus(origStatus));
  const total = alterados.length + (statusAlterado ? 1 : 0);
  const errosJson = useMemo(() => Object.fromEntries(ESTILOS.map(({ k }) => [k, erroJson(f[k] as string)])) as Record<string, string | null>, [f]);
  const erroEtapas = erroDasEtapas(st.timeLine);
  const algumJsonErrado = ESTILOS.some(({ k }) => alterados.includes(k) && errosJson[k]);
  const travado = !!erroEtapas || algumJsonErrado;
  const alt = (k: Chv) => (alterados.includes(k) ? "alterado" : "");

  const mudar = <K extends Chv>(k: K, v: Form[K]) =>
    setF((p) => {
      const n = { ...p, [k]: v };
      if (k === "isPaid" && v === false) n.price = 0;
      return n;
    });

  const descartar = () => {
    setF(orig);
    setSt(origStatus);
    setFalha(null);
  };

  const salvar = async () => {
    if (travado || !total) return;
    setSalvando(true);
    setFalha(null);
    let atual: IEventCertificate = evento;
    try {
      if (alterados.length) {
        // Só os campos alterados (reenviar tudo sobrescrevia valores, inclusive a cobrança).
        const changes: Record<string, unknown> = {};
        for (const k of alterados) {
          if (k === "isPaid" || k === "price") {
            changes.isPaid = f.isPaid;
            changes.price = f.isPaid ? f.price : 0;
          } else changes[k] = ESTILOS.some((e) => e.k === k) ? JSON.parse(f[k] as string) : f[k];
        }
        const r = await fetch("/api/put/updateEvent/", { method: "PUT", body: JSON.stringify({ _id: evento._id, ...changes }) });
        const j: { success?: boolean; message?: string; codigo?: string } = await r.json().catch(() => ({}));
        if (!r.ok && !j.success) {
          setFalha({ titulo: "Não foi possível salvar", mensagem: `${j.message || "O servidor não gravou os campos."} Suas alterações continuam na tela.`, codigo: j.codigo || "DADG-EVT-103" });
          return;
        }
        atual = { ...atual, ...changes } as IEventCertificate;
        setOrig((o) => ({ ...o, ...Object.fromEntries(alterados.map((k) => [k, f[k]])), ...(alterados.includes("isPaid") ? { price: f.price } : {}) }));
      }
      if (statusAlterado) {
        const r = await fetch("/api/put/updateEvent/", { method: "PUT", body: JSON.stringify({ _id: evento._id, statusDetails: serializarStatus(st) }) });
        const j: { success?: boolean; message?: string; codigo?: string; data?: IEventCertificate } = await r.json().catch(() => ({}));
        if (!r.ok || !j.success) {
          setFalha({ titulo: "Não foi possível salvar o status e o cronograma", mensagem: `${j.message || "O servidor recusou o status e o cronograma."} Suas alterações continuam na tela.`, codigo: j.codigo || "DADG-EVT-002" });
          if (alterados.length) aoSalvar(atual);
          return;
        }
        if (j.data) {
          atual = { ...atual, statusDetails: j.data.statusDetails };
          const n = statusDoEvento(j.data.statusDetails);
          setSt(n);
          setOrigStatus(n);
        }
      }
      aoSalvar(atual);
      toast.ok("Configurações salvas", "Status, cronograma e os campos alterados foram salvos. O site já mostra a versão nova.");
    } catch {
      toast.erro("Erro ao salvar", {
        texto: "O servidor não respondeu. Suas alterações continuam na tela.",
        codigo: "DADG-EVT-103",
        acao: { rotulo: "Tentar de novo", aoClicar: () => void salvar() },
      });
    } finally {
      setSalvando(false);
    }
  };

  const frentes = modelos.filter((m) => m.tipo === "frente");
  const versos = modelos.filter((m) => m.tipo === "verso");

  return (
    <div style={{ maxWidth: 960 }}>
      <Secao titulo="Informações básicas" texto="Nome, tipo e descrição do evento.">
        <div className={alt("eventName")}>
          <Campo rotulo="Nome do evento">
            <Entrada value={f.eventName} onChange={(e) => mudar("eventName", e.target.value)} />
          </Campo>
        </div>
        <div className={alt("eventType")}>
          <Campo rotulo="Tipo de evento" ajuda="Curso, Simpósio, Congresso, Oficina, Workshop, Capacitação…">
            <Entrada value={f.eventType} onChange={(e) => mudar("eventType", e.target.value)} />
          </Campo>
        </div>
        <div className={alt("eventDescription")}>
          <Campo rotulo="Descrição">
            <AreaTexto rows={3} value={f.eventDescription} onChange={(e) => mudar("eventDescription", e.target.value)} />
          </Campo>
        </div>
        <div className={`linha linha--entre bloco ${alt("useStatementFormat")}`} style={{ gap: 16 }}>
          <div>
            <div className="medio">Modo Declaração</div>
            <div className="pequeno fraco">
              Troca o certificado por uma declaração formal de comparecimento, usando a descrição acima. O aluno não vê o layout gráfico. Vale para todos os certificados do evento, inclusive os já emitidos.
            </div>
          </div>
          <Chave ligada={f.useStatementFormat} aoMudar={(v) => mudar("useStatementFormat", v)}>
            <span className="sr">Modo Declaração</span>
          </Chave>
        </div>
      </Secao>

      <Secao titulo="Status e cronograma" texto="Mudar para um status publicado mostra o evento no site na hora. As etapas não podem se sobrepor.">
        <div className={statusAlterado ? "alterado" : ""}>
          <StatusScheduleManager
            status={st.status}
            setStatus={(status) => setSt((p) => ({ ...p, status }))}
            registrationStartDate={st.registrationStartDate}
            setRegistrationStartDate={(registrationStartDate) => setSt((p) => ({ ...p, registrationStartDate }))}
            registrationEndDate={st.registrationEndDate}
            setRegistrationEndDate={(registrationEndDate) => setSt((p) => ({ ...p, registrationEndDate }))}
            timeLine={st.timeLine}
            setTimeLine={(timeLine) => setSt((p) => ({ ...p, timeLine }))}
          />
        </div>
      </Secao>

      <Secao titulo="Regras e disponibilidade" texto="Vagas, horas, presença mínima e cobrança.">
        <div className="grade-campos">
          <div className={alt("maxParticipants")}>
            <Campo rotulo="Vagas" ajuda={`Não pode ser menor que os ${f.registrationCount || 0} inscritos.`}>
              <Entrada className="num" type="number" value={f.maxParticipants} onChange={(e) => mudar("maxParticipants", e.target.value === "" ? "" : Number(e.target.value))} />
            </Campo>
          </div>
          <div className={alt("registrationCount")}>
            <Campo rotulo="Quantidade de inscritos" ajuda="Contada sozinha pela lista de Inscritos. Corrija à mão só se a contagem ficar errada; a mudança fica no histórico.">
              <Entrada className="num" type="number" value={f.registrationCount} onChange={(e) => mudar("registrationCount", e.target.value === "" ? "" : Number(e.target.value))} />
            </Campo>
          </div>
          <div className={alt("certificateHours")}>
            <Campo rotulo="Carga horária do certificado" ajuda="Texto livre, ex.: 4 horas. Obrigatória para liberar certificados pela presença; entra na frase “com carga horária de …”.">
              <div className="entrada-prefixo">
                <Entrada value={f.certificateHours} onChange={(e) => mudar("certificateHours", e.target.value)} />
                <span>horas</span>
              </div>
            </Campo>
          </div>
          <div className={alt("minAttendancePercent")}>
            <Campo rotulo="Presença mínima para o certificado" ajuda="Etapas do cronograma com entrada e saída registradas. 100 exige todas as etapas.">
              <div className="entrada-prefixo">
                <Entrada className="num" type="number" min={1} max={100} value={f.minAttendancePercent} onChange={(e) => mudar("minAttendancePercent", e.target.value === "" ? "" : Number(e.target.value))} />
                <span>% das etapas</span>
              </div>
            </Campo>
          </div>
          <div className={alt("documentVersion")}>
            <Campo rotulo="Versão do documento">
              <Entrada value={f.documentVersion} onChange={(e) => mudar("documentVersion", e.target.value)} />
            </Campo>
          </div>
          <div className={alt("isPaid")}>
            <Campo rotulo="Pagamento">
              <Segmentado
                itens={[
                  { valor: "gratuito", rotulo: "Gratuito" },
                  { valor: "pago", rotulo: "Pago" },
                ]}
                valor={f.isPaid ? "pago" : "gratuito"}
                aoMudar={(v) => mudar("isPaid", v === "pago")}
              />
            </Campo>
          </div>
          {f.isPaid ? (
            <div className={alt("price")}>
              <Campo rotulo="Preço">
                <div className="entrada-prefixo">
                  <span>R$</span>
                  <Entrada className="num" type="number" step="0.01" min={0.01} value={f.price} onChange={(e) => mudar("price", e.target.value === "" ? "" : Number(e.target.value))} />
                </div>
              </Campo>
            </div>
          ) : null}
        </div>
      </Secao>

      <Secao titulo="Certificado" texto="Modelo da frente e verso. A posição e o tamanho dos textos ficam no Editor visual.">
        {frentes.length ? (
          <div className="escolha-modelo" role="radiogroup" aria-label="Modelo da frente">
            {frentes.slice(0, 7).map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={f.templatePath === m.arquivo} className={f.templatePath === m.arquivo ? "sel-ok" : ""} onClick={() => mudar("templatePath", m.arquivo)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/v2/modelos/${m.id}`} alt="" loading="lazy" />
                <b>{m.nome}</b>
              </button>
            ))}
            <a className="escolha-modelo__mais" href="/modelos" target="_blank" rel="noopener noreferrer">
              <Icone nome="modelos" tam={16} />
              Ver todos os fundos e os modelos novos
            </a>
          </div>
        ) : null}
        <div className={alt("templatePath")}>
          <Campo rotulo="Modelo da frente: ID ou caminho do arquivo">
            <Entrada className="mono" value={f.templatePath} onChange={(e) => mudar("templatePath", e.target.value)} />
          </Campo>
        </div>
        <div className={alt("templateVersePath")}>
          <Campo rotulo="Verso: ID ou caminho do arquivo" opcional ajuda="Pode ficar vazio quando o certificado não tiver verso. Sem verso tira o verso de todos os certificados do evento.">
            <Entrada className="mono" value={f.templateVersePath} placeholder="Sem verso" onChange={(e) => mudar("templateVersePath", e.target.value)} />
          </Campo>
        </div>
        {versos.length ? (
          <div className="linha quebra" style={{ gap: 6 }}>
            <span className="pequeno fraco">Versos da biblioteca:</span>
            {versos.slice(0, 6).map((m) => (
              <Botao key={m.id} pequeno tipo={f.templateVersePath === m.arquivo ? "primario" : "fantasma"} onClick={() => mudar("templateVersePath", m.arquivo)}>
                {m.nome}
              </Botao>
            ))}
            {f.templateVersePath ? (
              <Botao pequeno tipo="perigo-leve" icone="fechar" onClick={() => mudar("templateVersePath", "")}>
                Tirar o verso
              </Botao>
            ) : null}
          </div>
        ) : null}
        <div>
          <span className="campo__rotulo">Conferência do modelo</span>
          <ListaConferencia problemas={fundo} />
        </div>
      </Secao>

      <Secao titulo="Avançado" texto="Estilos em JSON. Mexa só se souber o que está fazendo.">
        {!jsonAberto ? (
          <button type="button" className="linha linha--entre bloco" style={{ width: "100%" }} onClick={() => setJsonAberto(true)}>
            <span className="linha">
              <Icone nome="cadeado" tam={16} className="fraco" />
              <span className="medio">Mostrar estilos em JSON</span>
            </span>
            <Icone nome="seta-baixo" tam={16} className="fraco" />
          </button>
        ) : (
          <div className="pilha" style={{ gap: 10 }}>
            <div className="linha linha--entre">
              <span className="linha">
                <Icone nome="cadeado" tam={16} className="fraco" />
                <span className="medio">Estilos em JSON</span>
              </span>
              <Botao pequeno tipo="fantasma" onClick={() => setJsonAberto(false)}>
                Esconder
              </Botao>
            </div>
            {ESTILOS.map(({ k, rotulo }) => (
              <div key={k} className={alt(k)}>
                <Campo rotulo={rotulo} erro={errosJson[k] || undefined}>
                  <AreaTexto className="area-texto--codigo mono" rows={6} spellCheck={false} value={f[k] as string} onChange={(e) => mudar(k, e.target.value)} />
                </Campo>
              </div>
            ))}
            <span className="campo__ajuda">Os mesmos valores do Editor visual. JSON inválido não é salvo: o painel aponta a linha com erro.</span>
          </div>
        )}
      </Secao>

      {falha ? (
        <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 16 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>{falha.titulo}</strong>
            <div>{falha.mensagem}</div>
            <CodigoErro codigo={falha.codigo} />
          </div>
        </div>
      ) : null}

      {total ? (
        <div className="barra-salvar">
          {travado ? (
            <span className="barra-erro">
              <Icone nome="alerta" tam={16} />
              {total} alteração(ões) · {erroEtapas ? "corrija as etapas do cronograma para salvar" : "corrija o JSON para salvar"}
            </span>
          ) : (
            <span>
              {total} alteração(ões) não salva(s): {[...alterados.map((k) => ROTULOS[k]), ...(statusAlterado ? ["status e cronograma"] : [])].slice(0, 4).join(", ")}
            </span>
          )}
          <Botao tipo="fantasma" disabled={salvando} onClick={descartar}>
            Descartar
          </Botao>
          <Botao tipo="primario" ocupado={salvando} disabled={travado} onClick={salvar}>
            {salvando ? "Salvando…" : "Salvar alterações"}
          </Botao>
        </div>
      ) : null}
    </div>
  );
}
