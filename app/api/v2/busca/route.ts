import mongoose from "mongoose";
import { rotaV2, ok } from "@/lib/v2/rota";
import { COLECAO } from "@/lib/ouvidoria";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Busca global do Ctrl+K: eventos, certificados (pessoa, evento ou código), modelos e protocolos da ouvidoria.
// Só leitura, poucos resultados por grupo e sem CPF na resposta.
export const GET = rotaV2("DADG-SIS-101", async (request) => {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return ok({ itens: [] });
  const db = mongoose.connection.db!;
  const re = new RegExp(esc(q), "i");
  const id = /^[a-f0-9]{24}$/i.test(q) ? new mongoose.Types.ObjectId(q) : null;
  const [eventos, certificados, modelos, protocolos] = await Promise.all([
    db.collection("certificates.events").find(id ? { _id: id } : { eventName: re }, { projection: { eventName: 1 } }).sort({ createdAt: -1 }).limit(5).toArray(),
    db
      .collection("certificates.datails")
      .find(id ? { _id: id } : { $or: [{ ownerName: re }, { eventName: re }], revokedAt: null }, { projection: { ownerName: 1, eventName: 1 } })
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray(),
    db.collection("painel.modelos").find({ nome: re }, { projection: { nome: 1 } }).limit(4).toArray(),
    /^\d{4}/.test(q) || /^DADG/i.test(q) ? db.collection(COLECAO).find({ protocolo: re }, { projection: { protocolo: 1, assunto: 1 } }).limit(4).toArray() : Promise.resolve([]),
  ]);
  const itens = [
    ...certificados.map((c) => ({ grupo: "Certificados", titulo: String(c.ownerName || "Certificado"), sub: String(c.eventName || ""), href: `/todosCertificados?q=${encodeURIComponent(String(c._id))}`, icone: "certificados" as const })),
    ...eventos.map((e) => ({ grupo: "Eventos", titulo: String(e.eventName), href: `/todosEventos/${e._id}`, icone: "eventos" as const })),
    ...modelos.map((m) => ({ grupo: "Modelos", titulo: String(m.nome), href: `/modelos?id=${m._id}`, icone: "modelos" as const })),
    ...protocolos.map((p) => ({ grupo: "Ouvidoria", titulo: String(p.protocolo), sub: String(p.assunto || ""), href: `/ouvidoria?q=${encodeURIComponent(String(p.protocolo))}`, icone: "ouvidoria" as const })),
  ];
  return ok({ itens });
});
