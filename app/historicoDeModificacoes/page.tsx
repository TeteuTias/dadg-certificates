import type { Metadata } from "next";
import Historico from "./Historico";

export const metadata: Metadata = { title: "Histórico de modificações" };

export default function Page() {
  return <Historico />;
}
