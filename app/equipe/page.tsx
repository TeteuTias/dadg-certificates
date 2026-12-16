import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import Equipe from "./Equipe";

export const metadata: Metadata = { title: "Equipe e acessos" };

export default async function Page() {
  const session = await getSession().catch(() => null);
  return <Equipe eu={{ id: String(session?.user?.sub || ""), email: String(session?.user?.email || "") }} />;
}
