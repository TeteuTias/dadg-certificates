// 03: monta a biblioteca de modelos (painel.modelos) a partir dos fundos que os eventos já usam
// (templatePath e templateVersePath de certificates.events). Não altera os eventos.
// Rodar DEPOIS da 02 (fundos sumidos): assim nenhum modelo entra com problema.
// Cada fundo vira um modelo (nome tirado do arquivo, coleção pelo nome: CIEPS, COEPS, CLAM, Silvio, DADG...).
// Com R2_* no ambiente, confere se o arquivo existe e grava "existe" (a tela Modelos destaca os que faltam).
// Uso: node scripts/migracoes-v2/03-biblioteca-modelos.mjs            (simula)
//      node scripts/migracoes-v2/03-biblioteca-modelos.mjs --aplicar
import { APLICAR, conectar } from "./comum.mjs";

export function nomeDoArquivo(arquivo) {
  const base = arquivo.split("/").pop().replace(/\.[a-z0-9]{2,4}$/i, "");
  return base.replace(/[-_.]+/g, " ").replace(/\s+/g, " ").trim() || arquivo;
}

export function colecaoDoArquivo(arquivo) {
  const s = arquivo.toLowerCase();
  if (/cieps/.test(s)) return "CIEPS";
  if (/coeps/.test(s)) return "COEPS";
  if (/clam|liga/.test(s)) return "CLAM";
  if (/silvio/.test(s)) return "Silvio";
  if (/^[a-f0-9]{24}\./.test(s.split("/").pop())) return "Enviados pelo painel";
  return "DADG";
}

async function verificador() {
  if (!process.env.R2_BUCKET_NAME || !(process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT)) return async () => null;
  const { S3Client, HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const c = new S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY || process.env.R2_ACCESS_KEY_ID || "", secretAccessKey: process.env.R2_SECRET_KEY || process.env.R2_SECRET_ACCESS_KEY || "" },
  });
  return async (chave) => {
    try {
      await c.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: chave }));
      return true;
    } catch (e) {
      return ["NotFound", "NoSuchKey"].includes(e?.name) ? false : null;
    }
  };
}

export async function rodar(db, aplicar = APLICAR, existe) {
  existe = existe || (await verificador());
  const usos = await db
    .collection("certificates.events")
    .aggregate([
      { $project: { f: [{ k: "$templatePath", t: "frente" }, { k: "$templateVersePath", t: "verso" }] } },
      { $unwind: "$f" },
      { $match: { "f.k": { $type: "string", $ne: "" } } },
      { $group: { _id: "$f.k", tipo: { $first: "$f.t" }, eventos: { $sum: 1 } } },
    ])
    .toArray();
  let novos = 0;
  let jaTinha = 0;
  const faltando = [];
  for (const u of usos) {
    const ok = await existe(u._id);
    if (ok === false) faltando.push(u._id);
    const ja = await db.collection("painel.modelos").findOne({ arquivo: u._id }, { projection: { _id: 1 } });
    if (ja) {
      jaTinha++;
      if (aplicar && ok !== null) await db.collection("painel.modelos").updateOne({ _id: ja._id }, { $set: { existe: ok } });
      continue;
    }
    novos++;
    if (aplicar)
      await db.collection("painel.modelos").updateOne(
        { arquivo: u._id },
        { $setOnInsert: { arquivo: u._id, nome: nomeDoArquivo(u._id), tipo: u.tipo, colecao: colecaoDoArquivo(u._id), existe: ok, criadoEm: new Date(), criadoPor: "migração v2" } },
        { upsert: true },
      );
  }
  const saida = [`${usos.length} fundo(s) em uso pelos eventos; ${novos} ${aplicar ? "entraram" : "entrariam"} na biblioteca, ${jaTinha} já estavam.`];
  if (faltando.length) saida.push(`! ${faltando.length} fundo(s) sem arquivo no armazenamento: ${faltando.map((f) => JSON.stringify(f)).join(", ")} (rode a 02 antes).`);
  else saida.push("Nenhum fundo sem arquivo (ou R2 não conferido).");
  return saida;
}

if (process.argv[1]?.endsWith("03-biblioteca-modelos.mjs")) {
  const { cliente, db } = await conectar();
  try {
    for (const l of await rodar(db)) console.log(`  ${l}`);
  } finally {
    await cliente.close();
  }
}
