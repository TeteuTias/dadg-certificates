// Planilha de certificados em lote: em que coluna está cada campo e como cada linha vira certificado.
// Quando a planilha traz textos ou carga horária por linha (trabalhos diferentes, um texto para cada autor),
// eles valem para aquela linha; o que for preenchido no passo de configuração só cobre as células vazias.

export type SheetField =
  | "ownerName"
  | "ownerCpf"
  | "ownerEmail"
  | "frontTopperText"
  | "frontBottomText"
  | "certificateHours";

export type SheetColumns = Partial<Record<SheetField, number>>;

export const SHEET_FIELD_LABELS: Record<SheetField, string> = {
  ownerName: "Nome",
  ownerCpf: "CPF",
  ownerEmail: "E-mail",
  frontTopperText: "Primeiro texto",
  frontBottomText: "Segundo texto",
  certificateHours: "Carga horária",
};

// Textos antes de nome: "nome" é palavra comum e não pode roubar a coluna de outro campo.
const ALIASES: [SheetField, string[]][] = [
  ["frontTopperText", ["PRIMEIRO TEXTO", "TEXTO SUPERIOR", "TEXTO 1", "1 TEXTO", "TEXTO DE CIMA", "TEXTO DO TOPO"]],
  ["frontBottomText", ["SEGUNDO TEXTO", "TEXTO INFERIOR", "TEXTO 2", "2 TEXTO", "TEXTO DE BAIXO", "TEXTO DA BASE"]],
  ["certificateHours", ["CARGA HORARIA", "HORAS", "CH"]],
  ["ownerEmail", ["EMAIL", "E MAIL"]],
  ["ownerCpf", ["CPF"]],
  ["ownerName", ["NOME COMPLETO", "NOME"]],
];

export const normalizeHeader = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

const hasWords = (header: string, alias: string) => ` ${header} `.includes(` ${alias} `);

/** Só o que o cabeçalho diz, sem supor posição. */
export function matchSheetHeader(header: unknown[]): SheetColumns {
  const normalized = header.map(normalizeHeader);
  const columns: SheetColumns = {};
  const used = new Set<number>();
  // Nome exato primeiro ("E-mail"), depois cabeçalho que contém o nome ("E-mail do autor").
  for (const matches of [(h: string, a: string) => h === a, hasWords]) {
    for (const [field, aliases] of ALIASES) {
      if (columns[field] !== undefined) continue;
      const index = normalized.findIndex(
        (h, i) => h && !used.has(i) && aliases.some((alias) => matches(h, alias)),
      );
      if (index >= 0) {
        columns[field] = index;
        used.add(index);
      }
    }
  }
  return columns;
}

/**
 * Colunas da planilha. Sem uma coluna de nome no cabeçalho, vale a ordem antiga do lote:
 * nome, CPF e e-mail nas três primeiras colunas.
 */
export function detectSheetColumns(header: unknown[]): { columns: SheetColumns; fromHeader: boolean } {
  const columns = matchSheetHeader(header);
  const fromHeader = columns.ownerName !== undefined;
  if (!fromHeader) {
    const used = new Set(Object.values(columns));
    (["ownerName", "ownerCpf", "ownerEmail"] as const).forEach((field, index) => {
      if (columns[field] === undefined && !used.has(index) && index < header.length) {
        columns[field] = index;
        used.add(index);
      }
    });
  }
  return { columns, fromHeader };
}

export type BulkDefaults = {
  frontTopperText?: unknown;
  frontBottomText?: unknown;
  certificateHours?: unknown;
};

export type BulkCertificateRow = {
  ownerName: string;
  ownerCpf: string;
  ownerEmail: string;
  frontTopperText: string;
  frontBottomText: string;
  certificateHours: string;
};

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "");

/**
 * Linhas de dados (sem o cabeçalho) viram certificados. `firstLine` é o número da primeira linha
 * na tabela mostrada ao admin, para a mensagem de erro apontar a linha certa.
 */
export function buildBulkRows(
  rows: unknown[][],
  columns: SheetColumns,
  defaults: BulkDefaults = {},
  firstLine = 2,
): { rows: BulkCertificateRow[]; errors: string[] } {
  const cell = (row: unknown[], field: SheetField) => {
    const index = columns[field];
    return index === undefined ? "" : text(row[index]);
  };
  const result: BulkCertificateRow[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    if (!row.some((value) => text(value))) return;
    const line = index + firstLine;
    const ownerName = cell(row, "ownerName");
    // Coluna ausente segue como antes (espaço); coluna presente e vazia é esquecimento.
    const ownerCpf = columns.ownerCpf === undefined ? " " : cell(row, "ownerCpf");
    const ownerEmail = columns.ownerEmail === undefined ? " " : cell(row, "ownerEmail");
    const missing = [
      !ownerName && "nome",
      !ownerCpf && "CPF",
      !ownerEmail && "e-mail",
    ].filter(Boolean);
    if (missing.length) {
      errors.push(`Linha ${line}: ${missing.join(", ")} em branco.`);
      return;
    }
    result.push({
      ownerName,
      ownerCpf,
      ownerEmail,
      frontTopperText: cell(row, "frontTopperText") || text(defaults.frontTopperText),
      frontBottomText: cell(row, "frontBottomText") || text(defaults.frontBottomText),
      // Sem carga horária, mesmo valor do lote com verso: o texto do trabalho já diz o que precisa.
      certificateHours: cell(row, "certificateHours") || text(defaults.certificateHours) || "0",
    });
  });

  return { rows: result, errors };
}

/** ID de um arquivo enviado pelo upload de modelo (certificado já pronto). */
export const isTemplateId = (value: string) => /^[a-f0-9]{24}$/i.test(value);
