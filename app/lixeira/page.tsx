import type { Metadata } from "next";
import Lixeira from "./Lixeira";

export const metadata: Metadata = { title: "Lixeira" };

export default function Page() {
  return <Lixeira />;
}
