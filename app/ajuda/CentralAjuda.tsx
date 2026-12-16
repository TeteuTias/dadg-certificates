"use client";
// Central de Ajuda: busca no topo, categorias ao lado (com a quantidade) e a lista de artigos.
// O operador de presença vê só os artigos dele (o filtro por papel é feito no servidor).
import Link from "next/link";
import { useMemo, useState } from "react";
import { Aviso, Botao, Busca, Icone, Selecao } from "@/components/v2/ui";
import { Vazio } from "@/components/v2/estados";
import { buscarArtigos, formatarDuracao, type ArtigoAjuda } from "@/lib/ajuda/artigos";

function Item({ a, meta }: { a: ArtigoAjuda; meta: string }) {
  return (
    <Link className="lista__item" href={`/ajuda/${a.slug}`}>
      <span className="lista__icone">
        <Icone nome={a.video ? "avancar" : "arquivo"} tam={16} />
      </span>
      <div className="cresce" style={{ minWidth: 0 }}>
        <div className="lista__titulo">{a.titulo}</div>
        <div className="lista__meta">{meta}</div>
      </div>
      <span className="pequeno fraco num">{formatarDuracao(a.duracao) || "texto"}</span>
    </Link>
  );
}

export default function CentralAjuda({ artigos, categorias, operador }: { artigos: ArtigoAjuda[]; categorias: string[]; operador: boolean }) {
  const [consulta, setConsulta] = useState("");
  const [cat, setCat] = useState("");
  const achados = useMemo(() => buscarArtigos(artigos, consulta), [artigos, consulta]);
  const usadas = categorias.filter((c) => artigos.some((a) => a.categoria === c));
  const contagem = (c: string) => artigos.filter((a) => a.categoria === c).length;
  const grupos = (cat ? [cat] : usadas).map((c) => ({ c, itens: artigos.filter((a) => a.categoria === c) })).filter((g) => g.itens.length);

  return (
    <>
      <div style={{ maxWidth: 620, marginBottom: 28 }}>
        <Busca valor={consulta} aoMudar={setConsulta} ph="O que você quer fazer? Ex.: liberar certificados" />
      </div>
      {operador ? (
        <div style={{ marginBottom: 24 }}>
          <Aviso icone="cadeado">
            <strong>Você entra como Operador de presença.</strong> O menu mostra só Presença e a ajuda mostra só o que você usa. Precisa de outra área? Peça a um administrador.
          </Aviso>
        </div>
      ) : null}
      <div className="colunas colunas--esq" style={{ ["--lado" as string]: "240px" }}>
        <nav className="so-computador" aria-label="Categorias da ajuda" style={{ position: "sticky", top: 16, alignSelf: "start" }}>
          <div className="pilha pilha--2" style={{ gap: 2 }}>
            <button type="button" className="lateral__item" aria-current={!cat && !consulta ? "page" : undefined} onClick={() => (setCat(""), setConsulta(""))}>
              <span className="lateral__rotulo">Todas</span>
              <span className="lateral__contador">{artigos.length}</span>
            </button>
            {usadas.map((c) => (
              <button type="button" key={c} className="lateral__item" aria-current={cat === c && !consulta ? "page" : undefined} onClick={() => (setCat(c), setConsulta(""))}>
                <span className="lateral__rotulo">{c}</span>
                <span className="lateral__contador">{contagem(c)}</span>
              </button>
            ))}
          </div>
        </nav>
        <div className="pilha pilha--6">
          <div className="so-celular">
            <Selecao aria-label="Categoria" value={cat} onChange={(e) => (setCat(e.target.value), setConsulta(""))}>
              <option value="">Todas as categorias ({artigos.length})</option>
              {usadas.map((c) => (
                <option key={c} value={c}>
                  {c} ({contagem(c)})
                </option>
              ))}
            </Selecao>
          </div>
          {consulta.trim() ? (
            achados.length ? (
              <section>
                <p className="pequeno fraco" style={{ marginBottom: 12 }} role="status">
                  {achados.length} {achados.length === 1 ? "resultado" : "resultados"} para “{consulta.trim()}”
                </p>
                <div className="lista">
                  {achados.map((a) => (
                    <Item key={a.slug} a={a} meta={a.categoria} />
                  ))}
                </div>
              </section>
            ) : (
              <Vazio
                icone="buscar"
                titulo={`Nada encontrado para “${consulta.trim()}”`}
                texto="Tente outra palavra, como “certificado”, “presença” ou “inscrição”. Também dá para escolher uma categoria ao lado."
                acoes={
                  <Botao icone="fechar" onClick={() => setConsulta("")}>
                    Limpar busca
                  </Botao>
                }
              />
            )
          ) : grupos.length ? (
            grupos.map((g) => (
              <section key={g.c}>
                <h2 style={{ marginBottom: 12 }}>{g.c}</h2>
                <div className="lista">
                  {g.itens.map((a) => (
                    <Item key={a.slug} a={a} meta={a.resumo} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <Vazio icone="ajuda" titulo="Nenhum artigo para o seu papel" texto="Peça a um administrador para conferir o seu acesso." />
          )}
        </div>
      </div>
    </>
  );
}
