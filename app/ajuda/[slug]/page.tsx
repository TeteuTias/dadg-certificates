// Artigo da Central de Ajuda: vídeo, passo a passo com prints, dica, anterior/próximo na ordem do trabalho
// e relacionados da mesma categoria. Operador só abre os artigos do papel dele.
import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Cartao, Icone, TopoPagina } from "@/components/v2/ui";
import { NaoEncontrado } from "@/components/v2/estados";
import { artigosVisiveis, formatarDuracao, urlMidia } from "@/lib/ajuda/artigos";
import { papelAjuda } from "../papel";
import "./artigo.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const artigo = artigosVisiveis("admin").find((item) => item.slug === slug);
  return { title: artigo ? `${artigo.titulo} · Ajuda` : "Ajuda" };
}

const duracaoLonga = (s?: number) => {
  if (!s) return null;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return m ? `${m} min${r ? ` ${r} s` : ""}` : `${r} s`;
};

export default async function ArtigoAjudaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const papel = await papelAjuda();
  const artigos = artigosVisiveis(papel);
  const i = artigos.findIndex((item) => item.slug === slug);
  if (i < 0)
    return (
      <div className="pagina">
        <NaoEncontrado titulo="Artigo não encontrado" texto="O link pode estar errado ou o artigo mudou de nome. Procure pelo assunto na Central de Ajuda." voltar={["Voltar à Central de Ajuda", "/ajuda"]} codigo="DADG-SIS-004" />
      </div>
    );
  const artigo = artigos[i];
  const anterior = artigos[i - 1];
  const proximo = artigos[i + 1];
  const relacionados = artigos.filter((a) => a.categoria === artigo.categoria && a.slug !== artigo.slug).slice(0, 3);
  const dur = duracaoLonga(artigo.duracao);

  return (
    <div className="pagina">
      <TopoPagina
        titulo={artigo.titulo}
        trilha={[["Painel", "/"], ["Ajuda", "/ajuda"], [artigo.categoria]]}
        desc={`${artigo.categoria}${dur ? ` · vídeo de ${dur}` : ""} · artigo ${i + 1} de ${artigos.length}`}
      />
      <div className="colunas" style={{ ["--lado" as string]: "280px" }}>
        <div className="pilha pilha--6">
          <p className="apoio">{artigo.resumo}</p>
          {artigo.video ? (
            <section aria-label="Vídeo do passo a passo">
              <video className="art-video" controls preload="metadata" playsInline poster={artigo.poster ? urlMidia(artigo.poster) : undefined} src={urlMidia(artigo.video)} />
              {formatarDuracao(artigo.duracao) ? <small className="pequeno fraco">Vídeo · {formatarDuracao(artigo.duracao)}</small> : null}
            </section>
          ) : null}
          <section id="passos" aria-label="Passo a passo em texto">
            <h2 style={{ marginBottom: 14 }}>Passo a passo</h2>
            <ol className="pilha" style={{ gap: 14 }}>
              {artigo.passos.map((p, n) => (
                <li key={n} className="linha" style={{ alignItems: "flex-start", gap: 12 }}>
                  <b className="num art-passo">{n + 1}</b>
                  <div style={{ paddingTop: 2, minWidth: 0 }}>
                    <span>{p.texto}</span>
                    {p.imagem ? (
                      <figure className="passo-print">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={urlMidia(p.imagem)} alt={`Tela do passo ${n + 1}: ${p.texto}`} loading="lazy" width={1440} height={900} />
                      </figure>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {artigo.dicas?.length ? (
            <Aviso icone="info">
              <strong>Bom saber:</strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18, listStyle: "disc" }}>
                {artigo.dicas.map((d, n) => (
                  <li key={n}>{d}</li>
                ))}
              </ul>
            </Aviso>
          ) : null}
          <nav className="art-nav" aria-label="Outros artigos na ordem do trabalho">
            {anterior ? (
              <Link href={`/ajuda/${anterior.slug}`}>
                <small>
                  <Icone nome="seta-esquerda" tam={12} />
                  Anterior · {i} de {artigos.length}
                </small>
                <span>{anterior.titulo}</span>
              </Link>
            ) : (
              <span />
            )}
            {proximo ? (
              <Link href={`/ajuda/${proximo.slug}`}>
                <small>
                  Próximo · {i + 2} de {artigos.length}
                  <Icone nome="seta-direita" tam={12} />
                </small>
                <span>{proximo.titulo}</span>
              </Link>
            ) : null}
          </nav>
        </div>
        <div className="pilha">
          {relacionados.length ? (
            <Cartao titulo="Relacionados">
              <ul className="pilha pilha--2">
                {relacionados.map((r) => (
                  <li key={r.slug}>
                    <Link href={`/ajuda/${r.slug}`} className="pequeno" style={{ color: "var(--acento-texto)", display: "inline-block", minHeight: 24, lineHeight: "24px" }}>
                      {r.titulo}
                    </Link>
                  </li>
                ))}
              </ul>
            </Cartao>
          ) : null}
          <Cartao titulo="Não achou o que precisava?">
            <p className="pequeno apoio">
              Procure por outra palavra na{" "}
              <Link href="/ajuda" style={{ color: "var(--acento-texto)" }}>
                Central de Ajuda
              </Link>
              . Se aparecer um código de erro, ele está explicado em{" "}
              {papel === "admin" ? (
                <Link href="/codigos-de-erro" style={{ color: "var(--acento-texto)" }}>
                  Códigos de erro
                </Link>
              ) : (
                "Códigos de erro (peça a um administrador)"
              )}
              .
            </p>
          </Cartao>
        </div>
      </div>
    </div>
  );
}
