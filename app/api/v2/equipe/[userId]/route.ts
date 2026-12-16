import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { definirPapel, listarEquipe, removerAcesso } from "@/lib/v2/zitadel";
import { guardarNaLixeira, DIAS_LIXEIRA } from "@/lib/v2/lixeira";
import { ErroDadg } from "@/lib/erros";

type P = { userId: string };

/** Troca o papel: { papel: "admin" | "operator" }. Recusa rebaixar o último administrador. */
export const PATCH = rotaV2<P>("DADG-EQP-101", async (request, _ator, { userId }) => {
  const { papel } = await corpoJson<{ papel?: string }>(request);
  if (papel !== "admin" && papel !== "operator") throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const equipe = await listarEquipe();
  const pessoa = equipe.find((p) => p.userId === userId);
  if (!pessoa) throw new ErroDadg("DADG-EQP-101", "Essa pessoa não tem mais acesso ao painel. Atualize a lista.", 404);
  if (pessoa.papel === papel) throw new ErroDadg("DADG-EQP-102", undefined, 409);
  if (pessoa.papel === "admin" && equipe.filter((p) => p.papel === "admin").length <= 1) throw new ErroDadg("DADG-EQP-001", undefined, 409);
  await definirPapel(userId, papel);
  return ok({ ok: true });
});

/** Tira o acesso ao painel; fica na lixeira por 7 dias (restaurar devolve o mesmo papel). */
export const DELETE = rotaV2<P>("DADG-EQP-101", async (_request, ator, { userId }) => {
  if (userId === ator.id) throw new ErroDadg("DADG-EQP-001", "Você não pode tirar o seu próprio acesso.", 409);
  const pessoa = await removerAcesso(userId);
  const entrada = await guardarNaLixeira("equipe", userId, { userId, nome: pessoa.nome, email: pessoa.email, papel: pessoa.papel }, ator.email || ator.nome);
  return ok({ entrada, dias: DIAS_LIXEIRA });
});
