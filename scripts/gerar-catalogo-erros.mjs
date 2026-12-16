// Gera lib/erros/catalogo.ts a partir dos JSON da maquete aprovada (lib/erros/fonte/codigos-ab.json e codigos-cd.json,
// copiados de izi/clientes/dadg/painel-v2/auditoria) mais os códigos novos da implementação (codigos-v2.json).
// Rodar: node scripts/gerar-catalogo-erros.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const F = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "lib", "erros");
const ler = (n) => JSON.parse(fs.readFileSync(path.join(F, "fonte", n), "utf8"));
const todos = [...ler("codigos-ab.json"), ...ler("codigos-cd.json"), ...ler("codigos-v2.json")];
const vistos = new Map();
for (const c of todos) {
  if (!/^DADG-[A-Z]{2,4}-\d{3}$/.test(c.codigo)) throw new Error(`código fora do padrão: ${c.codigo}`);
  if (vistos.has(c.codigo)) throw new Error(`código repetido: ${c.codigo}`);
  vistos.set(c.codigo, {
    codigo: c.codigo,
    area: c.codigo.split("-")[1],
    titulo: c.titulo,
    causa: c.causa,
    acao: c.acao || "",
    onde: c.onde || "",
    v1: c.v1 || null,
  });
}
const lista = [...vistos.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
const AREAS = {
  AUT: "Acesso", EVT: "Eventos", INS: "Inscrições", PRE: "Presença", CRT: "Certificados", EMI: "Emissão", MOD: "Modelos",
  VIN: "Vínculos", PAG: "Pagamentos", MAIL: "E-mail", AVI: "Avisos", OUV: "Ouvidoria", BLG: "Blog", CLM: "CLAM", USR: "Usuários",
  EQP: "Equipe", PRD: "Produtos DADG", CFG: "Configurações", LIX: "Lixeira", ARQ: "Arquivos", BD: "Banco de dados", SIS: "Geral",
};
for (const c of lista) if (!AREAS[c.area]) throw new Error(`área sem nome: ${c.area}`);
const saida = `// GERADO por scripts/gerar-catalogo-erros.mjs a partir de lib/erros/fonte/*.json. Não edite à mão.
// Formato DADG-ÁREA-NNN: 001-099 erro da pessoa (dado inválido, permissão); 100-199 erro do sistema.
export type CodigoDadg = {
  codigo: string;
  area: string;
  titulo: string;
  causa: string;
  acao: string;
  onde: string;
  v1: string | null;
};

export const AREAS_ERRO: Record<string, string> = ${JSON.stringify(AREAS, null, 2)};

export const CATALOGO: readonly CodigoDadg[] = ${JSON.stringify(lista, null, 2)};

export type Codigo =
${lista.map((c) => `  | ${JSON.stringify(c.codigo)}`).join("\n")};
`;
fs.writeFileSync(path.join(F, "catalogo.ts"), saida);
console.log(`${lista.length} códigos em lib/erros/catalogo.ts`);
