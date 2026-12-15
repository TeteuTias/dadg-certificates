import type { ClientSession, Types } from "mongoose";
import Certificate from "@/lib/models/CertificateModel";
import Participant from "@/lib/models/EventParticipant";
import ModificationHistory from "@/lib/models/ModificationHistoryModel";
import { EventAudit } from "@/lib/events/Audit";
import { CertificateClaim } from "@/lib/certificates/Claim";
import { colorPatchToUpdate, type ColorPatch } from "./style-overrides";
import { TEXT_LABELS, type TextKey, type TextPatch } from "./texts";

// Excluir pelo painel revoga na hora e só apaga de vez depois deste prazo (cron purge-certificates).
export const PURGE_AFTER_DAYS = 7;
export type Actor = { id: string; name: string };
export const CRON_ACTOR: Actor = { id: "cron", name: `Limpeza automática (${PURGE_AFTER_DAYS} dias)` };
export const actorFrom = (user?: { sub?: string; name?: string; email?: string } | null): Actor => ({
  id: user?.sub || "desconhecido",
  name: user?.name || user?.email || user?.sub || "desconhecido",
});
type Filter = Record<string, unknown>;
type Row = { _id: unknown; eventId?: unknown; participantId?: unknown };
const dateBR = (date: Date) => date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

// events.audit: trilha por certificado. Histórico de modificações: 1 entrada por ação, visível no painel.
// Sem dados pessoais do titular, como em CreateNewCertificate.
async function record(
  rows: Row[],
  action: string,
  method: "delete" | "post" | "patch",
  what: string,
  actor: Actor,
  session: ClientSession,
  details = (row: Row) => String(row._id),
) {
  await EventAudit.insertMany(
    rows.map((row) => ({ eventId: row.eventId, participantId: row.participantId, actor: actor.id, action, details: details(row) })),
    { session },
  );
  const [first] = rows;
  const single = rows.length === 1;
  await ModificationHistory.create(
    [
      {
        modifiedElementId: (single ? first._id : first.eventId) as Types.ObjectId,
        modifiedDocumentType: single ? "certificate" : "event",
        modifiedUserId: actor.id,
        userName: actor.name,
        modificationDate: new Date(),
        httpMethods: method,
        description: single
          ? `Certificado ${first._id} do evento ${first.eventId}: ${what}.`
          : `${rows.length} certificados do evento ${first.eventId}: ${what}. Certificados: ${rows.map((row) => String(row._id)).join(", ")}.`,
      },
    ],
    { session },
  );
}

export async function revokeCertificates(filter: Filter, actor: Actor, session: ClientSession, now = new Date()) {
  const rows = await Certificate.find({ ...filter, revokedAt: null })
    .select("_id eventId participantId isReady").session(session).lean();
  if (!rows.length) return 0;
  const purgeAfter = new Date(now.getTime() + PURGE_AFTER_DAYS * 86_400_000);
  await Certificate.bulkWrite(
    rows.map((row) => ({
      updateOne: {
        filter: { _id: row._id, revokedAt: null },
        // Guarda o estado anterior: há certificados não liberados (isReady false) que não foram excluídos.
        update: { $set: { isReady: false, revokedAt: now, purgeAfter, readyBeforeRevoke: row.isReady === true } },
      },
    })),
    { session },
  );
  // A inscrição segue a presença: sem o vínculo, presença e cancelamento destravam e
  // "Liberar certificados" pode emitir outro. participantId fica no certificado para restaurar.
  const linked = rows.filter((row) => row.participantId);
  if (linked.length)
    await Participant.updateMany(
      { _id: { $in: linked.map((row) => row.participantId as Types.ObjectId) }, certificateId: { $in: linked.map((row) => row._id) } },
      { $set: { certificateId: null } },
      { session },
    );
  await record(rows, "certificate.revoked", "delete",
    `exclusão pelo painel (fora do site, do PDF e do perfil); apagamento definitivo em ${dateBR(purgeAfter)} se não houver restauração`,
    actor, session);
  return rows.length;
}

// Não restaura quando o inscrito já recebeu outro certificado: ficaria com dois.
export async function restoreCertificates(filter: Filter, actor: Actor, session: ClientSession) {
  const rows = await Certificate.find({ ...filter, revokedAt: { $ne: null } })
    .select("_id eventId participantId readyBeforeRevoke").session(session).lean();
  const participantIds = rows.flatMap((row) => (row.participantId ? [row.participantId] : []));
  const current = new Map(
    (participantIds.length
      ? await Participant.find({ _id: { $in: participantIds }, certificateId: { $ne: null } })
          .select("_id certificateId").session(session).lean()
      : []
    ).map((participant) => [String(participant._id), String(participant.certificateId)]),
  );
  const ok = rows.filter((row) => {
    const other = row.participantId && current.get(String(row.participantId));
    return !other || other === String(row._id);
  });
  const skipped = rows.length - ok.length;
  if (!ok.length) return { affected: 0, skipped };
  await Certificate.bulkWrite(
    ok.map((row) => ({
      updateOne: {
        filter: { _id: row._id },
        // Sem readyBeforeRevoke = revogado antes deste campo existir (nenhum no banco em 01/12/2026).
        update: { $set: { isReady: row.readyBeforeRevoke ?? true }, $unset: { revokedAt: 1, purgeAfter: 1, readyBeforeRevoke: 1 } },
      },
    })),
    { session },
  );
  const relink = ok.filter((row) => row.participantId);
  if (relink.length)
    await Participant.bulkWrite(
      relink.map((row) => ({
        updateOne: { filter: { _id: row.participantId, certificateId: null }, update: { $set: { certificateId: row._id } } },
      })),
      { session },
    );
  await record(ok, "certificate.restored", "post", "exclusão desfeita (restaurado)", actor, session);
  return { affected: ok.length, skipped };
}

export async function setCertificateColors(filter: Filter, patch: ColorPatch, actor: Actor, session: ClientSession) {
  const rows = await Certificate.find(filter).select("_id eventId participantId").session(session).lean();
  if (!rows.length) return 0;
  await Certificate.updateMany({ _id: { $in: rows.map((row) => row._id) } }, colorPatchToUpdate(patch), { session });
  const change = Object.entries(patch).map(([key, color]) => `${key}=${color ?? "cor do evento"}`).join(", ");
  await record(rows, "certificate.style", "patch", `alteração de cor (${change})`, actor, session, (row) => `${row._id} ${change}`);
  return rows.length;
}

// Troca o texto de cima e/ou de baixo. O texto anterior fica em events.audit (trilha por certificado)
// para dar para voltar; o Histórico de modificações recebe só quais textos mudaram.
export async function setCertificateTexts(filter: Filter, patch: TextPatch, actor: Actor, session: ClientSession) {
  const keys = Object.keys(patch) as TextKey[];
  const rows = (await Certificate.find(filter).select(["_id", "eventId", "participantId", ...keys].join(" ")).session(session).lean()) as (Row &
    Partial<Record<TextKey, string>>)[];
  if (!rows.length) return 0;
  await Certificate.updateMany({ _id: { $in: rows.map((row) => row._id as Types.ObjectId) } }, { $set: patch }, { session });
  const what = keys.map((key) => TEXT_LABELS[key]).join(" e ");
  const before = new Map(rows.map((row) => [String(row._id), Object.fromEntries(keys.map((key) => [key, row[key] ?? null]))]));
  await record(rows, "certificate.text", "patch", `alteração do ${what}`, actor, session, (row) =>
    JSON.stringify({ certificateId: String(row._id), antes: before.get(String(row._id)) }),
  );
  return rows.length;
}

// Apaga de vez os excluídos cujo prazo passou, com os pedidos de vínculo deles.
export async function purgeExpiredCertificates(session: ClientSession, now = new Date(), limit = 500) {
  const rows = await Certificate.find({ revokedAt: { $ne: null }, purgeAfter: { $lte: now } })
    .select("_id eventId participantId").limit(limit).session(session).lean();
  if (!rows.length) return 0;
  const ids = rows.map((row) => row._id);
  await Certificate.deleteMany({ _id: { $in: ids } }, { session });
  await CertificateClaim.deleteMany({ certificateId: { $in: ids } }, { session });
  // Garantia: nenhuma inscrição fica apontando para certificado apagado.
  await Participant.updateMany({ certificateId: { $in: ids } }, { $set: { certificateId: null } }, { session });
  const byEvent = new Map<string, Row[]>();
  for (const row of rows) byEvent.set(String(row.eventId), [...(byEvent.get(String(row.eventId)) || []), row]);
  for (const group of byEvent.values())
    await record(group, "certificate.purged", "delete",
      `apagamento definitivo, ${PURGE_AFTER_DAYS} dias após a exclusão, com os pedidos de vínculo`, CRON_ACTOR, session);
  return rows.length;
}
