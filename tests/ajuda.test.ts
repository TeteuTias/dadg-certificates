import assert from "node:assert/strict";
import test from "node:test";
import { API_ROUTE_MAP } from "../lib/security/route-policies";
import { arquivoDeMidiaValido, buscarArtigos, formatarDuracao, normalizarBusca, type ArtigoAjuda } from "../lib/ajuda/artigos";

const regra = (path: string, method = "GET") =>
  API_ROUTE_MAP.find((route) => new RegExp(route.path).test(path) && (!route.method || route.method === method));

test("ajuda: páginas e mídia liberadas para operador e administrador, e só elas", () => {
  for (const path of ["/ajuda", "/ajuda/criar-um-evento", "/api/v1/ajuda/midia/criar-um-evento.mp4", "/api/v1/ajuda/midia/criar-um-evento-1.webp"]) {
    const r = regra(path);
    assert.ok(r, path);
    assert.equal(r.isPublic ? null : r.authType, "operator", path);
    assert.equal(r.isPublic, false, path);
  }
  // nome de arquivo fora do padrão não cai na regra da ajuda
  for (const path of ["/api/v1/ajuda/midia/../segredo.mp4", "/api/v1/ajuda/midia/x.exe", "/ajuda/a/b"]) {
    { const r = regra(path); assert.notEqual(r && !r.isPublic ? r.authType : null, "operator", path); }
  }
  { const r = regra("/api/v1/ajuda/midia/x.mp4", "POST"); assert.notEqual(r && !r.isPublic ? r.authType : null, "operator"); }
});

test("ajuda: nome de mídia validado", () => {
  assert.ok(arquivoDeMidiaValido("criar-um-evento.mp4"));
  assert.ok(arquivoDeMidiaValido("criar-um-evento-3.webp"));
  for (const nome of ["../x.mp4", "a/b.mp4", "x.mp4.exe", "X.mp4", "-x.mp4", ".mp4", "x.png"]) assert.equal(arquivoDeMidiaValido(nome), false, nome);
});

test("ajuda: busca ignora acento e maiúscula e exige todas as palavras", () => {
  const artigo = (slug: string, titulo: string, palavras: string[] = []): ArtigoAjuda => ({
    slug, titulo, categoria: "Eventos", papel: "admin", resumo: "", palavras, passos: [{ texto: "Clique em Salvar" }],
  });
  const lista = [artigo("a", "Criar um evento", ["cronograma"]), artigo("b", "Registrar presença"), artigo("c", "Excluir certificado")];
  assert.equal(normalizarBusca("  PRESENÇA  Manual "), "presenca manual");
  assert.deepEqual(buscarArtigos(lista, "presenca").map((a) => a.slug), ["b"]);
  assert.deepEqual(buscarArtigos(lista, "Cronograma EVENTO").map((a) => a.slug), ["a"]);
  assert.deepEqual(buscarArtigos(lista, "cronograma presença").map((a) => a.slug), []);
  assert.equal(buscarArtigos(lista, "   ").length, 3);
  assert.equal(formatarDuracao(65.4), "1:05");
  assert.equal(formatarDuracao(0), null);
});
