"use client";
// Dashboard: números do período escolhido contra o período anterior do mesmo tamanho (GET /api/v2/dashboard).
// Todo gráfico tem "Ver como tabela". Exportar baixa uma planilha CSV com tudo o que está na tela.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { Botao, Campo, Cartao, Entrada, Icone, Segmentado, Selecao, Tabela, TopoPagina, numBR, type Coluna } from "@/components/v2/ui";
import type { NomeIcone } from "@/components/v2/sprite";
import { ErroCarregar, Vazio } from "@/components/v2/estados";

type Mes = { mes: string; n: number };
type Nums = { certificados: number; inscricoes: number; cadastros: number; ouvidoria: number; vinculos: number; presenca: number | null };
type Dados = {
  periodo: { de: string; ate: string };
  anterior: { de: string; ate: string };
  atualizadoEm: string;
  periodos: { nome: string; inicio: string; fim: string }[];
  numeros: Nums;
  numerosAnterior: Nums;
  certificados: { porMes: Mes[]; rascunho: number };
  eventos: { porSituacao: Record<string, number>; porMes: Mes[] };
  inscricoes: { porSituacao: Record<string, number> };
  presenca: { porEvento: { id: string; nome: string; confirmados: number; presentes: number; pct: number }[] };
  vinculos: { porSituacao: Record<string, number>; tempoMedioDias: number | null };
  ouvidoria: { porTipo: Record<string, number>; abertas: number; tempoMedioDias: number | null };
  topEventos: { id: string; nome: string; inscritos: number; presenca: number | null; certificados: number }[];
};

type Faixa = "7" | "30" | "semestre" | "ano" | "personalizado";
const S1 = "var(--serie-1)", S2 = "var(--serie-2)", S3 = "var(--serie-3)", SN = "var(--serie-neutra)";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const hojeISO = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
const menosDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const br = (iso: string) => iso.split("-").reverse().join("/");
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}${m.slice(2, 4) !== hojeISO().slice(2, 4) ? `/${m.slice(2, 4)}` : ""}`;
const dias = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n === 1 ? "dia" : "dias"}`);

const SIT_INSCR: [string, string, string][] = [["CONFIRMED", "Confirmadas", S1], ["PENDING", "Pendentes", S2], ["REVIEW", "Em revisão", S3], ["CANCELLED", "Canceladas", SN]];
const SIT_EVENTO: [string, string, string][] = [["CERTIFICATE_ONLY", "Só certificados", S1], ["PUBLISHED_CLOSED", "Inscrições encerradas", S2], ["PUBLISHED_OPEN", "Inscrições abertas", S3], ["DRAFT", "Rascunho", SN]];
const SIT_VINC: [string, string][] = [["APPROVED", "Aprovados"], ["PENDING", "Pendentes"], ["REJECTED", "Recusados"], ["REVOKED", "Revogados"]];
const TIPO_OUV: [string, string][] = [["reclamacao", "Reclamação"], ["solicitacao", "Solicitação"], ["sugestao", "Sugestão"], ["elogio", "Elogio"], ["denuncia", "Denúncia"]];

/** Variação contra o período anterior. Em pontos percentuais quando o número já é %. */
function Variacao({ agora, antes, pp, invertido }: { agora: number | null; antes: number | null; pp?: boolean; invertido?: boolean }) {
  if (agora == null || antes == null) return <span className="variacao"><small>sem comparação</small></span>;
  const d = pp ? agora - antes : antes ? Math.round(((agora - antes) / antes) * 100) : null;
  if (d == null) return <span className="variacao"><small>{agora ? "novo no período" : "sem comparação"}</small></span>;
  const bom = invertido ? d <= 0 : d >= 0;
  return (
    <span className={`variacao variacao--${d === 0 ? "bom" : bom ? "bom" : "ruim"}`}>
      {d !== 0 ? (
        <span style={{ display: "inline-flex", transform: d > 0 ? "rotate(180deg)" : undefined }}>
          <Icone nome="seta-baixo" tam={12} />
        </span>
      ) : null}
      {d > 0 ? "+" : ""}
      {d.toLocaleString("pt-BR")}
      {pp ? " p.p." : "%"}
      <small>vs período anterior</small>
    </span>
  );
}

function Kpi({ icone, rotulo, valor, children }: { icone: NomeIcone; rotulo: string; valor: ReactNode; children: ReactNode }) {
  return (
    <div className="numero">
      <div className="numero__rotulo">
        <Icone nome={icone} />
        {rotulo}
      </div>
      <div className="numero__valor" style={{ fontVariantNumeric: "normal" }}>
        {valor}
      </div>
      <div style={{ marginTop: 6 }}>{children}</div>
    </div>
  );
}

const ticksDe = (max: number) => {
  const passo = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((p) => max / p <= 4) || Math.ceil(max / 4);
  const topo = Math.max(passo, Math.ceil(max / passo) * passo);
  return { topo, ticks: Array.from({ length: topo / passo + 1 }, (_, k) => k * passo) };
};

function Colunas({ itens, alt = 180 }: { itens: { rotulo: string; n: number }[]; alt?: number }) {
  const { topo, ticks } = ticksDe(Math.max(1, ...itens.map((x) => x.n)));
  const maior = itens.reduce((m, x, k) => (x.n > itens[m].n ? k : m), 0);
  return (
    <div className="g-plano" style={{ ["--alt" as string]: `${alt}px` }} role="img" aria-label={itens.map((x) => `${x.rotulo}: ${x.n}`).join(", ")}>
      <div className="g-eixo-y">
        {ticks.map((t) => (
          <span key={t} style={{ bottom: `${(t / topo) * 100}%` }}>
            {numBR(t)}
          </span>
        ))}
      </div>
      <div className="g-area">
        {ticks.filter((t) => t > 0).map((t) => (
          <div key={t} className="g-grade" style={{ bottom: `${(t / topo) * 100}%` }} />
        ))}
        <div className="g-cols" style={{ ["--n" as string]: itens.length }}>
          {itens.map((x, k) => (
            <div className="g-col" key={x.rotulo} title={`${x.rotulo}: ${numBR(x.n)}`}>
              <i style={{ height: `${(x.n / topo) * 100}%`, background: S1 }} />
              {k === maior && x.n ? (
                <span className="g-col__valor" style={{ bottom: `${(x.n / topo) * 100}%` }}>
                  {numBR(x.n)}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <div className={`g-x${itens.length > 8 ? " g-x--alternado" : ""}`} style={{ ["--n" as string]: itens.length }}>
        {itens.map((x) => (
          <span key={x.rotulo}>{x.rotulo}</span>
        ))}
      </div>
    </div>
  );
}

function Barras({ itens, sufixo = "", refMedia }: { itens: [string, number][]; sufixo?: string; refMedia?: number | null }) {
  const max = sufixo === "%" ? 100 : Math.max(1, ...itens.map(([, v]) => v));
  return (
    <div className="g-barras" style={{ ["--rot" as string]: "min(190px, 45%)" }}>
      {itens.map(([rot, v]) => (
        <div key={rot} style={{ display: "contents" }}>
          <div className="g-barras__rot" title={rot}>
            {rot}
          </div>
          <div className="g-barras__trilho">
            <i style={{ width: `max(3px, calc((100% - 44px) * ${(v / max).toFixed(4)}))`, background: S1 }} />
            <b>
              {numBR(v)}
              {sufixo}
            </b>
          </div>
        </div>
      ))}
      {refMedia != null ? (
        <div className="g-ref" style={{ left: `calc(var(--rot) + 12px + (100% - var(--rot) - 12px - 44px) * ${refMedia / max})` }}>
          <span>média {refMedia}%</span>
        </div>
      ) : null}
    </div>
  );
}

function Rosca({ partes, rotMeio }: { partes: [string, number, string][]; rotMeio: string }) {
  const total = partes.reduce((s, [, v]) => s + v, 0);
  let ac = 0;
  return (
    <div className="g-rosca">
      <div className="g-rosca__fig">
        <svg viewBox="0 0 42 42" aria-hidden="true">
          {total
            ? partes.map(([n, v, c]) => {
                const tam = (v / total) * 100;
                const d = Math.max(tam - 0.7, v ? 0.35 : 0);
                const el = <circle key={n} cx="21" cy="21" r="15.915" fill="none" stroke={c} strokeWidth="5" strokeDasharray={`${d.toFixed(2)} ${(100 - d).toFixed(2)}`} strokeDashoffset={(-ac).toFixed(2)} />;
                ac += tam;
                return el;
              })
            : <circle cx="21" cy="21" r="15.915" fill="none" stroke={SN} strokeWidth="5" />}
        </svg>
        <div className="g-rosca__meio">
          <b>{numBR(total)}</b>
          <small>{rotMeio}</small>
        </div>
      </div>
      <ul className="g-lista">
        {partes.map(([n, v, c]) => (
          <li key={n}>
            <i style={{ background: c }} />
            <span>{n}</span>
            <b>{numBR(v)}</b>
            <small>{total ? `${((v / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Segmentos({ partes }: { partes: [string, number, string][] }) {
  const total = partes.reduce((s, [, v]) => s + v, 0);
  return (
    <div className="pilha pilha--3">
      <div className="g-segmentos">
        {total ? (
          partes
            .filter(([, v]) => v > 0)
            .map(([n, v, c]) => (
              <i key={n} style={{ flex: `${v} 1 0`, background: c, color: c === SN ? "var(--serie-neutra-texto)" : undefined }}>
                {v / total > 0.07 ? numBR(v) : ""}
              </i>
            ))
        ) : (
          <i style={{ flex: 1, background: "var(--superficie-3)" }} />
        )}
      </div>
      <div className="g-legenda">
        {partes.map(([n, v, c]) => (
          <span key={n}>
            <i style={{ background: c }} />
            {n} <b style={{ fontWeight: 500, color: "var(--texto)" }}>{numBR(v)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Cartão de gráfico com o botão "Ver como tabela" (mostra as mesmas linhas em tabela). */
function Grafico({ titulo, sub, cls, linhas, children, extra }: { titulo: string; sub?: string; cls: string; linhas: [string, ReactNode][]; children: ReactNode; extra?: ReactNode }) {
  const [tabela, setTabela] = useState(false);
  type L = { k: string; v: ReactNode };
  const cols: Coluna<L>[] = [
    { titulo: "Item", celCls: "cel-titulo", celula: (l) => l.k },
    { titulo: "Valor", cls: "num", rotulo: "Valor", celula: (l) => l.v },
  ];
  return (
    <Cartao
      className={cls}
      titulo={
        <>
          {titulo}
          {sub ? <span className="cartao__sub">{sub}</span> : null}
        </>
      }
      acoes={
        <span className="linha" style={{ gap: 8 }}>
          {extra}
          <Botao so pequeno tipo="fantasma" icone={tabela ? "grafico" : "planilha"} onClick={() => setTabela((x) => !x)}>
            {tabela ? "Ver como gráfico" : "Ver como tabela"}
          </Botao>
        </span>
      }
      corpo={tabela ? "" : "cartao__corpo"}
    >
      {tabela ? <Tabela colunas={cols} linhas={linhas.map(([k, v]) => ({ k, v }))} chave={(l) => l.k} /> : children}
    </Cartao>
  );
}

function EsqueletoDash() {
  return (
    <div className="pilha pilha--5" aria-busy="true">
      <div className="grade-graficos">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="cartao g-3" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <span className="esqueleto" style={{ width: "45%" }} />
            <span className="esqueleto" style={{ width: "100%", height: 140 }} />
          </div>
        ))}
      </div>
      <span className="pequeno fraco">Carregando números do período…</span>
    </div>
  );
}

function csv(d: Dados) {
  const l: (string | number)[][] = [["Seção", "Item", "Período", "Período anterior"]];
  const n = d.numeros, a = d.numerosAnterior;
  l.push(["Números", "Certificados emitidos", n.certificados, a.certificados], ["Números", "Inscrições", n.inscricoes, a.inscricoes], ["Números", "Presença média (%)", n.presenca ?? "", a.presenca ?? ""], ["Números", "Novos cadastros", n.cadastros, a.cadastros], ["Números", "Pedidos de vínculo", n.vinculos, a.vinculos], ["Números", "Manifestações da ouvidoria", n.ouvidoria, a.ouvidoria]);
  d.certificados.porMes.forEach((m) => l.push(["Certificados por mês", m.mes, m.n, ""]));
  d.eventos.porMes.forEach((m) => l.push(["Eventos por mês", m.mes, m.n, ""]));
  SIT_INSCR.forEach(([k, r]) => l.push(["Inscrições por situação", r, d.inscricoes.porSituacao[k] || 0, ""]));
  d.presenca.porEvento.forEach((e) => l.push(["Presença por evento (%)", e.nome, e.pct, ""]));
  SIT_VINC.forEach(([k, r]) => l.push(["Vínculos", r, d.vinculos.porSituacao[k] || 0, ""]));
  TIPO_OUV.forEach(([k, r]) => l.push(["Ouvidoria", r, d.ouvidoria.porTipo[k] || 0, ""]));
  d.topEventos.forEach((e) => l.push(["Eventos com mais inscritos", e.nome, e.inscritos, ""]));
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(["﻿" + l.map((x) => x.map(esc).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a2 = document.createElement("a");
  a2.href = url;
  a2.download = `dashboard-dadg-${d.periodo.de}-a-${d.periodo.ate}.csv`;
  a2.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Dashboard() {
  const [faixa, setFaixa] = useState<Faixa>("30");
  const [semestre, setSemestre] = useState("");
  const [de, setDe] = useState(menosDias(hojeISO(), 29));
  const [ate, setAte] = useState(hojeISO());
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [periodos, setPeriodos] = useState<Dados["periodos"]>([]);

  const intervalo = useMemo((): [string, string] | null => {
    const h = hojeISO();
    if (faixa === "7") return [menosDias(h, 6), h];
    if (faixa === "30") return [menosDias(h, 29), h];
    if (faixa === "ano") return [`${h.slice(0, 4)}-01-01`, h];
    if (faixa === "semestre") {
      const p = periodos.find((x) => x.nome === semestre) || periodos.find((x) => x.inicio <= h && h <= x.fim);
      if (p) return [p.inicio, p.fim < h ? p.fim : h];
      const s2 = Number(h.slice(5, 7)) > 6;
      return [`${h.slice(0, 4)}-${s2 ? "07" : "01"}-01`, h];
    }
    return de && ate && de <= ate ? [de, ate] : null;
  }, [faixa, semestre, periodos, de, ate]);

  const carregar = useCallback(async () => {
    if (!intervalo) return;
    setCarregando(true);
    setErro(null);
    try {
      const r = await api<Dados>(`/api/v2/dashboard?de=${intervalo[0]}&ate=${intervalo[1]}`);
      setDados(r);
      setPeriodos((p) => (p.length ? p : [...r.periodos].sort((a, b) => b.inicio.localeCompare(a.inicio))));
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-SIS-101");
    } finally {
      setCarregando(false);
    }
  }, [intervalo]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const filtros = (
    <div className="filtros">
      <Segmentado<Faixa>
        itens={[
          { valor: "7", rotulo: "7 dias" },
          { valor: "30", rotulo: "30 dias" },
          { valor: "semestre", rotulo: "Semestre" },
          { valor: "ano", rotulo: "Ano" },
          { valor: "personalizado", rotulo: "Datas" },
        ]}
        valor={faixa}
        aoMudar={setFaixa}
      />
      {faixa === "semestre" && periodos.length ? (
        <Selecao aria-label="Semestre" value={semestre} onChange={(e) => setSemestre(e.target.value)} style={{ width: "auto" }}>
          <option value="">Período atual</option>
          {periodos.map((p) => (
            <option key={p.nome} value={p.nome}>
              {p.nome}
            </option>
          ))}
        </Selecao>
      ) : null}
      {faixa === "personalizado" ? (
        <div className="linha quebra" style={{ gap: 8 }}>
          <Campo rotulo="De">
            <Entrada type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />
          </Campo>
          <Campo rotulo="Até">
            <Entrada type="date" value={ate} min={de} max={hojeISO()} onChange={(e) => setAte(e.target.value)} />
          </Campo>
        </div>
      ) : null}
      <span className="cresce" />
      {dados ? (
        <span className="pequeno fraco">
          {br(dados.periodo.de)} a {br(dados.periodo.ate)} · comparando com {br(dados.anterior.de)} a {br(dados.anterior.ate)} · atualizado às{" "}
          {new Date(dados.atualizadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
        </span>
      ) : null}
    </div>
  );

  let corpo: ReactNode;
  if (erro) corpo = <ErroCarregar titulo="Não foi possível carregar o Dashboard" texto="O servidor não respondeu. Os dados não foram alterados; tente de novo em alguns minutos." codigo={erro} aoTentar={carregar} />;
  else if (!dados) corpo = <EsqueletoDash />;
  else {
    const n = dados.numeros, a = dados.numerosAnterior;
    const vazio = !n.certificados && !n.inscricoes && !n.cadastros && !n.ouvidoria && !n.vinculos && !dados.eventos.porMes.length;
    const certMes = dados.certificados.porMes.map((m) => ({ rotulo: nomeMes(m.mes), n: m.n }));
    const inscr = SIT_INSCR.map(([k, r, c]) => [r, dados.inscricoes.porSituacao[k] || 0, c] as [string, number, string]);
    const evSit = SIT_EVENTO.map(([k, r, c]) => [r, dados.eventos.porSituacao[k] || 0, c] as [string, number, string]);
    const totalEventos = evSit.reduce((s, [, v]) => s + v, 0);
    const vinc = SIT_VINC.map(([k, r]) => [r, dados.vinculos.porSituacao[k] || 0] as [string, number]);
    const ouv = TIPO_OUV.map(([k, r]) => [r, dados.ouvidoria.porTipo[k] || 0] as [string, number]);
    const pres = dados.presenca.porEvento.map((e) => [e.nome, e.pct] as [string, number]);
    type Top = Dados["topEventos"][number];
    const colTop: Coluna<Top>[] = [
      { titulo: "Evento", celCls: "cel-titulo", celula: (e) => <Link className="forte" href={`/todosEventos/modificar/${e.id}`}>{e.nome}</Link> },
      { titulo: "Inscritos", cls: "num", rotulo: "Inscritos", celula: (e) => numBR(e.inscritos) },
      { titulo: "Presença", cls: "num", rotulo: "Presença", celula: (e) => (e.presenca == null ? <span className="fraco">—</span> : `${e.presenca}%`) },
      { titulo: "Certificados", cls: "num", rotulo: "Certificados", celula: (e) => numBR(e.certificados) },
    ];
    corpo = vazio ? (
      <Vazio icone="grafico" titulo="Nada aconteceu neste período" texto="Nenhum certificado, inscrição, cadastro ou manifestação entre as datas escolhidas. Escolha um período maior." acoes={<Botao onClick={() => setFaixa("ano")}>Ver o ano todo</Botao>} />
    ) : (
      <>
        <div className="faixa-kpi" aria-busy={carregando}>
          <div className="destaque">
            <div>
              <div className="numero__rotulo">
                <Icone nome="certificados" />
                Certificados emitidos
              </div>
              <div className="destaque__valor">{numBR(n.certificados)}</div>
              <div style={{ marginTop: 10 }}>
                <Variacao agora={n.certificados} antes={a.certificados} />
              </div>
            </div>
            <Segmentos partes={[["Arquivo pronto", n.certificados - dados.certificados.rascunho, S1], ["Gerando arquivo", dados.certificados.rascunho, S2]]} />
          </div>
          <div className="numeros" style={{ ["--colunas" as string]: 2 }}>
            <Kpi icone="cadastro" rotulo="Inscrições" valor={numBR(n.inscricoes)}>
              <Variacao agora={n.inscricoes} antes={a.inscricoes} />
            </Kpi>
            <Kpi icone="presenca" rotulo="Presença média" valor={n.presenca == null ? "—" : `${n.presenca}%`}>
              <Variacao agora={n.presenca} antes={a.presenca} pp />
            </Kpi>
            <Kpi icone="vinculos" rotulo="Pedidos de vínculo" valor={numBR(n.vinculos)}>
              <Variacao agora={n.vinculos} antes={a.vinculos} />
            </Kpi>
            <Kpi icone="usuarios" rotulo="Novos cadastros de alunos" valor={numBR(n.cadastros)}>
              <Variacao agora={n.cadastros} antes={a.cadastros} />
            </Kpi>
          </div>
        </div>
        <div className="grade-graficos">
          <Grafico titulo="Certificados emitidos por mês" sub="no período escolhido" cls="g-4" linhas={dados.certificados.porMes.map((m) => [nomeMes(m.mes), numBR(m.n)])}>
            {certMes.length ? <Colunas itens={certMes} /> : <p className="pequeno fraco">Nenhum certificado no período.</p>}
          </Grafico>
          <Grafico titulo="Inscrições por situação" sub="feitas no período" cls="g-2" linhas={inscr.map(([r, v]) => [r, numBR(v)])}>
            <Rosca partes={inscr} rotMeio="inscrições" />
          </Grafico>
          <Grafico titulo="Eventos por mês" sub="pela data de início" cls="g-3" linhas={dados.eventos.porMes.map((m) => [nomeMes(m.mes), numBR(m.n)])}>
            {dados.eventos.porMes.length ? <Colunas itens={dados.eventos.porMes.map((m) => ({ rotulo: nomeMes(m.mes), n: m.n }))} alt={150} /> : <p className="pequeno fraco">Nenhum evento começou no período.</p>}
          </Grafico>
          <Grafico titulo="Presença por evento" sub="quem fez entrada, sobre os confirmados" cls="g-3" linhas={dados.presenca.porEvento.map((e) => [e.nome, `${e.pct}% (${e.presentes} de ${e.confirmados})`])}>
            {pres.length ? <Barras itens={pres} sufixo="%" refMedia={n.presenca} /> : <p className="pequeno fraco">Nenhum evento com confirmados começou no período.</p>}
          </Grafico>
          <Grafico titulo="Vínculos de certificados" sub="pedidos de alunos para ligar certificado ao perfil" cls="g-3" linhas={[...vinc.map(([r, v]) => [r, numBR(v)] as [string, ReactNode]), ["Tempo médio até a decisão", dias(dados.vinculos.tempoMedioDias)]]} extra={<Link className="pequeno apoio" href="/certificate-claims">Vínculos</Link>}>
            <div className="pilha pilha--4">
              <Barras itens={vinc} />
              <div className="aviso" style={{ padding: "10px 12px" }}>
                <Icone nome="relogio" />
                <div>
                  <strong>{dias(dados.vinculos.tempoMedioDias)}</strong> em média entre o pedido e a decisão
                </div>
              </div>
            </div>
          </Grafico>
          <Grafico titulo="Ouvidoria" sub={`${numBR(n.ouvidoria)} manifestações no período · ${numBR(dados.ouvidoria.abertas)} abertas`} cls="g-3" linhas={[...ouv.map(([r, v]) => [r, numBR(v)] as [string, ReactNode]), ["Tempo médio até a resposta", dias(dados.ouvidoria.tempoMedioDias)]]} extra={<Link className="pequeno apoio" href="/ouvidoria">Ouvidoria</Link>}>
            <div className="pilha pilha--4">
              <Barras itens={ouv} />
              <div className="aviso" style={{ padding: "10px 12px" }}>
                <Icone nome="relogio" />
                <div>
                  <strong>{dias(dados.ouvidoria.tempoMedioDias)}</strong> em média até a resposta pública
                </div>
              </div>
            </div>
          </Grafico>
          <Cartao
            className="g-4"
            titulo={
              <>
                Eventos com mais inscritos<span className="cartao__sub">inscrições feitas no período</span>
              </>
            }
            acoes={
              <Link className="pequeno apoio" href="/todosEventos">
                Todos os eventos
              </Link>
            }
            corpo=""
          >
            {dados.topEventos.length ? <Tabela colunas={colTop} linhas={dados.topEventos} chave={(e) => e.id} /> : <p className="pequeno fraco" style={{ padding: 16 }}>Nenhuma inscrição no período.</p>}
          </Cartao>
          <Grafico titulo="Eventos por situação" sub={`${numBR(totalEventos)} eventos começam no período`} cls="g-2" linhas={evSit.map(([r, v]) => [r, numBR(v)])}>
            <Segmentos partes={evSit} />
          </Grafico>
        </div>
      </>
    );
  }

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Dashboard"
        trilha={[["Painel", "/"], ["Dashboard"]]}
        desc="Números do painel no período escolhido, comparados com o período anterior do mesmo tamanho."
        acoes={
          <Botao icone="baixar" disabled={!dados} onClick={() => dados && csv(dados)}>
            Exportar planilha
          </Botao>
        }
      />
      <div className="pilha pilha--5">
        {filtros}
        {corpo}
      </div>
    </div>
  );
}
