"use client";
// Estrutura do painel v2: barra lateral recolhível (lembra o estado), gaveta no celular, tema claro/escuro/automático,
// busca Ctrl+K, atalhos (Ctrl+B recolhe, Ctrl+J troca o tema, C E / C C / G P) e menu da conta.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { NAV, NAV_OPERADOR, ACOES_RAPIDAS, itemAtivo } from "./nav";
import { Avatar, Botao, Campo, Dialogo, Entrada, Icone } from "./ui";
import Paleta from "./Paleta";
import { ProvedorToasts } from "./toasts";

export type Tema = "claro" | "escuro" | "auto";
export type Conta = { nome: string; email: string; papel: "admin" | "operator" };

export function aplicarTema(t: Tema) {
  const escuro = t === "escuro" || (t === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-tema", escuro ? "escuro" : "claro");
  document.documentElement.setAttribute("data-tema-escolhido", t);
}

/** Script curto no <head>: aplica o tema e o estado do menu antes da primeira pintura. */
export const SCRIPT_TEMA = `try{var t=localStorage.getItem("dadg.tema")||"auto";var e=t==="escuro"||(t==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-tema",e?"escuro":"claro");document.documentElement.setAttribute("data-tema-escolhido",t);var l=localStorage.getItem("dadg.lateral");if(l)document.documentElement.setAttribute("data-lateral-inicial",l)}catch(_){}`;

function Marca({ sub = true, aoClicar }: { sub?: boolean; aoClicar?: (e: React.MouseEvent) => void }) {
  return (
    <Link className="marca" href="/" onClick={aoClicar} aria-label="Painel DADG, início">
      <span className="marca__simbolo">
        <i />
      </span>
      <span className="marca__nome">
        DADG
        {sub ? <small>Painel de certificados</small> : null}
      </span>
    </Link>
  );
}

export default function AppShell({ conta, children }: { conta: Conta; children: ReactNode }) {
  const caminho = usePathname() || "/";
  const router = useRouter();
  const operador = conta.papel === "operator";
  const nav = operador ? NAV_OPERADOR : NAV;
  const [lateral, setLateral] = useState<"aberta" | "recolhida">("aberta");
  const [gaveta, setGaveta] = useState(false);
  const [busca, setBusca] = useState(false);
  const [menuConta, setMenuConta] = useState(false);
  const [tema, setTema] = useState<Tema>("auto");
  const [contadores, setContadores] = useState<Record<string, number>>({});
  const [online, setOnline] = useState(true);
  // Atalho escondido da v1: 5 cliques no logo abrem a página do Silvio (senha "silvio").
  const [cliques, setCliques] = useState(0);
  const [segredo, setSegredo] = useState(false);
  const [senha, setSenha] = useState("");
  const [erroSenha, setErroSenha] = useState("");
  const sequencia = useRef<{ tecla: string; em: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const l = localStorage.getItem("dadg.lateral");
    if (l === "recolhida" || l === "aberta") setLateral(l);
    setTema((localStorage.getItem("dadg.tema") as Tema) || "auto");
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    if (tema !== "auto") return;
    const m = window.matchMedia("(prefers-color-scheme: dark)");
    const f = () => aplicarTema("auto");
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [tema]);

  useEffect(() => {
    setGaveta(false);
    setMenuConta(false);
  }, [caminho]);

  useEffect(() => {
    if (operador) return;
    let vivo = true;
    const ler = () =>
      fetch("/api/v2/contadores", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => vivo && j && setContadores(j))
        .catch(() => {});
    ler();
    const t = setInterval(ler, 120_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [operador]);

  const escolherTema = useCallback((t: Tema) => {
    setTema(t);
    localStorage.setItem("dadg.tema", t);
    aplicarTema(t);
  }, []);
  const alternarLateral = useCallback(() => {
    setLateral((l) => {
      const n = l === "recolhida" ? "aberta" : "recolhida";
      localStorage.setItem("dadg.lateral", n);
      return n;
    });
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === "k") {
        e.preventDefault();
        setBusca(true);
        return;
      }
      if (ctrl && k === "b") {
        e.preventDefault();
        alternarLateral();
        return;
      }
      if (ctrl && k === "j") {
        e.preventDefault();
        escolherTema(document.documentElement.getAttribute("data-tema") === "escuro" ? "claro" : "escuro");
        return;
      }
      if (e.key === "Escape") {
        setGaveta(false);
        setMenuConta(false);
      }
      const alvo = e.target as HTMLElement;
      if (ctrl || e.altKey || operador || /^(input|textarea|select)$/i.test(alvo.tagName) || alvo.isContentEditable) return;
      const antes = sequencia.current;
      if (antes && Date.now() - antes.em < 900) {
        const acao = ACOES_RAPIDAS.find((a) => a.atalho === `${antes.tecla} ${k.toUpperCase()}`);
        sequencia.current = null;
        if (acao) {
          e.preventDefault();
          router.push(acao.href);
          return;
        }
      }
      if (k === "c" || k === "g") sequencia.current = { tecla: k.toUpperCase(), em: Date.now() };
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [alternarLateral, escolherTema, operador, router]);

  useEffect(() => {
    if (!menuConta) return;
    const fora = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenuConta(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [menuConta]);

  const cliqueMarca = (e: React.MouseEvent) => {
    const n = cliques + 1;
    if (n >= 5) {
      e.preventDefault();
      setCliques(0);
      setSenha("");
      setErroSenha("");
      setSegredo(true);
      return;
    }
    setCliques(n);
    setTimeout(() => setCliques(0), 2500);
  };

  return (
    <ProvedorToasts>
      <div className="app" data-lateral={lateral} data-gaveta={gaveta ? "aberta" : undefined}>
        <header className="barra-movel">
          <button className="barra-movel__botao" type="button" aria-label="Abrir menu" onClick={() => setGaveta(true)}>
            <Icone nome="menu" tam={20} />
          </button>
          <Marca sub={false} />
          <button className="barra-movel__botao" type="button" aria-label="Buscar" onClick={() => setBusca(true)}>
            <Icone nome="buscar" tam={20} />
          </button>
          <button className="barra-movel__botao" type="button" aria-label="Sua conta" onClick={() => setMenuConta(true)}>
            <Avatar nome={conta.nome} />
          </button>
        </header>

        <aside className="lateral" aria-label="Menu principal">
          <div className="lateral__topo">
            <Marca aoClicar={cliqueMarca} />
            <button className="lateral__recolher" type="button" aria-label={lateral === "recolhida" ? "Abrir menu" : "Recolher menu"} title="Recolher menu (Ctrl+B)" onClick={alternarLateral}>
              <Icone nome={lateral === "recolhida" ? "expandir" : "recolher"} />
            </button>
            <button className="lateral__fechar" type="button" aria-label="Fechar menu" onClick={() => setGaveta(false)}>
              <Icone nome="fechar" />
            </button>
          </div>
          <button
            className="lateral__busca"
            type="button"
            data-dica="Buscar (Ctrl+K)"
            onClick={() => {
              setGaveta(false);
              setBusca(true);
            }}
          >
            <Icone nome="buscar" tam={16} />
            <span>Buscar</span>
            <kbd>Ctrl K</kbd>
          </button>
          <nav className="lateral__nav">
            {nav.map((g, gi) => (
              <div className="lateral__grupo" key={gi}>
                {g.titulo ? <div className="lateral__titulo">{g.titulo}</div> : null}
                {g.itens.map((it) => {
                  const n = it.contador ? contadores[it.contador] : 0;
                  return (
                    <Link key={it.id} className="lateral__item" href={it.href} data-dica={it.rotulo} title={lateral === "recolhida" ? it.rotulo : undefined} aria-current={itemAtivo(it, caminho) ? "page" : undefined}>
                      <Icone nome={it.icone} />
                      <span className="lateral__rotulo">{it.rotulo}</span>
                      {n ? <span className="lateral__contador">{n > 99 ? "99+" : n}</span> : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="lateral__rodape">
            <Link className="lateral__item" href="/ajuda" data-dica="Ajuda" aria-current={caminho.startsWith("/ajuda") ? "page" : undefined}>
              <Icone nome="ajuda" />
              <span className="lateral__rotulo">Ajuda</span>
            </Link>
            <button className="usuario" type="button" data-dica={conta.nome} aria-haspopup="menu" aria-expanded={menuConta} onClick={() => setMenuConta((v) => !v)}>
              <Avatar nome={conta.nome} />
              <div className="cresce">
                <div className="usuario__nome">{conta.nome}</div>
                <div className="usuario__papel">{operador ? "Operador de presença" : "Administrador"}</div>
              </div>
              <Icone nome="mais" tam={16} />
            </button>
          </div>
        </aside>
        <div className="fundo-gaveta" onClick={() => setGaveta(false)} />

        <main className="folha" id="conteudo">
          {!online ? (
            <div className="faixa-estado faixa-estado--atencao" role="status" style={{ borderRadius: "var(--raio-4) var(--raio-4) 0 0" }}>
              <Icone nome="sem-internet" tam={16} />
              <span>Sem internet: o que estiver em rascunho fica guardado neste aparelho e é enviado quando a conexão voltar.</span>
            </div>
          ) : null}
          {children}
        </main>

        {menuConta ? (
          <div className="menu menu-conta" ref={menuRef} role="menu">
            <div style={{ padding: "8px 8px 6px" }}>
              <div className="usuario__nome">{conta.nome}</div>
              <div className="usuario__papel">{conta.email}</div>
            </div>
            <hr />
            <div style={{ padding: "6px 8px 8px" }}>
              <div className="usuario__papel" style={{ marginBottom: 6 }}>
                Tema
              </div>
              <div className="segmentado" style={{ display: "flex" }}>
                {(
                  [
                    ["claro", "Claro", "sol"],
                    ["escuro", "Escuro", "lua"],
                    ["auto", "Auto", null],
                  ] as const
                ).map(([v, r, ic]) => (
                  <button key={v} type="button" aria-pressed={tema === v} style={{ flex: 1, padding: "0 6px" }} onClick={() => escolherTema(v)}>
                    {ic ? <Icone nome={ic} /> : null}
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <hr />
            <button type="button" className="so-computador" onClick={alternarLateral}>
              <Icone nome="recolher" />
              {lateral === "recolhida" ? "Abrir menu" : "Recolher menu"}
              <kbd style={{ marginLeft: "auto" }}>Ctrl B</kbd>
            </button>
            <hr className="so-computador" />
            <a href="/auth/logout" className="perigo">
              <Icone nome="sair" />
              Sair
            </a>
          </div>
        ) : null}

        <Paleta aberta={busca} aoFechar={() => setBusca(false)} nav={nav} operador={operador} />

        <Dialogo
          aberto={segredo}
          aoFechar={() => setSegredo(false)}
          icone="cadeado"
          titulo="Área secreta"
          texto="Digite a senha para continuar."
          rodape={
            <>
              <Botao onClick={() => setSegredo(false)}>Cancelar</Botao>
              <Botao
                tipo="primario"
                onClick={() => {
                  if (senha.trim().toLowerCase() === "silvio") {
                    setSegredo(false);
                    router.push("/Silvio");
                  } else setErroSenha('Senha incorreta. Tenta "Silvio".');
                }}
              >
                Entrar
              </Botao>
            </>
          }
        >
          <Campo rotulo="Senha" erro={erroSenha || undefined}>
            <Entrada
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                if (senha.trim().toLowerCase() === "silvio") {
                  setSegredo(false);
                  router.push("/Silvio");
                } else setErroSenha('Senha incorreta. Tenta "Silvio".');
              }}
            />
          </Campo>
        </Dialogo>
      </div>
    </ProvedorToasts>
  );
}
