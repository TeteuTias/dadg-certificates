import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { configZitadel, criarContaComLink, definirPapel, listarEquipe } from "@/lib/v2/zitadel";
import { emailConvite, emailValido, enviarEmail } from "@/lib/v2/email";
import { ErroDadg } from "@/lib/erros";

export const GET = rotaV2("DADG-EQP-101", async () => {
  if (!configZitadel()) return ok({ configurado: false, pessoas: [] });
  return ok({ configurado: true, pessoas: await listarEquipe() });
});

/** Convida para a equipe: cria a conta DADG se preciso, dá o papel e manda o e-mail com o link de senha. */
export const POST = rotaV2("DADG-EQP-101", async (request, ator) => {
  const { nome, email, papel, recado } = await corpoJson<{ nome?: string; email?: string; papel?: string; recado?: string }>(request);
  const mail = String(email || "").trim().toLowerCase();
  if (!emailValido(mail)) throw new ErroDadg("DADG-EQP-003", undefined, 400);
  if (!nome || String(nome).trim().length < 3) throw new ErroDadg("DADG-USR-003", undefined, 400);
  if (papel !== "admin" && papel !== "operator") throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const equipe = await listarEquipe();
  const ja = equipe.find((p) => p.email.toLowerCase() === mail);
  if (ja && ja.papel === papel) throw new ErroDadg("DADG-EQP-002", undefined, 409);
  const { userId, nova, link } = await criarContaComLink({ nome: String(nome).trim(), email: mail });
  await definirPapel(userId, papel);
  const envio = await enviarEmail(emailConvite({ nome: String(nome), email: mail, link, quem: ator.nome, recado: recado ? String(recado).slice(0, 400) : undefined, painel: true }));
  return ok({ userId, nova, emailEnviado: envio.ok, codigoEmail: envio.ok ? null : envio.codigo }, 201);
});
