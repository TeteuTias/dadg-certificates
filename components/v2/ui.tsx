"use client";
// Peças do sistema visual v2 (mesmas classes da maquete aprovada em izi/clientes/dadg/painel-v2/css).
import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState, type ReactNode, type MouseEvent as CliqueReact, type KeyboardEvent as TeclaReact, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import type { NomeIcone } from "./sprite";

export function Icone({ nome, tam, className = "" }: { nome: NomeIcone; tam?: 12 | 16 | 20 | 24; className?: string }) {
  return (
    <svg className={`icone${tam ? ` icone--${tam}` : ""} ${className}`} aria-hidden="true">
      <use href={`#i-${nome}`} />
    </svg>
  );
}

type TipoBotao = "primario" | "fantasma" | "perigo" | "perigo-leve" | "";
type BotaoProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tipo?: TipoBotao;
  icone?: NomeIcone;
  depois?: NomeIcone;
  pequeno?: boolean;
  /** só o ícone; o texto vira aria-label e dica */
  so?: boolean;
  kbd?: string;
  ocupado?: boolean;
};
export function Botao({ tipo = "", icone, depois, pequeno, so, kbd, ocupado, children, className = "", ...resto }: BotaoProps) {
  const cls = ["botao", tipo && `botao--${tipo}`, pequeno && "botao--pequeno", so && "botao--icone", ocupado && "ocupado", className].filter(Boolean).join(" ");
  const rotulo = typeof children === "string" ? children : undefined;
  return (
    <button type="button" className={cls} aria-busy={ocupado || undefined} aria-label={so ? rotulo : undefined} title={so ? rotulo : resto.title} {...resto} disabled={resto.disabled || ocupado}>
      {ocupado ? <Icone nome="atualizar" className="gira" /> : icone ? <Icone nome={icone} /> : null}
      {so ? <span className="sr">{children}</span> : children}
      {depois ? <Icone nome={depois} /> : null}
      {kbd ? <kbd>{kbd}</kbd> : null}
    </button>
  );
}

export function BotaoLink({ href, tipo = "", icone, depois, pequeno, children, externo, className = "" }: { href: string; tipo?: TipoBotao; icone?: NomeIcone; depois?: NomeIcone; pequeno?: boolean; children: ReactNode; externo?: boolean; className?: string }) {
  const cls = ["botao", tipo && `botao--${tipo}`, pequeno && "botao--pequeno", className].filter(Boolean).join(" ");
  if (externo)
    return (
      <a className={cls} href={href} target="_blank" rel="noopener noreferrer">
        {icone ? <Icone nome={icone} /> : null}
        {children}
        <Icone nome={depois || "abrir-fora"} />
      </a>
    );
  return (
    <Link className={cls} href={href}>
      {icone ? <Icone nome={icone} /> : null}
      {children}
      {depois ? <Icone nome={depois} /> : null}
    </Link>
  );
}

export type TipoEtiqueta = "ok" | "atencao" | "perigo" | "acento" | "contorno" | "";
export function Etiqueta({ tipo = "", icone, children }: { tipo?: TipoEtiqueta; icone?: NomeIcone; children: ReactNode }) {
  return (
    <span className={`etiqueta${tipo ? ` etiqueta--${tipo}` : ""}`}>
      {icone ? <Icone nome={icone} /> : null}
      {children}
    </span>
  );
}

export function Campo({ rotulo, children, ajuda, opcional, erro, className = "", id }: { rotulo: ReactNode; children: ReactNode; ajuda?: ReactNode; opcional?: boolean; erro?: ReactNode; className?: string; id?: string }) {
  return (
    <label className={`campo ${className}`} htmlFor={id}>
      <span className="campo__rotulo">
        {rotulo}
        {opcional ? <span className="opcional">opcional</span> : null}
      </span>
      {children}
      {ajuda ? <span className="campo__ajuda">{ajuda}</span> : null}
      {erro ? (
        <span className="campo__erro" role="alert">
          <Icone nome="alerta" tam={16} />
          {erro}
        </span>
      ) : null}
    </label>
  );
}

export function Entrada({ erro, className = "", ...p }: InputHTMLAttributes<HTMLInputElement> & { erro?: boolean }) {
  return <input className={`entrada${erro ? " entrada--erro" : ""} ${className}`} aria-invalid={erro || undefined} {...p} />;
}
export function Selecao({ className = "", children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`selecao ${className}`} {...p}>
      {children}
    </select>
  );
}
export function AreaTexto({ className = "", ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`area-texto ${className}`} {...p} />;
}
export function Busca({ valor, aoMudar, ph, kbd, rotulo }: { valor: string; aoMudar: (v: string) => void; ph: string; kbd?: string; rotulo?: string }) {
  return (
    <div className="com-icone">
      <Icone nome="buscar" />
      <input className="entrada" type="search" placeholder={ph} aria-label={rotulo || ph} value={valor} onChange={(e) => aoMudar(e.target.value)} />
      {kbd ? <kbd>{kbd}</kbd> : null}
    </div>
  );
}

export function Chave({ ligada, aoMudar, children, desabilitada }: { ligada: boolean; aoMudar: (v: boolean) => void; children?: ReactNode; desabilitada?: boolean }) {
  return (
    <button type="button" className="chave" role="switch" aria-checked={ligada} disabled={desabilitada} onClick={() => aoMudar(!ligada)}>
      <i />
      {children}
    </button>
  );
}
export function Marcar({ marcado, aoMudar, children, rotulo }: { marcado: boolean | "mixed"; aoMudar: (v: boolean) => void; children?: ReactNode; rotulo?: string }) {
  return (
    <button type="button" className="marcar" role="checkbox" aria-checked={marcado} aria-label={rotulo} onClick={() => aoMudar(marcado !== true)}>
      <i />
      {children}
    </button>
  );
}
export function Opcao({ titulo, sub, marcada, aoEscolher }: { titulo: ReactNode; sub?: ReactNode; marcada: boolean; aoEscolher: () => void }) {
  return (
    <button type="button" className="opcao" role="radio" aria-checked={marcada} onClick={aoEscolher} style={{ textAlign: "left" }}>
      <i />
      <span>
        <strong>{titulo}</strong>
        {sub ? <span>{sub}</span> : null}
      </span>
    </button>
  );
}
export function Segmentado<T extends string>({ itens, valor, aoMudar }: { itens: { valor: T; rotulo: ReactNode; icone?: NomeIcone }[]; valor: T; aoMudar: (v: T) => void }) {
  return (
    <div className="segmentado" role="group">
      {itens.map((it) => (
        <button key={it.valor} type="button" aria-pressed={it.valor === valor} onClick={() => aoMudar(it.valor)}>
          {it.icone ? <Icone nome={it.icone} /> : null}
          {it.rotulo}
        </button>
      ))}
    </div>
  );
}

export function TopoPagina({ titulo, trilha, desc, acoes, aoLado, semLinha }: { titulo: ReactNode; trilha?: [string, string?][]; desc?: ReactNode; acoes?: ReactNode; aoLado?: ReactNode; semLinha?: boolean }) {
  return (
    <header className={`topo-pagina${semLinha ? " topo-pagina--sem-linha" : ""}`}>
      <div className="topo-pagina__texto">
        {trilha?.length ? (
          <nav className="trilha" aria-label="Você está em">
            {trilha.map(([t, href], k) =>
              k < trilha.length - 1 ? (
                <span key={k} style={{ display: "contents" }}>
                  <Link href={href || "/"}>{t}</Link>
                  <span aria-hidden="true">/</span>
                </span>
              ) : (
                <span key={k}>{t}</span>
              ),
            )}
          </nav>
        ) : null}
        <div className="linha linha--3 quebra">
          <h1>{titulo}</h1>
          {aoLado}
        </div>
        {desc ? <p>{desc}</p> : null}
      </div>
      {acoes ? <div className="topo-pagina__acoes">{acoes}</div> : null}
    </header>
  );
}

export function Cartao({ titulo, acoes, rodape, children, className = "", corpo = "cartao__corpo" }: { titulo?: ReactNode; acoes?: ReactNode; rodape?: ReactNode; children: ReactNode; className?: string; corpo?: string }) {
  return (
    <section className={`cartao ${className}`}>
      {titulo ? (
        <header className="cartao__topo">
          <h2>{titulo}</h2>
          {acoes}
        </header>
      ) : null}
      <div className={corpo}>{children}</div>
      {rodape ? <footer className="cartao__rodape">{rodape}</footer> : null}
    </section>
  );
}

export function Secao({ titulo, texto, children, extra }: { titulo: ReactNode; texto?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="secao">
      <div className="secao__info">
        <h2>{titulo}</h2>
        {texto ? <p>{texto}</p> : null}
        {extra}
      </div>
      <div className="pilha">{children}</div>
    </section>
  );
}

export type NumeroItem = { rotulo: ReactNode; valor: ReactNode; nota?: ReactNode; icone?: NomeIcone; notaCls?: string };
export function Numeros({ itens, compacto }: { itens: NumeroItem[]; compacto?: boolean }) {
  return (
    <div className={`numeros${compacto ? " numeros--compacto" : ""}${itens.length % 2 ? " numeros--impar" : ""}`} style={{ ["--colunas" as string]: itens.length }}>
      {itens.map((n, k) => (
        <div className="numero" key={k}>
          <div className="numero__rotulo">
            {n.icone ? <Icone nome={n.icone} /> : null}
            {n.rotulo}
          </div>
          <div className="numero__valor">{n.valor}</div>
          {n.nota ? <div className={`numero__nota ${n.notaCls || ""}`}>{n.nota}</div> : null}
        </div>
      ))}
    </div>
  );
}

export type Coluna<T> = { titulo: ReactNode; cls?: string; rotulo?: string; celula: (l: T) => ReactNode; celCls?: string | ((l: T) => string) };
/** Tabela que vira cartões no celular (td com data-rotulo). */
/** Clique na linha (ou Enter) abre o detalhe; cliques em botões, links e campos dentro da linha continuam com a ação deles. */
function cliqueNaLinha(e: { target: EventTarget | null; currentTarget: Element }) {
  const alvo = e.target as HTMLElement | null;
  const interativo = alvo?.closest("a,button,input,select,textarea,label,[role=menu],[role=menuitem],[data-nao-abre]");
  return !interativo || interativo === e.currentTarget;
}

export function Tabela<T>({ colunas, linhas, chave, rodape, topo, cls = "", linhaCls, aoAbrir, rotuloAbrir }: { colunas: Coluna<T>[]; linhas: T[]; chave: (l: T) => string; rodape?: ReactNode; topo?: ReactNode; cls?: string; linhaCls?: (l: T) => string; /** Torna a linha inteira clicável (cursor de mão, foco e Enter). */ aoAbrir?: (l: T) => void; rotuloAbrir?: (l: T) => string }) {
  return (
    <div className={`tabela-caixa ${cls}`}>
      {topo}
      <table className="tabela">
        <thead>
          <tr>
            {colunas.map((c, k) => (
              <th key={k} className={c.cls}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr
              key={chave(l)}
              className={[linhaCls?.(l), aoAbrir ? "linha-abre" : ""].filter(Boolean).join(" ") || undefined}
              {...(aoAbrir
                ? {
                    tabIndex: 0,
                    "aria-label": rotuloAbrir?.(l),
                    onClick: (e: CliqueReact<HTMLTableRowElement>) => {
                      if (cliqueNaLinha(e) && !window.getSelection()?.toString()) aoAbrir(l);
                    },
                    onKeyDown: (e: TeclaReact<HTMLTableRowElement>) => {
                      if (e.key === "Enter" && e.target === e.currentTarget) {
                        e.preventDefault();
                        aoAbrir(l);
                      }
                    },
                  }
                : {})}
            >
              {colunas.map((c, k) => (
                <td key={k} className={typeof c.celCls === "function" ? c.celCls(l) : c.celCls || c.cls} data-rotulo={c.rotulo}>
                  {c.celula(l)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rodape ? <div className="tabela-rodape">{rodape}</div> : null}
    </div>
  );
}

export function Aviso({ tipo = "", icone = "info", children }: { tipo?: "" | "info" | "atencao" | "perigo"; icone?: NomeIcone; children: ReactNode }) {
  return (
    <div className={`aviso${tipo ? ` aviso--${tipo}` : ""}`} role={tipo === "perigo" ? "alert" : undefined}>
      <Icone nome={icone} />
      <div>{children}</div>
    </div>
  );
}

export function Abas({ itens, ativa }: { itens: { rotulo: string; href: string; icone?: NomeIcone }[]; ativa: string }) {
  return (
    <nav className="abas">
      {itens.map((a) => (
        <Link key={a.href} href={a.href} aria-selected={a.rotulo === ativa}>
          {a.icone ? <Icone nome={a.icone} /> : null}
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}
export function AbasBotao<T extends string>({ itens, ativa, aoMudar }: { itens: { valor: T; rotulo: ReactNode; n?: number }[]; ativa: T; aoMudar: (v: T) => void }) {
  return (
    <nav className="filtros-salvos" role="tablist">
      {itens.map((a) => (
        <a
          key={a.valor}
          href="#"
          role="tab"
          aria-current={a.valor === ativa ? "true" : undefined}
          onClick={(e) => {
            e.preventDefault();
            aoMudar(a.valor);
          }}
        >
          {a.rotulo}
          {a.n !== undefined ? <span>{a.n}</span> : null}
        </a>
      ))}
    </nav>
  );
}

export function Avatar({ nome, grande }: { nome: string; grande?: boolean }) {
  const ini = nome
    .split(/\s+/)
    .filter((p) => p.length > 2)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || nome.slice(0, 2).toUpperCase();
  return <span className={`avatar${grande ? " avatar--32" : ""}`}>{ini}</span>;
}

export function Situacao({ tipo, children }: { tipo: "ok" | "atencao" | "perigo" | "neutro"; children: ReactNode }) {
  return (
    <span className={`situacao situacao--${tipo}`}>
      <i />
      {children}
    </span>
  );
}

/** Menu suspenso ancorado num botão "Mais opções". */
export function MenuMais({ itens, rotulo = "Mais opções", largura = 230 }: { itens: ({ rotulo: string; icone?: NomeIcone; aoClicar?: () => void; href?: string; perigo?: boolean; desabilitado?: boolean; nota?: string } | "-")[]; rotulo?: string; largura?: number }) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // O menu abre em position: fixed (portal no body) para não ser cortado por tabela/caixa com overflow.
  const posicionar = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const alturaEstimada = itens.length * 34 + 16;
    const cabeAbaixo = r.bottom + 4 + alturaEstimada <= window.innerHeight;
    const top = cabeAbaixo ? r.bottom + 4 : Math.max(8, r.top - 4 - alturaEstimada);
    const left = Math.min(Math.max(8, r.right - largura), window.innerWidth - largura - 8);
    setPos({ top, left });
  };
  useEffect(() => {
    if (!aberto) return;
    posicionar();
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (!ref.current?.contains(alvo) && !menuRef.current?.contains(alvo)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    const fechar = () => setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);
  return (
    <div className="mais-topo" ref={ref} style={{ position: "relative", display: "inline-block" }} onClick={(e) => e.stopPropagation()}>
      <Botao so pequeno tipo="fantasma" icone="mais" aria-expanded={aberto} aria-haspopup="menu" onClick={() => setAberto((v) => !v)}>
        {rotulo}
      </Botao>
      {aberto && pos ? createPortal(
        <div className="menu" role="menu" ref={menuRef} onClick={(e) => e.stopPropagation()} style={{ position: "fixed", top: pos.top, left: pos.left, width: largura, zIndex: 80 }}>
          {itens.map((it, k) =>
            it === "-" ? (
              <hr key={k} />
            ) : it.href ? (
              <Link key={k} role="menuitem" href={it.href} className={it.perigo ? "perigo" : ""} onClick={() => setAberto(false)}>
                {it.icone ? <Icone nome={it.icone} /> : null}
                {it.rotulo}
              </Link>
            ) : (
              <button
                key={k}
                type="button"
                role="menuitem"
                className={it.perigo ? "perigo" : ""}
                disabled={it.desabilitado}
                title={it.nota}
                style={it.desabilitado ? { opacity: 0.5 } : undefined}
                onClick={() => {
                  setAberto(false);
                  it.aoClicar?.();
                }}
              >
                {it.icone ? <Icone nome={it.icone} /> : null}
                {it.rotulo}
                {it.nota ? <small style={{ marginLeft: "auto", color: "var(--texto-3)" }}>{it.nota}</small> : null}
              </button>
            ),
          )}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

/** Diálogo modal com foco preso, Esc para fechar. */
export function Dialogo({ aberto, aoFechar, icone, perigo, titulo, texto, children, rodape, largo, xl }: { aberto: boolean; aoFechar: () => void; icone?: NomeIcone; perigo?: boolean; titulo: ReactNode; texto?: ReactNode; children?: ReactNode; rodape?: ReactNode; largo?: boolean; xl?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  // aoFechar num ref: a tela pode passar uma função nova a cada render sem roubar o foco do campo digitado.
  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  });
  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const foco = el?.querySelector<HTMLElement>("input,select,textarea,button.botao--primario,button");
    foco?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar.current();
      if (e.key === "Tab" && el) {
        const f = [...el.querySelectorAll<HTMLElement>("a,button:not([disabled]),input,select,textarea")];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      anterior?.focus?.();
    };
  }, [aberto]);
  if (!aberto) return null;
  return (
    <div className="sobreposicao" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div ref={ref} className={`dialogo${largo ? " dialogo--largo" : ""}${xl ? " dialogo--xl" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="dialogo__topo">
          {icone ? (
            <span className={`dialogo__marca${perigo ? " dialogo__marca--perigo" : ""}`}>
              <Icone nome={icone} />
            </span>
          ) : null}
          <div className="cresce">
            <h2 id={id}>{titulo}</h2>
            {texto ? <p>{texto}</p> : null}
          </div>
        </div>
        {children ? <div className="dialogo__corpo">{children}</div> : <div style={{ height: 16 }} />}
        {rodape ? <div className="dialogo__rodape">{rodape}</div> : null}
      </div>
    </div>
  );
}

/** Confirmação para o que não tem volta: só libera com a frase exata. */
export function ConfirmarFrase({ aberto, aoFechar, titulo, texto, frase, botao, aoConfirmar, ocupado, children }: { aberto: boolean; aoFechar: () => void; titulo: ReactNode; texto?: ReactNode; frase: string; botao: string; aoConfirmar: () => void; ocupado?: boolean; children?: ReactNode }) {
  const [v, setV] = useState("");
  useEffect(() => {
    if (!aberto) setV("");
  }, [aberto]);
  const confere = v.trim().toUpperCase() === frase.toUpperCase();
  const errou = v.length >= frase.length && !confere;
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      icone="excluir"
      perigo
      titulo={titulo}
      texto={texto}
      rodape={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="perigo" disabled={!confere} ocupado={ocupado} onClick={aoConfirmar}>
            {botao}
          </Botao>
        </>
      }
    >
      {children}
      <Campo
        rotulo={
          <>
            Para confirmar, digite <strong className="mono">{frase}</strong>
          </>
        }
        erro={errou ? `A frase não confere. Digite exatamente ${frase}.` : undefined}
      >
        <Entrada value={v} onChange={(e) => setV(e.target.value)} erro={errou} autoComplete="off" onKeyDown={(e) => e.key === "Enter" && confere && aoConfirmar()} />
      </Campo>
    </Dialogo>
  );
}

export function Confirmar({ aberto, aoFechar, titulo, texto, botao, aoConfirmar, perigo, ocupado, icone, children }: { aberto: boolean; aoFechar: () => void; titulo: ReactNode; texto?: ReactNode; botao: string; aoConfirmar: () => void; perigo?: boolean; ocupado?: boolean; icone?: NomeIcone; children?: ReactNode }) {
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      icone={icone || (perigo ? "excluir" : "alerta")}
      perigo={perigo}
      titulo={titulo}
      texto={texto}
      rodape={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo={perigo ? "perigo" : "primario"} ocupado={ocupado} onClick={aoConfirmar}>
            {botao}
          </Botao>
        </>
      }
    >
      {children}
    </Dialogo>
  );
}

export function Paginacao({ texto, pagina, total, aoMudar }: { texto: ReactNode; pagina: number; total: number; aoMudar: (p: number) => void }) {
  return (
    <>
      <span>{texto}</span>
      <div className="paginacao">
        <Botao pequeno icone="seta-esquerda" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)}>
          Anterior
        </Botao>
        <Botao pequeno depois="seta-direita" disabled={pagina >= total} onClick={() => aoMudar(pagina + 1)}>
          Próxima
        </Botao>
      </div>
    </>
  );
}

export const dataBR = (d?: string | Date | null, hora = false) =>
  d
    ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", ...(hora ? { hour: "2-digit", minute: "2-digit" } : {}) })
    : "";
export const numBR = (n: number) => n.toLocaleString("pt-BR");
