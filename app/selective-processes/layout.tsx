import type { ReactNode } from "react";

// A casca v2 (AppShell) já envolve a página; o fundo escuro do v1 (clam-admin.css) saiu.
export default function SelectiveProcessesLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
