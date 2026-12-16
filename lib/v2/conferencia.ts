// Conferência antes de emitir (um certificado, planilha ou frente e verso) e ao criar evento.
// Função pura (roda no navegador e no servidor): devolve a lista de problemas; qualquer "erro" trava o botão Emitir.
// A largura do texto é estimada pela fonte (média de 0,52 da altura por caractere na fonte dos certificados); a prévia
// desenhada na tela continua sendo a referência final.

export type Nivel = "erro" | "aviso";
export type Problema = { nivel: Nivel; campo: string; mensagem: string; codigo: "DADG-EMI-005"; linha?: number };

type Estilo = { fontSize?: string | number; width?: string | number; maxWidth?: string | number; left?: string | number } | undefined;

export type Entrada = {
  /** Largura do fundo em px (as posições do evento são em px sobre o fundo). Padrão 2000 (A4 deitado do v1). */
  larguraFundo?: number;
  fundo?: { frente?: string | null; frenteExiste?: boolean | null; verso?: string | null; versoExiste?: boolean | null };
  estilos?: { nome?: Estilo; topo?: Estilo; base?: Estilo; caixa?: Estilo };
  horas?: string | null;
  /** Textos de cada certificado (uma linha por pessoa na planilha). */
  linhas: { nome?: string; cpf?: string; email?: string; topo?: string; base?: string }[];
  /** Variáveis usadas nos textos ({{nome}}, {{horas}}, {{evento}}...) e seus valores. */
  variaveis?: Record<string, string | null | undefined>;
  assinaturas?: { nome: string; coordenadoria?: string | null; ativa?: boolean }[];
  coordenadoria?: string | null;
  verso?: { ativo: boolean; itens: number };
};

const px = (v: unknown, base: number): number | null => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).trim();
  if (s.endsWith("%")) return (parseFloat(s) / 100) * base;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};

export function larguraTexto(texto: string, fonte: number) {
  let soma = 0;
  for (const ch of texto) soma += /[MWmw@]/.test(ch) ? 0.85 : /[A-Z]/.test(ch) ? 0.64 : /[iljtf.,;:'!| ]/.test(ch) ? 0.3 : 0.52;
  return soma * fonte;
}

/** Quantas linhas o texto ocupa numa caixa de largura dada (quebra por palavra). */
export function linhasOcupadas(texto: string, fonte: number, largura: number) {
  if (!texto) return 0;
  let linhas = 1;
  let atual = 0;
  const espaco = larguraTexto(" ", fonte);
  for (const palavra of texto.split(/\s+/)) {
    const w = larguraTexto(palavra, fonte);
    if (w > largura) return Infinity; // palavra sozinha maior que a caixa: quebra no meio
    if (atual && atual + espaco + w > largura) {
      linhas++;
      atual = w;
    } else atual += (atual ? espaco : 0) + w;
  }
  return linhas;
}

export function conferir(e: Entrada): Problema[] {
  const out: Problema[] = [];
  const add = (nivel: Nivel, campo: string, mensagem: string, linha?: number) => out.push({ nivel, campo, mensagem, codigo: "DADG-EMI-005", linha });
  const W = e.larguraFundo || 2000;

  if (e.fundo) {
    if (!e.fundo.frente) add("erro", "fundo", "O evento está sem fundo (frente) do certificado.");
    else if (e.fundo.frenteExiste === false) add("erro", "fundo", `O fundo “${e.fundo.frente}” não existe no armazenamento.`);
    if (e.fundo.verso && e.fundo.versoExiste === false) add("erro", "verso", `O verso “${e.fundo.verso}” não existe no armazenamento.`);
  }
  if (e.horas !== undefined && !String(e.horas ?? "").trim()) add("erro", "horas", "Carga horária vazia: o texto do certificado sairia sem as horas.");
  if (e.verso?.ativo && e.verso.itens === 0) add("aviso", "verso", "Verso ligado, mas sem programação: sairá em branco.");

  for (const [k, v] of Object.entries(e.variaveis || {})) if (!String(v ?? "").trim()) add("erro", `{{${k}}}`, `A variável {{${k}}} está vazia.`);

  const caixa = e.estilos?.caixa;
  const larguraPadrao = px(caixa?.width ?? caixa?.maxWidth, W) ?? W * 0.8;
  const regras: [keyof NonNullable<Entrada["estilos"]>, "nome" | "topo" | "base", string, number][] = [
    ["nome", "nome", "Nome", 1],
    ["topo", "topo", "Texto de cima", 3],
    ["base", "base", "Texto de baixo", 4],
  ];

  e.linhas.forEach((l, i) => {
    const n = e.linhas.length > 1 ? i + 1 : undefined;
    if (!l.nome?.trim()) add("erro", "nome", "Nome vazio.", n);
    else if (/\s{2,}|^\s|\s$/.test(l.nome)) add("aviso", "nome", "Nome com espaços sobrando (serão removidos).", n);
    if (l.cpf && l.cpf.replace(/\D/g, "").length !== 11) add("erro", "cpf", "CPF incompleto.", n);
    if (l.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(l.email)) add("aviso", "email", "E-mail com formato estranho: o aviso de certificado não vai chegar.", n);
    for (const t of [l.topo, l.base]) {
      const sobra = t?.match(/\{\{\s*[\w.]+\s*\}\}/);
      if (sobra) add("erro", "texto", `Variável ${sobra[0]} não foi preenchida.`, n);
    }
    for (const [chave, campo, rotulo, maxLinhas] of regras) {
      const texto = (l[campo] || "").trim();
      if (!texto) continue;
      const est = e.estilos?.[chave];
      const fonte = px(est?.fontSize, W) ?? (chave === "nome" ? 52 : 28);
      const largura = px(est?.width ?? est?.maxWidth, W) ?? larguraPadrao;
      const ocupa = linhasOcupadas(texto, fonte, largura);
      if (ocupa === Infinity) add("erro", campo, `${rotulo}: uma palavra não cabe na largura e quebraria no meio.`, n);
      else if (ocupa > maxLinhas) add(chave === "nome" ? "erro" : "aviso", campo, `${rotulo} não cabe: ocupa ${ocupa} linha(s), o espaço é de ${maxLinhas}.`, n);
    }
  });

  if (e.assinaturas) {
    if (!e.assinaturas.length) add("aviso", "assinatura", "Nenhuma assinatura no certificado.");
    for (const a of e.assinaturas) {
      if (a.ativa === false) add("erro", "assinatura", `A assinatura de ${a.nome} está desativada (mandato encerrado).`);
      if (e.coordenadoria && a.coordenadoria && a.coordenadoria !== e.coordenadoria && a.coordenadoria !== "DADG")
        add("erro", "assinatura", `A assinatura de ${a.nome} é da ${a.coordenadoria}, mas o evento é da ${e.coordenadoria}.`);
    }
  }
  return out;
}

export const temErro = (p: Problema[]) => p.some((x) => x.nivel === "erro");
