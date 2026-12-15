// Texto de cima (antes do nome) e de baixo (depois do nome) do certificado, trocado em lote no painel do evento.
export const TEXT_KEYS = ["frontTopperText", "frontBottomText"] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type TextPatch = Partial<Record<TextKey, string>>;
export const TEXT_LABELS: Record<TextKey, string> = {
  frontTopperText: "texto de cima",
  frontBottomText: "texto de baixo",
};
export const MAX_TEXT_LENGTH = 3000;

// Chave ausente não mexe. Texto vazio é recusado: o PDF ficaria sem a frase.
export function parseTextPatch(value: unknown): TextPatch {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Informe o texto.");
  const patch: TextPatch = {};
  for (const [key, text] of Object.entries(value)) {
    if (!(TEXT_KEYS as readonly string[]).includes(key))
      throw new Error("Campo de texto desconhecido.");
    if (typeof text !== "string") throw new Error("Texto inválido.");
    const clean = text.replace(/\r\n?/g, "\n").trim();
    if (!clean) throw new Error(`O ${TEXT_LABELS[key as TextKey]} não pode ficar vazio.`);
    if (clean.length > MAX_TEXT_LENGTH)
      throw new Error(`O ${TEXT_LABELS[key as TextKey]} passa de ${MAX_TEXT_LENGTH} caracteres.`);
    patch[key as TextKey] = clean;
  }
  if (!Object.keys(patch).length) throw new Error("Nenhum texto alterado.");
  return patch;
}
