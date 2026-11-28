import { withRouteAccess } from "@/lib/security/route-access";
import { NextRequest, NextResponse } from "next/server";
import CertificateModel from "@/lib/models/CertificateModel";
import { ObjectId } from "mongodb";
import { ICertificate } from "@/lib/models/CertificateModel";
import { connectToDatabase } from "@/lib/mongodb";
import { buildBulkRows, detectSheetColumns, isTemplateId } from "@/lib/certificates/sheet-columns";

const MAX_ROWS = 5000;

async function POSTHandler(request: NextRequest) {
    /*
        table: planilha inteira, cabeçalho na primeira linha. Colunas reconhecidas pelo nome
        (Nome completo, CPF, E-mail, Primeiro texto, Segundo texto, Carga horária); sem cabeçalho
        conhecido, nome, CPF e e-mail nas três primeiras colunas.
        frontText, bottomText e hours só preenchem as células vazias dessas colunas.
    */
    let data: {
        table?: unknown,
        frontText?: unknown,
        bottomText?: unknown,
        eventId?: unknown,
        eventName?: unknown,
        hours?: unknown,
        path?: unknown,
        isReady?: unknown
    }
    try {
        data = await request.json()
    } catch {
        return NextResponse.json({ message: "Envio inválido." }, { status: 400 })
    }

    const table = data.table
    if (
        !Array.isArray(table) ||
        table.length > MAX_ROWS + 1 ||
        !table.every((row) => Array.isArray(row))
    ) {
        return NextResponse.json({ message: "Planilha inválida. Importe o arquivo de novo." }, { status: 400 })
    }
    if (typeof data.eventId !== "string" || !ObjectId.isValid(data.eventId) || typeof data.eventName !== "string") {
        return NextResponse.json({ message: "Evento inválido." }, { status: 400 })
    }
    const path = typeof data.path === "string" ? data.path.trim() : ""
    if (path && !isTemplateId(path)) {
        return NextResponse.json({
            message: "\"Arquivo do certificado\" aceita só o ID gerado pelo upload de um certificado pronto. Para usar o modelo do evento com os textos, deixe em branco.",
        }, { status: 400 })
    }

    const [header = [], ...body] = table as unknown[][]
    const { columns } = detectSheetColumns(header)
    const { rows, errors } = buildBulkRows(body, columns, {
        frontTopperText: data.frontText,
        frontBottomText: data.bottomText,
        certificateHours: data.hours,
    })
    if (errors.length) {
        const more = errors.length > 5 ? ` E mais ${errors.length - 5} linha(s).` : ""
        return NextResponse.json({ message: `${errors.slice(0, 5).join(" ")}${more}` }, { status: 400 })
    }
    if (!rows.length) {
        return NextResponse.json({ message: "Nenhuma linha com participante para criar certificado." }, { status: 400 })
    }

    try {
        await connectToDatabase()
        const eventId = new ObjectId(data.eventId)
        const updateData: Omit<ICertificate, "_id">[] = rows.map((row) => ({
            ...row,
            eventId,
            eventName: data.eventName as string,
            certificatePath: path || undefined,
            isReady: data.isReady === "true",
            onlyImage: false,
            verse: {
                showVerse: false
            }
        }))
        await CertificateModel.insertMany(updateData)

        return NextResponse.json({ message: `${rows.length} certificado(s) criado(s) com sucesso!` })
    } catch (err) {
        return NextResponse.json({ message: `${err instanceof Error ? err.message : "Ocorreu algum erro desconhecido"}` }, { status: 500 })
    }
}
export const POST = withRouteAccess(POSTHandler);
