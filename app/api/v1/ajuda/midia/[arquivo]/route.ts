import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextRequest, NextResponse } from "next/server";
import { arquivoDeMidiaValido } from "@/lib/ajuda/artigos";
import { r2 } from "@/lib/certificates/storage";
import { withRouteAccess } from "@/lib/security/route-access";

const TIPOS: Record<string, string> = { mp4: "video/mp4", webp: "image/webp", jpg: "image/jpeg" };

/** Chave no R2 dos vídeos e prints da Central de Ajuda. */
function chaveAjuda(arquivo: string): string {
  return `${process.env.R2_SUBFOLDER}/ajuda/${arquivo}`;
}

// GET /api/v1/ajuda/midia/<arquivo>: manda para um link assinado do R2 (válido por 2 h, o bastante para assistir).
// O link assinado aceita Range, então o vídeo avança e volta sem baixar tudo.
export const GET = withRouteAccess(async (_request: NextRequest, { params }: { params: Promise<{ arquivo: string }> }) => {
  const { arquivo } = await params;
  if (!arquivoDeMidiaValido(arquivo)) {
    return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  }
  if (!process.env.R2_BUCKET_NAME || !process.env.R2_SUBFOLDER) {
    return NextResponse.json({ error: "Armazenamento não configurado." }, { status: 500 });
  }
  const extensao = arquivo.split(".").pop() as string;
  const url = await getSignedUrl(
    r2(),
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: chaveAjuda(arquivo),
      ResponseContentType: TIPOS[extensao],
      ResponseCacheControl: "private, max-age=3600",
    }),
    { expiresIn: 2 * 60 * 60 },
  );
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, max-age=600" } });
});
