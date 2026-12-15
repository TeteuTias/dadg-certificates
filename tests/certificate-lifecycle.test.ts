import assert from "node:assert/strict";
import test from "node:test";
import { loadIsolated } from "./helpers/isolated";
import { applyStyleOverrides, colorPatchToUpdate, parseColorPatch } from "../lib/certificates/style-overrides";
import { publicCertificate } from "../lib/certificates/public-contract";
import { parseTextPatch, TEXT_LABELS } from "../lib/certificates/texts";

const eventId = "6af4f4aac68ab2a60b308df9";
const certId = "6b0e1710059776127bf475d0";

test("parseColorPatch aceita #RRGGBB e null, recusa o resto", () => {
  assert.deepEqual(parseColorPatch({ styleNameText: "#c00000", styleFrontTopperText: null }), {
    styleNameText: "#C00000",
    styleFrontTopperText: null,
  });
  for (const bad of [null, [], {}, { styleNameText: "red" }, { styleNameText: "#fff" }, { fontSize: "#000000" }, { styleNameText: 1 }])
    assert.throws(() => parseColorPatch(bad));
});

test("colorPatchToUpdate gera $set e $unset só do que mudou", () => {
  assert.deepEqual(colorPatchToUpdate({ styleNameText: "#C00000", styleFrontBottomText: null }), {
    $set: { "styleOverrides.styleNameText.color": "#C00000" },
    $unset: { "styleOverrides.styleFrontBottomText.color": 1 },
  });
  assert.deepEqual(colorPatchToUpdate({ styleNameText: null }), {
    $unset: { "styleOverrides.styleNameText.color": 1 },
  });
});

test("cor própria sobrescreve só a cor do texto do evento", () => {
  const event = { styleNameText: { fontSize: "52.5px", color: "#02425A" }, styleFrontTopperText: { color: "#02425A" } };
  const merged = applyStyleOverrides(event, { styleNameText: { color: "#C00000" }, styleFrontBottomText: {} });
  assert.deepEqual(merged.styleNameText, { fontSize: "52.5px", color: "#C00000" });
  assert.equal(merged.styleFrontTopperText, event.styleFrontTopperText);
  assert.equal("styleFrontBottomText" in merged, false);
  assert.equal(event.styleNameText.color, "#02425A");
  const dto = publicCertificate({
    _id: certId,
    ownerName: "Fulana",
    styleOverrides: { styleNameText: { color: "#C00000" } },
    eventId: { _id: eventId, eventName: "Evento", ...event },
  }) as { eventId: typeof event; styleOverrides?: unknown };
  assert.equal(dto.eventId.styleNameText.color, "#C00000");
  assert.equal(dto.styleOverrides, undefined);
});

function eventRoute(count = 1, restoreResult = { affected: 1, skipped: 0 }) {
  const calls: { op: string; filter: Record<string, unknown>; patch?: unknown }[] = [];
  const route = loadIsolated("app/api/v1/admin/events/[id]/certificates/route.ts", {
    mongoose: { startSession: async () => ({ withTransaction: async (fn: () => Promise<void>) => fn(), endSession: async () => undefined }) },
    "next/server": {},
    "@/lib/security/route-access": { withRouteAccess: (handler: unknown) => handler },
    "@/lib/mongodb": { connectToDatabase: async () => undefined },
    "@/lib/security/gatekeeper": class { async identifyAdmin() { return { sub: "admin-1" }; } },
    "@/lib/models/CertificateModel": { countDocuments: async () => count },
    "@/lib/certificates/style-overrides": { parseColorPatch },
    "@/lib/certificates/texts": { parseTextPatch },
    "@/lib/certificates/lifecycle": {
      actorFrom: (user: { sub: string }) => ({ id: user.sub, name: "Admin" }),
      revokeCertificates: async (filter: Record<string, unknown>) => (calls.push({ op: "revoke", filter }), 1),
      restoreCertificates: async (filter: Record<string, unknown>) => (calls.push({ op: "restore", filter }), restoreResult),
      setCertificateColors: async (filter: Record<string, unknown>) => (calls.push({ op: "colors", filter }), 1),
      setCertificateTexts: async (filter: Record<string, unknown>, patch: unknown) => (calls.push({ op: "texts", filter, patch }), 1),
    },
  });
  const post = (body: unknown) =>
    route.POST({ json: async () => body }, { params: Promise.resolve({ id: eventId }) });
  return { post, calls };
}

test("ações em lote nunca saem do evento da URL", async () => {
  const { post, calls } = eventRoute();
  assert.equal((await post({ action: "revoke", certificateIds: [certId] })).status, 200);
  assert.equal((await post({ action: "restore", certificateIds: "all" })).status, 200);
  assert.equal((await post({ action: "colors", certificateIds: [certId], colors: { styleNameText: "#C00000" } })).status, 200);
  assert.deepEqual(calls.map((c) => c.op), ["revoke", "restore", "colors"]);
  for (const { filter } of calls) assert.equal(filter.eventId, eventId);
  assert.deepEqual(calls[0].filter._id, { $in: [certId] });
  assert.equal("_id" in calls[1].filter, false);
});

test("lote recusa ação, ids e cores inválidos sem tocar no banco", async () => {
  const { post, calls } = eventRoute();
  for (const body of [
    null,
    { action: "delete", certificateIds: [certId] },
    { action: "revoke", certificateIds: [] },
    { action: "revoke", certificateIds: [{ $ne: null }] },
    { action: "revoke", certificateIds: "todos" },
    { action: "revoke", certificateIds: Array(2001).fill(certId) },
    { action: "colors", certificateIds: [certId], colors: { styleNameText: "vermelho" } },
    { action: "colors", certificateIds: [certId] },
  ])
    assert.equal((await post(body)).status, 400, JSON.stringify(body)?.slice(0, 80));
  assert.equal(calls.length, 0);
  const big = eventRoute(2001);
  assert.equal((await big.post({ action: "revoke", certificateIds: "all" })).status, 409);
  assert.equal(big.calls.length, 0);
});

test("restaurar quando o inscrito já tem outro certificado devolve 409", async () => {
  const { post } = eventRoute(1, { affected: 0, skipped: 1 });
  const response = await post({ action: "restore", certificateIds: [certId] });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).skipped, 1);
  const partial = eventRoute(1, { affected: 2, skipped: 1 });
  assert.deepEqual(await (await partial.post({ action: "restore", certificateIds: [certId] })).json(), { affected: 2, skipped: 1 });
});

function lifecycleWith(certRows: () => unknown[], participantRows: () => unknown[] = () => []) {
  const ops: { op: string; arg: unknown; update?: unknown }[] = [];
  const chain = (rows: () => unknown[]) => {
    const q = { select: () => q, limit: () => q, session: () => q, lean: async () => rows() };
    return q;
  };
  const lifecycle = loadIsolated("lib/certificates/lifecycle.ts", {
    "@/lib/models/CertificateModel": {
      find: (filter: unknown) => (ops.push({ op: "find", arg: filter }), chain(certRows)),
      bulkWrite: async (arg: unknown) => ops.push({ op: "certBulk", arg }),
      updateMany: async (arg: unknown, update: unknown) => ops.push({ op: "certUpdate", arg, update }),
      deleteMany: async (arg: unknown) => ops.push({ op: "deleteCertificates", arg }),
    },
    "@/lib/models/EventParticipant": {
      find: (filter: unknown) => (ops.push({ op: "participantFind", arg: filter }), chain(participantRows)),
      updateMany: async (arg: unknown, update: unknown) => ops.push({ op: "participantUpdate", arg, update }),
      bulkWrite: async (arg: unknown) => ops.push({ op: "participantBulk", arg }),
    },
    "@/lib/models/ModificationHistoryModel": { create: async (arg: unknown) => ops.push({ op: "history", arg }) },
    "@/lib/certificates/Claim": { CertificateClaim: { deleteMany: async (arg: unknown) => ops.push({ op: "deleteClaims", arg }) } },
    "@/lib/events/Audit": { EventAudit: { insertMany: async (arg: unknown) => ops.push({ op: "audit", arg }) } },
    "./style-overrides": { colorPatchToUpdate },
    "./texts": { TEXT_LABELS },
  }) as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const history = () => ops.filter((o) => o.op === "history").map((o) => (o.arg as Record<string, unknown>[])[0]);
  return { lifecycle, ops, history };
}
const admin = { id: "312345678901234567", name: "Admin Fulano" };
const now = new Date("2026-12-02T12:00:00Z");

test("excluir guarda estado anterior e prazo, desvincula a inscrição e registra no histórico", async () => {
  const rows = [
    { _id: certId, eventId, participantId: "p1", isReady: true },
    { _id: "c2", eventId, isReady: false },
  ];
  const { lifecycle, ops, history } = lifecycleWith(() => rows);
  assert.equal(await lifecycle.revokeCertificates({ eventId }, admin, {}, now), 2);
  assert.deepEqual(ops[0].arg, { eventId, revokedAt: null });
  const writes = (ops[1].arg as { updateOne: { update: { $set: Record<string, unknown> } } }[]).map((w) => w.updateOne.update.$set);
  assert.deepEqual(writes.map((s) => s.readyBeforeRevoke), [true, false]);
  assert.equal((writes[0].purgeAfter as Date).toISOString(), "2026-12-09T12:00:00.000Z");
  assert.equal(writes[0].isReady, false);
  const unlink = ops.find((o) => o.op === "participantUpdate")!;
  assert.deepEqual(unlink.arg, { _id: { $in: ["p1"] }, certificateId: { $in: [certId] } });
  assert.deepEqual(unlink.update, { $set: { certificateId: null } });
  const [entry] = history();
  assert.equal(entry.modifiedDocumentType, "event");
  assert.equal(entry.modifiedElementId, eventId);
  assert.equal(entry.modifiedUserId, admin.id);
  assert.equal(entry.userName, admin.name);
  assert.equal(entry.httpMethods, "delete");
  assert.match(String(entry.description), /2 certificados .*09\/12\/2026.*6b0e1710059776127bf475d0, c2/);
});

test("restaurar religa quem está livre e pula quem já recebeu outro certificado", async () => {
  const rows = [
    { _id: certId, eventId, participantId: "p1", readyBeforeRevoke: true },
    { _id: "c2", eventId, participantId: "p2", readyBeforeRevoke: false },
    { _id: "c3", eventId, participantId: "p3" },
  ];
  // p2 já tem outro certificado; p3 ainda aponta para o próprio c3 (excluído antes desta regra).
  const { lifecycle, ops, history } = lifecycleWith(() => rows, () => [
    { _id: "p2", certificateId: "novo" },
    { _id: "p3", certificateId: "c3" },
  ]);
  assert.deepEqual(await lifecycle.restoreCertificates({ eventId }, admin, {}), { affected: 2, skipped: 1 });
  const restored = (ops.find((o) => o.op === "certBulk")!.arg as { updateOne: { filter: { _id: string }; update: { $set: { isReady: boolean } } } }[]);
  assert.deepEqual(restored.map((w) => [w.updateOne.filter._id, w.updateOne.update.$set.isReady]), [[certId, true], ["c3", true]]);
  const relink = (ops.find((o) => o.op === "participantBulk")!.arg as { updateOne: { filter: unknown; update: unknown } }[]);
  assert.deepEqual(relink[0].updateOne, { filter: { _id: "p1", certificateId: null }, update: { $set: { certificateId: certId } } });
  assert.equal(history()[0].httpMethods, "post");

  const blocked = lifecycleWith(() => [rows[1]], () => [{ _id: "p2", certificateId: "novo" }]);
  assert.deepEqual(await blocked.lifecycle.restoreCertificates({ eventId }, admin, {}), { affected: 0, skipped: 1 });
  assert.equal(blocked.ops.some((o) => o.op === "certBulk" || o.op === "history"), false);
});

test("cor de um certificado registra no histórico do certificado, sem dados pessoais", async () => {
  const { lifecycle, ops, history } = lifecycleWith(() => [{ _id: certId, eventId }]);
  assert.equal(await lifecycle.setCertificateColors({ eventId, _id: { $in: [certId] } }, { styleNameText: "#C00000", styleFrontTopperText: null }, admin, {}), 1);
  assert.deepEqual(ops.find((o) => o.op === "certUpdate")!.update, {
    $set: { "styleOverrides.styleNameText.color": "#C00000" },
    $unset: { "styleOverrides.styleFrontTopperText.color": 1 },
  });
  const [entry] = history();
  assert.equal(entry.modifiedDocumentType, "certificate");
  assert.equal(entry.modifiedElementId, certId);
  assert.equal(entry.httpMethods, "patch");
  assert.match(String(entry.description), /styleNameText=#C00000, styleFrontTopperText=cor do evento/);
});

test("apagar de vez só pega excluídos vencidos, limpa pedidos e vínculos e registra por evento", async () => {
  let rows: unknown[] = [{ _id: certId, eventId }, { _id: "c2", eventId: "outro" }];
  const { lifecycle, ops, history } = lifecycleWith(() => rows);
  assert.equal(await lifecycle.purgeExpiredCertificates({}, now), 2);
  assert.deepEqual(ops[0].arg, { revokedAt: { $ne: null }, purgeAfter: { $lte: now } });
  assert.deepEqual(ops.map((o) => o.op), ["find", "deleteCertificates", "deleteClaims", "participantUpdate", "audit", "history", "audit", "history"]);
  assert.deepEqual(ops[2].arg, { certificateId: { $in: [certId, "c2"] } });
  assert.deepEqual(ops[3].arg, { certificateId: { $in: [certId, "c2"] } });
  assert.deepEqual(history().map((h) => [h.modifiedUserId, h.modifiedDocumentType]), [["cron", "certificate"], ["cron", "certificate"]]);

  rows = [];
  ops.length = 0;
  assert.equal(await lifecycle.purgeExpiredCertificates({}, now), 0);
  assert.deepEqual(ops.map((o) => o.op), ["find"]);
});

test("parseTextPatch limpa espaços e recusa vazio, campo estranho e texto gigante", () => {
  assert.deepEqual(parseTextPatch({ frontTopperText: "  Certificamos que\r\n ", frontBottomText: "participou." }), {
    frontTopperText: "Certificamos que",
    frontBottomText: "participou.",
  });
  for (const bad of [null, [], {}, { frontTopperText: "   " }, { ownerName: "Fulana" }, { frontBottomText: 1 }, { frontBottomText: "x".repeat(3001) }])
    assert.throws(() => parseTextPatch(bad));
});

test("trocar texto em lote fica dentro do evento da URL e recusa texto vazio", async () => {
  const { post, calls } = eventRoute();
  const ok = await post({ action: "texts", certificateIds: "all", texts: { frontBottomText: "participou como OUVINTE." } });
  assert.equal(ok.status, 200);
  assert.deepEqual(calls[0], { op: "texts", filter: { eventId }, patch: { frontBottomText: "participou como OUVINTE." } });
  assert.equal((await post({ action: "texts", certificateIds: [certId], texts: { frontBottomText: " " } })).status, 400);
  assert.equal((await post({ action: "texts", certificateIds: [certId], texts: { ownerCpf: "123" } })).status, 400);
  assert.equal((await post({ action: "texts", certificateIds: [certId] })).status, 400);
  assert.equal(calls.length, 1);
});

test("trocar texto grava o novo, guarda o antigo na trilha e não põe o texto no histórico", async () => {
  const rows = [
    { _id: certId, eventId, frontTopperText: "Antigo de cima", frontBottomText: "Antigo de baixo" },
    { _id: "c2", eventId, frontTopperText: "Antigo de cima", frontBottomText: "Outro de baixo" },
  ];
  const { lifecycle, ops, history } = lifecycleWith(() => rows);
  assert.equal(await lifecycle.setCertificateTexts({ eventId }, { frontBottomText: "Novo de baixo" }, admin, {}), 2);
  const update = ops.find((o) => o.op === "certUpdate")!;
  assert.deepEqual(update.arg, { _id: { $in: [certId, "c2"] } });
  assert.deepEqual(update.update, { $set: { frontBottomText: "Novo de baixo" } });
  const audit = (ops.find((o) => o.op === "audit")!.arg as { action: string; details: string }[]);
  assert.equal(audit[0].action, "certificate.text");
  assert.deepEqual(JSON.parse(audit[1].details), { certificateId: "c2", antes: { frontBottomText: "Outro de baixo" } });
  const [entry] = history();
  assert.equal(entry.modifiedDocumentType, "event");
  assert.equal(entry.httpMethods, "patch");
  assert.match(String(entry.description), /2 certificados .*alteração do texto de baixo/);
  assert.doesNotMatch(String(entry.description), /Novo de baixo|Outro de baixo/);
});
