"use client";
// Peças comuns das telas da CLAM no v2: chamada às rotas v1 com código de erro, abas do processo e situação pelas datas.
import type { ReactNode } from "react";
import { Abas, Aviso, Etiqueta } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";
import { ErroApi } from "@/lib/v2/api";

/** Mensagens e códigos (catálogo DADG-CLM) para os erros que as rotas v1 da CLAM devolvem em `error`. */
const ERROS: Record<string, [string, string]> = {
  DUPLICATE_EXAM: ["Esta liga ou sigla já foi adicionada ao processo.", "DADG-CLM-010"],
  INVALID_ACADEMIC_LEAGUE: ["A liga selecionada não possui dados válidos no catálogo oficial.", "DADG-CLM-009"],
  ACADEMIC_LEAGUE_NOT_FOUND: ["A liga selecionada não existe mais no catálogo oficial.", "DADG-CLM-008"],
  INVALID_EXAM_ACRONYM: ["Use uma sigla de até 30 caracteres, com letras, números, hífen ou sublinhado.", "DADG-CLM-011"],
  INVALID_EXAM: ["Confira a liga e o período da prova. O fim deve ocorrer depois do início.", "DADG-CLM-007"],
  INVALID_PROCESS: ["Confira o título, o período e os limites do processo.", "DADG-CLM-004"],
  CAPACITY_BELOW_ALLOCATED: ["A capacidade não pode ser menor que o total de vagas já ocupadas ou reservadas.", "DADG-CLM-005"],
  PROCESS_HAS_ENROLLMENTS: ["Este processo possui inscrições ou cobranças vinculadas e não pode ser excluído.", "DADG-CLM-115"],
  PAYMENT_SESSION_NOT_FOUND: ["Pagamento não encontrado na conciliação. Confira o ID no comprovante do candidato.", "DADG-PAG-102"],
  INVALID_SESSION_ID: ["ID da sessão de pagamento inválido. Confira o ID no comprovante do candidato.", "DADG-CLM-111"],
  IMPORT_PREVIEW_STALE: ["Os dados mudaram depois da prévia. Confira novamente o arquivo.", "DADG-CLM-019"],
  IMPORT_HAS_ERRORS: ["Corrija os erros indicados antes de confirmar.", "DADG-CLM-027"],
  FILE_TOO_LARGE: ["Limite: arquivo de 10 MB e 50 mil linhas.", "DADG-CLM-026"],
  INVALID_XLSX: ["Envie um arquivo Excel .xlsx válido.", "DADG-CLM-025"],
  IMPORT_FORMULA_NOT_ALLOWED: ["A planilha contém fórmulas. Cole somente os valores antes de importar.", "DADG-CLM-020"],
  IMPORT_IDENTIFIER_MUST_BE_TEXT: ["Matrículas e identificadores precisam estar no formato Texto, preservando zeros iniciais.", "DADG-CLM-021"],
  IMPORT_WRONG_PROCESS: ["O arquivo pertence a outro processo seletivo.", "DADG-CLM-022"],
  INVALID_IMPORT_HEADERS: ["Colunas inválidas. Use o modelo disponibilizado nesta página.", "DADG-CLM-023"],
  EMPTY_IMPORT: ["O arquivo não possui linhas de dados.", "DADG-CLM-024"],
  REPORT_STORAGE_SETUP_REQUIRED: ["A preparação da área de relatórios ainda precisa ser aplicada pelo responsável pelo sistema.", "DADG-CLM-112"],
  QUESTION_COUNT_BELOW_SCORES: ["Existem notas maiores que o novo total de questões.", "DADG-CLM-014"],
  DUPLICATE_OR_INVALID_ACRONYM: ["As siglas devem ser únicas e conter até 30 letras, números, hífen ou sublinhado.", "DADG-CLM-015"],
  INVALID_REPORT_DATES: ["Confira as datas dos dias de prova.", "DADG-CLM-016"],
  INVALID_REPORT_SETTINGS: ["Confira siglas, vagas e quantidade de questões.", "DADG-CLM-017"],
};

/** Chama uma rota v1 da CLAM; erro vira ErroApi com a mensagem traduzida e o código (ou o código padrão da tela). */
export async function clamApi<T = Record<string, unknown>>(url: string, init: RequestInit & { json?: unknown } = {}, padrao: [string, string] = ["Falha na operação.", "DADG-SIS-101"]): Promise<T> {
  const { json, ...resto } = init;
  let r: Response;
  try {
    r = await fetch(url, {
      cache: "no-store",
      ...resto,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(resto.headers || {}) },
      body: json !== undefined ? JSON.stringify(json) : resto.body,
    });
  } catch {
    throw new ErroApi("Sem conexão com o servidor.", padrao[1], 0);
  }
  const dados = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    const e = dados.error;
    const conhecido = typeof e === "string" ? ERROS[e] : undefined;
    const mensagem = conhecido?.[0] || (typeof e === "string" && e ? e : padrao[0]);
    const codigo = conhecido?.[1] || (r.status === 401 ? "DADG-AUT-001" : r.status === 403 ? "DADG-AUT-002" : padrao[1]);
    throw new ErroApi(mensagem, codigo, r.status, { ...dados, erro: e });
  }
  return dados as T;
}

/** Código interno (ex.: DUPLICATE_EXAM) que veio no erro, para decidir em que campo mostrar. */
export const erroCru = (e: unknown) => (e instanceof ErroApi ? String(e.dados?.erro ?? "") : "");

export type Processo = {
  id: string;
  title?: string;
  registrationStartDate: string | Date;
  registrationEndDate: string | Date;
  maxExamsPerApplication: number;
  maxCapacity: number;
  paidCount?: number;
  reservedCount?: number;
  remainingCapacity?: number;
};

export const tituloProcesso = (p: Pick<Processo, "title" | "registrationStartDate">) => p.title?.trim() || `Processo seletivo CLAM ${new Date(p.registrationStartDate).getFullYear()}`;

export function situacaoProcesso(p: Pick<Processo, "registrationStartDate" | "registrationEndDate">): [string, "ok" | "acento" | ""] {
  const agora = Date.now();
  if (agora < new Date(p.registrationStartDate).getTime()) return ["Agendado", "acento"];
  if (agora <= new Date(p.registrationEndDate).getTime()) return ["Inscrições abertas", "ok"];
  return ["Encerrado", ""];
}
export function EtiquetaSituacao({ p }: { p: Pick<Processo, "registrationStartDate" | "registrationEndDate"> }) {
  const [t, c] = situacaoProcesso(p);
  return <Etiqueta tipo={c}>{t}</Etiqueta>;
}

const fmt = (d: string | Date, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", ...o });
export const dataHora = (d: string | Date) => fmt(d, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const diaMes = (d: string | Date) => fmt(d, { day: "2-digit", month: "2-digit" });
export const hora = (d: string | Date) => fmt(d, { hour: "2-digit", minute: "2-digit" });
/** "16/12 · 14:00 a 16:00" (ou com a data do fim quando a prova vira o dia). */
export function periodoProva(ini: string | Date, fim: string | Date) {
  return diaMes(ini) === diaMes(fim) ? `${diaMes(ini)} · ${hora(ini)} a ${hora(fim)}` : `${diaMes(ini)} ${hora(ini)} a ${diaMes(fim)} ${hora(fim)}`;
}
export const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type AbaClam = "Visão geral" | "Ligas e provas" | "Preços" | "Relatórios e correção" | "Ferramentas";
export function AbasClam({ id, ativa }: { id: string; ativa: AbaClam }) {
  const b = `/selective-processes/${id}`;
  return (
    <Abas
      ativa={ativa}
      itens={[
        { rotulo: "Visão geral", href: b },
        { rotulo: "Ligas e provas", href: `${b}?aba=ligas` },
        { rotulo: "Preços", href: `${b}?aba=precos` },
        { rotulo: "Relatórios e correção", href: `${b}/reports` },
        { rotulo: "Ferramentas", href: `${b}?aba=ferramentas` },
      ]}
    />
  );
}

/** Código curto ao lado do erro de um campo. */
export const CodCampo = ({ c }: { c: string }) => (
  <span className="codigo-campo" title="Código do erro: informe ao TI">
    {c}
  </span>
);
export const ErroCampo = ({ msg, c }: { msg: ReactNode; c?: string | null }) => (
  <>
    {msg} {c ? <CodCampo c={c} /> : null}
  </>
);

/** Faixa de erro dentro da tela (não some sozinha), com o código e Copiar. */
export function ErroFaixa({ titulo, texto, codigo, children }: { titulo: ReactNode; texto?: ReactNode; codigo?: string | null; children?: ReactNode }) {
  return (
    <Aviso tipo="perigo" icone="alerta">
      <strong>{titulo}</strong>
      {texto ? <> {texto}</> : null}
      {children}
      {codigo ? (
        <div style={{ marginTop: 8 }}>
          <CodigoErro codigo={codigo} />
        </div>
      ) : null}
    </Aviso>
  );
}
