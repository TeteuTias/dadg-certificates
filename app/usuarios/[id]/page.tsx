import type { Metadata } from "next";
import Usuario from "./Usuario";

export const metadata: Metadata = { title: "Perfil do aluno" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Usuario id={id} />;
}
