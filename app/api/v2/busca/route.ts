import mongoose from "mongoose";
import { rotaV2, ok } from "@/lib/v2/rota";
import { COLECAO } from "@/lib/ouvidoria";
import { dataOuCriacao, filtroPalavras } from "@/lib/v2/texto-busca";

const SITE = "https://www.dadg.com.br/certificados/meuCertificado/";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Busca global do Ctrl+K: eventos, certificados (pessoa, evento ou código), modelos e protocolos da ouvidoria.
// Só leitura, poucos resultados por grupo e sem CPF na resposta. Nome de pessoa e de evento ignoram acento e maiúscula;
// o certificado abre como o aluno vê (nova aba) e mostra o evento com a data, para separar eventos de nome parecido.
export const GET = rotaV2("DADG-SIS-101", async (request) => {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return ok({ itens: [] });
  const db = mongoose.connection.db!;
  const re = new RegExp(esc(q), "i");
  const id = /^[a-f0-9]{24}$/i.test(q) ? new mongoose.Types.ObjectId(q) : null;
  const [eventos, certificados, modelos, protocolos] = await Promise.all([
    db.collection("certificates.events").find(id ? { _id: id } : filtroPalavras("eventName", q), { projection: { eventName: 1, createdAt: 1, "statusDetails.timeLine": 1 } }).sort({ createdAt: -1 }).limit(5).toArray(),
    db
      .collection("certificates.datails")
      .find(id ? { _id: id } : { $or: [filtroPalavras("ownerName", q), filtroPalavras("eventName", q)], revokedAt: null }, { projection: { ownerName: 1, eventName: 1, eventId: 1 } })
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray(),
    db.collection("painel.modelos").find({ nome: re }, { projection: { nome: 1 } }).limit(4).toArray(),
    /^\d{4}/.test(q) || /^DADG/i.test(q) ? db.collection(COLECAO).find({ protocolo: re }, { projection: { protocolo: 1, assunto: 1 } }).limit(4).toArray() : Promise.resolve([]),
  ]);
  // Data do evento de cada certificado (o certificado só guarda o nome do evento).
  const idsEv = [...new Set(certificados.map((c) => String(c.eventId || "")).filter((v) => /^[a-f0-9]{24}$/i.test(v)))].map((v) => new mongoose.Types.ObjectId(v));
  const evDosCerts = idsEv.length ? await db.collection("certificates.events").find({ _id: { $in: idsEv } }, { projection: { createdAt: 1, "statusDetails.timeLine": 1 } }).toArray() : [];
  const dataPorEvento = new Map(evDosCerts.map((e) => [String(e._id), dataOuCriacao(e)]));
  const comData = (nome: string, data?: string) => [nome, data].filter(Boolean).join(" · ");
  const itens = [
    ...certificados.map((c) => ({
      grupo: "Certificados",
      titulo: String(c.ownerName || "Certificado"),
      sub: comData(String(c.eventName || ""), dataPorEvento.get(String(c.eventId || ""))),
      href: `${SITE}${c._id}`,
      externo: true,
      icone: "certificados" as const,
    })),
    ...eventos.map((e) => ({ grupo: "Eventos", titulo: String(e.eventName), sub: dataOuCriacao(e) || undefined, href: `/todosEventos/${e._id}`, icone: "eventos" as const })),
    ...modelos.map((m) => ({ grupo: "Modelos", titulo: String(m.nome), href: `/modelos?id=${m._id}`, icone: "modelos" as const })),
    ...protocolos.map((p) => ({ grupo: "Ouvidoria", titulo: String(p.protocolo), sub: String(p.assunto || ""), href: `/ouvidoria?q=${encodeURIComponent(String(p.protocolo))}`, icone: "ouvidoria" as const })),
  ];
  return ok({ itens });
});
