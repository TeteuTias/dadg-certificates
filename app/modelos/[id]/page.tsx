import type { Metadata } from "next";
import DetalheModelo from "./DetalheModelo";

export const metadata: Metadata = { title: "Modelo" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetalheModelo id={id} />;
}
