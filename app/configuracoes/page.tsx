import type { Metadata } from "next";
import Configuracoes from "./Configuracoes";
import { ABAS_CFG, type AbaCfg } from "./abas";

export const metadata: Metadata = { title: "Configurações" };

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const valida: AbaCfg = ABAS_CFG.some((a) => a.id === aba) ? (aba as AbaCfg) : "geral";
  return <Configuracoes aba={valida} />;
}
