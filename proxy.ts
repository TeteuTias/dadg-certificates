import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { middleware as authMiddleware } from "./lib/auth/oidc"
import GateKeeper from "./lib/security/gatekeeper"


/**
 * 
 * @abstract Nova autenticação, fazendo a autenticação dentro de cada roat
 */
export async function proxy(request: NextRequest) {
  const authRes = await authMiddleware(request);
  // /auth/login, /auth/callback e /auth/logout são respondidas pelo módulo de login
  if (request.nextUrl.pathname.startsWith("/auth")) {
    return authRes;
  }

  // Instancia o Keeper
  const keeper = new GateKeeper(request);

  // Veredito final de acesso (Auth + Permissões)
  const access = await keeper.validate();
  // Negado
  if (!access.authorized) {
    // Se for uma chamada de API, devolvemos JSON (401 ou 403)
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          success: false,
          error: access.message,
          code: access.code,
          // Categoria tecnica da falha (sem token/claims) para diagnostico.
          ...(access.reason ? { reason: access.reason } : {}),
          ...(access.expected ? { expected: access.expected } : {}),
        },
        { status: access.status || 401, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    // Operador de presença que cai em página exclusiva de administrador volta para a lista de eventos.
    // Só para a negativa por papel: outras recusas (ex.: origem inválida) seguem para /not-allowed.
    const isOperator =
      access.code === "ADMIN_ACCESS_DENIED" &&
      request.nextUrl.pathname !== "/presenca" &&
      (await keeper.identifyStaff())?.role === "operator";
    const base = process.env.APP_BASE_URL || request.nextUrl.origin; // atrás do Caddy a origem da requisição é interna
    let destination: URL;
    if (isOperator) destination = new URL("/presenca", base);
    else if (access.status === 403) {
      // Acesso negado diz qual área a pessoa tentou abrir.
      destination = new URL("/not-allowed", base);
      destination.searchParams.set("area", request.nextUrl.pathname);
    } else {
      // Tela de entrada do painel; volta para onde a pessoa estava depois de entrar.
      destination = new URL("/entrar", base);
      const volta = request.nextUrl.pathname + request.nextUrl.search;
      if (volta !== "/") destination.searchParams.set("volta", volta);
      if (request.cookies.getAll().some((c) => c.name.startsWith("dadg_admin_session"))) destination.searchParams.set("expirou", "1");
    }
    const response = NextResponse.redirect(destination);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  // 4. SE CHEGOU AQUI: Está validado, autenticado e (se necessário) autorizado.
  if (access.principal) authRes.headers.set("Cache-Control", "private, no-store");
  return authRes;
}
