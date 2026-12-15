import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import { PoppinsFontLib } from "@/public/fonts/lib/Poppins";
import { artigosVisiveis, formatarDuracao, urlMidia } from "@/lib/ajuda/artigos";
import { papelAjuda } from "../papel";
import "../ajuda.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const artigo = artigosVisiveis("admin").find((item) => item.slug === slug);
  return { title: artigo ? `${artigo.titulo} · Ajuda` : "Ajuda · Certificados DADG" };
}

export default async function ArtigoAjudaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const artigos = artigosVisiveis(await papelAjuda());
  const i = artigos.findIndex((item) => item.slug === slug);
  if (i < 0) notFound();
  const artigo = artigos[i];
  const anterior = artigos[i - 1];
  const proximo = artigos[i + 1];
  const duracao = formatarDuracao(artigo.duracao);

  return (
    <main className="ajuda-page" style={PoppinsFontLib.style}>
      <article className="ajuda-shell ajuda-artigo">
        <Link href="/ajuda" className="ajuda-voltar">
          <ArrowLeft size={16} /> Central de Ajuda
        </Link>
        <header className="ajuda-artigo-topo">
          <span className="ajuda-badge">
            {artigo.categoria} · {i + 1} de {artigos.length}
          </span>
          <h1>{artigo.titulo}</h1>
          <p>{artigo.resumo}</p>
        </header>

        {artigo.video && (
          <section className="ajuda-video" aria-label="Vídeo do passo a passo">
            <video
              controls
              preload="metadata"
              playsInline
              poster={artigo.poster ? urlMidia(artigo.poster) : undefined}
              src={urlMidia(artigo.video)}
            />
            {duracao && <small>Vídeo · {duracao}</small>}
          </section>
        )}

        <section className="ajuda-passos" aria-label="Passo a passo em texto">
          <h2>Passo a passo</h2>
          <ol>
            {artigo.passos.map((passo, n) => (
              <li key={n}>
                <span className="ajuda-passo-numero">{n + 1}</span>
                <div>
                  <p>{passo.texto}</p>
                  {passo.imagem && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urlMidia(passo.imagem)} alt={`Tela do passo ${n + 1}: ${passo.texto}`} loading="lazy" width={1440} height={900} />
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {!!artigo.dicas?.length && (
          <aside className="ajuda-dicas">
            <h2>
              <Lightbulb size={18} /> Bom saber
            </h2>
            <ul>
              {artigo.dicas.map((dica, n) => (
                <li key={n}>{dica}</li>
              ))}
            </ul>
          </aside>
        )}

        <nav className="ajuda-navegacao" aria-label="Outros artigos">
          {anterior ? (
            <Link href={`/ajuda/${anterior.slug}`}>
              <small><ArrowLeft size={14} /> Anterior</small>
              <strong>{anterior.titulo}</strong>
            </Link>
          ) : <span />}
          {proximo && (
            <Link href={`/ajuda/${proximo.slug}`} className="is-proximo">
              <small>Próximo <ArrowRight size={14} /></small>
              <strong>{proximo.titulo}</strong>
            </Link>
          )}
        </nav>
      </article>
    </main>
  );
}
