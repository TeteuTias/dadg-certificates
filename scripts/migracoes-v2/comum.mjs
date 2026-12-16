// Base das migrações do painel v2.
// - Padrão é SIMULAR (dry-run): lê, conta e mostra o que faria, sem gravar nada.
// - Só grava com --aplicar. Todas são idempotentes: rodar de novo não muda o que já foi feito.
// - Usam MONGODB_URI e MONGODB_DB do ambiente (na VPS: /etc/dadg-certificates/app.env). Nunca imprimem a URI.
import { MongoClient } from "mongodb";

export const APLICAR = process.argv.includes("--aplicar");

export function arg(nome, padrao) {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
}

export async function conectar() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("Falta MONGODB_URI no ambiente.");
    process.exit(2);
  }
  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await cliente.connect();
  const db = process.env.MONGODB_DB ? cliente.db(process.env.MONGODB_DB) : cliente.db();
  console.log(`${APLICAR ? "APLICANDO" : "SIMULAÇÃO (nada será gravado; use --aplicar)"} no banco "${db.databaseName}"`);
  return { cliente, db };
}

export function relatar(linhas) {
  for (const l of linhas) console.log(`  ${l}`);
}
