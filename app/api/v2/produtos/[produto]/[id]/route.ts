import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { apagarCaixa, apagarCrm } from "@/lib/v2/produtos";
import { ErroDadg } from "@/lib/erros";

type P = { produto: string; id: string };

/** Apagar pede a frase "APAGAR" (no CRM as conversas voltam para a fila; no e-mail as mensagens somem). */
export const DELETE = rotaV2<P>("DADG-PRD-101", async (request, _a, { produto, id }) => {
  const { frase } = await corpoJson<{ frase?: string }>(request);
  if (frase !== "APAGAR") throw new ErroDadg("DADG-LIX-001", undefined, 400);
  if (produto === "crm") {
    await apagarCrm(id);
    return ok({ ok: true });
  }
  if (produto === "email") {
    const cx = await apagarCaixa(id);
    return ok({ ok: true, endereco: cx.endereco });
  }
  throw new ErroDadg("DADG-SIS-001", undefined, 404);
});
