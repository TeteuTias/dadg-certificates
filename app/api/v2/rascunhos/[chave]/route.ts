import { rotaV2, ok } from "@/lib/v2/rota";
import { apagarRascunho, lerRascunho, salvarRascunho } from "@/lib/v2/rascunhos";
import { ErroDadg } from "@/lib/erros";

type P = { chave: string };
const dono = (a: { id: string; email: string }) => a.id || a.email;

export const GET = rotaV2<P>("DADG-EMI-105", async (_r, ator, { chave }) => ok({ rascunho: await lerRascunho(dono(ator), chave) }));
export const PUT = rotaV2<P>("DADG-EMI-105", async (request, ator, { chave }) => {
  let dados: unknown;
  try {
    dados = (await request.json())?.dados;
  } catch {
    throw new ErroDadg("DADG-SIS-001", undefined, 400);
  }
  return ok(await salvarRascunho(dono(ator), chave, dados));
});
export const DELETE = rotaV2<P>("DADG-EMI-105", async (_r, ator, { chave }) => {
  await apagarRascunho(dono(ator), chave);
  return ok({ ok: true });
});
