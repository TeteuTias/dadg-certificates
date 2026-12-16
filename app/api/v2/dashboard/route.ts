// Dashboard (só leitura): números do período escolhido e do período anterior do mesmo tamanho.
// GET /api/v2/dashboard?de=AAAA-MM-DD&ate=AAAA-MM-DD (padrão: últimos 30 dias).
import mongoose from "mongoose";
import { rotaV2, ok } from "@/lib/v2/rota";
import { lerConfiguracoes } from "@/lib/v2/configuracoes";
import { COLECAO as OUVIDORIA } from "@/lib/ouvidoria";

const db = () => mongoose.connection.db!;
const DIA = 86_400_000;
const data = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00-03:00`)) ? new Date(`${s}T00:00:00-03:00`) : null);
const iso = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
type Faixa = { $gte: Date; $lt: Date };

/** Contagem agrupada por um campo: { valor: n }. */
async function porCampo(colecao: string, filtro: object, campo: string) {
  const r = await db()
    .collection(colecao)
    .aggregate<{ _id: unknown; n: number }>([{ $match: filtro }, { $group: { _id: `$${campo}`, n: { $sum: 1 } } }])
    .toArray();
  return Object.fromEntries(r.map((x) => [String(x._id ?? "—"), x.n]));
}

/** Contagem por mês (AAAA-MM, fuso de Brasília) de um campo de data. */
async function porMes(colecao: string, filtro: object, campo: string) {
  const r = await db()
    .collection(colecao)
    .aggregate<{ _id: string; n: number }>([{ $match: filtro }, { $group: { _id: { $dateToString: { format: "%Y-%m", date: `$${campo}`, timezone: "America/Sao_Paulo" } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
    .toArray();
  return r.map((x) => ({ mes: x._id, n: x.n }));
}

/** Média em dias entre dois campos de data. */
async function mediaDias(colecao: string, filtro: object, inicio: string, fim: string) {
  const [r] = await db()
    .collection(colecao)
    .aggregate<{ m: number | null; n: number }>([{ $match: { ...filtro, [fim]: { $type: "date" } } }, { $group: { _id: null, m: { $avg: { $subtract: [`$${fim}`, `$${inicio}`] } }, n: { $sum: 1 } } }])
    .toArray();
  return r?.m != null ? Math.round((r.m / DIA) * 10) / 10 : null;
}

async function numerosDoPeriodo(f: Faixa) {
  const [certificados, inscricoes, cadastros, ouvidoria, vinculos] = await Promise.all([
    db().collection("certificates.datails").countDocuments({ createdAt: f, revokedAt: null }),
    db().collection("certificates.participants").countDocuments({ createdAt: f, status: { $ne: "CANCELLED" } }),
    db().collection("users.profiles").countDocuments({ createdAt: f }),
    db().collection(OUVIDORIA).countDocuments({ criadaEm: f }),
    db().collection("certificates.claims").countDocuments({ createdAt: f }),
  ]);
  return { certificados, inscricoes, cadastros, ouvidoria, vinculos };
}

/** Presença por evento que já começou no período: quem fez entrada sobre os confirmados. */
async function presencaPorEvento(f: Faixa) {
  const agora = new Date();
  const eventos = await db()
    .collection("certificates.events")
    .find({ startDate: { $gte: f.$gte, $lt: f.$lt < agora ? f.$lt : agora }, archivedAt: null }, { projection: { eventName: 1, startDate: 1 } })
    .toArray();
  if (!eventos.length) return { media: null as number | null, eventos: [] as { id: string; nome: string; confirmados: number; presentes: number; pct: number }[] };
  const ids = eventos.flatMap((e) => [e._id, String(e._id)]);
  const r = await db()
    .collection("certificates.participants")
    .aggregate<{ _id: unknown; confirmados: number; presentes: number }>([
      { $match: { eventId: { $in: ids }, status: "CONFIRMED" } },
      { $group: { _id: { $toString: "$eventId" }, confirmados: { $sum: 1 }, presentes: { $sum: { $cond: [{ $or: [{ $eq: ["$checkedIn", true] }, { $gt: [{ $size: { $ifNull: ["$attendance", []] } }, 0] }] }, 1, 0] } } } },
    ])
    .toArray();
  const nomes = new Map(eventos.map((e) => [String(e._id), String(e.eventName || "Evento sem nome")]));
  const lista = r
    .filter((x) => x.confirmados > 0)
    .map((x) => ({ id: String(x._id), nome: nomes.get(String(x._id)) || "Evento", confirmados: x.confirmados, presentes: x.presentes, pct: Math.round((x.presentes / x.confirmados) * 100) }))
    .sort((a, b) => b.confirmados - a.confirmados);
  const conf = lista.reduce((s, x) => s + x.confirmados, 0);
  const pres = lista.reduce((s, x) => s + x.presentes, 0);
  return { media: conf ? Math.round((pres / conf) * 100) : null, eventos: lista };
}

export const GET = rotaV2("DADG-SIS-101", async (request) => {
  const q = request.nextUrl.searchParams;
  const hoje = new Date();
  const ateDia = data(q.get("ate")) || data(iso(hoje))!;
  const fim = new Date(ateDia.getTime() + DIA); // inclui o dia final inteiro
  const inicio = data(q.get("de")) || new Date(fim.getTime() - 30 * DIA);
  const de = inicio < fim ? inicio : new Date(fim.getTime() - DIA);
  const tam = fim.getTime() - de.getTime();
  const atual: Faixa = { $gte: de, $lt: fim };
  const anterior: Faixa = { $gte: new Date(de.getTime() - tam), $lt: de };

  const [agora, antes, presenca, presencaAntes, cfg] = await Promise.all([numerosDoPeriodo(atual), numerosDoPeriodo(anterior), presencaPorEvento(atual), presencaPorEvento(anterior), lerConfiguracoes().catch(() => null)]);

  const [certMes, certRascunho, eventosSituacao, eventosMes, inscrSituacao, vincSituacao, vincTempo, ouvTipo, ouvAbertas, ouvTempo, topCert] = await Promise.all([
    porMes("certificates.datails", { createdAt: atual, revokedAt: null }, "createdAt"),
    db().collection("certificates.datails").countDocuments({ createdAt: atual, revokedAt: null, isReady: { $ne: true } }),
    porCampo("certificates.events", { startDate: atual, archivedAt: null }, "statusDetails.status"),
    porMes("certificates.events", { startDate: atual, archivedAt: null }, "startDate"),
    porCampo("certificates.participants", { createdAt: atual }, "status"),
    porCampo("certificates.claims", { createdAt: atual }, "status"),
    mediaDias("certificates.claims", { createdAt: atual }, "createdAt", "reviewedAt"),
    porCampo(OUVIDORIA, { criadaEm: atual }, "tipo"),
    db().collection(OUVIDORIA).countDocuments({ criadaEm: atual, status: { $in: ["recebida", "em_analise"] } }),
    mediaDias(OUVIDORIA, { criadaEm: atual }, "criadaEm", "resposta.em"),
    db()
      .collection("certificates.datails")
      .aggregate<{ _id: string; n: number }>([{ $match: { createdAt: atual, revokedAt: null } }, { $group: { _id: { $toString: "$eventId" }, n: { $sum: 1 } } }])
      .toArray(),
  ]);

  // Eventos com mais inscritos no período (inscrições feitas no período).
  const inscrPorEvento = await db()
    .collection("certificates.participants")
    .aggregate<{ _id: string; n: number }>([{ $match: { createdAt: atual, status: { $ne: "CANCELLED" } } }, { $group: { _id: { $toString: "$eventId" }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }])
    .toArray();
  const certPorEvento = new Map(topCert.map((x) => [x._id, x.n]));
  const presPorEvento = new Map(presenca.eventos.map((x) => [x.id, x.pct]));
  const idsTop = inscrPorEvento.map((x) => x._id).filter((x) => /^[a-f0-9]{24}$/.test(x));
  const nomesTop = new Map(
    (await db()
      .collection("certificates.events")
      .find({ _id: { $in: idsTop.map((x) => new mongoose.Types.ObjectId(x)) } }, { projection: { eventName: 1 } })
      .toArray()).map((e) => [String(e._id), String(e.eventName || "Evento sem nome")]),
  );
  const top = inscrPorEvento
    .filter((x) => nomesTop.has(x._id))
    .slice(0, 5)
    .map((x) => ({ id: x._id, nome: nomesTop.get(x._id)!, inscritos: x.n, presenca: presPorEvento.get(x._id) ?? null, certificados: certPorEvento.get(x._id) ?? 0 }));

  return ok({
    periodo: { de: iso(de), ate: iso(ateDia) },
    anterior: { de: iso(anterior.$gte), ate: iso(new Date(de.getTime() - DIA)) },
    atualizadoEm: new Date().toISOString(),
    periodos: cfg?.periodos ?? [],
    numeros: { ...agora, presenca: presenca.media },
    numerosAnterior: { ...antes, presenca: presencaAntes.media },
    certificados: { porMes: certMes, rascunho: certRascunho },
    eventos: { porSituacao: eventosSituacao, porMes: eventosMes },
    inscricoes: { porSituacao: inscrSituacao },
    presenca: { porEvento: presenca.eventos.slice(0, 8) },
    vinculos: { porSituacao: vincSituacao, tempoMedioDias: vincTempo },
    ouvidoria: { porTipo: ouvTipo, abertas: ouvAbertas, tempoMedioDias: ouvTempo },
    topEventos: top,
  });
});
