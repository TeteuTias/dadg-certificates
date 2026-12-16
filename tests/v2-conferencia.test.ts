import assert from "node:assert/strict";
import test from "node:test";
import { conferir, linhasOcupadas, temErro } from "../lib/v2/conferencia";
import { cnpjValido, contrasteBranco, validarSecao } from "../lib/v2/configuracoes";
import { gerarSenha, tokenSessaoCrm } from "../lib/v2/produtos";
import crypto from "node:crypto";

test("conferência: certificado certo passa", () => {
  const p = conferir({
    fundo: { frente: "fundo.png", frenteExiste: true },
    horas: "8 horas",
    linhas: [{ nome: "Vitor Virginio Barcelos", topo: "Certificamos que", base: "participou da II Jornada, com carga horária de 8 horas." }],
    estilos: { nome: { fontSize: "52px" }, caixa: { width: "1600px" } },
    assinaturas: [{ nome: "Gabriel Ramalho", coordenadoria: "CLEV", ativa: true }],
    coordenadoria: "CLEV",
  });
  assert.equal(temErro(p), false, JSON.stringify(p));
});

test("conferência: nome que não cabe, variável vazia, assinatura de outra coordenadoria e fundo ausente travam", () => {
  const p = conferir({
    fundo: { frente: "sumiu.png", frenteExiste: false },
    horas: "",
    variaveis: { evento: "" },
    linhas: [
      { nome: "Vitor Virginio Barcelos ".repeat(6), topo: "Olá {{curso}}" },
      { nome: "  " },
    ],
    estilos: { nome: { fontSize: "60px" }, caixa: { width: "1200px" } },
    assinaturas: [{ nome: "Gabriel Ramalho", coordenadoria: "CAES" }],
    coordenadoria: "CLEV",
  });
  const campos = p.filter((x) => x.nivel === "erro").map((x) => x.campo);
  for (const c of ["fundo", "horas", "{{evento}}", "nome", "texto", "assinatura"]) assert.ok(campos.includes(c), `faltou ${c}: ${campos}`);
  assert.ok(p.every((x) => x.codigo === "DADG-EMI-005"));
  assert.ok(p.some((x) => x.linha === 2));
});

test("conferência: palavra maior que a caixa é infinito", () => {
  assert.equal(linhasOcupadas("Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", 50, 300), Infinity);
  assert.equal(linhasOcupadas("Ana Maria", 50, 2000), 1);
});

test("configurações: CNPJ, contraste e períodos sobrepostos", () => {
  assert.equal(cnpjValido("11.222.333/0001-81"), true);
  assert.equal(cnpjValido("11.222.333/0001-82"), false);
  assert.ok(contrasteBranco("#02568A") >= 4.5);
  assert.ok(contrasteBranco("#FFE066") < 4.5);
  assert.throws(
    () => validarSecao("periodos", [{ nome: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }, { nome: "2027.1", inicio: "2026-12-10", fim: "2027-07-10" }]),
    (e: { codigo?: string }) => e.codigo === "DADG-CFG-004",
  );
  assert.throws(() => validarSecao("gestao", { inicio: "2027-01-01", fim: "2026-01-01" }), (e: { codigo?: string }) => e.codigo === "DADG-CFG-003");
  assert.throws(() => validarSecao("organizacao", { nome: "DADG", sigla: "DADG", corPrincipal: "#FFE066", corApoio: "#000000" }), (e: { codigo?: string }) => e.codigo === "DADG-CFG-002");
});

test("produtos: senha gerada em 4 blocos e token de sessão do CRM no formato que o CRM confere", () => {
  const s = gerarSenha();
  assert.match(s, /^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);
  const t = tokenSessaoCrm("segredo-de-teste", "id-admin", 1_000);
  const [d, sig] = t.split(".");
  const chave = crypto.createHash("sha256").update("estacao6-sessao:segredo-de-teste").digest();
  assert.equal(sig, crypto.createHmac("sha256", chave).update(d).digest("base64url"));
  assert.deepEqual(JSON.parse(Buffer.from(d, "base64url").toString()), { id: "id-admin", exp: 301_000 });
});
