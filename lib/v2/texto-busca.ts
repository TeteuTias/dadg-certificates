// Busca que ignora acento e maiúscula: "vitoria borges" acha "Vitória  Borges" (e o contrário).
// Serve para RegExp do Mongo (PCRE em UTF-8) e do navegador. Também cuida de espaço duplo entre palavras.
// E a data do evento (primeira e última etapa do cronograma), sempre no fuso de Brasília.

const VARIANTES: Record<string, string> = {
  a: "aáàâãäå",
  e: "eéèêë",
  i: "iíìîï",
  o: "oóòôõö",
  u: "uúùûü",
  c: "cç",
  n: "nñ",
  y: "yýÿ",
};
// Acento solto (texto colado de Mac/PDF guarda "o" + acento separados).
const MARCAS = "[̀-ͯ]*";

export const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

/** Fonte de RegExp (sem flags) que casa o termo ignorando acento; espaços viram \s+. Use com a flag "i". */
export function fonteSemAcento(termo: string) {
  const limpo = semAcento(termo.trim()).replace(/\s+/g, " ");
  let out = "";
  for (const ch of limpo) {
    if (ch === " ") out += "\\s+";
    else if (VARIANTES[ch]) out += `[${VARIANTES[ch]}${VARIANTES[ch].toUpperCase()}]${MARCAS}`;
    else out += esc(ch);
  }
  return out;
}

export const regexSemAcento = (termo: string) => new RegExp(fonteSemAcento(termo), "i");

/** Filtro do Mongo para nome de pessoa: todas as palavras, em qualquer ordem ("vitoria oliveira" acha "Vitória Borges de Oliveira"). */
export function filtroPalavras(campo: string, termo: string): Record<string, unknown> {
  const palavras = termo.trim().split(/\s+/).filter(Boolean).slice(0, 8);
  if (palavras.length <= 1) return { [campo]: regexSemAcento(termo) };
  return { $and: palavras.map((p) => ({ [campo]: regexSemAcento(p) })) };
}

type ComCronograma = { statusDetails?: { timeLine?: { startDate?: string | Date; endDate?: string | Date }[] } | null };

const FUSO = "America/Sao_Paulo";
const diaMes = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });
const diaMesAno = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO });

/** "19/08/2026", "16/12 a 18/12/2026" ou "" quando o evento não tem etapas no cronograma. */
export function dataEvento(evento?: unknown) {
  const ev = evento as ComCronograma | null | undefined;
  const etapas = (ev?.statusDetails?.timeLine || [])
    .filter((t) => t?.startDate)
    .map((t) => [new Date(t.startDate as string), new Date((t.endDate || t.startDate) as string)] as const)
    .filter(([a, b]) => !isNaN(a.getTime()) && !isNaN(b.getTime()));
  if (!etapas.length) return "";
  const ini = new Date(Math.min(...etapas.map(([a]) => a.getTime())));
  const fim = new Date(Math.max(...etapas.map(([, b]) => b.getTime())));
  if (diaMesAno(ini) === diaMesAno(fim)) return diaMesAno(ini);
  return `${diaMes(ini)} a ${diaMesAno(fim)}`;
}

/** Data do evento; sem cronograma, a data em que foi criado no painel ("criado em 31/08/2026"). */
export function dataOuCriacao(evento?: unknown) {
  const d = dataEvento(evento);
  if (d) return d;
  const criado = (evento as { createdAt?: string | Date } | null | undefined)?.createdAt;
  const c = criado ? new Date(criado) : null;
  return c && !isNaN(c.getTime()) ? `criado em ${diaMesAno(c)}` : "";
}
