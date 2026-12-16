// Início: números do momento e pendências que levam à tela certa. A sessão vem do servidor (nome e papel).
import { getSession } from "@/lib/auth/session";
import { staffRole } from "@/lib/security/isAdmin";
import Inicio from "./Inicio";

export default async function Page() {
  const session = await getSession().catch(() => null);
  const user = session?.user;
  const nome = (user?.name || user?.email || "").split(/[\s@]/)[0] || "";
  return <Inicio nome={nome} operador={staffRole(user ?? null) === "operator"} />;
}
