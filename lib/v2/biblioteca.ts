// Biblioteca de modelos (fundos de certificado) e de assinaturas. Os arquivos ficam no mesmo armazenamento (R2) dos
// fundos de hoje; o evento continua guardando o caminho do arquivo em templatePath/templateVersePath (compatível com o v1).
import mongoose from "mongoose";
import sharp from "sharp";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { r2, getSignedUrl } from "@/lib/certificates/storage";
import { templateFormat } from "@/lib/certificates/file-validation";
import { ErroDadg } from "@/lib/erros";

export const MODELOS = "painel.modelos";
export const ASSINATURAS = "painel.assinaturas";

export type Modelo = {
  _id: mongoose.Types.ObjectId;
  nome: string;
  arquivo: string;
  tipo: "frente" | "verso";
  colecao: string;
  largura?: number;
  altura?: number;
  existe?: boolean;
  criadoEm: Date;
  criadoPor: string;
};
export type Assinatura = { _id: mongoose.Types.ObjectId; nome: string; cargo: string; coordenadoria: string; arquivo: string; ativa: boolean; criadoEm: Date; criadoPor: string };

const db = () => mongoose.connection.db!;

export async function listarModelos() {
  const modelos = await db().collection<Modelo>(MODELOS).find({}).sort({ colecao: 1, nome: 1 }).toArray();
  const uso = await db()
    .collection("certificates.events")
    .aggregate<{ _id: string; n: number }>([
      { $project: { k: ["$templatePath", "$templateVersePath"] } },
      { $unwind: "$k" },
      { $match: { k: { $type: "string", $ne: "" } } },
      { $group: { _id: "$k", n: { $sum: 1 } } },
    ])
    .toArray();
  const porArquivo = new Map(uso.map((u) => [u._id, u.n]));
  return modelos.map((m) => ({ ...m, id: String(m._id), eventos: porArquivo.get(m.arquivo) || 0 }));
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50) || "modelo";

async function subir(pasta: string, nome: string, bytes: Uint8Array, so?: "png") {
  let f: { extension: string; mime: string };
  try {
    f = templateFormat(bytes);
  } catch {
    throw new ErroDadg("DADG-MOD-002", undefined, 400);
  }
  if (so && f.extension !== so) throw new ErroDadg("DADG-MOD-002", "A assinatura precisa ser PNG (de preferência com fundo transparente).", 400);
  let largura: number | undefined;
  let altura: number | undefined;
  if (f.extension !== "pdf") {
    try {
      const meta = await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "warning" }).metadata();
      largura = meta.width;
      altura = meta.height;
    } catch {
      throw new ErroDadg("DADG-MOD-002", undefined, 400);
    }
  }
  const id = new mongoose.Types.ObjectId();
  const chave = `${pasta}/${slug(nome)}-${id}.${f.extension}`;
  await r2().send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: chave, Body: bytes, ContentType: f.mime }));
  return { id, chave, largura, altura };
}

export async function criarModelo(d: { nome: string; tipo: string; colecao: string; bytes: Uint8Array; ator: string }) {
  if (!d.nome.trim()) throw new ErroDadg("DADG-SIS-001", "Dê um nome ao modelo.", 400);
  const up = await subir("modelos", d.nome, d.bytes);
  const doc: Modelo = {
    _id: up.id,
    nome: d.nome.trim().slice(0, 120),
    arquivo: up.chave,
    tipo: d.tipo === "verso" ? "verso" : "frente",
    colecao: d.colecao.trim().slice(0, 60) || "Geral",
    largura: up.largura,
    altura: up.altura,
    existe: true,
    criadoEm: new Date(),
    criadoPor: d.ator,
  };
  await db().collection<Modelo>(MODELOS).insertOne(doc);
  return { ...doc, id: String(doc._id), eventos: 0 };
}

export async function editarModelo(id: string, d: { nome?: string; colecao?: string }) {
  const set: Record<string, string> = {};
  if (typeof d.nome === "string" && d.nome.trim()) set.nome = d.nome.trim().slice(0, 120);
  if (typeof d.colecao === "string") set.colecao = d.colecao.trim().slice(0, 60) || "Geral";
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-MOD-101", "Modelo não encontrado.", 404);
  const r = await db().collection(MODELOS).updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: set });
  if (!r.matchedCount) throw new ErroDadg("DADG-MOD-101", "Modelo não encontrado.", 404);
}

/** Modelo usado por algum evento não pode ir para a lixeira (DADG-MOD-001). */
export async function modeloEmUso(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-MOD-101", "Modelo não encontrado.", 404);
  const m = await db().collection<Modelo>(MODELOS).findOne({ _id: new mongoose.Types.ObjectId(id) });
  if (!m) throw new ErroDadg("DADG-MOD-101", "Modelo não encontrado.", 404);
  return db().collection("certificates.events").countDocuments({ $or: [{ templatePath: m.arquivo }, { templateVersePath: m.arquivo }] });
}

export async function urlArquivo(colecao: string, id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-MOD-101", "Arquivo não encontrado.", 404);
  const m = await db().collection<{ arquivo: string }>(colecao).findOne({ _id: new mongoose.Types.ObjectId(id) });
  if (!m) throw new ErroDadg("DADG-MOD-101", "Arquivo não encontrado.", 404);
  const url = await getSignedUrl(process.env.R2_BUCKET_NAME || "", m.arquivo);
  if (!url) throw new ErroDadg("DADG-MOD-103", undefined, 404);
  return url;
}

export async function listarAssinaturas() {
  const l = await db().collection<Assinatura>(ASSINATURAS).find({}).sort({ ativa: -1, coordenadoria: 1, nome: 1 }).toArray();
  return l.map((a) => ({ ...a, id: String(a._id) }));
}

export async function criarAssinatura(d: { nome: string; cargo: string; coordenadoria: string; bytes: Uint8Array; ator: string }) {
  if (!d.nome.trim() || !d.cargo.trim() || !d.bytes.length) throw new ErroDadg("DADG-MOD-003", undefined, 400);
  const up = await subir("assinaturas", d.nome, d.bytes, "png");
  const doc: Assinatura = {
    _id: up.id,
    nome: d.nome.trim().slice(0, 120),
    cargo: d.cargo.trim().slice(0, 120),
    coordenadoria: d.coordenadoria.trim().toUpperCase().slice(0, 20) || "DADG",
    arquivo: up.chave,
    ativa: true,
    criadoEm: new Date(),
    criadoPor: d.ator,
  };
  await db().collection<Assinatura>(ASSINATURAS).insertOne(doc);
  return { ...doc, id: String(doc._id) };
}

export async function editarAssinatura(id: string, d: { nome?: string; cargo?: string; coordenadoria?: string; ativa?: boolean }) {
  const set: Record<string, unknown> = {};
  if (typeof d.nome === "string" && d.nome.trim()) set.nome = d.nome.trim().slice(0, 120);
  if (typeof d.cargo === "string" && d.cargo.trim()) set.cargo = d.cargo.trim().slice(0, 120);
  if (typeof d.coordenadoria === "string") set.coordenadoria = d.coordenadoria.trim().toUpperCase().slice(0, 20) || "DADG";
  if (typeof d.ativa === "boolean") set.ativa = d.ativa;
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-MOD-101", "Assinatura não encontrada.", 404);
  const r = await db().collection(ASSINATURAS).updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: set });
  if (!r.matchedCount) throw new ErroDadg("DADG-MOD-101", "Assinatura não encontrada.", 404);
}
