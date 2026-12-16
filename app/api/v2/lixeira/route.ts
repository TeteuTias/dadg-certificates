import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { listarLixeira, moverParaLixeira, TIPOS, DIAS_LIXEIRA } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

export const GET = rotaV2("DADG-LIX-101", async (request) => {
  const u = new URL(request.url);
  const tipo = u.searchParams.get("tipo") || undefined;
  const busca = (u.searchParams.get("q") || "").slice(0, 80) || undefined;
  const itens = await listarLixeira({ tipo, busca });
  return ok({ itens, dias: DIAS_LIXEIRA, tipos: Object.entries(TIPOS).map(([id, d]) => ({ id, rotulo: d.rotulo })).concat([{ id: "certificado", rotulo: "Certificado" }]) });
});

/** Manda um item para a lixeira: { tipo, id }. Devolve o id da entrada (para o Desfazer). */
export const POST = rotaV2("DADG-LIX-104", async (request, ator) => {
  const { tipo, id } = await corpoJson<{ tipo?: string; id?: string }>(request);
  if (typeof tipo !== "string" || typeof id !== "string" || !id) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const entrada = await moverParaLixeira(tipo, id, ator.email || ator.nome);
  return ok({ entrada, dias: DIAS_LIXEIRA });
});
