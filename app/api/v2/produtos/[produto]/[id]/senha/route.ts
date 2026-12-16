import { rotaV2, ok } from "@/lib/v2/rota";
import { senhaCaixa, senhaCrm } from "@/lib/v2/produtos";
import { ErroDadg } from "@/lib/erros";

type P = { produto: string; id: string };

/** Gera senha nova e devolve uma vez só (a tela mostra com botão Copiar). */
export const POST = rotaV2<P>("DADG-PRD-104", async (_r, _a, { produto, id }) => {
  if (produto === "crm") return ok(await senhaCrm(id));
  if (produto === "email") return ok(await senhaCaixa(id));
  throw new ErroDadg("DADG-SIS-001", undefined, 404);
});
