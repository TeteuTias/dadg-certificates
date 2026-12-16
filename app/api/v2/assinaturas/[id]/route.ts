import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { editarAssinatura, urlArquivo, ASSINATURAS } from "@/lib/v2/biblioteca";
import { moverParaLixeira, DIAS_LIXEIRA } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

type P = { id: string };

export const GET = rotaV2<P>("DADG-MOD-103", async (_r, _a, { id }) => {
  const r = await fetch(await urlArquivo(ASSINATURAS, id));
  if (!r.ok) throw new ErroDadg("DADG-MOD-103", undefined, 502);
  return new Response(r.body, { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
});

export const PATCH = rotaV2<P>("DADG-MOD-101", async (request, _a, { id }) => {
  await editarAssinatura(id, await corpoJson(request));
  return ok({ ok: true });
});

export const DELETE = rotaV2<P>("DADG-LIX-104", async (_r, ator, { id }) =>
  ok({ entrada: await moverParaLixeira("assinatura", id, ator.email || ator.nome), dias: DIAS_LIXEIRA }),
);
