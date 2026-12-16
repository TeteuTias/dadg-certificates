"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import jsQR from "jsqr";
import { AbasBotao, Aviso, Botao, Busca, Campo, AreaTexto, Cartao, Confirmar, Dialogo, Entrada, Etiqueta, Icone, MenuMais, Numeros, Paginacao, Segmentado, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import LiberarCertificados from "@/components/v2/Liberar";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";

interface Participant {
  _id: string;
  ownerName: string;
  ownerEmail: string;
  cpfMasked: string;
  checkedIn: boolean;
  checkedInAt?: string;
  checkedOut?: boolean;
  checkedOutAt?: string;
  certificateId?: string;
  createdAt: string;
  attendedStages?: number;
  totalStages?: number;
}

interface Stage {
  id: string;
  description: string;
  startDate: string;
  endDate: string;
}

interface Meta {
  total: number;
  checkedIn: number;
  absent: number;
}

type ScanState = "idle" | "scanning" | "validating" | "success" | "error" | "duplicate";
type Acao = "checkin" | "checkout" | "reset";

interface ScanResult {
  participantId: string;
  ownerName: string;
  ownerEmail: string;
  alreadyCheckedIn: boolean;
  alreadyCheckedOut?: boolean;
}

type ResumoLiberar = { eligible: number; ended: boolean; minAttendancePercent: number; stages: number };

const POR_PAGINA = 50;
const hora = (d?: string) => (d ? new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
const tituloEtapa = (stage: Stage) => {
  const start = new Date(stage.startDate);
  return stage.description || start.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};
const stageLabel = (stage: Stage) => {
  const start = new Date(stage.startDate);
  const end = new Date(stage.endDate);
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  return `${stage.description} — ${start.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${start.toLocaleTimeString("pt-BR", time)} às ${end.toLocaleTimeString("pt-BR", time)}`;
};
const etapaAgora = (s: Stage) => {
  const t = Date.now();
  return new Date(s.startDate).getTime() <= t && t <= new Date(s.endDate).getTime();
};

export default function PresencaPage() {
  const params = useParams();
  const eventId = params.id as string;
  const toast = useToast();

  const [participants, setParticipants] = useState<Participant[]>([]);
  const [meta, setMeta] = useState<Meta>({ total: 0, checkedIn: 0, absent: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [eventName, setEventName] = useState("");
  const [filter, setFilter] = useState<"all" | "checkedIn" | "absent">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [pagina, setPagina] = useState(1);
  // IDs devolvidos pelo servidor quando a busca é um CPF completo; null = busca local.
  const [cpfMatchIds, setCpfMatchIds] = useState<Set<string> | null>(null);

  // Etapas do cronograma. A presença é registrada na etapa selecionada; eventos
  // sem identidade de etapa funcionam em modo legado (uma entrada e uma saída).
  const [stages, setStages] = useState<Stage[]>([]);
  const [stageId, setStageId] = useState<string | null>(null);
  const [legacyMode, setLegacyMode] = useState(false);
  // Papel de quem opera a tela; o operador não vê as ações exclusivas de administrador.
  const [viewerRole, setViewerRole] = useState<"admin" | "operator">("admin");
  const stageRef = useRef<string | null>(null);
  const carregouUmaVez = useRef(false);

  // QR Scanner
  const [scanMode, setScanMode] = useState<"checkin" | "checkout">("checkin");
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState("");
  const [scanErrorTitle, setScanErrorTitle] = useState("QR Code inválido");
  const [scanErrorCode, setScanErrorCode] = useState<string | null>(null);
  const [scanSemInscricao, setScanSemInscricao] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Walk-in
  const [showWalkin, setShowWalkin] = useState(false);
  const [walkinForm, setWalkinForm] = useState({ ownerName: "", ownerEmail: "", ownerCpf: "" });
  const [walkinLoading, setWalkinLoading] = useState(false);
  const [walkinError, setWalkinError] = useState<{ mensagem: string; codigo: string | null } | null>(null);

  // Ações da linha: confirmação, ocupada e erro por participante.
  const [confirmar, setConfirmar] = useState<{ p: Participant; mode: Acao } | null>(null);
  const [cancelar, setCancelar] = useState<Participant | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [errosLinha, setErrosLinha] = useState<Record<string, { mensagem: string; repetir: () => void }>>({});

  // Liberação de certificados (só administrador).
  const [resumo, setResumo] = useState<ResumoLiberar | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [liberarAberto, setLiberarAberto] = useState(false);

  const fetchParticipants = useCallback(async () => {
    try {
      if (!carregouUmaVez.current) setIsLoading(true);
      const query = stageRef.current ? `?stageId=${stageRef.current}` : "";
      const data = await api<{
        data?: Participant[];
        meta?: Meta;
        stages?: Stage[];
        legacyMode?: boolean;
        viewer?: { role?: string };
        stageId?: string;
        event?: { eventName?: string };
        eventName?: string;
      }>(`/api/v1/events/${eventId}/participants${query}`);
      setParticipants(data.data || []);
      setMeta(data.meta || { total: 0, checkedIn: 0, absent: 0 });
      setStages(data.stages || []);
      setLegacyMode(data.legacyMode === true);
      setViewerRole(data.viewer?.role === "operator" ? "operator" : "admin");
      const nome = data.event?.eventName || data.eventName;
      if (nome) setEventName(nome);
      // Na primeira carga o servidor sugere a etapa em andamento ou a mais próxima.
      if (!stageRef.current && data.stageId) {
        stageRef.current = data.stageId;
        setStageId(data.stageId);
      }
      setLoadError(null);
      carregouUmaVez.current = true;
    } catch (err) {
      setLoadError(erroDe(err).codigo || "DADG-PRE-104");
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void fetchParticipants();
  }, [fetchParticipants]);

  // Nome do evento para a trilha (a lista de presença não traz o nome).
  useEffect(() => {
    let ativo = true;
    fetch(`/api/v1/events/${eventId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const nome = d?.data?.eventName || d?.eventName;
        if (ativo && nome) setEventName(nome);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [eventId]);

  // Resumo da liberação (quantos podem receber e se a programação terminou).
  const lerResumo = useCallback(async () => {
    const r = await api<ResumoLiberar>(`/api/v1/events/${eventId}/certificates`);
    setResumo(r);
    return r;
  }, [eventId]);

  useEffect(() => {
    if (viewerRole !== "admin" || !carregouUmaVez.current) return;
    lerResumo().catch(() => undefined);
  }, [viewerRole, lerResumo, isLoading]);

  // A lista traz o CPF mascarado; a busca por CPF completo é resolvida no servidor.
  useEffect(() => {
    const digits = searchQuery.replace(/\D/g, "");
    if (digits.length !== 11 || /[a-zA-Z@]/.test(searchQuery)) {
      setCpfMatchIds(null);
      return;
    }
    let active = true;
    fetch(`/api/v1/events/${eventId}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cpf: digits }),
    })
      .then((res) => (res.ok ? res.json() : { participantIds: [] }))
      .then((data) => {
        if (active) setCpfMatchIds(new Set<string>(data.participantIds || []));
      })
      .catch(() => {
        if (active) setCpfMatchIds(new Set<string>());
      });
    return () => {
      active = false;
    };
  }, [searchQuery, eventId]);

  const stopCamera = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const failScan = useCallback((message: string, title = "QR Code inválido", codigo: string | null = null, semInscricao = false) => {
    setScanState("error");
    setScanErrorTitle(title);
    setScanError(message);
    setScanErrorCode(codigo);
    setScanSemInscricao(semInscricao);
  }, []);

  const handleQRDetected = useCallback(
    async (token: string) => {
      setScanState("validating");
      try {
        // O código vai no corpo: o QR pessoal identifica o aluno e não deve ficar em URLs.
        const scanRes = await fetch(`/api/v1/events/${eventId}/checkin/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, stageId: stageRef.current }),
        });
        const scanData = await scanRes.json();
        if (!scanRes.ok || !scanData.valid) {
          if (scanData.code === "NOT_REGISTERED") {
            failScan(`${scanData.error} Se a pessoa pode participar, use Adicionar sem QR Code.`, "Aluno sem inscrição", "DADG-PRE-001", true);
          } else if (typeof scanData.code === "string" && scanData.code.startsWith("REGISTRATION_")) {
            failScan(`${scanData.ownerName ? `${scanData.ownerName}: ` : ""}${scanData.error}`, "Inscrição não confirmada", "DADG-PRE-002");
          } else {
            failScan(scanData.error || "QR Code inválido para este evento.", "QR Code inválido", typeof scanData.codigo === "string" ? scanData.codigo : null);
          }
          return;
        }

        const participantData = scanData.data as ScanResult;

        if (scanMode === "checkin" && participantData.alreadyCheckedIn) {
          setScanState("duplicate");
          setScanResult(participantData);
          return;
        }
        if (scanMode === "checkout") {
          if (!participantData.alreadyCheckedIn) {
            failScan(`${participantData.ownerName} não tem entrada nesta etapa. Registre a entrada antes da saída.`, "Entrada pendente", "DADG-PRE-003");
            return;
          }
          if (participantData.alreadyCheckedOut) {
            setScanState("duplicate");
            setScanResult(participantData);
            return;
          }
        }

        const checkinRes = await fetch(`/api/v1/events/${eventId}/registration/${participantData.participantId}/checkin`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: scanMode, stageId: stageRef.current }),
        });
        const checkinData = await checkinRes.json();
        if (!checkinRes.ok) {
          failScan(checkinData.error || "Erro ao registrar presença.", "Presença não registrada", checkinData.codigo || "DADG-PRE-102");
          return;
        }

        setScanState("success");
        setScanResult(participantData);
        await fetchParticipants();
      } catch {
        failScan("Sem conexão com o servidor. A leitura não foi registrada.", "Falha de conexão", "DADG-PRE-103");
      }
    },
    [eventId, scanMode, fetchParticipants, failScan],
  );

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      animFrameRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: "attemptBoth" });
    if (code?.data) {
      stopCamera();
      void handleQRDetected(code.data);
      return;
    }
    animFrameRef.current = requestAnimationFrame(scanFrame);
  }, [stopCamera, handleQRDetected]);

  const startCamera = async () => {
    setScanState("scanning");
    setScanResult(null);
    setScanError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play();
      }
      animFrameRef.current = requestAnimationFrame(scanFrame);
    } catch {
      failScan("O navegador não deu permissão para usar a câmera. Libere a câmera nas configurações do navegador e toque em Tentar novamente.", "Câmera indisponível", "DADG-PRE-004");
    }
  };

  const resetScanner = () => {
    stopCamera();
    setScanState("idle");
    setScanResult(null);
    setScanError("");
    setScanErrorCode(null);
    setScanSemInscricao(false);
  };

  const selectStage = (id: string) => {
    stageRef.current = id;
    setStageId(id);
    resetScanner();
    setPagina(1);
    void fetchParticipants();
  };
  const currentStage = stages.find((stage) => stage.id === stageId) || null;

  // Walk-in
  const handleWalkin = async () => {
    setWalkinLoading(true);
    setWalkinError(null);
    try {
      const cpfClean = walkinForm.ownerCpf.replace(/\D/g, "");
      const res = await fetch(`/api/v1/events/${eventId}/walkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...walkinForm, ownerCpf: cpfClean, stageId: stageRef.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg: string = data.error || "Erro ao adicionar participante.";
        setWalkinError({ mensagem: msg, codigo: data.codigo || (res.status === 409 || /inscrit/i.test(msg) ? "DADG-INS-001" : res.status >= 500 ? "DADG-INS-102" : null) });
        return;
      }
      toast.ok("Presença confirmada", `${walkinForm.ownerName} foi adicionado(a) com presença nesta etapa.`);
      setShowWalkin(false);
      setWalkinForm({ ownerName: "", ownerEmail: "", ownerCpf: "" });
      await fetchParticipants();
    } catch {
      setWalkinError({ mensagem: "Erro de conexão: o servidor não respondeu e nada foi salvo. Tente de novo.", codigo: "DADG-INS-102" });
    } finally {
      setWalkinLoading(false);
    }
  };

  const limparErro = (id: string) =>
    setErrosLinha((e) => {
      const n = { ...e };
      delete n[id];
      return n;
    });

  const acaoManual = async (participant: Participant, mode: Acao) => {
    setOcupado(participant._id);
    limparErro(participant._id);
    try {
      const res = await fetch(`/api/v1/events/${eventId}/registration/${participant._id}/checkin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ mode, stageId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fallbackMessage = mode === "reset" ? "Não foi possível remover a presença." : `Não foi possível registrar ${mode === "checkin" ? "o check-in" : "o check-out"}.`;
        throw new Error(data.error || data.message || fallbackMessage);
      }
      toast.ok(mode === "reset" ? "Presença removida" : mode === "checkin" ? "Entrada registrada" : "Saída registrada", participant.ownerName);
      await fetchParticipants();
    } catch (error) {
      setErrosLinha((e) => ({
        ...e,
        [participant._id]: { mensagem: error instanceof Error ? error.message : "Erro de conexão ao registrar presença.", repetir: () => void acaoManual(participant, mode) },
      }));
    } finally {
      setOcupado(null);
    }
  };

  const cancelarInscricao = async () => {
    const participant = cancelar;
    const reason = motivo.trim();
    if (!participant || reason.length < 3 || reason.length > 300) return;
    setCancelar(null);
    setOcupado(participant._id);
    limparErro(participant._id);
    try {
      const res = await fetch(`/api/v1/events/${eventId}/registration/${participant._id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível cancelar a inscrição.");
      toast.ok("Inscrição cancelada", `${participant.ownerName}: a vaga foi liberada.`);
      await fetchParticipants();
    } catch (error) {
      setErrosLinha((e) => ({
        ...e,
        [participant._id]: {
          mensagem: error instanceof Error ? error.message : "Erro de conexão ao cancelar a inscrição.",
          repetir: () => {
            setMotivo(reason);
            setCancelar(participant);
          },
        },
      }));
    } finally {
      setOcupado(null);
    }
  };

  const abrirLiberar = async () => {
    setVerificando(true);
    try {
      await lerResumo();
      setLiberarAberto(true);
    } catch (e) {
      toast.erro("Não foi possível verificar os participantes.", { texto: "O cálculo de quem cumpriu a presença mínima falhou. Nenhum certificado foi liberado.", codigo: erroDe(e).codigo || "DADG-CRT-101", acao: { rotulo: "Tentar de novo", aoClicar: () => void abrirLiberar() } });
    } finally {
      setVerificando(false);
    }
  };

  const filteredParticipants = participants.filter((p) => {
    const matchesFilter = filter === "all" || (filter === "checkedIn" && p.checkedIn) || (filter === "absent" && !p.checkedIn);
    const q = searchQuery.toLowerCase();
    const matchesSearch = cpfMatchIds ? cpfMatchIds.has(p._id) : !q || p.ownerName.toLowerCase().includes(q) || (p.ownerEmail || "").toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });
  const totalPaginas = Math.max(1, Math.ceil(filteredParticipants.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = filteredParticipants.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);

  const admin = viewerRole === "admin";
  const jaTem = participants.filter((p) => p.certificateId).length;
  const nomeEtapa = currentStage ? tituloEtapa(currentStage) : null;
  const modoTexto = scanMode === "checkin" ? "Entrada" : "Saída";

  const menuLinha = (p: Participant) => {
    const itens: Parameters<typeof MenuMais>[0]["itens"] = [];
    if (p.checkedIn) {
      if (!p.checkedOut) itens.push({ rotulo: "Saída manual", icone: "saida", aoClicar: () => setConfirmar({ p, mode: "checkout" }) });
      itens.push({ rotulo: "Remover presença desta etapa", icone: "excluir", aoClicar: () => setConfirmar({ p, mode: "reset" }), desabilitado: !!p.certificateId, nota: p.certificateId ? "já tem certificado" : undefined });
    } else {
      itens.push({ rotulo: "Entrada manual", icone: "entrada", aoClicar: () => setConfirmar({ p, mode: "checkin" }) });
    }
    if (admin && !p.certificateId) {
      itens.push("-");
      itens.push({
        rotulo: "Cancelar inscrição",
        icone: "fechar",
        perigo: true,
        aoClicar: () => {
          setMotivo("");
          setCancelar(p);
        },
      });
    }
    return itens;
  };

  if (loadError && !carregouUmaVez.current)
    return (
      <div className="pagina pagina--larga">
        <TopoPagina titulo="Lista de presença" trilha={[["Painel", "/"], ["Presença", "/presenca"], [eventName || "Evento"]]} />
        <ErroCarregar titulo="Não foi possível carregar a lista de presença" texto="O servidor não respondeu. As presenças já registradas estão salvas." codigo={loadError} aoTentar={fetchParticipants} />
      </div>
    );

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo="Lista de presença"
        trilha={[["Painel", "/"], ["Presença", "/presenca"], [eventName || "Evento"]]}
        desc={admin ? "Confirme as presenças com QR Code ou manualmente e libere os certificados ao final." : "Confirme as presenças com QR Code ou manualmente."}
        acoes={
          <>
            {!admin ? (
              <Link className="botao" href="/presenca">
                <Icone nome="voltar" />
                Voltar para eventos
              </Link>
            ) : null}
            <Botao icone="adicionar" onClick={() => setShowWalkin(true)}>
              Adicionar sem QR Code
            </Botao>
            {admin ? (
              <>
                <MenuMais
                  rotulo="Mais"
                  largura={260}
                  itens={[
                    { rotulo: "Pagamentos", icone: "pagamentos", href: `/event-payments?eventId=${eventId}` },
                    { rotulo: "Revisar vínculos antigos", icone: "vinculos", href: "/certificate-claims" },
                    { rotulo: "Ver certificados do evento", icone: "certificados", aoClicar: () => window.open(`/todosCertificados/${eventId}`, "_blank", "noopener") },
                  ]}
                />
                <Botao
                  tipo="primario"
                  icone="certificados"
                  ocupado={verificando}
                  disabled={resumo ? !resumo.ended : false}
                  title={resumo && !resumo.ended ? "Disponível depois da última etapa" : undefined}
                  onClick={abrirLiberar}
                >
                  Liberar certificados
                </Botao>
              </>
            ) : null}
          </>
        }
      />

      {stages.length > 0 ? (
        <>
          <div className="linha linha--entre quebra" style={{ gap: 12 }}>
            <div className="etapas-rolagem">
              {stages.length > 1 ? (
                <Segmentado itens={stages.map((s) => ({ valor: s.id, rotulo: <span title={stageLabel(s)}>{tituloEtapa(s)}</span> }))} valor={stageId || ""} aoMudar={selectStage} />
              ) : (
                <span className="medio">{stageLabel(stages[0])}</span>
              )}
            </div>
            {currentStage && etapaAgora(currentStage) ? <Etiqueta tipo="ok">Etapa acontecendo agora</Etiqueta> : null}
          </div>
          <p className="pequeno apoio" style={{ margin: "8px 0 0" }}>
            Entradas, saídas e contadores abaixo valem para esta etapa{currentStage ? ` (${stageLabel(currentStage)})` : ""}. A etapa conta como cumprida para quem tem entrada e saída nela.
          </p>
        </>
      ) : null}
      {legacyMode && !isLoading ? (
        <Aviso tipo="atencao">
          <strong>Este evento ainda registra uma única entrada e saída</strong> (modo antigo, sem etapas). Os números abaixo valem para o evento inteiro. Para contar por etapa, abra Editar evento e salve o cronograma.
        </Aviso>
      ) : null}

      <div style={{ marginTop: 16 }}>
        <Numeros
          compacto
          itens={[
            { rotulo: "Inscritos", valor: numBR(meta.total) },
            { rotulo: "Presentes", valor: numBR(meta.checkedIn) },
            { rotulo: "Ausentes", valor: numBR(meta.absent) },
            ...(meta.total > 0 ? [{ rotulo: "Frequência", valor: `${Math.round((meta.checkedIn / meta.total) * 100)}%` }] : []),
          ]}
        />
      </div>
      {!admin ? (
        <p className="pequeno apoio linha" style={{ gap: 6, marginTop: 12 }}>
          <Icone nome="info" tam={16} />
          Como operador, você registra entradas e saídas. Cancelar inscrição e liberar certificados ficam com a administração.
        </p>
      ) : null}

      <div className="colunas colunas--esq presenca-grade" style={{ marginTop: 24, ["--lado" as string]: "340px" }}>
        <div className="pilha fixo-topo">
          <Cartao titulo="Leitor de QR Code">
            <div className="pilha leitor">
              <Segmentado
                itens={[
                  { valor: "checkin", rotulo: "Entrada", icone: "entrada" },
                  { valor: "checkout", rotulo: "Saída", icone: "saida" },
                ]}
                valor={scanMode}
                aoMudar={(v) => {
                  setScanMode(v as "checkin" | "checkout");
                  resetScanner();
                }}
              />
              <p className="pequeno apoio leitor__instrucao">
                Aponte a câmera para o QR Code pessoal do aluno (em Meu perfil no site). Modo atual: <b>{modoTexto}</b>
                {nomeEtapa ? <> · Etapa {nomeEtapa}</> : legacyMode ? " · evento inteiro" : ""}. A leitura vale para o modo e a etapa escolhidos.
              </p>

              {scanState === "idle" || scanState === "scanning" || scanState === "validating" ? (
                <div className="camera">
                  <video ref={videoRef} playsInline muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: scanState === "idle" ? "none" : "block" }} />
                  <canvas ref={canvasRef} style={{ display: "none" }} />
                  <div className="camera__mira" style={{ position: "relative" }} />
                  {scanState === "scanning" ? (
                    <span className="camera__ao-vivo">
                      <i />
                      Câmera ligada
                    </span>
                  ) : null}
                  {scanState === "validating" ? (
                    <span className="camera__validando">
                      <Icone nome="atualizar" tam={20} />
                      Validando QR Code…
                    </span>
                  ) : null}
                  <span className="camera__dica">Aponte para o QR Code do aluno</span>
                </div>
              ) : null}

              {scanState === "idle" ? (
                <Botao tipo="primario" icone="camera" onClick={startCamera}>
                  Abrir câmera
                </Botao>
              ) : null}
              {scanState === "scanning" || scanState === "validating" ? (
                <Botao icone="fechar" onClick={resetScanner} disabled={scanState === "validating"}>
                  Cancelar leitura
                </Botao>
              ) : null}

              {scanState === "success" && scanResult ? (
                <div className="leitor-res leitor-res--ok" role="status">
                  <span className="leitor-res__ic">
                    <Icone nome="sucesso" tam={20} />
                  </span>
                  <strong>{scanMode === "checkin" ? "Entrada confirmada" : "Saída confirmada"}</strong>
                  <p>
                    {scanResult.ownerName}
                    {scanResult.ownerEmail ? ` · ${scanResult.ownerEmail}` : ""}
                    {nomeEtapa ? ` · etapa ${nomeEtapa}` : ""}
                  </p>
                  <div className="leitor-res__acoes">
                    <Botao tipo="primario" icone="qrcode" onClick={() => void startCamera()}>
                      Escanear próximo
                    </Botao>
                  </div>
                </div>
              ) : null}
              {scanState === "duplicate" && scanResult ? (
                <div className="leitor-res leitor-res--atencao" role="status">
                  <span className="leitor-res__ic">
                    <Icone nome="info" tam={20} />
                  </span>
                  <strong>{scanMode === "checkin" ? "Já fez check-in nesta etapa" : "Já fez check-out nesta etapa"}</strong>
                  <p>{scanResult.ownerName}: ação já registrada anteriormente. Nada mudou.</p>
                  <div className="leitor-res__acoes">
                    <Botao tipo="primario" icone="qrcode" onClick={() => void startCamera()}>
                      Escanear outro
                    </Botao>
                  </div>
                </div>
              ) : null}
              {scanState === "error" ? (
                <div className="leitor-res leitor-res--erro" role="alert">
                  <span className="leitor-res__ic">
                    <Icone nome="alerta" tam={20} />
                  </span>
                  <strong>{scanErrorTitle}</strong>
                  <p>{scanError}</p>
                  <CodigoErro codigo={scanErrorCode} />
                  <div className="leitor-res__acoes">
                    {scanSemInscricao ? (
                      <Botao icone="adicionar" onClick={() => setShowWalkin(true)}>
                        Adicionar sem QR Code
                      </Botao>
                    ) : null}
                    <Botao tipo="primario" icone="atualizar" onClick={resetScanner}>
                      Tentar novamente
                    </Botao>
                  </div>
                </div>
              ) : null}
            </div>
          </Cartao>
        </div>

        <div>
          <AbasBotao
            itens={[
              { valor: "all", rotulo: "Todos", n: meta.total },
              { valor: "checkedIn", rotulo: "Presentes", n: meta.checkedIn },
              { valor: "absent", rotulo: "Ausentes", n: meta.absent },
            ]}
            ativa={filter}
            aoMudar={(v) => {
              setFilter(v);
              setPagina(1);
            }}
          />
          <div className="filtros">
            <Busca
              valor={searchQuery}
              aoMudar={(v) => {
                setSearchQuery(v);
                setPagina(1);
              }}
              ph="Nome, e-mail ou CPF completo"
            />
          </div>
          {isLoading ? (
            <Esqueleto texto="Carregando participantes…" linhas={6} />
          ) : filteredParticipants.length === 0 ? (
            <Vazio
              icone="usuarios"
              titulo="Nenhum participante encontrado."
              texto={searchQuery ? `Ninguém com “${searchQuery}” no nome, no e-mail ou no CPF completo. Quem não se inscreveu pode entrar por Adicionar sem QR Code.` : "Quem não se inscreveu pode entrar por Adicionar sem QR Code."}
              acoes={
                <Botao icone="adicionar" onClick={() => setShowWalkin(true)}>
                  Adicionar sem QR Code
                </Botao>
              }
            />
          ) : (
            <Tabela
              linhas={visiveis}
              chave={(p) => p._id}
              linhaCls={(p) => (ocupado === p._id ? "linha-ocupada" : "")}
              colunas={[
                {
                  titulo: "Participante",
                  celCls: "cel-titulo",
                  celula: (p) => (
                    <>
                      <span className="principal">{p.ownerName}</span>
                      <span className="sub">{p.ownerEmail}</span>
                      <span className="sub">
                        CPF {p.cpfMasked}
                        {(p.totalStages || 0) > 1 ? ` · Etapas cumpridas: ${p.attendedStages || 0} de ${p.totalStages}` : ""}
                      </span>
                      {p.certificateId ? (
                        <span style={{ display: "block", marginTop: 6 }}>
                          <Etiqueta tipo="acento" icone="certificados">
                            Certificado emitido
                          </Etiqueta>
                        </span>
                      ) : null}
                      {errosLinha[p._id] ? (
                        <span className="erro-linha" role="alert">
                          <Icone nome="alerta" tam={16} />
                          <span>
                            {errosLinha[p._id].mensagem}{" "}
                            <a
                              href="#"
                              onClick={(e) => {
                                e.preventDefault();
                                errosLinha[p._id].repetir();
                              }}
                            >
                              Tentar de novo
                            </a>{" "}
                            <CodigoErro codigo="DADG-PRE-105" />
                          </span>
                        </span>
                      ) : null}
                    </>
                  ),
                },
                { titulo: "Entrada", rotulo: "Entrada", celula: (p) => (p.checkedIn ? <span className="num">{hora(p.checkedInAt) || "Sim"}</span> : <span className="fraco">-</span>) },
                { titulo: "Saída", rotulo: "Saída", celula: (p) => (p.checkedOut ? <span className="num">{hora(p.checkedOutAt) || "Sim"}</span> : <span className="fraco">-</span>) },
                { titulo: "Situação", celCls: "cel-canto", celula: (p) => (p.checkedIn ? <Etiqueta tipo="ok">Presente</Etiqueta> : <Etiqueta>Ausente</Etiqueta>) },
                {
                  titulo: "",
                  cls: "col-acoes",
                  celula: (p) => (
                    <div className="linha">
                      {ocupado === p._id ? (
                        <Botao pequeno ocupado>
                          Registrando…
                        </Botao>
                      ) : p.checkedIn && !p.checkedOut ? (
                        <Botao pequeno icone="saida" onClick={() => setConfirmar({ p, mode: "checkout" })}>
                          Saída
                        </Botao>
                      ) : !p.checkedIn ? (
                        <Botao pequeno icone="entrada" onClick={() => setConfirmar({ p, mode: "checkin" })}>
                          Entrada
                        </Botao>
                      ) : null}
                      <MenuMais itens={menuLinha(p)} largura={260} />
                    </div>
                  ),
                },
              ]}
              rodape={<Paginacao texto={`${numBR(visiveis.length)} de ${numBR(filteredParticipants.length)} participantes`} pagina={paginaAtual} total={totalPaginas} aoMudar={setPagina} />}
            />
          )}
        </div>
      </div>

      {/* Confirmação de entrada, saída ou remoção manual */}
      <Confirmar
        aberto={!!confirmar}
        aoFechar={() => setConfirmar(null)}
        perigo={confirmar?.mode === "reset"}
        icone={confirmar?.mode === "reset" ? "excluir" : confirmar?.mode === "checkout" ? "saida" : "entrada"}
        titulo={
          confirmar?.mode === "reset"
            ? `Remover a presença de ${confirmar.p.ownerName}${stageId ? " nesta etapa" : ""}?`
            : `Confirmar ${confirmar?.mode === "checkout" ? "saída" : "entrada"} manual de ${confirmar?.p.ownerName}?`
        }
        texto={
          confirmar?.mode === "reset"
            ? `A entrada e a saída${nomeEtapa ? ` da etapa ${nomeEtapa}` : ""} são apagadas e a etapa deixa de contar para o certificado.`
            : confirmar?.mode === "checkout"
              ? `Registra a saída${nomeEtapa ? ` na etapa ${nomeEtapa}` : ""} agora. Com entrada e saída, a etapa conta como cumprida.`
              : `Registra a entrada${nomeEtapa ? ` na etapa ${nomeEtapa}` : ""} agora, sem ler o QR Code. Fica no histórico com o seu nome.`
        }
        botao={confirmar?.mode === "reset" ? "Remover presença" : confirmar?.mode === "checkout" ? "Confirmar saída" : "Confirmar entrada"}
        aoConfirmar={() => {
          const c = confirmar;
          setConfirmar(null);
          if (c) void acaoManual(c.p, c.mode);
        }}
      >
        {confirmar?.mode === "reset" ? <Aviso tipo="info">Presença removida não vai para a lixeira: para desfazer, registre a entrada de novo. Quem já tem certificado não pode ter a presença removida.</Aviso> : null}
      </Confirmar>

      {/* Cancelar inscrição com motivo (só administrador) */}
      <Dialogo
        aberto={!!cancelar}
        aoFechar={() => setCancelar(null)}
        icone="fechar"
        perigo
        titulo={`Cancelar a inscrição de ${cancelar?.ownerName ?? ""}?`}
        texto="A vaga volta a ficar livre e a presença registrada não gera certificado."
        rodape={
          <>
            <Botao onClick={() => setCancelar(null)}>Voltar</Botao>
            <Botao tipo="perigo" disabled={motivo.trim().length < 3 || motivo.trim().length > 300} onClick={cancelarInscricao}>
              Cancelar inscrição
            </Botao>
          </>
        }
      >
        <Campo rotulo="Motivo" ajuda="Obrigatório, de 3 a 300 caracteres. Fica no histórico do evento.">
          <AreaTexto rows={3} value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
        </Campo>
      </Dialogo>

      {/* Adicionar sem QR Code (walk-in) */}
      <Dialogo
        aberto={showWalkin}
        aoFechar={() => !walkinLoading && setShowWalkin(false)}
        icone="adicionar"
        titulo="Adicionar sem QR Code"
        texto={`Para quem não se inscreveu antes. A presença${nomeEtapa ? ` nesta etapa (${nomeEtapa})` : ""} é confirmada na hora.`}
        rodape={
          <>
            <Botao disabled={walkinLoading} onClick={() => setShowWalkin(false)}>
              Cancelar
            </Botao>
            <Botao tipo="primario" icone="visto" ocupado={walkinLoading} disabled={!walkinForm.ownerName.trim() || !walkinForm.ownerEmail.trim() || walkinForm.ownerCpf.replace(/\D/g, "").length !== 11} onClick={handleWalkin}>
              {walkinLoading ? "Salvando…" : "Confirmar presença"}
            </Botao>
          </>
        }
      >
        {walkinError ? (
          <div className="aviso aviso--perigo faixa-erro" role="alert">
            <Icone nome="alerta" />
            <div className="cresce">
              <strong>{walkinError.mensagem}</strong>
              {walkinError.codigo ? (
                <div>
                  <CodigoErro codigo={walkinError.codigo} />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        <Campo rotulo="Nome completo">
          <Entrada placeholder="Ex.: Maria Silva" disabled={walkinLoading} value={walkinForm.ownerName} onChange={(e) => setWalkinForm((f) => ({ ...f, ownerName: e.target.value }))} />
        </Campo>
        <Campo rotulo="E-mail">
          <Entrada type="email" placeholder="email@exemplo.com" disabled={walkinLoading} value={walkinForm.ownerEmail} onChange={(e) => setWalkinForm((f) => ({ ...f, ownerEmail: e.target.value }))} />
        </Campo>
        <Campo rotulo="CPF" ajuda="Liga a presença ao perfil do aluno e evita inscrição em dobro.">
          <Entrada
            className="num"
            inputMode="numeric"
            placeholder="000.000.000-00"
            maxLength={14}
            disabled={walkinLoading}
            erro={walkinError?.codigo === "DADG-INS-001"}
            value={walkinForm.ownerCpf}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 11);
              const fmt = v.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/, (_, a, b, c, d) => (d ? `${a}.${b}.${c}-${d}` : c ? `${a}.${b}.${c}` : b ? `${a}.${b}` : a));
              setWalkinForm((f) => ({ ...f, ownerCpf: fmt }));
            }}
          />
        </Campo>
        <Aviso tipo="info">Só em evento gratuito e com vaga livre. Em evento pago, a pessoa precisa se inscrever pelo site.</Aviso>
      </Dialogo>

      {admin ? (
        <LiberarCertificados
          eventoId={eventId}
          aberto={liberarAberto}
          aoFechar={() => setLiberarAberto(false)}
          resumo={
            resumo
              ? {
                  podem: resumo.eligible,
                  jaTem,
                  naoCumpriram: Math.max(0, meta.total - resumo.eligible - jaTem),
                  texto: `Para quem cumpriu a presença mínima: ${resumo.minAttendancePercent ?? 100}% das etapas, com entrada e saída.`,
                }
              : undefined
          }
          aoTerminar={() => {
            void fetchParticipants();
            void lerResumo().catch(() => undefined);
          }}
        />
      ) : null}
    </div>
  );
}
