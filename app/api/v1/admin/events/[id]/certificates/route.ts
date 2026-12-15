import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { withRouteAccess } from "@/lib/security/route-access";
import { connectToDatabase } from "@/lib/mongodb";
import GateKeeper from "@/lib/security/gatekeeper";
import Certificate from "@/lib/models/CertificateModel";
import { parseColorPatch } from "@/lib/certificates/style-overrides";
import { parseTextPatch } from "@/lib/certificates/texts";
import { actorFrom, restoreCertificates, revokeCertificates, setCertificateColors, setCertificateTexts } from "@/lib/certificates/lifecycle";

const MAX_PER_CALL = 2000;
type Context = { params: Promise<{ id: string }> };
const invalid = (error: string) => Response.json({ error }, { status: 400 });

// Lista leve para o painel do evento: sem CPF e e-mail (os textos servem de ponto de partida para editar).
export const GET = withRouteAccess(async (_request: NextRequest, { params }: Context) => {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return invalid("Evento inválido.");
  await connectToDatabase();
  const certificates = await Certificate.find({ eventId: id })
    .select("ownerName isReady revokedAt purgeAfter styleOverrides frontTopperText frontBottomText")
    .sort({ ownerName: 1 })
    .lean();
  return Response.json({ certificates }, { headers: { "Cache-Control": "no-store" } });
});

// Ações em um ou vários certificados, sempre dentro do evento da URL.
export const POST = withRouteAccess(async (request: NextRequest, { params }: Context) => {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return invalid("Evento inválido.");
  const body = await request.json().catch(() => null);
  const { action, certificateIds } = body || {};
  if (!["colors", "texts", "revoke", "restore"].includes(action)) return invalid("Ação inválida.");
  const all = certificateIds === "all";
  if (
    !all &&
    !(Array.isArray(certificateIds) && certificateIds.length > 0 && certificateIds.length <= MAX_PER_CALL &&
      certificateIds.every((value: unknown) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value)))
  )
    return invalid(`Selecione de 1 a ${MAX_PER_CALL} certificados.`);
  let colors;
  if (action === "colors")
    try {
      colors = parseColorPatch(body.colors);
    } catch (error) {
      return invalid((error as Error).message);
    }
  let texts;
  if (action === "texts")
    try {
      texts = parseTextPatch(body.texts);
    } catch (error) {
      return invalid((error as Error).message);
    }
  await connectToDatabase();
  const filter = { eventId: id, ...(all ? {} : { _id: { $in: certificateIds } }) };
  if (all && (await Certificate.countDocuments(filter)) > MAX_PER_CALL)
    return Response.json({ error: `O evento tem mais de ${MAX_PER_CALL} certificados: selecione em partes.` }, { status: 409 });
  const actor = actorFrom(await new GateKeeper(request).identifyAdmin());
  const session = await mongoose.startSession();
  try {
    let result = { affected: 0, skipped: 0 };
    await session.withTransaction(async () => {
      result =
        action === "restore" ? await restoreCertificates(filter, actor, session)
        : action === "revoke" ? { affected: await revokeCertificates(filter, actor, session), skipped: 0 }
        : action === "texts" ? { affected: await setCertificateTexts(filter, texts!, actor, session), skipped: 0 }
        : { affected: await setCertificateColors(filter, colors!, actor, session), skipped: 0 };
    });
    if (result.skipped && !result.affected)
      return Response.json(
        { error: "O inscrito já recebeu outro certificado: exclua o novo antes de restaurar este.", ...result },
        { status: 409 },
      );
    return Response.json(result);
  } finally {
    await session.endSession();
  }
});
