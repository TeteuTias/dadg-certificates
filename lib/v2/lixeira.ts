// Lixeira geral de 7 dias. Apagar no painel não apaga do banco na hora: o documento (e o que depende dele) é copiado
// para painel.lixeira e só some de vez quando o prazo vence (cron /api/cron/purge-certificates) ou quando um
// administrador usa "Apagar agora"/"Esvaziar" digitando a frase de confirmação.
// Certificados continuam no ciclo que já existe (revokedAt/purgeAfter em certificates.datails), só aparecem juntos aqui.
import mongoose, { type ClientSession, type Types } from "mongoose";
import type { Document, Filter } from "mongodb";
import { ErroDadg } from "@/lib/erros";
import { PURGE_AFTER_DAYS, purgeExpiredCertificates, restoreCertificates, type Actor } from "@/lib/certificates/lifecycle";
import Certificate from "@/lib/models/CertificateModel";

const atorDe = (ator: string): Actor => ({ id: ator || "desconhecido", name: ator || "desconhecido" });

export const LIXEIRA = "painel.lixeira";
export const DIAS_LIXEIRA = PURGE_AFTER_DAYS;
export const FRASE_APAGAR = "APAGAR";
export const FRASE_ESVAZIAR = "ESVAZIAR LIXEIRA";

type Def = {
  rotulo: string;
  colecao: string;
  titulo: (d: Document) => string;
  /** Coleções que dependem do item e vão junto (e voltam junto). */
  relacionados?: (d: Document) => { colecao: string; filtro: Filter<Document> }[];
  /** Item que não mora no Mongo (ex.: acesso no login do DADG): a lixeira guarda os dados e restaurar chama isto. */
  restaurar?: (dados: Document) => Promise<void>;
  /** Bloqueia ir para a lixeira (ex.: evento com certificados emitidos). */
  antes?: (d: Document, session: ClientSession) => Promise<void>;
};

const db = () => mongoose.connection.db!;

export const TIPOS: Record<string, Def> = {
  evento: {
    rotulo: "Evento",
    colecao: "certificates.events",
    titulo: (d) => String(d.eventName || "Evento sem nome"),
    relacionados: (d) => [
      { colecao: "certificates.participants", filtro: { eventId: { $in: [String(d._id), d._id] } } },
      { colecao: "certificates.scanTemplates", filtro: { eventId: { $in: [String(d._id), d._id] } } },
    ],
    antes: async (d, session) => {
      const n = await db()
        .collection("certificates.datails")
        .countDocuments({ eventId: { $in: [String(d._id), d._id] }, revokedAt: null }, { session });
      if (n > 0)
        throw new ErroDadg(
          "DADG-EVT-004",
          `Este evento tem ${n} certificado(s) emitido(s). Arquive o evento ou retire os certificados antes de mandar para a lixeira.`,
          409,
        );
    },
  },
  modelo: { rotulo: "Modelo", colecao: "painel.modelos", titulo: (d) => String(d.nome || d.arquivo || "Modelo") },
  assinatura: { rotulo: "Assinatura", colecao: "painel.assinaturas", titulo: (d) => String(d.nome || "Assinatura") },
  post: {
    rotulo: "Post do blog",
    colecao: "blogposts",
    titulo: (d) => String(d.title || "Post"),
    relacionados: (d) => [
      { colecao: "blogcomments", filtro: { postId: { $in: [String(d._id), d._id] } } },
      { colecao: "bloglikes", filtro: { postId: { $in: [String(d._id), d._id] } } },
      { colecao: "blogbookmarks", filtro: { postId: { $in: [String(d._id), d._id] } } },
    ],
  },
  liga: { rotulo: "Liga (CLAM)", colecao: "clam.data", titulo: (d) => String(d.name || d.nome || "Liga") },
  aviso: { rotulo: "Aviso", colecao: "painel.avisos", titulo: (d) => String(d.assunto || d.titulo || "Aviso") },
  equipe: {
    rotulo: "Acesso da equipe",
    colecao: "(login do DADG)",
    titulo: (d) => String(d.nome || d.email || "Pessoa da equipe"),
    restaurar: async (d) => {
      const { definirPapel } = await import("./zitadel");
      await definirPapel(String(d.userId), d.papel === "admin" ? "admin" : "operator");
    },
  },
};

export type ItemLixeira = {
  _id: Types.ObjectId;
  tipo: string;
  colecao: string;
  docId: unknown;
  titulo: string;
  dados: Document;
  relacionados: { colecao: string; docs: Document[] }[];
  apagadoPor: string;
  apagadoEm: Date;
  purgeAfter: Date;
};

const lixeira = () => db().collection<ItemLixeira>(LIXEIRA);
const dias = (n: number, agora = new Date()) => new Date(agora.getTime() + n * 86_400_000);

/** Nome real da coleção do modelo mongoose (o nome padrão é pluralizado; os declarados ficam iguais). */
export function colecaoDe(tipo: string) {
  const def = TIPOS[tipo];
  if (!def) throw new ErroDadg("DADG-LIX-004", undefined, 400);
  if (tipo === "post") return mongoose.models.BlogPost?.collection.collectionName || def.colecao;
  return def.colecao;
}

function idsPossiveis(id: string | Types.ObjectId) {
  const s = String(id);
  return /^[a-f0-9]{24}$/i.test(s) ? [s, new mongoose.Types.ObjectId(s)] : [s];
}

async function emTransacao<T>(fn: (s: ClientSession) => Promise<T>, codigo: "DADG-LIX-102" | "DADG-LIX-103" | "DADG-LIX-104") {
  const session = await mongoose.startSession();
  try {
    let r!: T;
    await session.withTransaction(async () => {
      r = await fn(session);
    });
    return r;
  } catch (e) {
    if (e instanceof ErroDadg) throw e;
    console.error(`[${codigo}] ${e instanceof Error ? e.name : "erro"}`);
    throw new ErroDadg(codigo, undefined, 500);
  } finally {
    await session.endSession();
  }
}

/** Move um item (e o que depende dele) para a lixeira. Devolve o id da entrada, para o botão Desfazer. */
export async function moverParaLixeira(tipo: string, id: string | Types.ObjectId, ator: string, opcoes: { agora?: Date } = {}) {
  const def = TIPOS[tipo];
  if (!def || def.restaurar) throw new ErroDadg("DADG-LIX-004", undefined, 400);
  const colecao = colecaoDe(tipo);
  return emTransacao(async (session) => {
    const doc = await db().collection(colecao).findOne({ _id: { $in: idsPossiveis(id) } } as Filter<Document>, { session });
    if (!doc) throw new ErroDadg("DADG-LIX-002", "Item não encontrado (talvez já esteja na lixeira).", 404);
    await def.antes?.(doc, session);
    const relacionados: ItemLixeira["relacionados"] = [];
    for (const r of def.relacionados?.(doc) || []) {
      const docs = await db().collection(r.colecao).find(r.filtro, { session }).toArray();
      if (docs.length) relacionados.push({ colecao: r.colecao, docs });
    }
    const agora = opcoes.agora || new Date();
    const entrada = {
      _id: new mongoose.Types.ObjectId(),
      tipo,
      colecao,
      docId: doc._id,
      titulo: def.titulo(doc).slice(0, 200),
      dados: doc,
      relacionados,
      apagadoPor: ator || "desconhecido",
      apagadoEm: agora,
      purgeAfter: dias(DIAS_LIXEIRA, agora),
    };
    await lixeira().insertOne(entrada, { session });
    for (const r of relacionados) await db().collection(r.colecao).deleteMany({ _id: { $in: r.docs.map((d) => d._id) } }, { session });
    await db().collection(colecao).deleteOne({ _id: doc._id }, { session });
    return String(entrada._id);
  }, "DADG-LIX-104");
}

/** Guarda na lixeira um item que não está no Mongo (o chamador já o removeu do sistema de origem). */
export async function guardarNaLixeira(tipo: string, docId: string, dados: Document, ator: string, agora = new Date()) {
  const def = TIPOS[tipo];
  if (!def?.restaurar) throw new ErroDadg("DADG-LIX-004", undefined, 400);
  const r = await lixeira().insertOne({
    _id: new mongoose.Types.ObjectId(),
    tipo,
    colecao: def.colecao,
    docId,
    titulo: def.titulo(dados).slice(0, 200),
    dados,
    relacionados: [],
    apagadoPor: ator || "desconhecido",
    apagadoEm: agora,
    purgeAfter: dias(DIAS_LIXEIRA, agora),
  });
  return String(r.insertedId);
}

export type Linha = { id: string; tipo: string; rotulo: string; titulo: string; apagadoPor: string; apagadoEm: Date; purgeAfter: Date; extra?: string };

/** Lista a lixeira (itens gerais + certificados retirados), mais recentes primeiro. */
export async function listarLixeira(filtro: { tipo?: string; busca?: string; limite?: number } = {}): Promise<Linha[]> {
  const limite = Math.min(filtro.limite || 500, 2000);
  const re = filtro.busca ? new RegExp(filtro.busca.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const linhas: Linha[] = [];
  if (!filtro.tipo || filtro.tipo !== "certificado") {
    const q: Filter<ItemLixeira> = {};
    if (filtro.tipo) q.tipo = filtro.tipo;
    if (re) q.titulo = re;
    const itens = await lixeira().find(q, { projection: { dados: 0, relacionados: 0 } }).sort({ apagadoEm: -1 }).limit(limite).toArray();
    for (const i of itens)
      linhas.push({ id: String(i._id), tipo: i.tipo, rotulo: TIPOS[i.tipo]?.rotulo || i.tipo, titulo: i.titulo, apagadoPor: i.apagadoPor, apagadoEm: i.apagadoEm, purgeAfter: i.purgeAfter });
  }
  if (!filtro.tipo || filtro.tipo === "certificado") {
    const q: Document = { revokedAt: { $ne: null }, purgeAfter: { $ne: null } };
    if (re) q.$or = [{ ownerName: re }, { eventName: re }];
    const certs = await db()
      .collection("certificates.datails")
      .find(q, { projection: { ownerName: 1, eventName: 1, revokedAt: 1, purgeAfter: 1 } })
      .sort({ revokedAt: -1 })
      .limit(limite)
      .toArray();
    for (const c of certs)
      linhas.push({
        id: `certificado:${c._id}`,
        tipo: "certificado",
        rotulo: "Certificado",
        titulo: String(c.ownerName || "Certificado"),
        extra: c.eventName ? String(c.eventName) : undefined,
        apagadoPor: "—", // quem retirou fica no Histórico de modificações
        apagadoEm: c.revokedAt,
        purgeAfter: c.purgeAfter,
      });
  }
  return linhas.sort((a, b) => +new Date(b.apagadoEm) - +new Date(a.apagadoEm)).slice(0, limite);
}

/** Devolve o item ao lugar de origem (mesmo _id), com tudo o que foi junto. */
export async function restaurarDaLixeira(id: string, ator: string) {
  if (id.startsWith("certificado:")) {
    const certId = id.slice("certificado:".length);
    return emTransacao(async (session) => {
      if (!/^[a-f0-9]{24}$/i.test(certId)) throw new ErroDadg("DADG-LIX-002", undefined, 404);
      const r = await restoreCertificates({ _id: certId }, atorDe(ator), session);
      if (r.skipped) throw new ErroDadg("DADG-LIX-003", "O inscrito já recebeu outro certificado deste evento; restaurar deixaria dois.", 409);
      if (!r.affected) throw new ErroDadg("DADG-LIX-002", undefined, 404);
      return { tipo: "certificado", titulo: "Certificado" };
    }, "DADG-LIX-102");
  }
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-LIX-002", undefined, 404);
  return emTransacao(async (session) => {
    const item = await lixeira().findOne({ _id: new mongoose.Types.ObjectId(id) }, { session });
    if (!item) throw new ErroDadg("DADG-LIX-002", undefined, 404);
    const def = TIPOS[item.tipo];
    if (!def) throw new ErroDadg("DADG-LIX-004", undefined, 400);
    if (def.restaurar) {
      await def.restaurar(item.dados);
      await lixeira().deleteOne({ _id: item._id }, { session });
      await db().collection("painel.auditoria").insertOne({ acao: "lixeira.restaurar", tipo: item.tipo, titulo: item.titulo, docId: item.docId, ator, em: new Date() }, { session });
      return { tipo: item.tipo, titulo: item.titulo };
    }
    if (await db().collection(item.colecao).findOne({ _id: item.docId } as Filter<Document>, { session, projection: { _id: 1 } }))
      throw new ErroDadg("DADG-LIX-003", undefined, 409);
    await db().collection(item.colecao).insertOne(item.dados, { session });
    for (const r of item.relacionados || []) {
      if (!r.docs.length) continue;
      const existentes = await db()
        .collection(r.colecao)
        .find({ _id: { $in: r.docs.map((d) => d._id) } }, { session, projection: { _id: 1 } })
        .toArray();
      const ja = new Set(existentes.map((e) => String(e._id)));
      const faltam = r.docs.filter((d) => !ja.has(String(d._id)));
      if (faltam.length) await db().collection(r.colecao).insertMany(faltam, { session });
    }
    await lixeira().deleteOne({ _id: item._id }, { session });
    await db().collection("painel.auditoria").insertOne({ acao: "lixeira.restaurar", tipo: item.tipo, titulo: item.titulo, docId: item.docId, ator, em: new Date() }, { session });
    return { tipo: item.tipo, titulo: item.titulo };
  }, "DADG-LIX-102");
}

/** Só administrador (checado na rota) e com a frase exata. */
export async function apagarAgora(id: string, frase: string, ator: string) {
  if (frase !== FRASE_APAGAR) throw new ErroDadg("DADG-LIX-001", undefined, 400);
  if (id.startsWith("certificado:")) {
    const certId = id.slice("certificado:".length);
    if (!/^[a-f0-9]{24}$/i.test(certId)) throw new ErroDadg("DADG-LIX-002", undefined, 404);
    return emTransacao(async (session) => {
      const agora = new Date();
      const r = await Certificate.updateOne({ _id: certId, revokedAt: { $ne: null } }, { $set: { purgeAfter: new Date(agora.getTime() - 1000) } }, { session });
      if (!r.matchedCount) throw new ErroDadg("DADG-LIX-002", undefined, 404);
      await purgeExpiredCertificates(session, agora, 1);
      await db().collection("painel.auditoria").insertOne({ acao: "lixeira.apagar", tipo: "certificado", docId: certId, ator, em: new Date() }, { session });
      return 1;
    }, "DADG-LIX-103");
  }
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ErroDadg("DADG-LIX-002", undefined, 404);
  return emTransacao(async (session) => {
    const item = await lixeira().findOneAndDelete({ _id: new mongoose.Types.ObjectId(id) }, { session });
    if (!item) throw new ErroDadg("DADG-LIX-002", undefined, 404);
    await db().collection("painel.auditoria").insertOne({ acao: "lixeira.apagar", tipo: item.tipo, titulo: item.titulo, docId: item.docId, ator, em: new Date() }, { session });
    return 1;
  }, "DADG-LIX-103");
}

/** Esvazia tudo: itens gerais e certificados retirados. Só administrador, com a frase exata. */
export async function esvaziarLixeira(frase: string, ator: string) {
  if (frase !== FRASE_ESVAZIAR) throw new ErroDadg("DADG-LIX-001", undefined, 400);
  return emTransacao(async (session) => {
    const r = await lixeira().deleteMany({}, { session });
    const agora = new Date();
    const antes = new Date(agora.getTime() - 1000);
    await Certificate.updateMany({ revokedAt: { $ne: null } }, { $set: { purgeAfter: antes } }, { session });
    let certificados = 0;
    for (;;) {
      const n = await purgeExpiredCertificates(session, agora, 500);
      certificados += n;
      if (n < 500) break;
    }
    await db().collection("painel.auditoria").insertOne({ acao: "lixeira.esvaziar", itens: r.deletedCount, certificados, ator, em: agora }, { session });
    return { itens: r.deletedCount, certificados };
  }, "DADG-LIX-103");
}

/** Chamado pelo cron diário: apaga de vez o que passou de 7 dias. */
export async function purgarLixeira(agora = new Date()) {
  const r = await lixeira().deleteMany({ purgeAfter: { $lte: agora } });
  return { itens: r.deletedCount };
}

export async function contarLixeira() {
  const [itens, certs] = await Promise.all([
    lixeira().countDocuments({}),
    db().collection("certificates.datails").countDocuments({ revokedAt: { $ne: null }, purgeAfter: { $ne: null } }),
  ]);
  return itens + certs;
}
