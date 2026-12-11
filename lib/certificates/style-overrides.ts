// Cor própria de um certificado, por cima do estilo do evento (mesmas chaves do evento).
export const TEXT_STYLE_KEYS = [
  "styleFrontTopperText",
  "styleNameText",
  "styleFrontBottomText",
] as const;
export type TextStyleKey = (typeof TEXT_STYLE_KEYS)[number];
export type StyleOverrides = Partial<Record<TextStyleKey, { color?: string }>>;
export type ColorPatch = Partial<Record<TextStyleKey, string | null>>;

// null volta para a cor do evento; chave ausente não mexe.
export function parseColorPatch(value: unknown): ColorPatch {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Informe as cores.");
  const patch: ColorPatch = {};
  for (const [key, color] of Object.entries(value)) {
    if (!(TEXT_STYLE_KEYS as readonly string[]).includes(key))
      throw new Error("Campo de cor desconhecido.");
    if (color !== null && !(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)))
      throw new Error("Cor inválida: use o formato #RRGGBB.");
    patch[key as TextStyleKey] = color === null ? null : color.toUpperCase();
  }
  if (!Object.keys(patch).length) throw new Error("Nenhuma cor alterada.");
  return patch;
}

export function colorPatchToUpdate(patch: ColorPatch) {
  const $set: Record<string, string> = {};
  const $unset: Record<string, 1> = {};
  for (const [key, color] of Object.entries(patch))
    if (color === null) $unset[`styleOverrides.${key}.color`] = 1;
    else if (color) $set[`styleOverrides.${key}.color`] = color;
  return {
    ...(Object.keys($set).length ? { $set } : {}),
    ...(Object.keys($unset).length ? { $unset } : {}),
  };
}

export function textStyle<T extends object>(
  event: unknown,
  overrides: StyleOverrides | undefined,
  key: TextStyleKey,
): T {
  const base = ((event as Record<string, unknown> | null)?.[key] || {}) as T;
  const color = overrides?.[key]?.color;
  return color ? { ...base, color } : base;
}

export function applyStyleOverrides(
  event: Record<string, unknown>,
  overrides: StyleOverrides | undefined,
) {
  if (!overrides) return event;
  const merged = { ...event };
  for (const key of TEXT_STYLE_KEYS)
    if (overrides[key]?.color) merged[key] = textStyle(event, overrides, key);
  return merged;
}
