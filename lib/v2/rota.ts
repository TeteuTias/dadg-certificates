// Molde das rotas /api/v2: autorização (route-policies + GateKeeper), conexão com o banco, ator da sessão e
// resposta de erro padronizada { codigo, mensagem, requestId }.
import type { NextRequest } from "next/server";
import { withRouteAccess } from "@/lib/security/route-access";
import GateKeeper from "@/lib/security/gatekeeper";
import { connectToDatabase } from "@/lib/mongodb";
import { comCodigo, ErroDadg, type Codigo } from "@/lib/erros";

export type Ator = { id: string; nome: string; email: string };
export type Contexto<P> = { params: Promise<P> };

export function rotaV2<P = Record<string, never>>(padrao: Codigo, handler: (request: NextRequest, ator: Ator, params: P) => Promise<Response>) {
  return withRouteAccess<Contexto<P>>(
    comCodigo(padrao, async (request: Request, ctx: Contexto<P>) => {
      const user = await new GateKeeper(request as NextRequest).identifyAdmin();
      if (!user) throw new ErroDadg("DADG-AUT-003", undefined, 403);
      await connectToDatabase();
      const ator = { id: String(user.sub || ""), nome: String(user.name || user.email || user.sub || ""), email: String(user.email || "") };
      return handler(request as NextRequest, ator, ctx?.params ? await ctx.params : ({} as P));
    }) as (request: NextRequest, ctx: Contexto<P>) => Promise<Response>,
  );
}

export async function corpoJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const j = await request.json();
    if (!j || typeof j !== "object") throw new Error();
    return j as T;
  } catch {
    throw new ErroDadg("DADG-SIS-001", undefined, 400);
  }
}

export const ok = (dados: unknown, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
