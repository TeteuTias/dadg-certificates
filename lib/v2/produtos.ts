// Produtos DADG administrados pelo painel: CRM WhatsApp (crm.dadg.com.br) e E-mail (Stalwart, webmail.dadg.com.br).
// Os dois rodam na mesma VPS; o painel fala com eles pela rede local, com as credenciais em variáveis de ambiente
// (docs/v2-variaveis.md). Senhas novas são geradas aqui, mostradas uma vez na tela e nunca gravadas nem logadas.
import crypto from "node:crypto";
import { ErroDadg } from "@/lib/erros";

type Fetch = typeof fetch;
let fetchTeste: Fetch | null = null;
export function usarFetchDeTesteProdutos(f: Fetch | null) {
  fetchTeste = f;
}
const f = (...a: Parameters<Fetch>) => (fetchTeste || fetch)(...a);

/** 16 caracteres em 4 blocos (ex.: k7Qp-2mXa-9TzR-c4Wn), sem caracteres ambíguos. */
export function gerarSenha() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(16);
  const s = Array.from(bytes, (b) => abc[b % abc.length]).join("");
  return s.match(/.{4}/g)!.join("-");
}

// ---------------------------------------------------------------- CRM WhatsApp

export type ConfigCrm = { api: string; token: string; site: string };
export function configCrm(): ConfigCrm | null {
  const api = process.env.CRM_API_URL;
  const token = process.env.CRM_ADMIN_TOKEN;
  if (!api || !token) return null;
  return { api: api.replace(/\/$/, ""), token, site: (process.env.CRM_SITE_URL || "https://crm.dadg.com.br").replace(/\/$/, "") };
}
const exigirCrm = () => configCrm() || (() => { throw new ErroDadg("DADG-PRD-105", undefined, 503); })();

export type UsuarioCrm = { id: string; nome: string; email: string; papel: string; status: string; criado?: string };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Token de sessão do CRM assinado com a chave derivada do ADMIN_TOKEN (mesmo formato que o CRM emite no login). */
export function tokenSessaoCrm(adminToken: string, idAdmin: string, agora = Date.now()) {
  const chave = crypto.createHash("sha256").update(`estacao6-sessao:${adminToken}`).digest();
  const d = b64url(JSON.stringify({ id: idAdmin, exp: agora + 5 * 60_000 }));
  return `${d}.${crypto.createHmac("sha256", chave).update(d).digest("base64url")}`;
}

async function crm<T>(metodo: string, caminho: string, rotulo: string, corpo?: unknown, sessao?: string): Promise<T> {
  const c = exigirCrm();
  let r: Response;
  try {
    r = await f(`${c.api}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${sessao || c.token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    console.error(`[crm] ${rotulo}: sem resposta`);
    throw new ErroDadg("DADG-PRD-101", undefined, 503);
  }
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    console.error(`[crm] ${rotulo}: HTTP ${r.status}`);
    if (r.status === 409) throw new ErroDadg("DADG-PRD-002", undefined, 409);
    if (r.status === 400 || r.status === 403 || r.status === 404) throw new ErroDadg("DADG-PRD-004", typeof j.erro === "string" ? j.erro : undefined, 400);
    throw new ErroDadg("DADG-PRD-101", undefined, 502);
  }
  return j as T;
}

export async function listarCrm(): Promise<UsuarioCrm[]> {
  const r = await crm<{ usuarios?: UsuarioCrm[] } | UsuarioCrm[]>("GET", "/izi/usuarios", "listar");
  const lista = Array.isArray(r) ? r : r.usuarios || [];
  return lista.map((u) => ({ id: String(u.id), nome: u.nome, email: u.email, papel: u.papel, status: u.status, criado: u.criado }));
}

async function sessaoAdmin() {
  const c = exigirCrm();
  const admin = (await listarCrm()).find((u) => u.papel === "admin" && u.status === "ativo");
  if (!admin) throw new ErroDadg("DADG-PRD-101", "O CRM não tem administrador ativo para autorizar a mudança.", 502);
  return tokenSessaoCrm(c.token, admin.id);
}

/** Cria a pessoa já ativa (POST /equipe do CRM, autorizado como um administrador ativo). */
export async function criarCrm(d: { nome: string; email: string; papel: string }) {
  const senha = gerarSenha();
  await crm("POST", "/equipe", "criar", { nome: d.nome, email: d.email, papel: d.papel || "atendente", senha }, await sessaoAdmin());
  return { senha };
}

export async function senhaCrm(id: string) {
  const senha = gerarSenha();
  await crm("PATCH", `/equipe/${encodeURIComponent(id)}`, "senha", { senha }, await sessaoAdmin());
  return { senha };
}

/** Apaga a pessoa do CRM (as conversas dela voltam para a fila). O CRM recusa apagar o último administrador. */
export async function apagarCrm(id: string) {
  await crm("DELETE", `/equipe/${encodeURIComponent(id)}`, "apagar", undefined, await sessaoAdmin());
}

// ---------------------------------------------------------------- E-mail (Stalwart)

export type ConfigEmail = { api: string; usuario: string; senha: string; webmail: string; dominio: string; protegidas: string[] };
export function configEmail(): ConfigEmail | null {
  const api = process.env.STALWART_API_URL;
  const usuario = process.env.STALWART_ADMIN_USUARIO;
  const senha = process.env.STALWART_ADMIN_SENHA;
  if (!api || !usuario || !senha) return null;
  return {
    api: api.replace(/\/$/, ""),
    usuario,
    senha,
    webmail: (process.env.WEBMAIL_URL || "https://webmail.dadg.com.br").replace(/\/$/, ""),
    dominio: process.env.EMAIL_DOMINIO || "dadg.com.br",
    protegidas: (process.env.EMAIL_CONTAS_SISTEMA || "admin,postmaster,nao-responda,ouvidoria,abuse,dmarc").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  };
}
const exigirEmail = () => configEmail() || (() => { throw new ErroDadg("DADG-PRD-105", undefined, 503); })();

export type Caixa = { id: string; nome: string; endereco: string; descricao: string; usadoBytes: number; criada: string | null; sistema: boolean };

async function jmap<T>(calls: unknown[], rotulo: string): Promise<T[]> {
  const c = exigirEmail();
  let r: Response;
  try {
    r = await f(`${c.api}/jmap`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${c.usuario}:${c.senha}`).toString("base64")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ using: ["urn:ietf:params:jmap:core", "urn:stalwart:jmap"], methodCalls: calls }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    console.error(`[email] ${rotulo}: sem resposta`);
    throw new ErroDadg("DADG-PRD-102", undefined, 503);
  }
  if (!r.ok) {
    console.error(`[email] ${rotulo}: HTTP ${r.status}`);
    throw new ErroDadg("DADG-PRD-102", undefined, 502);
  }
  const j = (await r.json()) as { methodResponses?: [string, T, string][] };
  const resp = j.methodResponses || [];
  const erro = resp.find(([nome]) => nome === "error");
  if (erro) {
    console.error(`[email] ${rotulo}: ${(erro[1] as { type?: string }).type || "erro"}`);
    throw new ErroDadg("DADG-PRD-102", undefined, 502);
  }
  return resp.map(([, corpo]) => corpo);
}

type ContaJmap = { id: string; name: string; domainId?: string; emailAddress?: string; description?: string; usedDiskQuota?: number; createdAt?: string; "@type"?: string };

async function dominioId(c = exigirEmail()) {
  const [r] = await jmap<{ list: { id: string; name: string }[] }>([["x:Domain/get", { accountId: "d", ids: null }, "0"]], "domínios");
  const d = r.list.find((x) => x.name === c.dominio);
  if (!d) throw new ErroDadg("DADG-PRD-102", `Domínio ${c.dominio} não encontrado no servidor de e-mail.`, 502);
  return d.id;
}

export async function listarCaixas(): Promise<Caixa[]> {
  const c = exigirEmail();
  const [r] = await jmap<{ list: ContaJmap[] }>(
    [["x:Account/get", { accountId: "d", ids: null, properties: ["name", "domainId", "emailAddress", "description", "usedDiskQuota", "createdAt", "@type"] }, "0"]],
    "listar caixas",
  );
  return r.list
    .filter((a) => (a["@type"] || "User") === "User")
    .map((a) => {
      const endereco = a.emailAddress || (a.name.includes("@") ? a.name : `${a.name}@${c.dominio}`);
      const local = endereco.split("@")[0].toLowerCase();
      return { id: a.id, nome: a.name, endereco, descricao: a.description || "", usadoBytes: a.usedDiskQuota || 0, criada: a.createdAt || null, sistema: c.protegidas.includes(local) };
    })
    .sort((a, b) => a.endereco.localeCompare(b.endereco));
}

export function validarLocal(local: string) {
  return /^[a-z0-9](?:[a-z0-9._-]{0,40}[a-z0-9])?$/.test(local);
}

export async function criarCaixa(d: { local: string; nome: string }) {
  const c = exigirEmail();
  const local = d.local.trim().toLowerCase();
  if (!validarLocal(local) || !d.nome.trim()) throw new ErroDadg("DADG-PRD-004", undefined, 400);
  if (c.protegidas.includes(local)) throw new ErroDadg("DADG-PRD-005", undefined, 409);
  if ((await listarCaixas()).some((x) => x.endereco.split("@")[0].toLowerCase() === local)) throw new ErroDadg("DADG-PRD-001", undefined, 409);
  const senha = gerarSenha();
  const [r] = await jmap<{ created?: Record<string, { id: string }>; notCreated?: Record<string, unknown> }>(
    [
      [
        "x:Account/set",
        {
          accountId: "d",
          create: {
            n: {
              "@type": "User",
              name: local,
              domainId: await dominioId(c),
              description: d.nome.trim().slice(0, 120),
              roles: { "@type": "User" },
              permissions: { "@type": "Inherit" },
              credentials: { 0: { "@type": "Password", secret: senha } },
            },
          },
        },
        "0",
      ],
    ],
    "criar caixa",
  );
  if (!r.created?.n) throw new ErroDadg("DADG-PRD-102", "O servidor de e-mail recusou a caixa nova.", 502);
  return { endereco: `${local}@${c.dominio}`, senha };
}

async function caixaPorId(id: string) {
  const cx = (await listarCaixas()).find((x) => x.id === id);
  if (!cx) throw new ErroDadg("DADG-PRD-004", "Caixa não encontrada. Atualize a lista.", 404);
  return cx;
}

export async function senhaCaixa(id: string) {
  await caixaPorId(id);
  const senha = gerarSenha();
  const [r] = await jmap<{ updated?: Record<string, unknown>; notUpdated?: Record<string, unknown> }>(
    [["x:Account/set", { accountId: "d", update: { [id]: { credentials: { 0: { "@type": "Password", secret: senha } } } } }, "0"]],
    "senha caixa",
  );
  if (!r.updated || !(id in r.updated)) throw new ErroDadg("DADG-PRD-104", undefined, 502);
  return { senha };
}

/** Apagar caixa apaga as mensagens no servidor de e-mail: o painel pede a frase e não deixa apagar conta do sistema. */
export async function apagarCaixa(id: string) {
  const cx = await caixaPorId(id);
  if (cx.sistema) throw new ErroDadg("DADG-PRD-005", undefined, 409);
  const [r] = await jmap<{ destroyed?: string[] }>([["x:Account/set", { accountId: "d", destroy: [id] }, "0"]], "apagar caixa");
  if (!r.destroyed?.includes(id)) throw new ErroDadg("DADG-PRD-102", "O servidor de e-mail não apagou a caixa.", 502);
  return cx;
}
