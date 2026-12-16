import type { Metadata } from "next";
import Assinaturas from "./Assinaturas";

export const metadata: Metadata = { title: "Assinaturas · Modelos" };

export default function Page() {
  return <Assinaturas />;
}
