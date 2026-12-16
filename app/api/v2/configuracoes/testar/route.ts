import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { testar, type Integracao } from "@/lib/v2/conexoes";
import { emailTeste, emailValido, enviarEmail } from "@/lib/v2/email";
import { ErroDadg } from "@/lib/erros";

const VALIDAS: Integracao[] = ["banco", "armazenamento", "smtp", "login", "crm", "email"];

/** { integracao } testa a conexão; { integracao: "smtp", para } também manda um e-mail de teste. */
export const POST = rotaV2("DADG-CFG-104", async (request) => {
  const { integracao, para } = await corpoJson<{ integracao?: string; para?: string }>(request);
  if (!VALIDAS.includes(integracao as Integracao)) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  if (integracao === "smtp" && para) {
    if (!emailValido(para)) throw new ErroDadg("DADG-CFG-006", undefined, 400, { campo: "para" });
    const r = await enviarEmail(emailTeste(para));
    return ok(r.ok ? { ok: true, detalhe: "E-mail de teste enviado." } : { ok: false, codigo: r.codigo === "DADG-MAIL-104" ? r.codigo : "DADG-MAIL-106", detalhe: "O envio de teste falhou." });
  }
  return ok(await testar(integracao as Integracao));
});
