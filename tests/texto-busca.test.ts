import assert from "node:assert/strict";
import test from "node:test";
import { dataEvento, dataOuCriacao, filtroPalavras, regexSemAcento } from "../lib/v2/texto-busca";

test("busca por nome ignora acento, maiúscula e espaço duplo", () => {
  assert.ok(regexSemAcento("vitoria borges").test("Vitória Borges de Oliveira"));
  assert.ok(regexSemAcento("VITÓRIA").test("vitoria"));
  assert.ok(regexSemAcento("joao").test("Joa\u0303o"));
  assert.ok(regexSemAcento("ana clara").test("Ana  Clara"));
  assert.ok(regexSemAcento("a.b").test("a.b"));
  assert.ok(!regexSemAcento("a.b").test("axb"));
});

test("nome com várias palavras exige todas, em qualquer ordem", () => {
  const f = filtroPalavras("ownerName", "vitoria oliveira") as { $and: Record<string, RegExp>[] };
  assert.equal(f.$and.length, 2);
  assert.ok(f.$and.every((c) => c.ownerName.test("Vitória Borges de Oliveira")));
  assert.ok(filtroPalavras("ownerName", "vitoria").ownerName instanceof RegExp);
});

test("data do evento no fuso de Brasília", () => {
  const ev = { statusDetails: { timeLine: [{ startDate: "2026-08-20T00:39:00.000Z", endDate: "2026-08-20T01:39:00.000Z" }] } };
  assert.equal(dataEvento(ev), "19/08/2026");
  const dois = { statusDetails: { timeLine: [{ startDate: "2026-12-16T13:00:00Z", endDate: "2026-12-18T20:00:00Z" }] } };
  assert.equal(dataEvento(dois), "16/12 a 18/12/2026");
  assert.equal(dataEvento({}), "");
  assert.equal(dataOuCriacao({ createdAt: "2026-08-31T12:00:00Z" }), "criado em 31/08/2026");
});
