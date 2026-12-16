import mongoose from "mongoose";
import { rotaV2, ok } from "@/lib/v2/rota";
import { COLECAO } from "@/lib/ouvidoria";
import { CertificateClaim } from "@/lib/certificates/Claim";
import { contarLixeira } from "@/lib/v2/lixeira";

// Números do menu lateral: vínculos pendentes, ouvidoria em aberto e itens na lixeira.
export const GET = rotaV2("DADG-SIS-101", async () => {
  const db = mongoose.connection.db!;
  const [vinculos, ouvidoria, lixeira] = await Promise.all([
    CertificateClaim.countDocuments({ status: "PENDING" }),
    db.collection(COLECAO).countDocuments({ status: { $in: ["recebida", "em_analise"] } }),
    contarLixeira(),
  ]);
  return ok({ vinculos, ouvidoria, lixeira });
});
