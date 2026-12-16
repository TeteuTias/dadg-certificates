// Erros com código DADG-ÁREA-NNN (catálogo em lib/erros/catalogo.ts, tela "Códigos de erro").
// Resposta da API: { codigo, mensagem, requestId } (e "error" com a mesma mensagem, para as telas antigas).
// Log: uma linha com o código e o requestId; nunca dados pessoais nem segredos.
import { CATALOGO, type Codigo, type CodigoDadg } from "./catalogo";
export type { Codigo, CodigoDadg };

const PORCODIGO = new Map(CATALOGO.map((c) => [c.codigo, c]));

export function infoCodigo(codigo: string): CodigoDadg | undefined {
  return PORCODIGO.get(codigo);
}

/** ID da requisição: o que veio do Caddy (X-Request-Id) ou um novo. */
export function requestIdDe(request?: Request | null): string {
  const doCabecalho = request?.headers.get("x-request-id")?.trim();
  if (doCabecalho && /^[A-Za-z0-9._-]{6,80}$/.test(doCabecalho)) return doCabecalho;
  return crypto.randomUUID();
}

/** Status HTTP padrão pela faixa do número: 001-099 = 400, 100-199 = 500. */
export function statusPadrao(codigo: string) {
  const n = Number(codigo.slice(-3));
  return n >= 100 ? 500 : 400;
}

/** Tira do texto técnico o que pode ser dado pessoal ou segredo antes de ir ao log. */
export function limparDetalhe(detalhe: unknown): string {
  const t = detalhe instanceof Error ? `${detalhe.name}: ${detalhe.message}` : typeof detalhe === "string" ? detalhe : detalhe === undefined ? "" : JSON.stringify(detalhe);
  return t
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "<cpf>")
    .replace(/(senha|password|secret|token|authorization)["':= ]+[^\s,"'}]+/gi, "$1=<oculto>")
    .slice(0, 400);
}

export function registrarErro(codigo: string, requestId: string, detalhe?: unknown, rota?: string) {
  const d = limparDetalhe(detalhe);
  console.error(`[${codigo}] req=${requestId}${rota ? ` rota=${rota}` : ""}${d ? ` ${d}` : ""}`);
}

export type OpcoesErro = {
  status?: number;
  /** texto para a pessoa; sem ele usa o título do catálogo */
  mensagem?: string;
  request?: Request | null;
  requestId?: string;
  /** detalhe técnico só para o log */
  detalhe?: unknown;
  extra?: Record<string, unknown>;
};

export function erroApi(codigo: Codigo, opcoes: OpcoesErro = {}) {
  const info = PORCODIGO.get(codigo);
  const requestId = opcoes.requestId || requestIdDe(opcoes.request);
  const mensagem = opcoes.mensagem || info?.titulo || "Erro";
  const status = opcoes.status || statusPadrao(codigo);
  const rota = opcoes.request ? new URL(opcoes.request.url).pathname : undefined;
  registrarErro(codigo, requestId, opcoes.detalhe ?? (status >= 500 ? mensagem : ""), rota);
  return Response.json(
    { codigo, mensagem, error: mensagem, requestId, ...(opcoes.extra || {}) },
    { status, headers: { "Cache-Control": "private, no-store", "X-Request-Id": requestId } },
  );
}

/** Erro lançado dentro de serviços e convertido em resposta pelo handler. */
export class ErroDadg extends Error {
  constructor(public codigo: Codigo, mensagem?: string, public status?: number, public extra?: Record<string, unknown>) {
    super(mensagem || PORCODIGO.get(codigo)?.titulo || codigo);
  }
}

/** Envolve um handler: ErroDadg vira { codigo, mensagem }; qualquer outro erro vira o código de sistema dado. */
export function comCodigo<C>(padrao: Codigo, handler: (request: Request, ctx: C) => Promise<Response>) {
  return async (request: Request, ctx: C): Promise<Response> => {
    try {
      return await handler(request, ctx);
    } catch (e) {
      if (e instanceof ErroDadg) return erroApi(e.codigo, { status: e.status, mensagem: e.message, request, extra: e.extra, detalhe: e.status && e.status >= 500 ? e : undefined });
      const banco = e instanceof Error && /Mongo|ECONNREFUSED|timed out|ServerSelection/i.test(`${e.name} ${e.message}`);
      return erroApi(banco ? "DADG-BD-101" : padrao, { request, detalhe: e, status: banco ? 503 : 500 });
    }
  };
}
