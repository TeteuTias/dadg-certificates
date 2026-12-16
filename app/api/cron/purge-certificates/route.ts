import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isCronRequest } from "@/lib/security/cron";
import { purgeExpiredCertificates } from "@/lib/certificates/lifecycle";
import { purgarLixeira } from "@/lib/v2/lixeira";
import { destravarEmails, processarEmails } from "@/lib/v2/liberacao";
// Limpeza diária: apaga de vez os certificados excluídos há mais de 7 dias e os itens da lixeira geral
// (eventos, modelos, assinaturas, blog, CLAM, avisos, equipe) que passaram do prazo. Aproveita para reenviar
// e-mails de certificado que ficaram pendentes.
export async function GET(request: NextRequest) {
  if (!isCronRequest(request))
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  await connectToDatabase();
  const session = await mongoose.startSession();
  try {
    let purged = 0;
    await session.withTransaction(async () => {
      purged = await purgeExpiredCertificates(session);
    });
    const lixeira = await purgarLixeira();
    await destravarEmails();
    const emails = await processarEmails({ limite: 300 });
    return Response.json({ purged, lixeira: lixeira.itens, emails }, { headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
}
