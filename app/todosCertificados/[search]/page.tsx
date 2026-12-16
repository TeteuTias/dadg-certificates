"use client";

import { use } from "react";
import ListaCertificados from "../ListaCertificados";

/** /todosCertificados/<id do evento ou termo>: abre a lista já filtrada; "allCertificates" mostra todos. */
export default function Page({ params }: { params: Promise<{ search: string }> }) {
  const slug = decodeURIComponent(use(params).search);
  return <ListaCertificados key={slug} filtroInicial={slug !== "allCertificates" ? slug : ""} />;
}
