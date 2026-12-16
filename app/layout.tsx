import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./v2/sistema.css";
import "./v2/telas.css";
import "./v2/shell.css";
import AppShell, { SCRIPT_TEMA } from "@/components/v2/AppShell";
import { SPRITE } from "@/components/v2/sprite";
import { ProvedorToasts } from "@/components/v2/toasts";
import { getSession } from "@/lib/auth/session";
import { staffRole } from "@/lib/security/isAdmin";

export const metadata: Metadata = {
  title: { default: "Painel DADG", template: "%s · Painel DADG" },
  description: "Painel de certificados, eventos e comunicação do DADG.",
  robots: { index: false, follow: false },
  icons: { icon: "/v2/dadg-simbolo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1015" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // O menu mostra só o que o papel da sessão pode acessar; a autorização de cada rota
  // continua sendo aplicada no proxy e nos handlers.
  const session = await getSession().catch(() => null);
  const role = staffRole(session?.user ?? null);
  const user = session?.user;

  return (
    <html lang="pt-BR" data-tema="claro" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="antialiased">
        <div hidden dangerouslySetInnerHTML={{ __html: SPRITE }} />
        {role ? (
          <AppShell conta={{ nome: user?.name || user?.email || "Equipe DADG", email: user?.email || "", papel: role }}>{children}</AppShell>
        ) : (
          <ProvedorToasts>{children}</ProvedorToasts>
        )}
      </body>
    </html>
  );
}
