import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { criarContaComLink, definirPapel } from "@/lib/v2/zitadel";
import { emailConvite, emailValido, enviarEmail } from "@/lib/v2/email";
import { ErroDadg } from "@/lib/erros";

/**
 * Criar usuário (tela Usuários): conta DADG nova com convite por e-mail para definir a senha em
 * https://www.dadg.com.br/entrar/nova-senha. papel "aluno" = só a conta; "painel" = também acesso de operador.
 */
export const POST = rotaV2("DADG-USR-105", async (request, ator) => {
  const { nome, email, papel, recado } = await corpoJson<{ nome?: string; email?: string; papel?: string; recado?: string }>(request);
  const mail = String(email || "").trim().toLowerCase();
  if (!nome || String(nome).trim().split(/\s+/).length < 2 || !mail) throw new ErroDadg("DADG-USR-003", undefined, 400);
  if (!emailValido(mail)) throw new ErroDadg("DADG-EQP-003", undefined, 400);
  const { userId, nova, link } = await criarContaComLink({ nome: String(nome).trim(), email: mail });
  if (papel === "painel") await definirPapel(userId, "operator");
  const envio = await enviarEmail(emailConvite({ nome: String(nome), email: mail, link, quem: ator.nome, recado: recado ? String(recado).slice(0, 400) : undefined, painel: papel === "painel" }));
  if (!envio.ok) return ok({ userId, nova, emailEnviado: false, codigo: "DADG-USR-104", mensagem: "Conta criada, mas o e-mail do convite não saiu. Use “Reenviar convite”." }, 201);
  return ok({ userId, nova, emailEnviado: true }, 201);
});
