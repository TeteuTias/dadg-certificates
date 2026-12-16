import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { esvaziarLixeira } from "@/lib/v2/lixeira";

export const POST = rotaV2("DADG-LIX-103", async (request, ator) => {
  const { frase } = await corpoJson<{ frase?: string }>(request);
  return ok(await esvaziarLixeira(String(frase ?? ""), ator.email || ator.nome));
});
