import type { Metadata } from "next";
import CodigosDeErro from "./CodigosDeErro";

export const metadata: Metadata = { title: "Códigos de erro" };

export default function Page() {
  return <CodigosDeErro />;
}
