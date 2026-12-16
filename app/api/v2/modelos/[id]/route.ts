import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { editarModelo, modeloEmUso, urlArquivo, MODELOS } from "@/lib/v2/biblioteca";
import { moverParaLixeira, DIAS_LIXEIRA } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

type P = { id: string };

/** Imagem do modelo (para a miniatura), servida pelo painel. */
export const GET = rotaV2<P>("DADG-MOD-103", async (_r, _a, { id }) => {
  const r = await fetch(await urlArquivo(MODELOS, id));
  if (!r.ok) throw new ErroDadg("DADG-MOD-103", undefined, 502);
  return new Response(r.body, {
    headers: { "Content-Type": r.headers.get("content-type") || "image/jpeg", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
});

export const PATCH = rotaV2<P>("DADG-MOD-101", async (request, _a, { id }) => {
  await editarModelo(id, await corpoJson(request));
  return ok({ ok: true });
});

export const DELETE = rotaV2<P>("DADG-LIX-104", async (_r, ator, { id }) => {
  const n = await modeloEmUso(id);
  if (n > 0) throw new ErroDadg("DADG-MOD-001", `Este modelo é usado por ${n} evento(s). Troque o fundo desses eventos antes de apagar.`, 409);
  return ok({ entrada: await moverParaLixeira("modelo", id, ator.email || ator.nome), dias: DIAS_LIXEIRA });
});
