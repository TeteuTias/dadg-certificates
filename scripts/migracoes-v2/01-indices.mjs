// 01: coleções e índices novos do painel v2. Só cria (aditivo); não mexe em coleção que o v1 ou o site usam.
// Uso: node scripts/migracoes-v2/01-indices.mjs           (simula)
//      node scripts/migracoes-v2/01-indices.mjs --aplicar
import { APLICAR, conectar } from "./comum.mjs";

export const INDICES = [
  ["painel.lixeira", { purgeAfter: 1 }, { name: "prazo" }],
  ["painel.lixeira", { tipo: 1, apagadoEm: -1 }, { name: "tipo_data" }],
  ["painel.emails", { chave: 1 }, { name: "chave_unica", unique: true }],
  ["painel.emails", { status: 1, proximaEm: 1 }, { name: "fila" }],
  ["painel.emails", { eventId: 1, status: 1 }, { name: "evento_status" }],
  ["painel.filas", { eventId: 1, tipo: 1, iniciadaEm: -1 }, { name: "evento" }],
  ["painel.rascunhos", { dono: 1, chave: 1 }, { name: "dono_chave", unique: true }],
  // rascunho esquecido some sozinho depois de 30 dias
  ["painel.rascunhos", { atualizadoEm: 1 }, { name: "expira_30d", expireAfterSeconds: 30 * 86400 }],
  ["painel.modelos", { arquivo: 1 }, { name: "arquivo_unico", unique: true }],
  ["painel.modelos", { nome: 1 }, { name: "nome" }],
  ["painel.assinaturas", { coordenadoria: 1, ativa: -1 }, { name: "coordenadoria" }],
  ["painel.auditoria", { em: -1 }, { name: "data" }],
];

export async function rodar(db, aplicar = APLICAR) {
  const feitos = [];
  for (const [colecao, chaves, opcoes] of INDICES) {
    const existentes = await db.collection(colecao).indexes().catch(() => []);
    if (existentes.some((i) => i.name === opcoes.name)) {
      feitos.push(`= ${colecao}.${opcoes.name} já existe`);
      continue;
    }
    if (aplicar) await db.collection(colecao).createIndex(chaves, opcoes);
    feitos.push(`${aplicar ? "+" : "(criaria)"} ${colecao}.${opcoes.name}`);
  }
  return feitos;
}

if (process.argv[1]?.endsWith("01-indices.mjs")) {
  const { cliente, db } = await conectar();
  try {
    for (const l of await rodar(db)) console.log(`  ${l}`);
  } finally {
    await cliente.close();
  }
}
