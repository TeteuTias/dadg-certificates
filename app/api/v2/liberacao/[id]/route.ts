import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { iniciarLiberacao, progressoLiberacao, reenviarFalhos } from "@/lib/v2/liberacao";
import { ErroDadg } from "@/lib/erros";

type P = { id: string };

/** Progresso da fila de liberação e dos e-mails do evento. */
export const GET = rotaV2<P>("DADG-CRT-101", async (_request, _ator, { id }) => ok(await progressoLiberacao(id)));

/** { acao: "liberar", emailAuto } inicia ou retoma; { acao: "reenviar" } devolve os e-mails que falharam à fila. */
export const POST = rotaV2<P>("DADG-CRT-102", async (request, ator, { id }) => {
  const corpo = await corpoJson<{ acao?: string; emailAuto?: boolean }>(request);
  if (corpo.acao === "reenviar") return ok({ reenviados: await reenviarFalhos(id) });
  if (corpo.acao !== "liberar") throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const filaId = await iniciarLiberacao(id, { ator: ator.id || ator.email, emailAuto: corpo.emailAuto !== false });
  return ok({ filaId, progresso: await progressoLiberacao(id) }, 202);
});
