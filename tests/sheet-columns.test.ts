import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBulkRows,
  detectSheetColumns,
  isTemplateId,
  matchSheetHeader,
} from "../lib/certificates/sheet-columns";

test("cabeçalho em qualquer caixa ou acento acha cada coluna", () => {
  assert.deepEqual(
    matchSheetHeader(["Nome completo", "CPF", "E-mail", "Primeiro texto", "Segundo texto", "Carga Horária"]),
    { ownerName: 0, ownerCpf: 1, ownerEmail: 2, frontTopperText: 3, frontBottomText: 4, certificateHours: 5 },
  );
  assert.deepEqual(
    matchSheetHeader(["EMAIL DO AUTOR", "NOME DO AUTOR PRINCIPAL", "cpf", "Texto superior", "Texto inferior"]),
    { ownerEmail: 0, ownerName: 1, ownerCpf: 2, frontTopperText: 3, frontBottomText: 4 },
  );
  assert.deepEqual(matchSheetHeader(["Participante", "Documento"]), {});
});

test("planilha sem cabeçalho conhecido segue a ordem antiga: nome, CPF, e-mail", () => {
  const { columns, fromHeader } = detectSheetColumns(["Participante", "Documento", "Contato", "Outra"]);
  assert.equal(fromHeader, false);
  assert.deepEqual(columns, { ownerName: 0, ownerCpf: 1, ownerEmail: 2 });
  // Só com o nome: CPF e e-mail ausentes, como antes.
  assert.deepEqual(detectSheetColumns(["Participante"]).columns, { ownerName: 0 });
});

test("texto da própria linha vale mais que o do passo de configuração", () => {
  const header = ["NOME COMPLETO", "CPF", "EMAIL", "PRIMEIRO TEXTO", "SEGUNDO TEXTO"];
  const { columns } = detectSheetColumns(header);
  const { rows, errors } = buildBulkRows(
    [
      ["Ana Souza", "52998224725", "ana@x.com", "Certificamos que", "apresentou o pôster A"],
      ["Bruno Lima", "11144477735", "bruno@x.com", "", "apresentou oralmente o trabalho B"],
      ["", "", "", "", ""],
    ],
    columns,
    { frontTopperText: "Padrão", frontBottomText: "nunca usado", certificateHours: "" },
  );
  assert.deepEqual(errors, []);
  assert.equal(rows.length, 2, "linha em branco não vira certificado");
  assert.equal(rows[0].frontTopperText, "Certificamos que");
  assert.equal(rows[0].frontBottomText, "apresentou o pôster A");
  assert.equal(rows[1].frontTopperText, "Padrão", "célula vazia usa o texto do passo 2");
  assert.equal(rows[1].frontBottomText, "apresentou oralmente o trabalho B");
  assert.equal(rows[0].certificateHours, "0", "sem carga horária não trava o lote");
});

test("carga horária vem da linha, depois do passo 2", () => {
  const { columns } = detectSheetColumns(["Nome", "CPF", "Email", "Horas"]);
  const { rows } = buildBulkRows(
    [
      ["Ana", "1", "a@x.com", "4h"],
      ["Bia", "2", "b@x.com", ""],
    ],
    columns,
    { certificateHours: "8" },
  );
  assert.deepEqual(rows.map((r) => r.certificateHours), ["4h", "8"]);
});

test("linha sem nome, CPF ou e-mail aponta a linha da tabela", () => {
  const { columns } = detectSheetColumns(["Nome", "CPF", "Email"]);
  const { rows, errors } = buildBulkRows(
    [
      ["Ana", "1", "a@x.com"],
      ["", "2", "b@x.com"],
      ["Caio", "", ""],
    ],
    columns,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(errors, ["Linha 3: nome em branco.", "Linha 4: CPF, e-mail em branco."]);
});

test("arquivo do certificado só aceita o ID do upload", () => {
  assert.equal(isTemplateId("65f1a2b3c4d5e6f708192a3b"), true);
  assert.equal(isTemplateId("1CIEPS.png"), false);
  assert.equal(isTemplateId(""), false);
});

test("rota do lote grava o texto de cada linha e não exige carga horária", async () => {
  const { loadIsolated } = await import("./helpers/isolated");
  const sheet = await import("../lib/certificates/sheet-columns");
  const inserted: Record<string, unknown>[][] = [];
  const route = loadIsolated("app/api/put/createManyCertificates/route.ts", {
    "@/lib/security/route-access": { withRouteAccess: (handler: unknown) => handler },
    "@/lib/mongodb": { connectToDatabase: async () => undefined },
    "@/lib/models/CertificateModel": {
      insertMany: async (docs: Record<string, unknown>[]) => {
        inserted.push(docs);
        return docs;
      },
    },
    "@/lib/certificates/sheet-columns": sheet,
    mongodb: await import("bson"),
  });
  const post = (body: unknown) =>
    route.POST({ json: async () => body } as never) as Promise<Response>;
  const base = {
    eventId: "507f1f77bcf86cd799439011",
    eventName: "Congresso",
    frontText: "",
    bottomText: "",
    hours: "",
    isReady: "true",
    path: "",
  };

  const ok = await post({
    ...base,
    table: [
      ["Nome completo", "CPF", "E-mail", "Primeiro texto", "Segundo texto"],
      ["Ana", "52998224725", "ana@x.com", "Certificamos que", "apresentou o pôster A"],
      ["Bruno", "11144477735", "bruno@x.com", "Certificamos que", "apresentou oralmente o trabalho B"],
    ],
  });
  assert.equal(ok.status, 200);
  assert.equal(inserted.length, 1);
  assert.deepEqual(
    inserted[0].map((d) => [d.ownerName, d.frontBottomText, d.certificateHours, d.isReady, d.certificatePath]),
    [
      ["Ana", "apresentou o pôster A", "0", true, undefined],
      ["Bruno", "apresentou oralmente o trabalho B", "0", true, undefined],
    ],
  );

  const badPath = await post({ ...base, path: "1CIEPS.png", table: [["Nome"], ["Ana"]] });
  assert.equal(badPath.status, 400);
  const badRow = await post({ ...base, table: [["Nome", "CPF", "Email"], ["", "1", "a@x.com"]] });
  assert.equal(badRow.status, 400);
  assert.match((await badRow.json()).message, /Linha 2: nome em branco/);
  assert.equal(inserted.length, 1, "lote com erro não grava nada");
});
