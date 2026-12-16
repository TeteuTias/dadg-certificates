"use client";
// Toasts: sucesso some em 5 s; erro fica até fechar (com o código e Copiar); ação opcional (Desfazer, Tentar de novo).
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Icone } from "./ui";
import { CodigoErro } from "./estados";
import { ErroApi } from "@/lib/v2/api";

type Toast = { id: number; tipo: "ok" | "erro"; titulo: string; texto?: string; codigo?: string | null; acao?: { rotulo: string; aoClicar: () => void } };
type Api = {
  ok: (titulo: string, texto?: string, acao?: Toast["acao"]) => void;
  erro: (titulo: string, opcoes?: { texto?: string; codigo?: string | null; acao?: Toast["acao"] }) => void;
  /** erro vindo da API (ErroApi) com o código */
  falhou: (titulo: string, e: unknown, acao?: Toast["acao"]) => void;
};
const Ctx = createContext<Api | null>(null);

export function useToast(): Api {
  const c = useContext(Ctx);
  if (!c) throw new Error("ProvedorToasts ausente");
  return c;
}

export function ProvedorToasts({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Toast[]>([]);
  const fechar = useCallback((id: number) => setLista((l) => l.filter((t) => t.id !== id)), []);
  const por = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = Date.now() + Math.random();
      setLista((l) => [...l.slice(-3), { ...t, id }]);
      if (t.tipo === "ok") setTimeout(() => fechar(id), t.acao ? 8000 : 5000);
    },
    [fechar],
  );
  const api = useMemo<Api>(
    () => ({
      ok: (titulo, texto, acao) => por({ tipo: "ok", titulo, texto, acao }),
      erro: (titulo, o = {}) => por({ tipo: "erro", titulo, texto: o.texto, codigo: o.codigo, acao: o.acao }),
      falhou: (titulo, e, acao) => {
        const ea = e instanceof ErroApi ? e : null;
        por({ tipo: "erro", titulo, texto: ea?.mensagem || (e instanceof Error ? e.message : undefined), codigo: ea?.codigo, acao });
      },
    }),
    [por],
  );
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" aria-live="polite">
        {lista.map((t) => (
          <div key={t.id} className={`toast toast--${t.tipo}`} role={t.tipo === "erro" ? "alert" : "status"}>
            <Icone nome={t.tipo === "ok" ? "sucesso" : "alerta"} />
            <div style={{ minWidth: 0 }}>
              <strong>{t.titulo}</strong>
              {t.texto ? <span>{t.texto}</span> : null}
              {t.codigo ? (
                <span className="toast__codigo">
                  <CodigoErro codigo={t.codigo} />
                </span>
              ) : null}
            </div>
            {t.acao ? (
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  fechar(t.id);
                  t.acao!.aoClicar();
                }}
              >
                {t.acao.rotulo}
              </a>
            ) : null}
            <button className="toast__fechar" type="button" aria-label="Fechar aviso" onClick={() => fechar(t.id)}>
              <Icone nome="fechar" tam={16} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
