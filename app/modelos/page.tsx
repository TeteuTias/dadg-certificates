import type { Metadata } from "next";
import Biblioteca from "./Biblioteca";

export const metadata: Metadata = { title: "Modelos de certificado" };

export default function Page() {
  return <Biblioteca />;
}
