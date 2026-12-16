import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { apagarAgora } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

// "Apagar agora" só para administrador (rotaV2 exige o papel) e com a frase digitada.
export const POST = rotaV2("DADG-LIX-103", async (request, ator) => {
  const { id, frase } = await corpoJson<{ id?: string; frase?: string }>(request);
  if (typeof id !== "string" || !id) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  await apagarAgora(id, String(frase ?? ""), ator.email || ator.nome);
  return ok({ ok: true });
});
