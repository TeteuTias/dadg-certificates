import { getSession } from "@/lib/auth/session";
import { staffRole } from "@/lib/security/isAdmin";
import type { PapelAjuda } from "@/lib/ajuda/artigos";

/** Papel de quem está vendo a Central de Ajuda (o acesso em si já foi conferido no proxy). */
export async function papelAjuda(): Promise<PapelAjuda | null> {
  const session = await getSession().catch(() => null);
  const role = staffRole(session?.user ?? null);
  return role === "admin" ? "admin" : role === "operator" ? "operador" : null;
}
