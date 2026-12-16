// Chamadas do painel ao servidor: erro sempre com { codigo, mensagem } para mostrar o código com Copiar.
export class ErroApi extends Error {
  constructor(public mensagem: string, public codigo: string | null, public status: number, public dados?: Record<string, unknown>) {
    super(mensagem);
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...resto } = init || {};
  let r: Response;
  try {
    r = await fetch(url, {
      ...resto,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(resto.headers || {}) },
      body: json !== undefined ? JSON.stringify(json) : resto.body,
      cache: "no-store",
    });
  } catch {
    throw new ErroApi("Sem conexão com o servidor.", typeof navigator !== "undefined" && !navigator.onLine ? null : "DADG-SIS-101", 0);
  }
  const texto = await r.text();
  let dados: Record<string, unknown> = {};
  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {
    /* resposta não-JSON */
  }
  if (!r.ok) {
    const codigo = typeof dados.codigo === "string" ? dados.codigo : r.status === 401 ? "DADG-AUT-001" : r.status === 403 ? "DADG-AUT-002" : r.status >= 500 ? "DADG-SIS-101" : null;
    const mensagem = (dados.mensagem as string) || (dados.error as string) || (dados.message as string) || (r.status === 401 ? "Sua sessão expirou." : r.status === 403 ? "Sem permissão para isso." : "Não foi possível concluir.");
    throw new ErroApi(mensagem, codigo, r.status, dados);
  }
  return dados as T;
}

export const erroDe = (e: unknown) => (e instanceof ErroApi ? e : new ErroApi(e instanceof Error ? e.message : "Erro inesperado", null, 0));
