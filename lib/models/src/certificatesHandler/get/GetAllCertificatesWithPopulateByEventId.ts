import CertificateModel, { ICertificateWithEventPopulate } from "@/lib/models/CertificateModel";
import EventCertificateModel from "@/lib/models/EventCertificateModel";
import { connectToDatabase } from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { filtroPalavras, regexSemAcento } from "@/lib/v2/texto-busca";
import mongoose from "mongoose";

/** Eventos cujo fundo (frente ou verso) é do modelo buscado, pelo nome na biblioteca ou pelo nome do arquivo. */
export async function eventosDoModelo(termo: string) {
    const regex = new RegExp(escapeRegex(termo), "i");
    const modelos = await mongoose.connection.db!.collection("painel.modelos").find({ nome: regex }, { projection: { arquivo: 1 } }).toArray().catch(() => []);
    const arquivos = modelos.map((m) => String(m.arquivo)).filter(Boolean);
    const eventos = await EventCertificateModel.find({
        $or: [{ templatePath: regex }, { templateVersePath: regex }, ...(arquivos.length ? [{ templatePath: { $in: arquivos } }, { templateVersePath: { $in: arquivos } }] : [])],
    }).select("_id").lean();
    return eventos.map((e) => e._id);
}

type GetAllCertificatesOptions = {
    page?: number;
    limit?: number;
    search?: string;
    /** Nome do modelo (biblioteca painel.modelos) ou parte do nome do arquivo do fundo. */
    modelo?: string;
};

export type GetAllCertificatesResult = {
    data: ICertificateWithEventPopulate[];
    total: number;
    page: number;
    limit: number;
    hasMore: boolean;
};

function escapeRegex(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function GetAllCertificatesWithPopulateByEventId(
    options: GetAllCertificatesOptions = {},
): Promise<GetAllCertificatesResult> {
    await connectToDatabase();

    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 60));
    const skip = (page - 1) * limit;
    const rawSearch = options.search?.trim() || "";

    let query: Record<string, unknown> = {};
    const modelo = options.modelo?.trim() || "";

    if (rawSearch) {
        const regex = regexSemAcento(rawSearch);
        const certificateFilters: Record<string, unknown>[] = [
            { ownerName: regex },
            filtroPalavras("ownerName", rawSearch),
            { ownerCpf: regex },
            { eventName: regex },
            filtroPalavras("eventName", rawSearch),
            { ownerEmail: regex },
            { certificateHours: regex },
            { certificatePath: regex },
            { frontTopperText: regex },
            { frontBottomText: regex },
        ];

        if (ObjectId.isValid(rawSearch)) {
            const objectId = new ObjectId(rawSearch);
            certificateFilters.push({ _id: objectId });
            certificateFilters.push({ eventId: objectId });
        }

        const eventQuery = ObjectId.isValid(rawSearch)
            ? { $or: [filtroPalavras("eventName", rawSearch), { _id: new ObjectId(rawSearch) }] }
            : filtroPalavras("eventName", rawSearch);

        const matchingEvents = await EventCertificateModel.find(eventQuery).select("_id").lean();
        if (matchingEvents.length > 0) {
            certificateFilters.push({
                eventId: {
                    $in: matchingEvents.map((event) => event._id),
                },
            });
        }

        query = { $or: certificateFilters };
    }

    if (modelo) {
        const ids = await eventosDoModelo(modelo);
        const regex = new RegExp(escapeRegex(modelo), "i");
        const doModelo = { $or: [{ eventId: { $in: ids } }, { certificatePath: regex }] };
        query = rawSearch ? { $and: [query, doModelo] } : doModelo;
    }

    const [data, total] = await Promise.all([
        CertificateModel.find(query)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .populate<{ eventId: ICertificateWithEventPopulate["eventId"] }>("eventId")
            .lean(),
        CertificateModel.countDocuments(query),
    ]);

    return {
        data,
        total,
        page,
        limit,
        hasMore: skip + data.length < total,
    };
}
