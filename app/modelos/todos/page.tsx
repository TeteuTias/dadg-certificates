import type { Metadata } from "next";
import Todos from "./Todos";

export const metadata: Metadata = { title: "Todos os fundos · Modelos" };

export default function Page() {
  return <Todos />;
}
