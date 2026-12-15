"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PlayCircle, Search, X } from "lucide-react";
import { buscarArtigos, formatarDuracao, type ArtigoAjuda } from "@/lib/ajuda/artigos";

export default function ListaAjuda({ artigos, categorias }: { artigos: ArtigoAjuda[]; categorias: string[] }) {
  const [consulta, setConsulta] = useState("");
  const achados = useMemo(() => buscarArtigos(artigos, consulta), [artigos, consulta]);
  const numero = useMemo(() => new Map(artigos.map((artigo, i) => [artigo.slug, i + 1])), [artigos]);
  const grupos = categorias
    .map((categoria) => ({ categoria, itens: achados.filter((artigo) => artigo.categoria === categoria) }))
    .filter((grupo) => grupo.itens.length);

  return (
    <>
      <div className="ajuda-busca">
        <Search size={20} aria-hidden />
        <input
          type="search"
          value={consulta}
          onChange={(event) => setConsulta(event.target.value)}
          placeholder="O que você quer fazer? Ex.: criar evento, presença, excluir certificado"
          aria-label="Pesquisar na ajuda"
          autoComplete="off"
        />
        {consulta && (
          <button type="button" onClick={() => setConsulta("")} aria-label="Limpar pesquisa">
            <X size={18} />
          </button>
        )}
      </div>

      {consulta && (
        <p className="ajuda-resultado" aria-live="polite">
          {achados.length ? `${achados.length} ${achados.length === 1 ? "resultado" : "resultados"}` : "Nada encontrado. Tente outra palavra."}
        </p>
      )}

      {grupos.map((grupo) => (
        <section key={grupo.categoria} className="ajuda-grupo">
          <h2>{grupo.categoria}</h2>
          <div className="ajuda-grade">
            {grupo.itens.map((artigo) => {
              const duracao = formatarDuracao(artigo.duracao);
              return (
                <Link key={artigo.slug} href={`/ajuda/${artigo.slug}`} className="ajuda-cartao">
                  <span className="ajuda-numero">{numero.get(artigo.slug)}</span>
                  <span className="ajuda-cartao-texto">
                    <strong>{artigo.titulo}</strong>
                    <small>{artigo.resumo}</small>
                  </span>
                  {duracao && (
                    <span className="ajuda-duracao">
                      <PlayCircle size={15} aria-hidden /> {duracao}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
