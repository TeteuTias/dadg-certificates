import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isCronRequest } from "@/lib/security/cron";
import { purgeExpiredCertificates } from "@/lib/certificates/lifecycle";
// Apaga de vez os certificados excluídos pelo painel há mais de 7 dias.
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
    return Response.json({ purged }, { headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
}
