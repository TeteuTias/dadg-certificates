"use client";
// Busca global (Ctrl+K): páginas, ações e resultados do servidor (pessoas, certificados, eventos, ouvidoria).
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icone } from "./ui";
import { ACOES_RAPIDAS, type GrupoNav } from "./nav";
import type { NomeIcone } from "./sprite";

/** externo: abre em nova aba (certificado como o aluno vê no site). */
type Item = { grupo: string; titulo: string; sub?: string; href: string; icone: NomeIcone; atalho?: string; externo?: boolean };
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function realce(texto: string, q: string): ReactNode {
  if (!q) return texto;
  const i = sem(texto).indexOf(sem(q));
  if (i < 0) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <mark>{texto.slice(i, i + q.length)}</mark>
      {texto.slice(i + q.length)}
    </>
  );
}

export default function Paleta({ aberta, aoFechar, nav, operador }: { aberta: boolean; aoFechar: () => void; nav: GrupoNav[]; operador: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [remotos, setRemotos] = useState<Item[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (aberta) {
      setQ("");
      setRemotos([]);
      setAtivo(0);
      setTimeout(() => entrada.current?.focus(), 10);
    }
  }, [aberta]);

  useEffect(() => {
    if (!aberta || operador || q.trim().length < 2) {
      setRemotos([]);
      return;
    }
    const c = new AbortController();
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await fetch(`/api/v2/busca?q=${encodeURIComponent(q.trim())}`, { signal: c.signal, cache: "no-store" });
        if (r.ok) setRemotos(((await r.json()).itens || []) as Item[]);
      } catch {
        /* sem rede: fica só com as páginas */
      } finally {
        setBuscando(false);
      }
    }, 220);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, aberta, operador]);

  const itens = useMemo(() => {
    const paginas: Item[] = nav.flatMap((g) => g.itens.map((i) => ({ grupo: "Páginas", titulo: i.rotulo, sub: g.titulo, href: i.href, icone: i.icone })));
    paginas.push({ grupo: "Páginas", titulo: "Ajuda", href: "/ajuda", icone: "ajuda" });
    if (!operador) paginas.push({ grupo: "Páginas", titulo: "Códigos de erro", sub: "Configurações", href: "/codigos-de-erro", icone: "codigo-erro" });
    const acoes: Item[] = operador ? [] : ACOES_RAPIDAS.map((a) => ({ grupo: "Ações", titulo: a.rotulo, href: a.href, icone: a.icone, atalho: a.atalho }));
    const filtro = (l: Item[]) => (q ? l.filter((i) => sem(`${i.titulo} ${i.sub || ""}`).includes(sem(q))) : l);
    return [...remotos, ...filtro(paginas).slice(0, q ? 8 : 6), ...filtro(acoes)];
  }, [nav, operador, q, remotos]);

  useEffect(() => setAtivo(0), [itens.length]);

  if (!aberta) return null;
  const abrir = (i: Item) => {
    aoFechar();
    if (i.externo) window.open(i.href, "_blank", "noopener,noreferrer");
    else router.push(i.href);
  };
  const grupos = [...new Set(itens.map((i) => i.grupo))];
  let k = -1;
  return (
    <div className="sobreposicao" data-paleta onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="paleta" role="dialog" aria-label="Buscar no painel" aria-modal="true">
        <div className="paleta__busca">
          <Icone nome="buscar" tam={20} />
          <input
            ref={entrada}
            value={q}
            aria-label="Buscar"
            placeholder={operador ? "Buscar páginas" : "Buscar pessoas, certificados, eventos, protocolos ou páginas"}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setAtivo((a) => Math.min(a + 1, itens.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setAtivo((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && itens[ativo]) abrir(itens[ativo]);
              else if (e.key === "Escape") aoFechar();
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div style={{ maxHeight: "56vh", overflowY: "auto" }}>
          {grupos.map((g) => (
            <div className="paleta__grupo" key={g}>
              <div className="paleta__titulo">{g}</div>
              {itens
                .filter((i) => i.grupo === g)
                .map((i) => {
                  k++;
                  const meu = k;
                  return (
                    <a
                      key={`${i.href}-${meu}`}
                      className={`paleta__item${meu === ativo ? " ativo" : ""}`}
                      href={i.href}
                      {...(i.externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      onMouseEnter={() => setAtivo(meu)}
                      onClick={(e) => {
                        e.preventDefault();
                        abrir(i);
                      }}
                    >
                      <Icone nome={i.icone} />
                      <span className="corta">{realce(i.titulo, q)}</span>
                      {i.atalho ? (
                        <small>
                          {i.atalho.split(" ").map((t) => (
                            <kbd key={t}>{t}</kbd>
                          ))}
                        </small>
                      ) : i.sub ? (
                        <small className="corta" style={{ maxWidth: "50%" }} title={i.sub}>
                          {i.sub}
                          {i.externo ? " ↗" : ""}
                        </small>
                      ) : null}
                    </a>
                  );
                })}
            </div>
          ))}
          {!itens.length ? (
            <div className="vazio" style={{ padding: 28 }}>
              <p>{buscando ? "Buscando…" : `Nada encontrado para “${q}”.`}</p>
            </div>
          ) : null}
        </div>
        <div className="paleta__rodape">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navegar
          </span>
          <span>
            <kbd>Enter</kbd> abrir
          </span>
          <span>
            <kbd>Esc</kbd> fechar
          </span>
          {buscando ? <span style={{ marginLeft: "auto" }}>Buscando…</span> : null}
        </div>
      </div>
    </div>
  );
}
