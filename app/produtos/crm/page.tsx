import type { Metadata } from "next";
import ProdutoTela from "../Produto";

export const metadata: Metadata = { title: "CRM WhatsApp" };

export default function Page() {
  return <ProdutoTela produto="crm" />;
}
