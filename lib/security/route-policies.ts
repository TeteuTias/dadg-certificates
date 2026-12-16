export type ProtectedAuthType = "student" | "admin" | "operator";

export type RouteConfig = {
  path: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  allowedOrigins?: string[];
} & (
    | { isPublic: true; authType?: never }
    | { isPublic: false; authType: ProtectedAuthType }
  );

const compactOrigins = (...values: Array<string | undefined>) =>
  [...new Set(values.filter((value): value is string => Boolean(value)).map((value) => value.replace(/\/$/, "")))];

const ADMIN_ORIGINS = compactOrigins(
  "http://localhost:3000",
  "https://certificados.dadg.com.br",
  process.env.APP_BASE_URL,
  ...(process.env.ADMIN_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()),
);

const STUDENT_ORIGINS = compactOrigins(
  "http://localhost:3001",
  "https://dadg.com.br",
  "https://www.dadg.com.br",
  "https://dadg.imepac.edu.br",
  ...(process.env.STUDENT_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()),
);

const admin = (path: string, method?: RouteConfig["method"]): RouteConfig => ({
  path,
  method,
  isPublic: false,
  authType: "admin",
  allowedOrigins: ADMIN_ORIGINS,
});

/**
 * Lista de presença: administrador ou operador de presença (role restrita).
 * Só o que a operação da porta precisa; o restante do painel segue em `admin`.
 */
const operator = (path: string, method?: RouteConfig["method"]): RouteConfig => ({
  path,
  method,
  isPublic: false,
  authType: "operator",
  allowedOrigins: ADMIN_ORIGINS,
});

const student = (path: string, method?: RouteConfig["method"]): RouteConfig => ({
  path,
  method,
  isPublic: false,
  authType: "student",
  allowedOrigins: STUDENT_ORIGINS,
});

const publicGet = (path: string): RouteConfig => ({ path, method: "GET", isPublic: true });

/**
 * Notificacoes de servicos externos (Mercado Pago). Nao ha sessao nem token do
 * nosso Auth0 nessas chamadas; a autenticidade e verificada dentro do handler,
 * que confere a assinatura e consulta o pagamento na API do Mercado Pago.
 */
const publicWebhook = (path: string): RouteConfig => ({ path, method: "POST", isPublic: true });

/**
 * Rotas ordenadas do contrato mais específico para o mais abrangente.
 * Qualquer rota ausente continua negada por padrão no GateKeeper.
 */
export const API_ROUTE_MAP: RouteConfig[] = [
  { path: "^/_next/", isPublic: true },
  { path: "^/auth(/.*)?$", isPublic: true },
  { path: "^/not-allowed$", isPublic: true },
  { path: "^/entrar$", isPublic: true },
  { path: "^/v2/.+\\.(png|woff2)$", isPublic: true },
  {
    path: "^/api/selective-processes/checkout$",
    method: "POST",
    isPublic: false,
    authType: "student",
    allowedOrigins: STUDENT_ORIGINS,
  },
  // Webhooks do Mercado Pago - precisam responder sem autenticacao.
  publicWebhook("^/api/selective-processes/webhook$"),
  publicWebhook("^/api/admin/selective-processes/payments/webhook$"),

  // Processos seletivos - autosservico do candidato no site do aluno.
  student("^/api/v1/selective-processes/[0-9a-fA-F]{24}/me$", "GET"),
  student("^/api/v1/selective-processes/[0-9a-fA-F]{24}/checkout$", "POST"),
  student("^/api/v1/selective-processes/[0-9a-fA-F]{24}/checkout/replace$", "POST"),
  student("^/api/v1/selective-processes/[0-9a-fA-F]{24}/leagues$", "POST"),

  publicWebhook("^/api/events/webhook$"),
  publicGet("^/api/cron/reconcile-payments$"),
  publicGet("^/api/cron/purge-certificates$"),
  publicGet("^/api/v1/home-stats$"),
  student("^/api/v1/user/certificates$", "GET"),
  student("^/api/v1/user/certificates/claims$", "POST"),
  student("^/api/v1/user/certificates/link$", "POST"),
  admin("^/api/v1/admin/events/[0-9a-fA-F]{24}/template$", "GET"),
  admin("^/api/v1/admin/events/[0-9a-fA-F]{24}/certificates$", "GET"),
  admin("^/api/v1/admin/events/[0-9a-fA-F]{24}/certificates$", "POST"),
  admin("^/api/v1/admin/certificate-claims$", "GET"),
  admin("^/api/v1/admin/certificate-claims/[^/]+$", "PATCH"),
  admin("^/api/v1/admin/ouvidoria$", "GET"),
  admin("^/api/v1/admin/ouvidoria/[0-9a-fA-F]{24}$", "PATCH"),
  admin("^/api/v1/admin/ouvidoria/[0-9a-fA-F]{24}/anexo$", "GET"),
  admin("^/api/v1/events/[0-9a-fA-F]{24}/certificates$"),
  admin("^/api/v1/events/[0-9a-fA-F]{24}/payments/[0-9a-fA-F]{24}/reconcile$", "POST"),
  admin("^/api/v1/events/[0-9a-fA-F]{24}/registration/[0-9a-fA-F]{24}/cancel$", "POST"),
  admin("^/api/v1/admin/event-payments$", "GET"),
  admin("^/event-payments$"),
  // Autosserviço autenticado do aluno.
  student("^/api/v1/user/profile/summary$", "GET"),
  student("^/api/v1/user/profile$", "GET"),
  student("^/api/v1/user/profile$", "PUT"),
  student("^/api/v1/events/[0-9a-fA-F]{24}/registration/?$", "GET"),
  student("^/api/v1/events/[0-9a-fA-F]{24}/registration/?$", "POST"),
  student("^/api/v1/events/[0-9a-fA-F]{24}/registration/?$", "DELETE"),
  student("^/api/v1/events/user/(me|[0-9a-fA-F]{24})$", "GET"),
  student("^/api/v1/blog/bookmarks$", "GET"),
  student("^/api/v1/blog/posts/[^/]+/interactions/me$", "GET"),
  student("^/api/v1/blog/posts/[^/]+/(like|bookmark)$", "POST"),
  student("^/api/v1/blog/posts/[^/]+/comments$", "POST"),

  // Gestão de perfis e operações administrativas.
  admin("^/api/admin/selective-processes/selection-processes/[0-9a-fA-F]{24}/reports/(summary|export|template)$", "GET"),
  admin("^/api/admin/selective-processes/selection-processes/[0-9a-fA-F]{24}/reports/(settings|preview|confirm)$", "POST"),
  admin("^/api/v1/admin/profiles/query$", "POST"),
  admin("^/api/v1/admin/profiles/[0-9a-fA-F]{24}$", "GET"),
  admin("^/api/v1/admin/profiles/[0-9a-fA-F]{24}$", "PATCH"),
  operator("^/api/v1/ajuda/midia/[a-z0-9][a-z0-9-]{0,80}\\.(mp4|webp|jpg)$", "GET"),
  operator("^/api/v1/events/attendance$", "GET"),
  operator("^/api/v1/events/[0-9a-fA-F]{24}/participants$", "GET"),
  operator("^/api/v1/events/[0-9a-fA-F]{24}/participants$", "POST"),
  operator("^/api/v1/events/[0-9a-fA-F]{24}/checkin/scan$", "POST"),
  operator("^/api/v1/events/[0-9a-fA-F]{24}/registration/[0-9a-fA-F]{24}/checkin$", "PATCH"),
  operator("^/api/v1/events/[0-9a-fA-F]{24}/walkin$", "POST"),
  admin("^/api/v1/events/closedForRegistration/[0-9]{4}-[0-9]{2}$", "GET"),
  admin("^/api/v1/blog/admin(/.*)?$"),
  admin("^/api/v1/warnings$", "POST"),
  admin("^/api/v1/settings$", "PUT"),
  admin("^/api/v1/test$"),

  // Painel v2 (só administrador). Cada handler ainda confere o papel e devolve { codigo, mensagem }.
  admin("^/api/v2/(busca|contadores|dashboard)$", "GET"),
  admin("^/api/v2/lixeira$", "GET"),
  admin("^/api/v2/lixeira$", "POST"),
  admin("^/api/v2/lixeira/(restaurar|apagar|esvaziar)$", "POST"),
  admin("^/api/v2/rascunhos/[a-z0-9:_-]{1,80}$"),
  admin("^/api/v2/liberacao/[0-9a-fA-F]{24}$", "GET"),
  admin("^/api/v2/liberacao/[0-9a-fA-F]{24}$", "POST"),
  admin("^/api/v2/modelos(/[0-9a-fA-F]{24})?$"),
  admin("^/api/v2/assinaturas(/[0-9a-fA-F]{24})?$"),
  admin("^/api/v2/equipe(/[0-9]{6,30})?$"),
  admin("^/api/v2/usuarios/convite$", "POST"),
  admin("^/api/v2/produtos/(crm|email)$", "GET"),
  admin("^/api/v2/produtos/(crm|email)$", "POST"),
  admin("^/api/v2/produtos/(crm|email)/[A-Za-z0-9._@-]{1,120}$", "DELETE"),
  admin("^/api/v2/produtos/(crm|email)/[A-Za-z0-9._@-]{1,120}/senha$", "POST"),
  admin("^/api/v2/configuracoes(/testar)?$"),
  admin("^/api/v2/conferencia$", "POST"),

  publicGet("^/api/public/certificates/[0-9a-fA-F]{24}/pdf$"),
  // Leitura pública preservada.
  publicGet("^/api/v1/certificates/[^/]+/(download|scan|template)$"),
  publicGet("^/api/v1/certificates/[^/]+$"),
  publicGet("^/api/v1/certificates$"),
  publicGet("^/api/v1/leagues/[^/]+$"),
  publicGet("^/api/v1/leagues$"),
  publicGet("^/api/v1/events/openForRegistration/[0-9]{4}-[0-9]{2}$"),
  publicGet("^/api/v1/events/calendar$"),
  publicGet("^/api/v1/events/[0-9a-fA-F]{24}$"),
  publicGet("^/api/v1/events$"),
  publicGet("^/api/v1/blog/posts$"),
  publicGet("^/api/v1/blog/posts/by-slug/[^/]+$"),
  publicGet("^/api/v1/blog/posts/[^/]+$"),
  publicGet("^/api/v1/blog/posts/[^/]+/comments$"),
  publicGet("^/api/v1/selective-processes$"),
  publicGet("^/api/v1/selective-processes/[0-9a-fA-F]{24}$"),
  publicGet("^/api/v1/settings$"),

  // Fallbacks de escrita/gestão, posicionados depois das leituras públicas.
  admin("^/api/v1/certificates"),
  admin("^/api/v1/leagues"),
  admin("^/api/v1/events"),

  // Painel administrativo do blog (paginas) - restrito a administradores.
  admin("^/blog(/.*)?$"),

  // APIs legadas e páginas do aplicativo administrativo.
  admin("^/api/(get|put|delete)/.*$"),

  // selective-processes (ADM) - garante autorização para endpoints desse módulo
  admin("^/api/admin/selective-processes/selection-processes(/.*)?$", "GET"),
  admin("^/api/admin/selective-processes/selection-processes(/.*)?$", "POST"),
  admin("^/api/admin/selective-processes/selection-processes(/.*)?$", "PUT"),
  admin("^/api/admin/selective-processes/selection-processes(/.*)?$", "DELETE"),
  admin("^/api/admin/selective-processes/applications/[0-9a-fA-F]{24}/(scores|final-status)$", "PUT"),
  admin("^/api/admin/selective-processes/payments/[0-9a-fA-F]{24}/reconcile$", "POST"),
  admin("^/api/admin/selective-processes/payments/session$", "POST"),
  admin("^/api/admin/selective-processes/applications/[0-9a-fA-F]{24}/ticket$", "POST"),
  admin("^/api/admin/selective-processes/tickets/[0-9a-fA-F]{24}/payment-status$", "PUT"),

  // selective-processes (páginas) - protege a UI do ADM
  admin("^/selective-processes(/.*)?$"),

  // selective-processes (checkout) - liberado para user e admin
  // Permite que usuários logados (student) e admin acessem o endpoint de checkout.
  // Páginas da lista de presença, antes da regra ampla do painel administrativo.
  // Central de Ajuda: administrador e operador (cada um vê só os artigos do seu papel).
  operator("^/ajuda(/[a-z0-9-]+)?$"),
  operator("^/presenca$"),
  operator("^/todosEventos/[0-9a-fA-F]{24}/presenca$"),
  admin("^/$"),
  admin("^/(certificate-claims|ouvidoria|createCertificate|criarEvento|historicoDeModificacoes|Avisos|todosCertificados|todosEventos|Silvio|configuracoes|usuarios|dashboard|modelos|lixeira|equipe|codigos-de-erro|produtos)(/.*)?$"),
  admin("^/teste$"),
  admin("^/Silvio\\.png$"),
];
