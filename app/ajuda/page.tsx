import type { Metadata } from "next";
import { PoppinsFontLib } from "@/public/fonts/lib/Poppins";
import { CATEGORIAS_AJUDA, artigosVisiveis } from "@/lib/ajuda/artigos";
import { papelAjuda } from "./papel";
import ListaAjuda from "./ListaAjuda";
import "./ajuda.css";

export const metadata: Metadata = { title: "Ajuda · Certificados DADG" };
export const dynamic = "force-dynamic";

export default async function AjudaPage() {
  const artigos = artigosVisiveis(await papelAjuda());
  const comVideo = artigos.filter((artigo) => artigo.video).length;
  return (
    <main className="ajuda-page" style={PoppinsFontLib.style}>
      <div className="ajuda-shell">
        <header className="ajuda-hero">
          <span className="ajuda-badge">Central de Ajuda</span>
          <h1>Como usar o painel</h1>
          <p>
            Um passo a passo para cada função, na ordem em que o trabalho acontece. Assista ao vídeo ou siga o texto
            com as imagens.
          </p>
          <p className="ajuda-contagem">
            {artigos.length} {artigos.length === 1 ? "artigo" : "artigos"} · {comVideo} {comVideo === 1 ? "vídeo" : "vídeos"}
          </p>
        </header>
        <ListaAjuda artigos={artigos} categorias={[...CATEGORIAS_AJUDA]} />
      </div>
    </main>
  );
}
