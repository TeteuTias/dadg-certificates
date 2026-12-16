// Configurações completas do painel, num documento só em painel.configuracoes (só administrador lê e grava).
// Não mexe em AppSettings (blogEnabled), que o site lê de forma pública. Segredos NUNCA ficam aqui: integrações
// mostram só se a variável existe e o resultado do "Testar conexão".
import mongoose from "mongoose";
import { COORDENADORIAS } from "@/lib/avisos";
import { ErroDadg } from "@/lib/erros";

export const CONFIG = "painel.configuracoes";

export type Cargo = { cargo: string; nome: string; inicio: string; fim: string };
export type Configuracoes = {
  organizacao: { nome: string; sigla: string; cnpj: string; endereco: string; corPrincipal: string; corApoio: string; site: string; instagram: string; whatsapp: string; email: string };
  gestao: { nome: string; inicio: string; fim: string; cargos: Cargo[] };
  coordenadorias: { sigla: string; nome: string; cor: string; responsavel: string; email: string }[];
  periodos: { nome: string; inicio: string; fim: string }[];
  email: { remetenteNome: string; endereco: string; responderPara: string; assinatura: string; rodape: string; certificadoAuto: boolean };
  privacidade: { retencaoInscricoesMeses: number; retencaoCertificadosAnos: number; retencaoOuvidoriaMeses: number; retencaoAcessosDias: number; encarregado: string; emailPedidos: string };
  manutencao: { ativa: boolean; mensagem: string; ate: string };
  atualizadoEm?: Date;
  atualizadoPor?: string;
};

export const PADRAO: Configuracoes = {
  organizacao: {
    nome: "Diretório Acadêmico Diogo Guimarães",
    sigla: "DADG",
    cnpj: "",
    endereco: "IMEPAC Araguari, MG",
    corPrincipal: "#02568A",
    corApoio: "#0F1B2A",
    site: "https://www.dadg.com.br",
    instagram: "",
    whatsapp: "",
    email: "",
  },
  gestao: { nome: "", inicio: "", fim: "", cargos: [] },
  coordenadorias: COORDENADORIAS.map((c) => ({ sigla: c.sigla, nome: c.sigla, cor: "#02568A", responsavel: "", email: c.email })),
  periodos: [],
  email: { remetenteNome: "DADG", endereco: "nao-responda@dadg.com.br", responderPara: "", assinatura: "Equipe DADG", rodape: "", certificadoAuto: true },
  privacidade: { retencaoInscricoesMeses: 24, retencaoCertificadosAnos: 10, retencaoOuvidoriaMeses: 60, retencaoAcessosDias: 180, encarregado: "", emailPedidos: "" },
  manutencao: { ativa: false, mensagem: "", ate: "" },
};

const col = () => mongoose.connection.db!.collection<Configuracoes & { _id: string }>(CONFIG);

export async function lerConfiguracoes(): Promise<Configuracoes> {
  const doc = await col().findOne({ _id: "painel" });
  if (!doc) return structuredClone(PADRAO);
  const { _id, ...resto } = doc;
  void _id;
  const out = structuredClone(PADRAO) as Configuracoes;
  for (const k of Object.keys(PADRAO) as (keyof Configuracoes)[]) {
    const v = (resto as Partial<Configuracoes>)[k];
    if (v === undefined) continue;
    (out as Record<string, unknown>)[k] = Array.isArray(v) ? v : typeof v === "object" && v ? { ...(PADRAO[k] as object), ...(v as object) } : v;
  }
  out.atualizadoEm = resto.atualizadoEm;
  out.atualizadoPor = resto.atualizadoPor;
  return out;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const COR = /^#[0-9A-Fa-f]{6}$/;
const txt = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);

export function cnpjValido(cnpj: string) {
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** Contraste do texto branco sobre a cor (WCAG, mínimo 4,5). */
export function contrasteBranco(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return 1.05 / (l + 0.05);
}

type Secao = keyof Omit<Configuracoes, "atualizadoEm" | "atualizadoPor">;
export const SECOES: Secao[] = ["organizacao", "gestao", "coordenadorias", "periodos", "email", "privacidade", "manutencao"];

/** Valida e normaliza uma seção. Erros de campo viram DADG-CFG-00x com { campo } em extra. */
export function validarSecao(secao: Secao, v: unknown): Configuracoes[Secao] {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const falha = (codigo: "DADG-CFG-001" | "DADG-CFG-002" | "DADG-CFG-003" | "DADG-CFG-004" | "DADG-CFG-006", campo: string, msg?: string) => {
    throw new ErroDadg(codigo, msg, 400, { campo });
  };
  switch (secao) {
    case "organizacao": {
      const r = {
        nome: txt(o.nome),
        sigla: txt(o.sigla, 20),
        cnpj: txt(o.cnpj, 20),
        endereco: txt(o.endereco, 300),
        corPrincipal: txt(o.corPrincipal, 7),
        corApoio: txt(o.corApoio, 7),
        site: txt(o.site),
        instagram: txt(o.instagram, 80),
        whatsapp: txt(o.whatsapp, 30),
        email: txt(o.email, 120),
      };
      if (!r.nome || !r.sigla) falha("DADG-CFG-006", !r.nome ? "nome" : "sigla", "Nome e sigla são obrigatórios.");
      if (r.cnpj && !cnpjValido(r.cnpj)) falha("DADG-CFG-001", "cnpj");
      for (const k of ["corPrincipal", "corApoio"] as const) if (!COR.test(r[k])) falha("DADG-CFG-006", k, "Use a cor no formato #RRGGBB.");
      if (contrasteBranco(r.corPrincipal) < 4.5) falha("DADG-CFG-002", "corPrincipal");
      if (r.email && !EMAIL.test(r.email)) falha("DADG-CFG-006", "email");
      if (r.site && !/^https:\/\//.test(r.site)) falha("DADG-CFG-006", "site", "O site precisa começar com https://");
      return r;
    }
    case "gestao": {
      const r = {
        nome: txt(o.nome, 120),
        inicio: txt(o.inicio, 10),
        fim: txt(o.fim, 10),
        cargos: (Array.isArray(o.cargos) ? o.cargos : []).slice(0, 40).map((c: Record<string, unknown>) => ({ cargo: txt(c?.cargo, 80), nome: txt(c?.nome, 120), inicio: txt(c?.inicio, 10), fim: txt(c?.fim, 10) })),
      };
      for (const [campo, a, b] of [["fim", r.inicio, r.fim] as const, ...r.cargos.map((c, i) => [`cargos.${i}.fim`, c.inicio, c.fim] as const)]) {
        if ((a && !DATA.test(a)) || (b && !DATA.test(b))) falha("DADG-CFG-006", campo, "Data no formato AAAA-MM-DD.");
        if (a && b && b < a) falha("DADG-CFG-003", campo);
      }
      return r;
    }
    case "coordenadorias": {
      const lista = (Array.isArray(v) ? v : []).slice(0, 30).map((c: Record<string, unknown>) => ({ sigla: txt(c?.sigla, 20).toUpperCase(), nome: txt(c?.nome, 120), cor: txt(c?.cor, 7) || "#02568A", responsavel: txt(c?.responsavel, 120), email: txt(c?.email, 120) }));
      lista.forEach((c, i) => {
        if (!c.sigla) falha("DADG-CFG-006", `${i}.sigla`, "Toda coordenadoria precisa de sigla.");
        if (c.email && !EMAIL.test(c.email)) falha("DADG-CFG-006", `${i}.email`);
        if (!COR.test(c.cor)) falha("DADG-CFG-006", `${i}.cor`);
      });
      if (new Set(lista.map((c) => c.sigla)).size !== lista.length) falha("DADG-CFG-006", "sigla", "Siglas repetidas.");
      return lista;
    }
    case "periodos": {
      const lista = (Array.isArray(v) ? v : []).slice(0, 40).map((p: Record<string, unknown>) => ({ nome: txt(p?.nome, 20), inicio: txt(p?.inicio, 10), fim: txt(p?.fim, 10) }));
      lista.forEach((p, i) => {
        if (!p.nome || !DATA.test(p.inicio) || !DATA.test(p.fim)) falha("DADG-CFG-006", `${i}`, "Cada período precisa de nome, início e fim.");
        if (p.fim < p.inicio) falha("DADG-CFG-003", `${i}.fim`);
      });
      const ord = [...lista].sort((a, b) => a.inicio.localeCompare(b.inicio));
      for (let i = 1; i < ord.length; i++) if (ord[i].inicio <= ord[i - 1].fim) falha("DADG-CFG-004", ord[i].nome);
      return lista.sort((a, b) => b.inicio.localeCompare(a.inicio));
    }
    case "email": {
      const r = { remetenteNome: txt(o.remetenteNome, 80), endereco: txt(o.endereco, 120), responderPara: txt(o.responderPara, 120), assinatura: txt(o.assinatura, 600), rodape: txt(o.rodape, 600), certificadoAuto: o.certificadoAuto !== false };
      if (!EMAIL.test(r.endereco)) falha("DADG-CFG-006", "endereco");
      if (r.responderPara && !EMAIL.test(r.responderPara)) falha("DADG-CFG-006", "responderPara");
      return r;
    }
    case "privacidade": {
      const n = (x: unknown, min: number, max: number, campo: string) => {
        const k = Number(x);
        if (!Number.isInteger(k) || k < min || k > max) falha("DADG-CFG-006", campo, `Use um número entre ${min} e ${max}.`);
        return k;
      };
      const r = {
        retencaoInscricoesMeses: n(o.retencaoInscricoesMeses, 1, 240, "retencaoInscricoesMeses"),
        retencaoCertificadosAnos: n(o.retencaoCertificadosAnos, 1, 100, "retencaoCertificadosAnos"),
        retencaoOuvidoriaMeses: n(o.retencaoOuvidoriaMeses, 1, 240, "retencaoOuvidoriaMeses"),
        retencaoAcessosDias: n(o.retencaoAcessosDias, 7, 3650, "retencaoAcessosDias"),
        encarregado: txt(o.encarregado, 120),
        emailPedidos: txt(o.emailPedidos, 120),
      };
      if (r.emailPedidos && !EMAIL.test(r.emailPedidos)) falha("DADG-CFG-006", "emailPedidos");
      return r;
    }
    case "manutencao": {
      const r = { ativa: o.ativa === true, mensagem: txt(o.mensagem, 400), ate: txt(o.ate, 16) };
      if (r.ativa && !r.mensagem) falha("DADG-CFG-006", "mensagem", "Escreva a mensagem que os alunos vão ver.");
      return r;
    }
  }
}

export async function salvarSecao(secao: string, valor: unknown, ator: string) {
  if (!SECOES.includes(secao as Secao)) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const limpo = validarSecao(secao as Secao, valor);
  await col().updateOne({ _id: "painel" }, { $set: { [secao]: limpo, atualizadoEm: new Date(), atualizadoPor: ator } }, { upsert: true });
  return limpo;
}
