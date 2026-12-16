import type { Metadata } from "next";
import { TopoPagina } from "@/components/v2/ui";
import { CATEGORIAS_AJUDA, artigosVisiveis } from "@/lib/ajuda/artigos";
import { papelAjuda } from "./papel";
import CentralAjuda from "./CentralAjuda";

export const metadata: Metadata = { title: "Central de Ajuda" };
export const dynamic = "force-dynamic";

export default async function AjudaPage() {
  const papel = await papelAjuda();
  const artigos = artigosVisiveis(papel);
  const comVideo = artigos.filter((a) => a.video).length;
  return (
    <div className="pagina">
      <TopoPagina
        titulo="Central de Ajuda"
        trilha={[["Painel", "/"], ["Ajuda"]]}
        desc="Passo a passo em vídeo e em texto de cada função do painel."
        aoLado={
          <span className="etiqueta">
            {artigos.length} {artigos.length === 1 ? "artigo" : "artigos"} · {comVideo} {comVideo === 1 ? "vídeo" : "vídeos"}
          </span>
        }
      />
      <CentralAjuda artigos={artigos} categorias={[...CATEGORIAS_AJUDA]} operador={papel === "operador"} />
    </div>
  );
}
