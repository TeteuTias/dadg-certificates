// Regras novas do painel v2 contra um Mongo de verdade em memória (replica set, para as transações).
// Nada aqui toca o banco de produção.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { CATALOGO } from "../lib/erros/catalogo";
import { erroApi, ErroDadg, limparDetalhe, statusPadrao } from "../lib/erros";

let rs: MongoMemoryReplSet;

before(async () => {
  rs = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(rs.getUri(), { dbName: "teste-v2" });
  // as coleções precisam existir antes de transações
  for (const c of ["certificates.events", "certificates.participants", "certificates.datails", "certificates.scanTemplates", "painel.lixeira", "painel.modelos", "painel.auditoria", "painel.filas", "painel.emails", "events.audits", "modificationHistory.logs", "certificates.claims"])
    await mongoose.connection.db!.createCollection(c).catch(() => undefined);
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().catch(() => undefined)));
});
after(async () => {
  await mongoose.disconnect();
  await rs?.stop();
});

// ---------- catálogo ----------
test("catálogo: códigos únicos, no padrão DADG-ÁREA-NNN e com título, causa e ação", () => {
  const vistos = new Set<string>();
  for (const c of CATALOGO) {
    assert.match(c.codigo, /^DADG-[A-Z]{2,4}-\d{3}$/, c.codigo);
    assert.ok(!vistos.has(c.codigo), `repetido ${c.codigo}`);
    vistos.add(c.codigo);
    assert.ok(c.titulo && c.causa, `incompleto ${c.codigo}`);
  }
  for (const novo of ["DADG-LIX-001", "DADG-MAIL-103", "DADG-CRT-004", "DADG-EVT-004", "DADG-BD-101"]) assert.ok(vistos.has(novo), novo);
});

test("erroApi responde { codigo, mensagem } com requestId e esconde dados pessoais do log", async () => {
  const logs: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => logs.push(a.join(" "));
  try {
    const r = erroApi("DADG-LIX-002", { detalhe: "cpf 123.456.789-09 de vitor@exemplo.invalid" });
    assert.equal(r.status, 400);
    const j = await r.json();
    assert.equal(j.codigo, "DADG-LIX-002");
    assert.ok(j.mensagem);
    assert.ok(j.requestId);
    assert.equal(r.headers.get("X-Request-Id"), j.requestId);
    assert.ok(logs.some((l) => l.includes("[DADG-LIX-002]") && l.includes(j.requestId)));
    assert.ok(!logs.join(" ").includes("123.456.789-09"));
    assert.ok(!logs.join(" ").includes("vitor@exemplo.invalid"));
  } finally {
    console.error = orig;
  }
  assert.equal(statusPadrao("DADG-MAIL-103"), 500);
  assert.ok(!limparDetalhe("senha=abc123 token=xyz").includes("abc123"));
});

// ---------- lixeira ----------
test("lixeira: evento vai com os inscritos, restaura igual e não duplica", async () => {
  const { moverParaLixeira, restaurarDaLixeira, listarLixeira } = await import("../lib/v2/lixeira");
  const db = mongoose.connection.db!;
  const eventoId = new mongoose.Types.ObjectId();
  await db.collection("certificates.events").insertOne({ _id: eventoId, eventName: "Jornada de Teste" });
  await db.collection("certificates.participants").insertMany([
    { eventId: eventoId, ownerName: "Vitor Virginio Barcelos" },
    { eventId: eventoId, ownerName: "Gabriel Ramalho" },
  ]);
  const id = await moverParaLixeira("evento", String(eventoId), "admin@dadg");
  assert.equal(await db.collection("certificates.events").countDocuments({ _id: eventoId }), 0);
  assert.equal(await db.collection("certificates.participants").countDocuments({ eventId: eventoId }), 0);
  const lista = await listarLixeira({ tipo: "evento" });
  const linha = lista.find((l) => l.id === id)!;
  assert.equal(linha.titulo, "Jornada de Teste");
  assert.equal(Math.round((+linha.purgeAfter - +linha.apagadoEm) / 86_400_000), 7);

  await restaurarDaLixeira(id, "admin@dadg");
  assert.equal(await db.collection("certificates.events").countDocuments({ _id: eventoId }), 1);
  assert.equal(await db.collection("certificates.participants").countDocuments({ eventId: eventoId }), 2);
  await assert.rejects(restaurarDaLixeira(id, "admin@dadg"), (e: ErroDadg) => e.codigo === "DADG-LIX-002");
});

test("lixeira: evento com certificado emitido não vai (DADG-EVT-004)", async () => {
  const { moverParaLixeira } = await import("../lib/v2/lixeira");
  const db = mongoose.connection.db!;
  const eventoId = new mongoose.Types.ObjectId();
  await db.collection("certificates.events").insertOne({ _id: eventoId, eventName: "Com certificado" });
  await db.collection("certificates.datails").insertOne({ eventId: eventoId, ownerName: "Vitor Virginio Barcelos", revokedAt: null });
  await assert.rejects(moverParaLixeira("evento", String(eventoId), "admin"), (e: ErroDadg) => e.codigo === "DADG-EVT-004");
  assert.equal(await db.collection("certificates.events").countDocuments({ _id: eventoId }), 1);
});

test("lixeira: restaurar recusa se já existe outro com o mesmo id (DADG-LIX-003)", async () => {
  const { moverParaLixeira, restaurarDaLixeira } = await import("../lib/v2/lixeira");
  const db = mongoose.connection.db!;
  const _id = new mongoose.Types.ObjectId();
  await db.collection("painel.modelos").insertOne({ _id, nome: "Modelo CIEPS" });
  const id = await moverParaLixeira("modelo", String(_id), "admin");
  await db.collection("painel.modelos").insertOne({ _id, nome: "Recriado" });
  await assert.rejects(restaurarDaLixeira(id, "admin"), (e: ErroDadg) => e.codigo === "DADG-LIX-003");
});

test("lixeira: apagar agora e esvaziar exigem a frase exata; prazo vencido some no cron", async () => {
  const { moverParaLixeira, apagarAgora, esvaziarLixeira, purgarLixeira, listarLixeira, FRASE_APAGAR, FRASE_ESVAZIAR } = await import("../lib/v2/lixeira");
  const db = mongoose.connection.db!;
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await db.collection("painel.modelos").insertMany([{ _id: a, nome: "A" }, { _id: b, nome: "B" }]);
  const ia = await moverParaLixeira("modelo", String(a), "admin");
  const ib = await moverParaLixeira("modelo", String(b), "admin", { agora: new Date(Date.now() - 8 * 86_400_000) });
  await assert.rejects(apagarAgora(ia, "apagar", "admin"), (e: ErroDadg) => e.codigo === "DADG-LIX-001");
  await assert.rejects(esvaziarLixeira("esvaziar", "admin"), (e: ErroDadg) => e.codigo === "DADG-LIX-001");

  const r = await purgarLixeira();
  assert.ok(r.itens >= 1);
  const ids = (await listarLixeira()).map((l) => l.id);
  assert.ok(ids.includes(ia));
  assert.ok(!ids.includes(ib));

  await apagarAgora(ia, FRASE_APAGAR, "admin");
  assert.ok(!(await listarLixeira()).some((l) => l.id === ia));
  await moverParaLixeira("modelo", String((await db.collection("painel.modelos").insertOne({ nome: "C" })).insertedId), "admin");
  const v = await esvaziarLixeira(FRASE_ESVAZIAR, "admin");
  assert.ok(v.itens >= 1);
  assert.equal((await listarLixeira({ tipo: "modelo" })).length, 0);
});

test("lixeira: tipo desconhecido dá DADG-LIX-004", async () => {
  const { moverParaLixeira } = await import("../lib/v2/lixeira");
  await assert.rejects(moverParaLixeira("planeta", "x", "admin"), (e: ErroDadg) => e.codigo === "DADG-LIX-004");
});

// ---------- fila de liberação ----------
async function eventoTerminado(n: number, comEmail = true) {
  const db = mongoose.connection.db!;
  const eventoId = new mongoose.Types.ObjectId();
  const fim = new Date(Date.now() - 3_600_000);
  const etapa = new mongoose.Types.ObjectId();
  await db.collection("certificates.events").insertOne({
    _id: eventoId,
    eventName: "II Jornada de Emergências Clínicas",
    certificateHours: "8 horas",
    templatePath: "fundo.png",
    statusDetails: { timeLine: [{ id: etapa, description: "Dia 1", startDate: new Date(fim.getTime() - 7_200_000), endDate: fim }] },
  });
  const docs = Array.from({ length: n }, (_, i) => ({
    eventId: eventoId,
    ownerName: i % 2 ? "Gabriel Ramalho" : "Vitor Virginio Barcelos",
    ownerEmail: comEmail ? `aluno${i}@exemplo.invalid` : undefined,
    ownerCpf: "00000000000",
    status: "CONFIRMED",
    checkedIn: true,
    checkedInAt: new Date(fim.getTime() - 7_000_000),
    checkedOut: true,
    checkedOutAt: new Date(fim.getTime() - 100_000),
    attendance: [{ stageId: etapa, checkedInAt: new Date(fim.getTime() - 7_000_000), checkedOutAt: new Date(fim.getTime() - 100_000) }],
    certificateId: null,
  }));
  await db.collection("certificates.participants").insertMany(docs);
  return String(eventoId);
}

test("fila: libera mais de 100 de uma vez, sem duplicar, e põe um e-mail por aluno", async () => {
  const { iniciarLiberacao, progressoLiberacao, candidatos } = await import("../lib/v2/liberacao");
  const email = await import("../lib/v2/email");
  const enviados: string[] = [];
  email.usarTransporteDeTeste({ sendMail: async (m) => (enviados.push(String(m.to)), { messageId: "x" }) });
  const Event = (await import("../lib/models/EventCertificateModel")).default;
  const eventId = await eventoTerminado(130);
  const ev = await Event.findById(eventId).lean();
  assert.equal((await candidatos(ev!)).length, 130, "presença conta como cumprida");

  await iniciarLiberacao(eventId, { ator: "admin", emailAuto: true, esperar: true });
  const p = await progressoLiberacao(eventId);
  assert.equal(p.fila?.status, "concluida");
  assert.equal(p.fila?.criados, 130);
  const db = mongoose.connection.db!;
  assert.equal(await db.collection("certificates.datails").countDocuments({ eventId: new mongoose.Types.ObjectId(eventId) }), 130);
  assert.equal(p.emails.enviados, 130);
  assert.equal(new Set(enviados).size, 130);

  // rodar de novo não cria nada
  await iniciarLiberacao(eventId, { ator: "admin", emailAuto: true, esperar: true });
  assert.equal(await db.collection("certificates.datails").countDocuments({ eventId: new mongoose.Types.ObjectId(eventId) }), 130);
  assert.equal(await db.collection("painel.emails").countDocuments({ eventId }), 130);
  email.usarTransporteDeTeste(null);
});

test("fila: evento que não terminou ou sem modelo é recusado com código", async () => {
  const { iniciarLiberacao } = await import("../lib/v2/liberacao");
  const db = mongoose.connection.db!;
  const futuro = new mongoose.Types.ObjectId();
  await db.collection("certificates.events").insertOne({
    _id: futuro,
    eventName: "Futuro",
    certificateHours: "2 horas",
    templatePath: "f.png",
    statusDetails: { timeLine: [{ id: "x", startDate: new Date(), endDate: new Date(Date.now() + 86_400_000) }] },
  });
  await assert.rejects(iniciarLiberacao(String(futuro), { emailAuto: false }), (e: ErroDadg) => e.codigo === "DADG-CRT-002");
  const semModelo = await eventoTerminado(1, false);
  await db.collection("certificates.events").updateOne({ _id: new mongoose.Types.ObjectId(semModelo) }, { $unset: { templatePath: 1 } });
  await assert.rejects(iniciarLiberacao(semModelo, { emailAuto: false }), (e: ErroDadg) => e.codigo === "DADG-CRT-003");
  await assert.rejects(iniciarLiberacao(String(new mongoose.Types.ObjectId()), { emailAuto: false }), (e: ErroDadg) => e.codigo === "DADG-CRT-005");
});

test("e-mail: 3 tentativas e depois DADG-MAIL-103; caixa inexistente para na hora (MAIL-105)", async () => {
  const { enfileirarEmailCertificado, processarEmails } = await import("../lib/v2/liberacao");
  const email = await import("../lib/v2/email");
  const db = mongoose.connection.db!;
  let chamadas = 0;
  email.usarTransporteDeTeste({
    sendMail: async (m) => {
      chamadas++;
      if (String(m.to).startsWith("naoexiste")) throw Object.assign(new Error("Mailbox not found"), { responseCode: 550, command: "RCPT TO" });
      throw Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
    },
  });
  const eventId = "evento-email";
  await enfileirarEmailCertificado({ certificadoId: "c1", eventId, para: "temporario@exemplo.invalid", nome: "Vitor Virginio Barcelos", evento: "Teste", horas: "2 horas" });
  await enfileirarEmailCertificado({ certificadoId: "c2", eventId, para: "naoexiste@exemplo.invalid", nome: "Gabriel Ramalho", evento: "Teste", horas: null });
  assert.equal(await enfileirarEmailCertificado({ certificadoId: "c3", eventId, para: "sem-arroba", nome: "X", evento: "Teste", horas: null }), false);
  assert.equal(await enfileirarEmailCertificado({ certificadoId: "c1", eventId, para: "temporario@exemplo.invalid", nome: "Vitor", evento: "Teste", horas: null }), false, "não duplica");

  let relogio = Date.now();
  const agora = () => new Date(relogio);
  await processarEmails({ agora });
  relogio += 61_000;
  await processarEmails({ agora });
  relogio += 5 * 60_000 + 1000;
  await processarEmails({ agora });
  const c1 = await db.collection("painel.emails").findOne({ certificadoId: "c1" });
  const c2 = await db.collection("painel.emails").findOne({ certificadoId: "c2" });
  assert.equal(c1?.status, "falhou");
  assert.equal(c1?.tentativas, 3);
  assert.equal(c1?.ultimoCodigo, "DADG-MAIL-103");
  assert.equal(c2?.status, "falhou");
  assert.equal(c2?.tentativas, 1);
  assert.equal(c2?.ultimoCodigo, "DADG-MAIL-105");
  assert.equal(chamadas, 4);
  email.usarTransporteDeTeste(null);
});

test("e-mail do certificado: logo embutida, nome, evento, código e sem script", async () => {
  const { emailCertificadoLiberado } = await import("../lib/v2/email");
  const m = emailCertificadoLiberado({ nome: "Vitor Virginio Barcelos", email: "v@exemplo.invalid", evento: "II Jornada <b>", horas: "8 horas", certificadoId: "6b0e1710059776127bf475d0" });
  assert.match(m.html, /cid:logo-dadg/);
  assert.match(m.html, /Olá, Vitor\./);
  assert.match(m.html, /II Jornada &lt;b&gt;/);
  assert.match(m.html, /6b0e1710059776127bf475d0/);
  assert.ok(!/<script/i.test(m.html));
  assert.match(m.texto, /Baixar o PDF: https?:\/\//);
});

// ---------- migrações (sempre contra o Mongo em memória) ----------
test("migração 02: simula sem gravar, aplica uma vez e é idempotente; recusa arquivo que não existe", async () => {
  // @ts-expect-error módulo .mjs sem tipos
  const m02 = await import("../scripts/migracoes-v2/02-fundos-sumidos.mjs");
  const db = mongoose.connection.db!;
  const { ObjectId } = mongoose.mongo;
  await db.collection("certificates.events").insertMany([
    { _id: new ObjectId("6af4de89d0d94ae86e809702"), eventName: "I CIEPS", templatePath: " 1CIEPS.png" },
    { _id: new ObjectId("699e35b14488b1da3bed2712"), eventName: "asdfasidf", templatePath: "x.png", templateVersePath: "aosijdsd" },
    { _id: new ObjectId("699e36314488b1da3bed2716"), eventName: "teste", templatePath: "x.png", templateVersePath: "aosijdsd" },
  ]);
  await db.collection("certificates.datails").insertMany([
    ...Array.from({ length: 3 }, () => ({ certificatePath: "coeps2025.png", ownerName: "Vitor Virginio Barcelos" })),
    ...Array.from({ length: 2 }, () => ({ certificatePath: "DADGSilvio2026.png", ownerName: "Gabriel Ramalho" })),
  ]);
  assert.deepEqual(m02.ARQUIVOS_A_CORRIGIR, [" 1CIEPS.png", "coeps2025.png", "DADGSilvio2026.png", "aosijdsd"]);
  const existe = async (k: string) => k !== "Silvio.2026.novo.png";

  const sim = await m02.rodar(db, false, {}, existe);
  assert.ok(sim.every((l: string) => l.startsWith("(corrigiria)")), sim.join("\n"));
  assert.equal(await db.collection("certificates.datails").countDocuments({ certificatePath: "coeps2025.png" }), 3);

  const recusa = await m02.rodar(db, true, { silvio: "Silvio.2026.novo.png" }, existe);
  assert.ok(recusa.some((l: string) => l.startsWith("! Silvio")));
  assert.equal(await db.collection("certificates.datails").countDocuments({ certificatePath: "DADGSilvio2026.png" }), 2);

  await m02.rodar(db, true, {}, existe);
  assert.equal((await db.collection("certificates.events").findOne({ _id: new ObjectId("6af4de89d0d94ae86e809702") }))?.templatePath, "1CIEPS.png");
  assert.equal(await db.collection("certificates.datails").countDocuments({ certificatePath: "coeps2025.jpeg" }), 3);
  assert.equal(await db.collection("certificates.datails").countDocuments({ certificatePath: "DADG-silvio-imepac-2026.png" }), 2);
  assert.equal(await db.collection("certificates.events").countDocuments({ templateVersePath: "aosijdsd" }), 0);
  const denovo = await m02.rodar(db, true, {}, existe);
  assert.ok(denovo.every((l: string) => l.startsWith("=")), denovo.join("\n"));
});

test("migrações 01 e 03: índices e biblioteca de modelos sem duplicar", async () => {
  // @ts-expect-error módulo .mjs sem tipos
  const m01 = await import("../scripts/migracoes-v2/01-indices.mjs");
  // @ts-expect-error módulo .mjs sem tipos
  const m03 = await import("../scripts/migracoes-v2/03-biblioteca-modelos.mjs");
  const db = mongoose.connection.db!;
  await db.collection("painel.modelos").deleteMany({});
  const sim = await m01.rodar(db, false);
  assert.ok(sim.some((l: string) => l.startsWith("(criaria)")));
  await m01.rodar(db, true);
  assert.ok((await m01.rodar(db, true)).every((l: string) => l.startsWith("=")));
  const r1 = await m03.rodar(db, true, async () => true);
  const n = await db.collection("painel.modelos").countDocuments();
  assert.ok(n > 0, r1.join("\n"));
  await m03.rodar(db, true, async () => true);
  assert.equal(await db.collection("painel.modelos").countDocuments(), n);
  assert.equal(m03.colecaoDoArquivo("1CIEPS.png"), "CIEPS");
  assert.equal(m03.nomeDoArquivo("Modelo-COEPS-2025.png"), "Modelo COEPS 2025");
});
