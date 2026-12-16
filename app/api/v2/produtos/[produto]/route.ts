import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { configCrm, configEmail, criarCaixa, criarCrm, listarCaixas, listarCrm } from "@/lib/v2/produtos";
import { emailValido } from "@/lib/v2/email";
import { ErroDadg } from "@/lib/erros";

type P = { produto: string };

export const GET = rotaV2<P>("DADG-PRD-101", async (_r, _a, { produto }) => {
  if (produto === "crm") {
    const c = configCrm();
    if (!c) return ok({ configurado: false, link: "https://crm.dadg.com.br", itens: [] });
    return ok({ configurado: true, link: c.site, itens: await listarCrm() });
  }
  if (produto === "email") {
    const c = configEmail();
    if (!c) return ok({ configurado: false, link: "https://webmail.dadg.com.br", itens: [] });
    return ok({ configurado: true, link: c.webmail, dominio: c.dominio, itens: await listarCaixas() });
  }
  throw new ErroDadg("DADG-SIS-001", undefined, 404);
});

/** Cria pessoa no CRM ({ nome, email, papel }) ou caixa de e-mail ({ local, nome }). A senha volta uma vez só. */
export const POST = rotaV2<P>("DADG-PRD-101", async (request, _a, { produto }) => {
  const b = await corpoJson<{ nome?: string; email?: string; papel?: string; local?: string }>(request);
  if (produto === "crm") {
    const email = String(b.email || "").trim().toLowerCase();
    if (!emailValido(email) || !String(b.nome || "").trim()) throw new ErroDadg("DADG-PRD-004", undefined, 400);
    const papel = ["admin", "gerente", "atendente"].includes(String(b.papel)) ? String(b.papel) : "atendente";
    const { senha } = await criarCrm({ nome: String(b.nome).trim(), email, papel });
    return ok({ email, senha }, 201);
  }
  if (produto === "email") return ok(await criarCaixa({ local: String(b.local || ""), nome: String(b.nome || "") }), 201);
  throw new ErroDadg("DADG-SIS-001", undefined, 404);
});
