// Contas e acessos no login do DADG (Zitadel), pela API, com um token de serviço próprio do painel
// (PAINEL_ZITADEL_TOKEN: usuário de máquina com papel "Org User Manager" + "Project Grant/Owner" do projeto do painel).
// O convite não usa o e-mail do Zitadel: pedimos o código de senha (returnCode) e mandamos o nosso e-mail com a
// logo do DADG, com o link para https://www.dadg.com.br/entrar/nova-senha (tela do site).
import { ErroDadg } from "@/lib/erros";

export type ConfigZitadel = { url: string; token: string; projeto: string; site: string; papelAdmin: string; papelOperador: string };

export function configZitadel(): ConfigZitadel | null {
  const url = process.env.ZITADEL_API_URL || process.env.OIDC_ISSUER;
  const token = process.env.PAINEL_ZITADEL_TOKEN;
  const projeto = process.env.ZITADEL_PROJECT_ID;
  if (!url || !token || !projeto) return null;
  return {
    url: url.replace(/\/$/, ""),
    token,
    projeto,
    site: (process.env.ENTRAR_BASE_URL || process.env.STUDENT_SITE_URL || "https://www.dadg.com.br").replace(/\/$/, ""),
    papelAdmin: process.env.DADG_ADMIN_ROLE_NAME || "admin",
    papelOperador: process.env.DADG_OPERATOR_ROLE_NAME || "operador",
  };
}

function exigir() {
  const c = configZitadel();
  if (!c) throw new ErroDadg("DADG-EQP-103", undefined, 503);
  return c;
}

type Fetch = typeof fetch;
let fetchTeste: Fetch | null = null;
export function usarFetchDeTeste(f: Fetch | null) {
  fetchTeste = f;
}

async function chamar<T>(metodo: string, caminho: string, rotulo: string, corpo?: unknown): Promise<T> {
  const c = exigir();
  let r: Response;
  try {
    r = await (fetchTeste || fetch)(`${c.url}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      cache: "no-store",
    });
  } catch {
    console.error(`[zitadel] ${rotulo}: falha de rede`);
    throw new ErroDadg("DADG-EQP-101", "O login do DADG não respondeu.", 503);
  }
  const texto = await r.text();
  let j: Record<string, unknown> = {};
  try {
    j = texto ? JSON.parse(texto) : {};
  } catch {
    /* não JSON */
  }
  if (!r.ok) {
    const code = typeof j.code === "number" ? j.code : undefined;
    console.error(`[zitadel] ${rotulo}: HTTP ${r.status} code=${code ?? "-"}`);
    const e = new ErroDadg("DADG-USR-105", undefined, r.status === 409 || code === 6 ? 409 : 502) as ErroDadg & { http?: number; zcode?: number };
    e.http = r.status;
    e.zcode = code;
    throw e;
  }
  return j as T;
}

const enc = encodeURIComponent;

export type PessoaEquipe = {
  userId: string;
  grantId: string;
  nome: string;
  email: string;
  papeis: string[];
  papel: "admin" | "operator" | "outro";
  situacao: "ativo" | "convidado" | "bloqueado";
  ultimoAcesso: string | null;
};

export function papelDe(roleKeys: string[], c = exigir()): PessoaEquipe["papel"] {
  if (roleKeys.includes(c.papelAdmin)) return "admin";
  if (roleKeys.includes(c.papelOperador)) return "operator";
  return "outro";
}

type Grant = { id: string; userId: string; roleKeys?: string[]; displayName?: string; email?: string; userName?: string; state?: string; details?: { changeDate?: string } };

/** Pessoas com acesso ao projeto do painel. */
export async function listarEquipe(): Promise<PessoaEquipe[]> {
  const c = exigir();
  const r = await chamar<{ result?: Grant[] }>("POST", "/management/v1/users/grants/_search", "listar equipe", {
    query: { limit: 500 },
    queries: [{ projectIdQuery: { projectId: c.projeto } }],
  });
  const grants = r.result || [];
  const pessoas = await Promise.all(
    grants.map(async (g) => {
      let situacao: PessoaEquipe["situacao"] = "ativo";
      let ultimoAcesso: string | null = null;
      try {
        const u = await chamar<{ user?: { state?: string; human?: { passwordChanged?: string } } }>("GET", `/v2/users/${enc(g.userId)}`, "ler pessoa");
        const st = u.user?.state || "";
        situacao = /INITIAL/.test(st) ? "convidado" : /LOCKED|INACTIVE/.test(st) ? "bloqueado" : "ativo";
        ultimoAcesso = u.user?.human?.passwordChanged || null;
      } catch {
        /* sem detalhe, segue */
      }
      return {
        userId: g.userId,
        grantId: g.id,
        nome: g.displayName || g.userName || g.email || g.userId,
        email: g.email || g.userName || "",
        papeis: g.roleKeys || [],
        papel: papelDe(g.roleKeys || [], c),
        situacao,
        ultimoAcesso,
      };
    }),
  );
  return pessoas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function buscarPorEmail(email: string) {
  const r = await chamar<{ result?: Array<{ userId: string }> }>("POST", "/v2/users", "buscar por e-mail", {
    queries: [{ emailQuery: { emailAddress: email, method: "TEXT_QUERY_METHOD_EQUALS_IGNORE_CASE" } }],
  });
  return r.result?.[0]?.userId ?? null;
}

function separarNome(nome: string) {
  const partes = nome.trim().split(/\s+/);
  const givenName = partes.shift() || nome.trim();
  return { givenName, familyName: partes.join(" ") || givenName };
}

/**
 * Cria a conta (se ainda não existe) e devolve o link para definir a senha.
 * O e-mail fica como verificado porque só quem recebe o link na caixa consegue criar a senha.
 */
export async function criarContaComLink(d: { nome: string; email: string }) {
  const c = exigir();
  let userId = await buscarPorEmail(d.email);
  let nova = false;
  if (!userId) {
    const r = await chamar<{ userId: string }>("POST", "/v2/users/human", "criar conta", {
      username: d.email,
      profile: separarNome(d.nome),
      email: { email: d.email, isVerified: true },
    });
    userId = r.userId;
    nova = true;
  }
  const codigo = await chamar<{ verificationCode?: string }>("POST", `/v2/users/${enc(userId)}/password_reset`, "código de senha", { returnCode: {} });
  if (!codigo.verificationCode) throw new ErroDadg("DADG-USR-105", undefined, 502);
  const link = `${c.site}/entrar/nova-senha?userId=${enc(userId)}&code=${enc(codigo.verificationCode)}`;
  return { userId, nova, link };
}

/** Dá (ou troca) o papel no projeto do painel. */
export async function definirPapel(userId: string, papel: "admin" | "operator") {
  const c = exigir();
  const roleKeys = [papel === "admin" ? c.papelAdmin : c.papelOperador];
  const r = await chamar<{ result?: Grant[] }>("POST", "/management/v1/users/grants/_search", "ler acesso", {
    queries: [{ projectIdQuery: { projectId: c.projeto } }, { userIdQuery: { userId } }],
  });
  const atual = r.result?.[0];
  if (atual) {
    await chamar("PUT", `/management/v1/users/${enc(userId)}/grants/${enc(atual.id)}`, "trocar papel", { roleKeys });
    return atual.id;
  }
  const novo = await chamar<{ userGrantId: string }>("POST", `/management/v1/users/${enc(userId)}/grants`, "dar acesso", { projectId: c.projeto, roleKeys });
  return novo.userGrantId;
}

/** Tira o acesso ao painel (a conta DADG continua existindo). Recusa tirar o último administrador. */
export async function removerAcesso(userId: string, equipe?: PessoaEquipe[]) {
  const lista = equipe || (await listarEquipe());
  const pessoa = lista.find((p) => p.userId === userId);
  if (!pessoa) throw new ErroDadg("DADG-EQP-101", "Essa pessoa não tem mais acesso ao painel. Atualize a lista.", 404);
  if (pessoa.papel === "admin" && lista.filter((p) => p.papel === "admin").length <= 1) throw new ErroDadg("DADG-EQP-001", undefined, 409);
  await chamar("DELETE", `/management/v1/users/${enc(userId)}/grants/${enc(pessoa.grantId)}`, "tirar acesso");
  return pessoa;
}
