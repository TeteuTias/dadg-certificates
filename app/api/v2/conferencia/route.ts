import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { r2 } from "@/lib/certificates/storage";
import { conferir, temErro, type Entrada } from "@/lib/v2/conferencia";

async function existe(chave?: string | null) {
  if (!chave) return null;
  try {
    await r2().send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: chave }));
    return true;
  } catch (e) {
    return e instanceof Error && ["NotFound", "NoSuchKey"].includes(e.name) ? false : null;
  }
}

/** Conferência no servidor: a mesma da tela, mais a checagem de que o fundo existe no armazenamento. */
export const POST = rotaV2("DADG-EMI-005", async (request) => {
  const e = await corpoJson<Entrada>(request);
  if (e.fundo) {
    e.fundo.frenteExiste = await existe(e.fundo.frente);
    e.fundo.versoExiste = await existe(e.fundo.verso);
  }
  e.linhas = (Array.isArray(e.linhas) ? e.linhas : []).slice(0, 5000);
  const problemas = conferir(e);
  return ok({ problemas, travar: temErro(problemas) });
});
