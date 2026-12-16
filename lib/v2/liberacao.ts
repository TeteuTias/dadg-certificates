// Liberar certificados de presença SEM o limite de 100 por clique: uma fila no servidor processa todos os inscritos
// que cumpriram a presença, em lotes, com progresso salvo no banco (painel.filas). Cada certificado é criado na mesma
// transação de antes (reconfere a presença dentro da transação, sem duplicar). Para cada aluno com e-mail coletado,
// entra um e-mail "Seu certificado está pronto" na caixa de saída (painel.emails), enviada com novas tentativas.
import mongoose, { type Types } from "mongoose";
import Event from "@/lib/models/EventCertificateModel";
import Participant from "@/lib/models/EventParticipant";
import Certificate from "@/lib/models/CertificateModel";
import { EventAudit } from "@/lib/events/Audit";
import { decryptCpf } from "@/lib/profile/crypto";
import { attendanceSummary } from "@/lib/events/attendance";
import { emailCertificadoLiberado, emailValido, enviarEmail } from "./email";
import { ErroDadg } from "@/lib/erros";

export const FILAS = "painel.filas";
export const EMAILS = "painel.emails";
const LOTE = 50;
/** Sem sinal de vida há mais que isso = a fila parou (servidor reiniciou); "Continuar" retoma. */
export const PARADA_MS = 60_000;
export const MAX_TENTATIVAS = 3;
/** Espera antes da 2ª e da 3ª tentativa. */
export const ESPERAS_MS = [60_000, 5 * 60_000];

export type Fila = {
  _id: Types.ObjectId;
  tipo: "liberacao";
  eventId: string;
  status: "rodando" | "concluida" | "erro";
  total: number;
  criados: number;
  pulados: number;
  emailAuto: boolean;
  emailsNaFila: number;
  iniciadaPor: string;
  iniciadaEm: Date;
  atualizadaEm: Date;
  concluidaEm?: Date | null;
  erro?: { codigo: string } | null;
};

export type EmailFila = {
  _id: Types.ObjectId;
  tipo: "certificado";
  chave: string;
  certificadoId: string;
  eventId: string;
  para: string;
  nome: string;
  evento: string;
  horas: string | null;
  status: "pendente" | "enviando" | "enviado" | "falhou";
  tentativas: number;
  proximaEm: Date;
  ultimoCodigo: string | null;
  criadoEm: Date;
  enviadoEm?: Date | null;
};

const db = () => mongoose.connection.db!;
const filas = () => db().collection<Fila>(FILAS);
const emails = () => db().collection<EmailFila>(EMAILS);

type EventoLean = Awaited<ReturnType<typeof carregarEvento>>;
async function carregarEvento(id: string) {
  const event = await Event.findById(id).lean();
  if (!event) throw new ErroDadg("DADG-CRT-005", "Evento não encontrado.", 404);
  return event;
}

const filtroCandidatos = (eventId: string) => ({
  eventId,
  checkedIn: true,
  status: { $nin: ["PENDING", "CANCELLED", "REVIEW"] as ("PENDING" | "CANCELLED" | "REVIEW")[] },
  certificateId: null,
});

export async function candidatos(event: NonNullable<EventoLean>) {
  const lista = await Participant.find(filtroCandidatos(String(event._id))).select("_id attendance checkedIn checkedOut").lean();
  return lista.filter((p) => attendanceSummary(event, p).eligible).map((p) => p._id as Types.ObjectId);
}

export function eventoTerminou(event: NonNullable<EventoLean>, agora = Date.now()) {
  const fins = event.statusDetails?.timeLine?.map((item) => new Date(item.endDate).getTime()) || [];
  return fins.length > 0 && fins.every((f) => Number.isFinite(f) && f <= agora);
}

/** Cria o certificado de um inscrito, dentro de uma transação; devolve o certificado criado ou null (não cumpre mais). */
export async function emitirParaInscrito(event: NonNullable<EventoLean>, participanteId: Types.ObjectId, ator: string | undefined) {
  const eventId = String(event._id);
  const session = await mongoose.startSession();
  let criado: { id: Types.ObjectId; nome: string; email: string | null } | null = null;
  try {
    await session.withTransaction(async () => {
      criado = null;
      const participant = await Participant.findOne({ _id: participanteId, ...filtroCandidatos(eventId) }).session(session);
      // Reconfere dentro da transação: a presença pode ter mudado desde a listagem.
      if (!participant || !attendanceSummary(event, participant).eligible) return;
      const certificateId = new mongoose.Types.ObjectId();
      await Certificate.create(
        [
          {
            _id: certificateId,
            participantId: participant._id,
            profileId: participant.profileId,
            eventId,
            eventName: event.eventName,
            ownerName: participant.ownerName,
            ownerEmail: participant.ownerEmail,
            ownerCpf: participant.cpfEncrypted ? decryptCpf(participant.cpfEncrypted) : participant.ownerCpf,
            certificateHours: event.certificateHours,
            isReady: true,
            frontTopperText: "Certificamos que",
            frontBottomText: `participou de ${event.eventName}, com carga horária de ${event.certificateHours}.`,
            verse: { showVerse: false },
          },
        ],
        { session },
      );
      await EventAudit.create([{ eventId, participantId: participant._id, actor: ator, action: "certificate.issued", details: String(certificateId) }], { session });
      participant.certificateId = certificateId;
      await participant.save({ session });
      await Event.updateOne({ _id: eventId }, { $set: { certificateReleased: true } }, { session });
      criado = { id: certificateId, nome: participant.ownerName, email: participant.ownerEmail || null };
    });
  } finally {
    await session.endSession();
  }
  return criado as { id: Types.ObjectId; nome: string; email: string | null } | null;
}

/** Põe o e-mail "Seu certificado está pronto" na caixa de saída (uma vez por certificado). */
export async function enfileirarEmailCertificado(d: { certificadoId: string; eventId: string; para: string | null; nome: string; evento: string; horas: string | null }) {
  if (!emailValido(d.para)) return false;
  const agora = new Date();
  const r = await emails().updateOne(
    { chave: `certificado:${d.certificadoId}` },
    {
      $setOnInsert: {
        tipo: "certificado",
        chave: `certificado:${d.certificadoId}`,
        certificadoId: d.certificadoId,
        eventId: d.eventId,
        para: d.para.trim().toLowerCase(),
        nome: d.nome,
        evento: d.evento,
        horas: d.horas,
        status: "pendente",
        tentativas: 0,
        proximaEm: agora,
        ultimoCodigo: null,
        criadoEm: agora,
      },
    },
    { upsert: true },
  );
  return r.upsertedCount > 0;
}

export function filaParada(f: Pick<Fila, "status" | "atualizadaEm">, agora = Date.now()) {
  return f.status === "rodando" && agora - new Date(f.atualizadaEm).getTime() > PARADA_MS;
}

const rodando = new Map<string, Promise<void>>();

/** Inicia (ou retoma) a liberação do evento. Não espera terminar: a tela acompanha pelo progresso. */
export async function iniciarLiberacao(eventId: string, opcoes: { ator?: string; emailAuto: boolean; esperar?: boolean }) {
  const event = await carregarEvento(eventId);
  if (!eventoTerminou(event)) throw new ErroDadg("DADG-CRT-002", "Aguarde o término da programação para liberar os certificados.", 409);
  if (!event.certificateHours || !event.templatePath)
    throw new ErroDadg("DADG-CRT-003", "Defina a carga horária do certificado e o modelo em Editar evento antes de liberar.", 409);

  const atual = await filas().findOne({ eventId, tipo: "liberacao", status: "rodando" }, { sort: { iniciadaEm: -1 } });
  if (atual && !filaParada(atual) && rodando.has(eventId)) throw new ErroDadg("DADG-CRT-004", "A liberação deste evento já está em andamento.", 409, { filaId: String(atual._id) });

  const lista = await candidatos(event);
  const agora = new Date();
  let filaId: Types.ObjectId;
  if (atual) {
    // retoma a fila parada: soma o que falta ao total já processado
    filaId = atual._id;
    await filas().updateOne({ _id: filaId }, { $set: { total: atual.criados + atual.pulados + lista.length, atualizadaEm: agora, emailAuto: opcoes.emailAuto, erro: null } });
  } else {
    filaId = new mongoose.Types.ObjectId();
    await filas().insertOne({
      _id: filaId,
      tipo: "liberacao",
      eventId,
      status: "rodando",
      total: lista.length,
      criados: 0,
      pulados: 0,
      emailAuto: opcoes.emailAuto,
      emailsNaFila: 0,
      iniciadaPor: opcoes.ator || "desconhecido",
      iniciadaEm: agora,
      atualizadaEm: agora,
      concluidaEm: null,
      erro: null,
    });
  }
  const trabalho = processar(filaId, event, lista, opcoes).finally(() => rodando.delete(eventId));
  rodando.set(eventId, trabalho);
  if (opcoes.esperar) await trabalho;
  return String(filaId);
}

async function processar(filaId: Types.ObjectId, event: NonNullable<EventoLean>, lista: Types.ObjectId[], opcoes: { ator?: string; emailAuto: boolean }) {
  const eventId = String(event._id);
  try {
    for (let i = 0; i < lista.length; i += LOTE) {
      let criados = 0;
      let pulados = 0;
      let naFila = 0;
      for (const id of lista.slice(i, i + LOTE)) {
        const c = await emitirParaInscrito(event, id, opcoes.ator);
        if (!c) {
          pulados++;
          continue;
        }
        criados++;
        if (opcoes.emailAuto && (await enfileirarEmailCertificado({ certificadoId: String(c.id), eventId, para: c.email, nome: c.nome, evento: event.eventName, horas: event.certificateHours || null }))) naFila++;
      }
      await filas().updateOne({ _id: filaId }, { $inc: { criados, pulados, emailsNaFila: naFila }, $set: { atualizadaEm: new Date() } });
      if (opcoes.emailAuto) await processarEmails({ limite: LOTE });
    }
    await filas().updateOne({ _id: filaId }, { $set: { status: "concluida", concluidaEm: new Date(), atualizadaEm: new Date() } });
    if (opcoes.emailAuto) await processarEmails({ limite: 500 });
  } catch (e) {
    console.error(`[DADG-CRT-102] fila=${filaId} evento=${eventId} ${e instanceof Error ? e.name : "erro"}`);
    await filas().updateOne({ _id: filaId }, { $set: { status: "erro", erro: { codigo: "DADG-CRT-102" }, atualizadaEm: new Date() } });
  }
}

export async function progressoLiberacao(eventId: string) {
  const fila = await filas().findOne({ eventId, tipo: "liberacao" }, { sort: { iniciadaEm: -1 } });
  const porStatus = await emails()
    .aggregate<{ _id: string; n: number }>([{ $match: { eventId, tipo: "certificado" } }, { $group: { _id: "$status", n: { $sum: 1 } } }])
    .toArray();
  const contagem = Object.fromEntries(porStatus.map((x) => [x._id, x.n])) as Record<string, number>;
  const falhas = await emails()
    .find({ eventId, tipo: "certificado", status: "falhou" }, { projection: { nome: 1, para: 1, ultimoCodigo: 1, tentativas: 1 } })
    .limit(50)
    .toArray();
  return {
    fila: fila
      ? {
          id: String(fila._id),
          status: filaParada(fila) || (fila.status === "rodando" && !rodando.has(eventId) && Date.now() - new Date(fila.atualizadaEm).getTime() > 15_000) ? "parada" : fila.status,
          total: fila.total,
          criados: fila.criados,
          pulados: fila.pulados,
          emailAuto: fila.emailAuto,
          iniciadaEm: fila.iniciadaEm,
          concluidaEm: fila.concluidaEm || null,
          erro: fila.erro || (filaParada(fila) ? { codigo: "DADG-CRT-112" } : null),
        }
      : null,
    emails: { pendentes: (contagem.pendente || 0) + (contagem.enviando || 0), enviados: contagem.enviado || 0, falhos: contagem.falhou || 0 },
    falhas: falhas.map((f) => ({ id: String(f._id), nome: f.nome, para: mascararEmail(f.para), codigo: f.ultimoCodigo, tentativas: f.tentativas })),
  };
}

export function mascararEmail(e: string) {
  const [u, d] = String(e).split("@");
  if (!d) return "***";
  return `${u.slice(0, 2)}***@${d}`;
}

let processandoEmails: Promise<{ enviados: number; falhos: number }> | null = null;

/** Envia os e-mails pendentes vencidos. 3 tentativas (agora, +1 min, +5 min); falha definitiva vira DADG-MAIL-10x. */
export function processarEmails(opcoes: { limite?: number; agora?: () => Date } = {}) {
  if (processandoEmails) return processandoEmails;
  processandoEmails = (async () => {
    const agora = opcoes.agora || (() => new Date());
    let enviados = 0;
    let falhos = 0;
    for (let n = 0; n < (opcoes.limite ?? 200); n++) {
      const item = await emails().findOneAndUpdate(
        { status: "pendente", proximaEm: { $lte: agora() } },
        { $set: { status: "enviando" }, $inc: { tentativas: 1 } },
        { sort: { proximaEm: 1 }, returnDocument: "after" },
      );
      if (!item) break;
      const r = await enviarEmail(emailCertificadoLiberado({ nome: item.nome, email: item.para, evento: item.evento, horas: item.horas, certificadoId: item.certificadoId }));
      if (r.ok) {
        enviados++;
        await emails().updateOne({ _id: item._id }, { $set: { status: "enviado", enviadoEm: agora(), ultimoCodigo: null } });
        continue;
      }
      const definitivo = !r.temporario || item.tentativas >= MAX_TENTATIVAS;
      if (definitivo) {
        falhos++;
        console.error(`[${r.codigo}] email=${String(item._id)} certificado=${item.certificadoId} tentativa=${item.tentativas}`);
      }
      await emails().updateOne(
        { _id: item._id },
        {
          $set: {
            status: definitivo ? "falhou" : "pendente",
            ultimoCodigo: r.codigo,
            proximaEm: new Date(agora().getTime() + (ESPERAS_MS[item.tentativas - 1] ?? ESPERAS_MS[ESPERAS_MS.length - 1])),
          },
        },
      );
      // SMTP não configurado ou login recusado: parar a rodada, os outros falhariam igual.
      if (r.codigo === "DADG-MAIL-104" || r.codigo === "DADG-MAIL-101") break;
    }
    return { enviados, falhos };
  })().finally(() => {
    processandoEmails = null;
  });
  return processandoEmails;
}

/** Devolve à fila os e-mails que falharam de um evento (botão Reenviar). */
export async function reenviarFalhos(eventId: string) {
  const r = await emails().updateMany({ eventId, tipo: "certificado", status: "falhou" }, { $set: { status: "pendente", tentativas: 0, proximaEm: new Date() } });
  void processarEmails({ limite: 500 });
  return r.modifiedCount;
}

/** Destrava itens "enviando" esquecidos por um servidor que reiniciou no meio. */
export async function destravarEmails(agora = new Date()) {
  await emails().updateMany({ status: "enviando", proximaEm: { $lte: new Date(agora.getTime() - 10 * 60_000) } }, { $set: { status: "pendente" } });
}
