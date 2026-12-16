import type { Metadata } from "next";
import ProdutoTela from "../Produto";

export const metadata: Metadata = { title: "E-mail do DADG" };

export default function Page() {
  return <ProdutoTela produto="email" />;
}
