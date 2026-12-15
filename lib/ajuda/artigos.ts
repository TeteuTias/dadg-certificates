// Central de Ajuda do painel: um artigo por função, em ordem de uso.
// O conteúdo (texto, prints e vídeos) é gerado junto com as gravações e fica em artigos.json;
// os arquivos de mídia ficam no R2, em ajuda/<arquivo>, servidos por /api/v1/ajuda/midia/<arquivo>.
import dados from "./artigos.json";

export type PapelAjuda = "admin" | "operador";

export type PassoAjuda = {
  texto: string;
  /** Print da tela neste passo (nome do arquivo no R2, ex.: criar-evento-1.webp). */
  imagem?: string;
};

export type ArtigoAjuda = {
  slug: string;
  titulo: string;
  categoria: string;
  /** Quem enxerga o artigo: "operador" aparece para operador e administrador. */
  papel: PapelAjuda;
  resumo: string;
  palavras: string[];
  passos: PassoAjuda[];
  dicas?: string[];
  video?: string;
  poster?: string;
  /** Duração do vídeo em segundos. */
  duracao?: number;
};

/** Categorias na ordem em que o trabalho acontece. */
export const CATEGORIAS_AJUDA = [
  "Primeiros passos",
  "Eventos",
  "Inscrições e pagamentos",
  "Presença",
  "Emitir certificados",
  "Editar e corrigir",
  "Excluir e restaurar",
  "Histórico e vínculos",
  "Comunicação",
  "Blog e configurações",
  "Usuários",
  "CLAM",
  "Lado do aluno",
] as const;

const ARQUIVO_MIDIA = /^[a-z0-9][a-z0-9-]{0,80}\.(mp4|webp|jpg)$/;

export function arquivoDeMidiaValido(nome: string): boolean {
  return ARQUIVO_MIDIA.test(nome);
}

export function urlMidia(nome: string): string {
  return `/api/v1/ajuda/midia/${nome}`;
}

const ordemCategoria = (categoria: string) => {
  const i = (CATEGORIAS_AJUDA as readonly string[]).indexOf(categoria);
  return i < 0 ? CATEGORIAS_AJUDA.length : i;
};

/** Todos os artigos, na ordem: categoria e depois a ordem do arquivo. */
export const ARTIGOS_AJUDA: ArtigoAjuda[] = (dados as ArtigoAjuda[])
  .map((artigo, i) => ({ artigo, i }))
  .sort((a, b) => ordemCategoria(a.artigo.categoria) - ordemCategoria(b.artigo.categoria) || a.i - b.i)
  .map(({ artigo }) => artigo);

export function artigosVisiveis(papel: PapelAjuda | null): ArtigoAjuda[] {
  if (papel === "admin") return ARTIGOS_AJUDA;
  if (papel === "operador") return ARTIGOS_AJUDA.filter((artigo) => artigo.papel === "operador");
  return [];
}

/** Texto sem acento e em minúsculas, para a busca. */
export function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function textoDeBusca(artigo: ArtigoAjuda): string {
  return normalizarBusca(
    [artigo.titulo, artigo.categoria, artigo.resumo, ...artigo.palavras, ...artigo.passos.map((p) => p.texto), ...(artigo.dicas ?? [])].join(" "),
  );
}

/** Todas as palavras da busca precisam aparecer no artigo. */
export function buscarArtigos(artigos: ArtigoAjuda[], consulta: string): ArtigoAjuda[] {
  const termos = normalizarBusca(consulta).split(" ").filter(Boolean);
  if (!termos.length) return artigos;
  return artigos.filter((artigo) => {
    const alvo = textoDeBusca(artigo);
    return termos.every((termo) => alvo.includes(termo));
  });
}

export function formatarDuracao(segundos?: number): string | null {
  if (!segundos || segundos <= 0) return null;
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
