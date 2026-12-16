"use client";
// Salvar automático com rascunho. Cada mudança vai para o aparelho na hora (localStorage) e para o servidor
// 1,5 s depois de parar de digitar (/api/v2/rascunhos/<chave>). Sem internet, fica só no aparelho e sobe quando
// a conexão volta. Ao reabrir a tela, o rascunho mais novo (aparelho ou servidor) é oferecido com
// "Continuar de onde parou" / "Descartar rascunho".
import { useCallback, useEffect, useRef, useState } from "react";
import type { EstadoSalvo } from "./estados";

type Guardado<T> = { dados: T; em: number; enviado: boolean };
const CHAVE_LOCAL = (chave: string) => `dadg.rascunho.${chave}`;

function lerLocal<T>(chave: string): Guardado<T> | null {
  try {
    const s = localStorage.getItem(CHAVE_LOCAL(chave));
    return s ? (JSON.parse(s) as Guardado<T>) : null;
  } catch {
    return null;
  }
}
function gravarLocal<T>(chave: string, g: Guardado<T>) {
  try {
    localStorage.setItem(CHAVE_LOCAL(chave), JSON.stringify(g));
  } catch {
    /* aparelho sem espaço: segue só com o servidor */
  }
}

export type Rascunho<T> = {
  /** Rascunho encontrado ao abrir a tela (mostrar o aviso RascunhoRecuperado). */
  recuperado: { dados: T; em: Date } | null;
  estado: EstadoSalvo;
  salvoEm: Date | null;
  /** Chame a cada mudança do formulário. */
  salvar: (dados: T) => void;
  continuar: () => T | null;
  descartar: () => void;
  /** Depois de criar/emitir de verdade: apaga o rascunho do aparelho e do servidor. */
  concluir: () => void;
};

export function useRascunho<T>(chave: string, opcoes: { vazio?: (d: T) => boolean; atraso?: number } = {}): Rascunho<T> {
  const [recuperado, setRecuperado] = useState<{ dados: T; em: Date } | null>(null);
  const [estado, setEstado] = useState<EstadoSalvo>("ocioso");
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimo = useRef<Guardado<T> | null>(null);
  const vazio = useRef(opcoes.vazio);
  vazio.current = opcoes.vazio;
  const atraso = opcoes.atraso ?? 1500;

  // Ao abrir: compara o do aparelho com o do servidor e oferece o mais novo.
  useEffect(() => {
    let vivo = true;
    const local = lerLocal<T>(chave);
    (async () => {
      let servidor: { dados: T; atualizadoEm: string } | null = null;
      try {
        const r = await fetch(`/api/v2/rascunhos/${chave}`, { cache: "no-store" });
        if (r.ok) servidor = (await r.json()).rascunho;
      } catch {
        /* offline */
      }
      if (!vivo) return;
      const emServidor = servidor ? new Date(servidor.atualizadoEm).getTime() : 0;
      const melhor = local && local.em >= emServidor ? { dados: local.dados, em: new Date(local.em) } : servidor ? { dados: servidor.dados, em: new Date(servidor.atualizadoEm) } : null;
      if (melhor && !(vazio.current?.(melhor.dados) ?? false)) setRecuperado(melhor);
    })();
    return () => {
      vivo = false;
    };
  }, [chave]);

  const enviar = useCallback(async () => {
    const g = ultimo.current;
    if (!g || g.enviado) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setEstado("offline");
      return;
    }
    setEstado("salvando");
    try {
      const r = await fetch(`/api/v2/rascunhos/${chave}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dados: g.dados }) });
      if (!r.ok) throw new Error(String(r.status));
      g.enviado = true;
      gravarLocal(chave, g);
      setSalvoEm(new Date());
      setEstado("salvo");
    } catch {
      setEstado(navigator.onLine ? "erro" : "offline");
    }
  }, [chave]);

  useEffect(() => {
    const voltou = () => void enviar();
    window.addEventListener("online", voltou);
    return () => window.removeEventListener("online", voltou);
  }, [enviar]);

  const salvar = useCallback(
    (dados: T) => {
      if (vazio.current?.(dados)) return;
      const g = { dados, em: Date.now(), enviado: false };
      ultimo.current = g;
      gravarLocal(chave, g);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void enviar(), atraso);
    },
    [chave, enviar, atraso],
  );

  const apagarTudo = useCallback(() => {
    try {
      localStorage.removeItem(CHAVE_LOCAL(chave));
    } catch {
      /* nada */
    }
    ultimo.current = null;
    if (timer.current) clearTimeout(timer.current);
    void fetch(`/api/v2/rascunhos/${chave}`, { method: "DELETE" }).catch(() => undefined);
  }, [chave]);

  return {
    recuperado,
    estado,
    salvoEm,
    salvar,
    continuar: () => {
      const d = recuperado?.dados ?? null;
      setRecuperado(null);
      return d;
    },
    descartar: () => {
      setRecuperado(null);
      apagarTudo();
    },
    concluir: () => {
      apagarTudo();
      setEstado("ocioso");
    },
  };
}
