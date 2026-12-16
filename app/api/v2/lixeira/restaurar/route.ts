import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { restaurarDaLixeira } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

export const POST = rotaV2("DADG-LIX-102", async (request, ator) => {
  const { id } = await corpoJson<{ id?: string }>(request);
  if (typeof id !== "string" || !id) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  return ok(await restaurarDaLixeira(id, ator.email || ator.nome));
});
