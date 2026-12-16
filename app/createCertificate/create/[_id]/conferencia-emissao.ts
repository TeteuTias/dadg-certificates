// Monta a entrada da conferência (lib/v2/conferencia) a partir do evento e das linhas a emitir.
// A conferência local roda enquanto se digita; antes de emitir, a mesma entrada vai ao servidor
// (POST /api/v2/conferencia), que também confere se o fundo existe no armazenamento.

import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { conferir, temErro, type Entrada, type Problema } from "@/lib/v2/conferencia";
import { api } from "@/lib/v2/api";

type Estilo = { fontSize?: string | number; width?: string | number; maxWidth?: string | number; left?: string | number };

const estilo = (s: unknown): Estilo | undefined => {
  if (!s || typeof s !== "object") return undefined;
  const o = s as Record<string, unknown>;
  const v = (x: unknown) => (typeof x === "string" || typeof x === "number" ? x : undefined);
  return { fontSize: v(o.fontSize), width: v(o.width), maxWidth: v(o.maxWidth), left: v(o.left) };
};

export function entradaDoEvento(
  evento: IEventCertificate,
  linhas: Entrada["linhas"],
  extra: { horas?: string | null; arquivoProprio?: boolean; verso?: Entrada["verso"] } = {},
): Entrada {
  return {
    // Com arquivo pronto (ID do envio), o fundo do evento não é usado.
    fundo: extra.arquivoProprio ? undefined : { frente: evento.templatePath || null, verso: extra.verso?.ativo ? evento.templateVersePath || null : null },
    estilos: {
      nome: estilo(evento.styleNameText),
      topo: estilo(evento.styleFrontTopperText),
      base: estilo(evento.styleFrontBottomText),
    },
    horas: extra.horas,
    linhas,
    verso: extra.verso,
  };
}

export const conferirLocal = (e: Entrada) => conferir(e);

/** Conferência no servidor; devolve os problemas e se trava a emissão. */
export async function conferirNoServidor(e: Entrada): Promise<{ problemas: Problema[]; travar: boolean }> {
  const r = await api<{ problemas: Problema[]; travar: boolean }>("/api/v2/conferencia", { method: "POST", json: e });
  return { problemas: r.problemas || [], travar: r.travar ?? temErro(r.problemas || []) };
}

/** Problemas só do fundo (frente/verso), para mostrar logo ao abrir a tela. */
export const soFundo = (p: Problema[]) => p.filter((x) => x.campo === "fundo" || (x.campo === "verso" && /armazenamento/.test(x.mensagem)));

/** Junta sem repetir a mesma mensagem. */
export function juntar(...listas: Problema[][]) {
  const vistos = new Set<string>();
  const out: Problema[] = [];
  for (const l of listas)
    for (const p of l) {
      const k = `${p.linha ?? ""}|${p.mensagem}`;
      if (!vistos.has(k)) {
        vistos.add(k);
        out.push(p);
      }
    }
  return out;
}

/** Baixa a planilha modelo (CSV) com os cabeçalhos que a leitura reconhece. */
export function baixarModeloPlanilha(nome = "modelo-certificados.csv") {
  const csv = "﻿Nome completo;CPF;E-mail;Primeiro texto;Segundo texto;Carga horária\nVitor Virginio Barcelos;000.000.000-00;vitor@exemplo.com;Certificamos que;participou do evento;8\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lê a planilha, tira linhas e colunas vazias e linhas repetidas (mesma limpeza do painel antigo). */
export function limparPlanilha(rawData: unknown[][]): string[][] {
  let cleaned = rawData.map((r) => r.map((c) => (c === undefined || c === null ? "" : String(c)))).filter((row) => row.some((cell) => cell.trim() !== ""));
  if (cleaned.length) {
    const maxCols = Math.max(...cleaned.map((r) => r.length));
    const keep: number[] = [];
    for (let c = 0; c < maxCols; c++) if (cleaned.some((r) => r[c] !== undefined && r[c].trim() !== "")) keep.push(c);
    cleaned = cleaned.map((row) => keep.map((c) => row[c] ?? ""));
    // Linhas idênticas (mesclagens expandidas) viram um certificado só.
    const vistos = new Set<string>();
    cleaned = cleaned.filter((row, i) => {
      if (i === 0) return true;
      const k = JSON.stringify(row);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }
  return cleaned;
}
