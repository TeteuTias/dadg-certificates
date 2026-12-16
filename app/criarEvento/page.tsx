"use client";
// Criar evento: seções com rascunho automático, status e cronograma, regras, modelo do certificado
// escolhido na biblioteca (ou arquivo enviado/ID colado, como no v1) e conferência antes de criar.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import StatusScheduleManager, { erroDasEtapas } from "@/components/EventStatusManager";
import { EventStatusConfig, TimelineItem } from "@/lib/models/EventCertificateModel";
import { AreaTexto, Botao, Campo, Chave, Entrada, Icone, Secao, Segmentado, Selecao, TopoPagina } from "@/components/v2/ui";
import { CodigoErro, RascunhoRecuperado, SalvoAuto } from "@/components/v2/estados";
import { EmailAuto, ListaConferencia } from "@/components/v2/Liberar";
import { useRascunho } from "@/components/v2/useRascunho";
import { useToast } from "@/components/v2/toasts";
import { api } from "@/lib/v2/api";
import { conferir, temErro, type Problema } from "@/lib/v2/conferencia";

const TIPOS = ["Curso", "Simpósio", "Congresso", "Oficina", "Aula aberta", "Workshop", "Capacitação"];
const PADRAO_FRENTE = "template04.png";

type Formato = "default" | "CLAM" | "CIEPS";
type Form = {
  eventName: string;
  eventType: string;
  tipoOutro: boolean;
  eventDescription: string;
  formato: Formato;
  status: EventStatusConfig["status"];
  registrationStartDate: string;
  registrationEndDate: string;
  timeLine: TimelineItem[];
  maxParticipants: string;
  certificateHours: string;
  isPaid: boolean;
  price: string;
  templatePath: string;
  templateVersePath: string;
  modoFrente: "biblioteca" | "colar";
  modoVerso: "sem" | "biblioteca" | "colar";
};

const VAZIO: Form = {
  eventName: "",
  eventType: "Curso",
  tipoOutro: false,
  eventDescription: "",
  formato: "default",
  status: "DRAFT",
  registrationStartDate: "",
  registrationEndDate: "",
  timeLine: [],
  maxParticipants: "",
  certificateHours: "",
  isPaid: false,
  price: "",
  templatePath: PADRAO_FRENTE,
  templateVersePath: "",
  modoFrente: "colar",
  modoVerso: "sem",
};

type ModeloBib = { id: string; nome: string; arquivo: string; tipo: "frente" | "verso"; colecao: string; eventos: number; existe?: boolean };

const quando = (d: Date) => `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

export default function Page() {
  const router = useRouter();
  const toast = useToast();
  const rascunho = useRascunho<Form>("criar-evento", { vazio: (d) => !d.eventName && !d.eventDescription && !d.timeLine?.length });
  const [f, setF] = useState<Form>(VAZIO);
  const [modelos, setModelos] = useState<ModeloBib[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<{ mensagem: string; codigo: string } | null>(null);
  const [doServidor, setDoServidor] = useState<Problema[]>([]);
  const [tentou, setTentou] = useState(false);

  const mudar = (p: Partial<Form>) => {
    const n = { ...f, ...p };
    setF(n);
    rascunho.salvar(n);
    if ("templatePath" in p || "templateVersePath" in p || "modoVerso" in p) setDoServidor([]);
  };

  useEffect(() => {
    api<{ modelos: ModeloBib[] }>("/api/v2/modelos")
      .then((r) => setModelos(r.modelos || []))
      .catch(() => setModelos([]));
  }, []);

  const frentes = useMemo(() => (modelos || []).filter((m) => m.tipo === "frente"), [modelos]);
  const versos = useMemo(() => (modelos || []).filter((m) => m.tipo === "verso"), [modelos]);
  const modeloFrente = frentes.find((m) => m.arquivo === f.templatePath);
  const verso = f.modoVerso === "sem" ? "" : f.templateVersePath;

  // Conferência local (carga horária só avisa: no Criar evento ela é opcional).
  const problemas = useMemo(() => {
    const base = conferir({ fundo: { frente: f.templatePath || null, verso: verso || null }, linhas: [{ nome: "Vitor Virginio Barcelos" }] });
    const extra: Problema[] = [];
    if (!f.certificateHours.trim()) extra.push({ nivel: "aviso", campo: "horas", mensagem: "Carga horária vazia. Obrigatória para liberar certificados pela presença.", codigo: "DADG-EMI-005" });
    if (!f.templatePath.trim()) extra.push({ nivel: "erro", campo: "fundo", mensagem: "Escolha o modelo da frente do certificado.", codigo: "DADG-EMI-005" });
    const vistos = new Set<string>();
    return [...base, ...extra, ...doServidor].filter((p) => (vistos.has(p.mensagem) ? false : (vistos.add(p.mensagem), true)));
  }, [f.templatePath, verso, f.certificateHours, doServidor]);

  // Fundo existe no armazenamento? Confere no servidor quando o modelo muda.
  const ultimo = useRef("");
  useEffect(() => {
    const k = `${f.templatePath}|${verso}`;
    if (!f.templatePath.trim() || ultimo.current === k) return;
    const t = window.setTimeout(() => {
      ultimo.current = k;
      api<{ problemas: Problema[] }>("/api/v2/conferencia", { method: "POST", json: { fundo: { frente: f.templatePath, verso: verso || null }, linhas: [] } })
        .then((r) => setDoServidor((r.problemas || []).filter((p) => p.campo === "fundo" || p.campo === "verso")))
        .catch(() => undefined);
    }, 600);
    return () => window.clearTimeout(t);
  }, [f.templatePath, verso]);

  const erroEtapas = erroDasEtapas(f.timeLine);
  const faltando = {
    eventName: !f.eventName.trim(),
    eventType: !f.eventType.trim(),
    eventDescription: !f.eventDescription.trim(),
    maxParticipants: !(Number(f.maxParticipants) > 0),
    price: f.isPaid && !(Number(String(f.price).replace(",", ".")) > 0),
    periodo: f.status === "PUBLISHED_OPEN" && (!f.registrationStartDate || !f.registrationEndDate),
    etapas: f.status !== "DRAFT" && f.timeLine.length === 0,
  };
  const travado = temErro(problemas) || !!erroEtapas;

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (Object.values(faltando).some(Boolean) || travado) {
      toast.erro("Confira os campos marcados", { texto: "Alguns campos obrigatórios estão vazios ou com erro.", codigo: "DADG-EVT-103" });
      return;
    }
    setEnviando(true);
    setFalha(null);
    try {
      const formData = new FormData();
      formData.append("eventName", f.eventName);
      formData.append("eventDescription", f.eventDescription);
      formData.append("templatePath", f.templatePath);
      formData.append("templateVersePath", verso);
      formData.append("eventType", f.eventType);
      formData.append("maxParticipants", String(Number(f.maxParticipants)));
      formData.append("isPaid", String(f.isPaid));
      formData.append("status", f.status);
      formData.append("registrationStartDate", f.registrationStartDate);
      formData.append("registrationEndDate", f.registrationEndDate);
      formData.append("timeLine", JSON.stringify(f.timeLine));
      formData.append("templateForm", f.formato);
      formData.append("certificateHours", f.certificateHours.trim());
      if (f.isPaid && f.price !== "") formData.append("price", String(Number(String(f.price).replace(",", "."))));
      const response = await fetch("/api/put/createNewEvent/", { method: "PUT", body: formData });
      const dataJson: { message?: string; codigo?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = dataJson.message || "O servidor não respondeu.";
        setFalha({ mensagem: msg, codigo: dataJson.codigo || (/existe|duplic/i.test(msg) ? "DADG-EVT-001" : /status|etapa|inscri|cronograma|data/i.test(msg) ? "DADG-EVT-002" : "DADG-EVT-103") });
        return;
      }
      rascunho.concluir();
      const nome = f.eventName;
      const eraRascunho = f.status === "DRAFT";
      setF(VAZIO);
      setTentou(false);
      toast.ok(eraRascunho ? "Evento criado como rascunho" : "Evento criado", eraRascunho ? `${nome} ainda não aparece no site. Publique em Configurações quando estiver pronto.` : dataJson.message, {
        rotulo: "Abrir eventos",
        aoClicar: () => router.push("/todosEventos"),
      });
    } catch {
      setFalha({ mensagem: "A conexão caiu. Nada foi criado; o formulário continua preenchido.", codigo: "DADG-EVT-103" });
    } finally {
      setEnviando(false);
    }
  };

  const tipoNaLista = TIPOS.includes(f.eventType) && !f.tipoOutro;

  return (
    <div className="pagina pagina--estreita">
      <TopoPagina titulo="Criar evento" trilha={[["Painel", "/"], ["Eventos", "/todosEventos"], ["Criar evento"]]} desc="Preencha o básico agora. Tudo pode ser ajustado depois em Configurações do evento." />
      <div className="auto-topo">
        <SalvoAuto estado={rascunho.estado} hora={rascunho.salvoEm?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
        {rascunho.recuperado ? (
          <RascunhoRecuperado
            quando={quando(rascunho.recuperado.em)}
            sobre={`Criar evento${rascunho.recuperado.dados.eventName ? ` · ${rascunho.recuperado.dados.eventName}` : ""}`}
            aoContinuar={() => {
              const d = rascunho.continuar();
              if (d) setF({ ...VAZIO, ...d });
            }}
            aoDescartar={rascunho.descartar}
          />
        ) : null}
      </div>

      <form onSubmit={criar} noValidate>
        <Secao titulo="Informações básicas" texto="O nome e a descrição aparecem para o aluno no site e no certificado.">
          <Campo rotulo="Nome do evento" erro={tentou && faltando.eventName ? "Digite o nome do evento." : undefined}>
            <Entrada value={f.eventName} erro={tentou && faltando.eventName} placeholder="Ex.: Jornada de Anatomia 2027" onChange={(e) => mudar({ eventName: e.target.value })} />
          </Campo>
          <div className="grade-campos">
            <Campo rotulo="Tipo de evento" ajuda="Não está na lista? Escolha Outro e escreva o tipo, como Workshop ou Capacitação." erro={tentou && faltando.eventType ? "Escreva o tipo do evento." : undefined}>
              <Selecao
                value={tipoNaLista ? f.eventType : "__outro"}
                onChange={(e) => (e.target.value === "__outro" ? mudar({ tipoOutro: true, eventType: TIPOS.includes(f.eventType) ? "" : f.eventType }) : mudar({ tipoOutro: false, eventType: e.target.value }))}
              >
                {TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="__outro">Outro (escrever)</option>
              </Selecao>
              {!tipoNaLista ? <Entrada style={{ marginTop: 6 }} aria-label="Tipo de evento (escrever)" placeholder="Workshop, palestra, aula especial..." value={f.eventType} onChange={(e) => mudar({ eventType: e.target.value })} /> : null}
            </Campo>
            <Campo rotulo="Formatação do certificado" ajuda="Muda só o estilo padrão dos textos. Padrão = Modelo padrão do DADG.">
              <Segmentado
                itens={[
                  { valor: "default", rotulo: "Padrão" },
                  { valor: "CLAM", rotulo: "CLAM" },
                  { valor: "CIEPS", rotulo: "CIEPS 2026" },
                ]}
                valor={f.formato}
                aoMudar={(v) => mudar({ formato: v as Formato })}
              />
            </Campo>
          </div>
          <Campo rotulo="Descrição" ajuda="No Modo Declaração este texto vira o corpo da declaração." erro={tentou && faltando.eventDescription ? "Escreva a descrição do evento." : undefined}>
            <AreaTexto rows={3} value={f.eventDescription} placeholder="Explique rapidamente o objetivo do evento e o que o participante vai receber." onChange={(e) => mudar({ eventDescription: e.target.value })} />
          </Campo>
        </Secao>

        <Secao titulo="Status e cronograma" texto="Rascunho fica escondido do público. Os outros status publicam o evento na hora.">
          <StatusScheduleManager
            status={f.status}
            setStatus={(v) => mudar({ status: v })}
            registrationStartDate={f.registrationStartDate}
            setRegistrationStartDate={(v) => mudar({ registrationStartDate: v })}
            registrationEndDate={f.registrationEndDate}
            setRegistrationEndDate={(v) => mudar({ registrationEndDate: v })}
            timeLine={f.timeLine}
            setTimeLine={(v) => mudar({ timeLine: v })}
          />
          {tentou && (faltando.periodo || faltando.etapas) ? (
            <div className="erro-campo" role="alert" style={{ color: "var(--perigo)" }}>
              {faltando.periodo ? "Preencha o período de inscrição para abrir as inscrições. " : ""}
              {faltando.etapas ? "Adicione pelo menos uma etapa para publicar." : ""}
            </div>
          ) : null}
        </Secao>

        <Secao titulo="Regras" texto="Vagas, horas do certificado e cobrança.">
          <div className="grade-campos">
            <Campo rotulo="Vagas" erro={tentou && faltando.maxParticipants ? "Informe quantas vagas (maior que zero)." : undefined}>
              <Entrada className="num" type="number" min={1} placeholder="100" erro={tentou && faltando.maxParticipants} value={f.maxParticipants} onChange={(e) => mudar({ maxParticipants: e.target.value })} />
            </Campo>
            <Campo rotulo="Carga horária do certificado" opcional ajuda={f.certificateHours.trim() ? "Obrigatória para liberar certificados pela presença." : 'Vazia: o certificado sai com "carga horária de  horas".'}>
              <div className="entrada-prefixo">
                <Entrada maxLength={60} placeholder="Vazio" value={f.certificateHours} onChange={(e) => mudar({ certificateHours: e.target.value })} />
                <span>horas</span>
              </div>
            </Campo>
          </div>
          <div className="bloco pilha" style={{ gap: 12 }}>
            <div className="linha linha--entre" style={{ gap: 16 }}>
              <div>
                <div className="medio">Evento pago</div>
                <div className="pequeno fraco">A inscrição passa pelo Mercado Pago.</div>
              </div>
              <Chave ligada={f.isPaid} aoMudar={(v) => mudar({ isPaid: v, price: v ? f.price : "" })}>
                <span className="sr">Evento pago</span>
              </Chave>
            </div>
            {f.isPaid ? (
              <div className="grade-campos">
                <Campo rotulo="Valor da inscrição" ajuda="Depois da primeira inscrição o valor não muda mais." erro={tentou && faltando.price ? "Evento pago precisa de um valor maior que zero." : undefined}>
                  <div className="entrada-prefixo">
                    <span>R$</span>
                    <Entrada className="num" type="number" min={0.01} step="0.01" placeholder="40,00" erro={tentou && faltando.price} value={f.price} onChange={(e) => mudar({ price: e.target.value })} />
                  </div>
                </Campo>
              </div>
            ) : null}
          </div>
        </Secao>

        <Secao titulo="Modelo do certificado" texto="Escolha na biblioteca. A prévia usa os dados deste evento e é conferida antes de criar.">
          {frentes.length ? (
            <div className="escolha-modelo" role="radiogroup" aria-label="Modelo da frente">
              {frentes.slice(0, 7).map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={f.templatePath === m.arquivo} className={f.templatePath === m.arquivo ? "sel-ok" : ""} onClick={() => mudar({ templatePath: m.arquivo, modoFrente: "biblioteca" })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/v2/modelos/${m.id}`} alt="" loading="lazy" />
                  <b>{m.nome}</b>
                  <small>{m.eventos ? `Usado em ${m.eventos} evento(s)` : m.colecao || "Novo"}</small>
                </button>
              ))}
              <a className="escolha-modelo__mais" href="/modelos" target="_blank" rel="noopener noreferrer">
                <Icone nome="modelos" tam={16} />
                Ver todos os fundos e os modelos novos
              </a>
            </div>
          ) : modelos === null ? (
            <p className="pequeno fraco">Carregando a biblioteca de modelos…</p>
          ) : null}
          <Campo rotulo="Frente: ID ou caminho do arquivo" ajuda={modeloFrente ? `Da biblioteca: ${modeloFrente.nome}.` : "Padrão: template04.png (Modelo padrão do DADG). Cole o ID gerado no envio ou o caminho do arquivo."}>
            <Entrada className="mono" value={f.templatePath} placeholder="ID ou caminho do arquivo principal" onChange={(e) => mudar({ templatePath: e.target.value, modoFrente: "colar" })} />
          </Campo>
          <EnviarFundo aoEnviar={(id) => mudar({ templatePath: id, modoFrente: "colar" })} rotulo="Enviar arquivo da frente" />

          <Campo rotulo="Verso" opcional ajuda="Deixe sem verso se o certificado não tiver verso.">
            <Segmentado
              itens={[
                { valor: "sem", rotulo: "Sem verso" },
                { valor: "biblioteca", rotulo: "Da biblioteca" },
                { valor: "colar", rotulo: "ID ou caminho" },
              ]}
              valor={f.modoVerso}
              aoMudar={(v) => mudar({ modoVerso: v as Form["modoVerso"] })}
            />
          </Campo>
          {f.modoVerso === "biblioteca" ? (
            versos.length ? (
              <div className="escolha-modelo" role="radiogroup" aria-label="Modelo do verso">
                {versos.slice(0, 8).map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={f.templateVersePath === m.arquivo} className={f.templateVersePath === m.arquivo ? "sel-ok" : ""} onClick={() => mudar({ templateVersePath: m.arquivo })}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/v2/modelos/${m.id}`} alt="" loading="lazy" />
                    <b>{m.nome}</b>
                    <small>{m.colecao || "Verso"}</small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="pequeno fraco">Nenhum verso na biblioteca. Use ID ou caminho, ou envie o arquivo.</p>
            )
          ) : null}
          {f.modoVerso === "colar" ? (
            <>
              <Campo rotulo="Verso: ID ou caminho do arquivo">
                <Entrada className="mono" value={f.templateVersePath} placeholder="ID ou caminho do arquivo do verso" onChange={(e) => mudar({ templateVersePath: e.target.value })} />
              </Campo>
              <EnviarFundo aoEnviar={(id) => mudar({ templateVersePath: id })} rotulo="Enviar imagem do verso" />
            </>
          ) : null}

          <div className="linha linha--entre quebra" style={{ marginTop: 4, gap: 8 }}>
            <span className="campo__rotulo">Prévia com os dados do evento</span>
          </div>
          {modeloFrente ? (
            <div className="cert-palco" style={{ padding: 16 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v2/modelos/${modeloFrente.id}`} alt={`Fundo ${modeloFrente.nome}`} style={{ width: "100%", maxWidth: 520, display: "block", margin: "0 auto" }} />
            </div>
          ) : null}
          <ListaConferencia problemas={problemas} />
          <EmailAuto extra="Dá para desligar em Configurações do evento." />
        </Secao>

        {falha ? (
          <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 16 }}>
            <Icone nome="alerta" />
            <div className="cresce">
              <strong>Não foi possível criar o evento</strong>
              <div>{falha.mensagem} Nada foi criado; o formulário continua preenchido.</div>
              <CodigoErro codigo={falha.codigo} />
            </div>
          </div>
        ) : null}

        <div className="barra-salvar">
          {travado ? (
            <span className="barra-erro">
              <Icone nome="alerta" tam={16} />
              {erroEtapas ? "Corrija as etapas do evento" : `${problemas.filter((p) => p.nivel === "erro").length} erro(s) no modelo do certificado`}
            </span>
          ) : (
            <span>
              <Icone nome="info" tam={16} />
              {f.status === "DRAFT" ? "O evento será criado como rascunho." : "O evento será publicado ao criar."}
            </span>
          )}
          <Botao
            tipo="fantasma"
            onClick={() => {
              rascunho.concluir();
              router.push("/todosEventos");
            }}
          >
            Cancelar
          </Botao>
          <Botao tipo="primario" type="submit" ocupado={enviando} disabled={travado}>
            {enviando ? "Criando evento…" : "Criar evento"}
          </Botao>
        </div>
      </form>
    </div>
  );
}

/** Envio do arquivo do fundo (mesma rota do v1); devolve o ID para o campo. */
function EnviarFundo({ aoEnviar, rotulo }: { aoEnviar: (id: string) => void; rotulo: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<"inicial" | "enviando" | "ok" | "erro">("inicial");
  const [msg, setMsg] = useState("");
  const enviar = async (file: File) => {
    setSt("enviando");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/put/uploadCertificateTemplate", { method: "POST", body: fd });
      const j: { fileId?: string; message?: string } = await r.json().catch(() => ({}));
      if (!r.ok || !j.fileId) throw new Error(j.message || "Falha no upload do arquivo.");
      aoEnviar(j.fileId);
      setSt("ok");
      setMsg(`Arquivo enviado com sucesso · ID ${j.fileId}`);
    } catch (e) {
      setSt("erro");
      setMsg(e instanceof Error ? e.message : "Falha no upload do arquivo.");
    }
  };
  return (
    <div className="linha quebra" style={{ gap: 8 }}>
      <input
        ref={ref}
        type="file"
        hidden
        accept="image/*,.pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void enviar(file);
        }}
      />
      <Botao pequeno icone="enviar" ocupado={st === "enviando"} onClick={() => ref.current?.click()}>
        {st === "enviando" ? "Enviando arquivo…" : rotulo}
      </Botao>
      {st === "ok" ? (
        <span className="pequeno" style={{ color: "var(--ok)" }}>
          {msg}
        </span>
      ) : null}
      {st === "erro" ? (
        <span className="pequeno" style={{ color: "var(--perigo)" }}>
          {msg} <CodigoErro codigo="DADG-ARQ-102" />
        </span>
      ) : null}
    </div>
  );
}
