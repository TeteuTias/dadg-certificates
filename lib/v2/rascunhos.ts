// Rascunhos salvos no servidor (painel.rascunhos), um por pessoa e por tela (criar evento, emitir certificado,
// planilha, frente e verso). A tela também guarda uma cópia no aparelho (useRascunho) para quando a internet cair.
import mongoose from "mongoose";
import { ErroDadg } from "@/lib/erros";

export const RASCUNHOS = "painel.rascunhos";
export const LIMITE_BYTES = 512 * 1024;
export const CHAVE_OK = /^[a-z0-9:_-]{1,80}$/;

type Rascunho = { _id?: unknown; dono: string; chave: string; dados: unknown; versao: number; atualizadoEm: Date };
const col = () => mongoose.connection.db!.collection<Rascunho>(RASCUNHOS);

export async function lerRascunho(dono: string, chave: string) {
  if (!CHAVE_OK.test(chave)) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const r = await col().findOne({ dono, chave });
  return r ? { dados: r.dados, versao: r.versao, atualizadoEm: r.atualizadoEm } : null;
}

export async function salvarRascunho(dono: string, chave: string, dados: unknown, agora = new Date()) {
  if (!CHAVE_OK.test(chave)) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  const tamanho = Buffer.byteLength(JSON.stringify(dados ?? null));
  if (tamanho > LIMITE_BYTES) throw new ErroDadg("DADG-EMI-105", "Rascunho grande demais para o servidor; ficou guardado só neste aparelho.", 413);
  const r = await col().findOneAndUpdate(
    { dono, chave },
    { $set: { dados, atualizadoEm: agora }, $inc: { versao: 1 }, $setOnInsert: { dono, chave } },
    { upsert: true, returnDocument: "after" },
  );
  return { versao: r?.versao ?? 1, atualizadoEm: agora };
}

export async function apagarRascunho(dono: string, chave: string) {
  if (!CHAVE_OK.test(chave)) throw new ErroDadg("DADG-SIS-001", undefined, 400);
  await col().deleteOne({ dono, chave });
}
