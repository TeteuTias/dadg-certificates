// 02: corrige os 4 fundos de certificado que apontam para arquivo que não existe no armazenamento (R2).
// Levantamento feito em 16/12/2026, só leitura, no Mongo e no R2 de produção:
//
//   1. " 1CIEPS.png" (com espaço na frente)  templatePath do evento 6af4de89d0d94ae86e809702
//      "I CIEPS - 13/12 Trabalhos Científicos (Pré-avaliadores)". O arquivo certo existe: "1CIEPS.png".
//   2. "coeps2025.png"                        certificatePath de 23 certificados. Existem "coeps2025.jpeg" e
//      "Modelo-COEPS-2025.png". Proposta: "coeps2025.jpeg" (o Vitor confere a imagem antes de aplicar).
//   3. "DADGSilvio2026.png"                   certificatePath de 10 certificados. Existem três candidatos:
//      "DADG-silvio-imepac-2026.png", "DADG2026.silvio.png" e "Silvio.2026.novo.png". AMBÍGUO: o padrão proposto é
//      "DADG-silvio-imepac-2026.png"; para usar outro: --silvio=DADG2026.silvio.png
//   4. "aosijdsd"                             templateVersePath de 2 eventos de teste (699e35b14488b1da3bed2712
//      "asdfasidf" e 699e36314488b1da3bed2716). Correção: tirar o verso (o campo é opcional).
//
// Antes de gravar, a migração confere no R2 que o arquivo novo existe (se as variáveis R2_* estiverem no ambiente).
// Uso: node scripts/migracoes-v2/02-fundos-sumidos.mjs                 (simula)
//      node scripts/migracoes-v2/02-fundos-sumidos.mjs --aplicar [--coeps=coeps2025.jpeg] [--silvio=...]
import { ObjectId } from "mongodb";
import { APLICAR, arg, conectar } from "./comum.mjs";

export const ARQUIVOS_A_CORRIGIR = [" 1CIEPS.png", "coeps2025.png", "DADGSilvio2026.png", "aosijdsd"];

export function correcoes(opcoes = {}) {
  return [
    { nome: "CIEPS com espaço", colecao: "certificates.events", filtro: { _id: new ObjectId("6af4de89d0d94ae86e809702"), templatePath: " 1CIEPS.png" }, campo: "templatePath", de: " 1CIEPS.png", para: "1CIEPS.png" },
    { nome: "COEPS 2025", colecao: "certificates.datails", filtro: { certificatePath: "coeps2025.png" }, campo: "certificatePath", de: "coeps2025.png", para: opcoes.coeps || "coeps2025.jpeg" },
    { nome: "Silvio 2026", colecao: "certificates.datails", filtro: { certificatePath: "DADGSilvio2026.png" }, campo: "certificatePath", de: "DADGSilvio2026.png", para: opcoes.silvio || "DADG-silvio-imepac-2026.png" },
    {
      nome: "Verso de teste",
      colecao: "certificates.events",
      filtro: { _id: { $in: [new ObjectId("699e35b14488b1da3bed2712"), new ObjectId("699e36314488b1da3bed2716")] }, templateVersePath: "aosijdsd" },
      campo: "templateVersePath",
      de: "aosijdsd",
      para: null,
    },
  ];
}

async function existeNoR2(chave) {
  if (!process.env.R2_BUCKET_NAME || !(process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT)) return null;
  const { S3Client, HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const c = new S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY || process.env.R2_ACCESS_KEY_ID || "", secretAccessKey: process.env.R2_SECRET_KEY || process.env.R2_SECRET_ACCESS_KEY || "" },
  });
  try {
    await c.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: chave }));
    return true;
  } catch (e) {
    return ["NotFound", "NoSuchKey"].includes(e?.name) ? false : null;
  }
}

export async function rodar(db, aplicar = APLICAR, opcoes = {}, conferirR2 = existeNoR2) {
  const saida = [];
  for (const c of correcoes(opcoes)) {
    const n = await db.collection(c.colecao).countDocuments(c.filtro);
    if (!n) {
      saida.push(`= ${c.nome}: nada a corrigir (já feito ou não encontrado)`);
      continue;
    }
    if (c.para) {
      const ok = await conferirR2(c.para);
      if (ok === false) {
        saida.push(`! ${c.nome}: "${c.para}" NÃO existe no armazenamento; não corrigido. Escolha outro arquivo.`);
        continue;
      }
      if (ok === null) saida.push(`? ${c.nome}: não deu para conferir "${c.para}" no armazenamento (sem R2_* no ambiente)`);
    }
    const update = c.para ? { $set: { [c.campo]: c.para } } : { $unset: { [c.campo]: 1 } };
    if (aplicar) {
      const r = await db.collection(c.colecao).updateMany(c.filtro, update);
      saida.push(`+ ${c.nome}: ${r.modifiedCount} documento(s) "${c.de}" -> ${c.para ? `"${c.para}"` : "(sem verso)"}`);
    } else saida.push(`(corrigiria) ${c.nome}: ${n} documento(s) "${c.de}" -> ${c.para ? `"${c.para}"` : "(sem verso)"}`);
  }
  return saida;
}

if (process.argv[1]?.endsWith("02-fundos-sumidos.mjs")) {
  const { cliente, db } = await conectar();
  try {
    for (const l of await rodar(db, APLICAR, { coeps: arg("coeps"), silvio: arg("silvio") })) console.log(`  ${l}`);
  } finally {
    await cliente.close();
  }
}
