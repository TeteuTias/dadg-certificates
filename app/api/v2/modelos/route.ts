import { rotaV2, ok } from "@/lib/v2/rota";
import { criarModelo, listarModelos } from "@/lib/v2/biblioteca";
import { ErroDadg } from "@/lib/erros";

export const GET = rotaV2("DADG-MOD-102", async () => ok({ modelos: await listarModelos() }));

/** multipart: file, nome, tipo (frente|verso), colecao. Até 10 MB, PNG, JPG ou PDF. */
export const POST = rotaV2("DADG-MOD-101", async (request, ator) => {
  if (Number(request.headers.get("content-length")) > 11 * 1024 * 1024) throw new ErroDadg("DADG-MOD-002", undefined, 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || file.size > 10 * 1024 * 1024) throw new ErroDadg("DADG-MOD-002", undefined, 400);
  const modelo = await criarModelo({
    nome: String(form.get("nome") || file.name),
    tipo: String(form.get("tipo") || "frente"),
    colecao: String(form.get("colecao") || ""),
    bytes: new Uint8Array(await file.arrayBuffer()),
    ator: ator.email || ator.nome,
  });
  return ok({ modelo }, 201);
});
