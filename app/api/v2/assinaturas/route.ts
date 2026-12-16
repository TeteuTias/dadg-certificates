import { rotaV2, ok } from "@/lib/v2/rota";
import { criarAssinatura, listarAssinaturas } from "@/lib/v2/biblioteca";
import { ErroDadg } from "@/lib/erros";

export const GET = rotaV2("DADG-MOD-102", async () => ok({ assinaturas: await listarAssinaturas() }));

/** multipart: file (PNG até 2 MB), nome, cargo, coordenadoria. */
export const POST = rotaV2("DADG-MOD-101", async (request, ator) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || file.size > 2 * 1024 * 1024) throw new ErroDadg("DADG-MOD-003", undefined, 400);
  const assinatura = await criarAssinatura({
    nome: String(form.get("nome") || ""),
    cargo: String(form.get("cargo") || ""),
    coordenadoria: String(form.get("coordenadoria") || ""),
    bytes: new Uint8Array(await file.arrayBuffer()),
    ator: ator.email || ator.nome,
  });
  return ok({ assinatura }, 201);
});
