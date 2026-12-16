import type { Metadata } from "next";
import Biblioteca from "../Biblioteca";

export const metadata: Metadata = { title: "Ligas da CLAM · Modelos" };

export default function Page() {
  return <Biblioteca clam />;
}
