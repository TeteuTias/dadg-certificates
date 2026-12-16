"use client";
// Histórico de modificações: mesma fonte do v1 (GET /api/get/allModificationHistory), agora agrupado por dia,
// com filtros (busca, tipo, pessoa, período), detalhe com os IDs e planilha.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { Botao, Busca, Dialogo, Etiqueta, Selecao, Tabela, TopoPagina, numBR, type Coluna } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";

type Registro = { _id: string; modifiedElementId: string; modifiedUserId: string; modificationDate: string; modifiedDocumentType: "certificate" | "event"; description: string; userName: string; httpMethods?: string };

const TIPO: Record<string, string> = { certificate: "Certificado", event: "Evento" };
const ACAO: Record<string, string> = { post: "criação", put: "edição", patch: "edição", delete: "exclusão", get: "consulta" };
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const diaDe = (d: Date) => {
  const hoje = new Date();
  const ontem = new Date(hoje.getTime() - 86_400_000);
  if (d.toDateString() === hoje.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: d.getFullYear() === hoje.getFullYear() ? undefined : "numeric" });
};
const ondeHref = (r: Registro) => (r.modifiedDocumentType === "event" ? `/todosEventos/modificar/${r.modifiedElementId}` : `/todosCertificados/modificar/${r.modifiedElementId}`);

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Botao
      so
      pequeno
      tipo="fantasma"
      icone={ok ? "visto" : "copiar"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        } catch {
          /* sem permissão: o ID continua visível */
        }
      }}
    >
      {ok ? "Copiado" : rotulo}
    </Botao>
  );
}

export default function Historico() {
  const [dados, setDados] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("");
  const [pessoa, setPessoa] = useState("");
  const [periodo, setPeriodo] = useState("7");
  const [limite, setLimite] = useState(100);
  const [aberto, setAberto] = useState<Registro | null>(null);

  async function carregar() {
    setErro(null);
    try {
      const r = await api<{ data: Registro[] }>("/api/get/allModificationHistory/");
      setDados([...(r.data || [])].sort((a, b) => Date.parse(b.modificationDate) - Date.parse(a.modificationDate)));
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-SIS-110");
    }
  }
  useEffect(() => {
    carregar();
  }, []);

  const pessoas = useMemo(() => [...new Set((dados || []).map((r) => r.userName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")), [dados]);
  const filtrados = useMemo(() => {
    const q = sem(busca.trim());
    const desde = periodo ? Date.now() - Number(periodo) * 86_400_000 : 0;
    return (dados || []).filter(
      (r) =>
        (!tipo || r.modifiedDocumentType === tipo) &&
        (!pessoa || r.userName === pessoa) &&
        (!desde || Date.parse(r.modificationDate) >= desde) &&
        (!q || sem(`${r.description} ${r.userName} ${r._id} ${r.modifiedElementId} ${TIPO[r.modifiedDocumentType] || ""}`).includes(q)),
    );
  }, [dados, busca, tipo, pessoa, periodo]);

  const grupos = useMemo(() => {
    const m = new Map<string, Registro[]>();
    for (const r of filtrados.slice(0, limite)) {
      const k = diaDe(new Date(r.modificationDate));
      m.set(k, [...(m.get(k) || []), r]);
    }
    return [...m.entries()];
  }, [filtrados, limite]);

  function planilha() {
    const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const linhas = [["Data", "Pessoa", "O que aconteceu", "Tipo", "ID do documento", "ID do registro"], ...filtrados.map((r) => [new Date(r.modificationDate).toLocaleString("pt-BR"), r.userName, r.description, TIPO[r.modifiedDocumentType] || r.modifiedDocumentType, r.modifiedElementId, r._id])];
    const url = URL.createObjectURL(new Blob(["﻿" + linhas.map((l) => l.map(esc).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "historico-de-modificacoes.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const colunas: Coluna<Registro>[] = [
    { titulo: "Hora", rotulo: "Hora", celula: (r) => <span className="num fraco">{new Date(r.modificationDate).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span> },
    {
      titulo: "O que aconteceu",
      celCls: "cel-titulo",
      celula: (r) => (
        <>
          <span className="principal">{r.userName || "Alguém da equipe"}</span> {r.description}
        </>
      ),
    },
    {
      titulo: "Onde",
      rotulo: "Onde",
      celula: (r) => (
        <Link className="corta mono pequeno" href={ondeHref(r)} style={{ display: "block", maxWidth: 220, color: "var(--acento-texto)" }}>
          {TIPO[r.modifiedDocumentType] || "Documento"} {String(r.modifiedElementId).slice(-8)}
        </Link>
      ),
    },
    { titulo: "Tipo", celCls: "cel-canto", celula: (r) => <Etiqueta tipo="contorno">{TIPO[r.modifiedDocumentType] || r.modifiedDocumentType}</Etiqueta> },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (r) => (
        <Botao so pequeno tipo="fantasma" icone="seta-direita" onClick={() => setAberto(r)}>
          Ver detalhes
        </Botao>
      ),
    },
  ];

  const nomePeriodo: Record<string, string> = { "7": "nos últimos 7 dias", "30": "nos últimos 30 dias", "90": "nos últimos 90 dias", "": "desde o início" };
  return (
    <div className="pagina">
      <TopoPagina
        titulo="Histórico de modificações"
        trilha={[["Painel", "/"], ["Histórico"]]}
        acoes={
          <Botao icone="baixar" disabled={!filtrados.length} onClick={planilha}>
            Baixar planilha
          </Botao>
        }
      />
      {erro ? (
        <ErroCarregar titulo="Não foi possível carregar o histórico" texto="O servidor não respondeu. Os registros continuam guardados." codigo={erro} aoTentar={carregar} />
      ) : !dados ? (
        <Esqueleto texto="Carregando histórico…" linhas={6} />
      ) : (
        <>
          <div className="filtros">
            <Busca valor={busca} aoMudar={(v) => (setBusca(v), setLimite(100))} ph="Pessoa, descrição ou ID" />
            <Selecao aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} style={{ width: "auto" }}>
              <option value="">Tipo: todos</option>
              <option value="event">Evento</option>
              <option value="certificate">Certificado</option>
            </Selecao>
            <Selecao aria-label="Pessoa" value={pessoa} onChange={(e) => setPessoa(e.target.value)} style={{ width: "auto", maxWidth: 220 }}>
              <option value="">Pessoa: todas</option>
              {pessoas.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Selecao>
            <Selecao aria-label="Período" value={periodo} onChange={(e) => (setPeriodo(e.target.value), setLimite(100))} style={{ width: "auto" }}>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="">Todo o histórico</option>
            </Selecao>
          </div>
          {filtrados.length ? (
            <>
              <p className="pequeno apoio" style={{ margin: "0 0 16px" }}>
                {filtrados.length === 1 ? "Foi encontrado 1 registro" : `Foram encontrados ${numBR(filtrados.length)} registros`} {nomePeriodo[periodo]}.{filtrados.length > limite ? ` Mostrando os ${numBR(limite)} mais recentes.` : ""}
              </p>
              <div className="pilha pilha--6">
                {grupos.map(([dia, itens]) => (
                  <section key={dia}>
                    <h2 className="pequeno apoio" style={{ fontWeight: 500, marginBottom: 8, textTransform: "capitalize" }}>
                      {dia}
                    </h2>
                    <Tabela colunas={colunas} linhas={itens} chave={(r) => String(r._id)} />
                  </section>
                ))}
              </div>
              {filtrados.length > limite ? (
                <div className="linha" style={{ justifyContent: "center", marginTop: 16 }}>
                  <Botao onClick={() => setLimite((x) => x + 100)}>Mostrar mais</Botao>
                </div>
              ) : null}
            </>
          ) : (
            <Vazio
              icone="historico"
              titulo="Nenhum histórico encontrado"
              texto={busca ? `Nada com “${busca}” ${nomePeriodo[periodo]}. Aumente o período ou procure pelo nome da pessoa.` : `Nada registrado ${nomePeriodo[periodo]}.`}
              acoes={
                <Botao
                  onClick={() => {
                    setBusca("");
                    setTipo("");
                    setPessoa("");
                    setPeriodo("");
                  }}
                >
                  Limpar filtros
                </Botao>
              }
            />
          )}
          <div style={{ marginTop: 24 }} className="aviso">
            <div>Hoje o histórico registra a criação e as ações em lote de eventos e certificados. Restaurar e apagar da Lixeira também ficam registrados no servidor.</div>
          </div>
        </>
      )}
      <Dialogo
        aberto={!!aberto}
        aoFechar={() => setAberto(null)}
        icone="historico"
        largo
        titulo={aberto ? `${aberto.userName || "Alguém da equipe"}: ${aberto.description}` : ""}
        texto={aberto ? new Date(aberto.modificationDate).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }) : undefined}
        rodape={
          <>
            <Botao onClick={() => setAberto(null)}>Fechar</Botao>
            {aberto ? (
              <Link className="botao botao--primario" href={ondeHref(aberto)}>
                {aberto.modifiedDocumentType === "event" ? "Abrir o evento" : "Abrir o certificado"}
              </Link>
            ) : null}
          </>
        }
      >
        {aberto ? (
          <dl className="detalhes" style={{ gridTemplateColumns: "170px minmax(0,1fr)" }}>
            <dt>ID do registro</dt>
            <dd>
              <span className="linha">
                <span className="mono">{String(aberto._id)}</span>
                <Copiar texto={String(aberto._id)} rotulo="Copiar ID do registro" />
              </span>
            </dd>
            <dt>ID do documento modificado</dt>
            <dd>
              <span className="linha">
                <span className="mono">{String(aberto.modifiedElementId)}</span>
                <Copiar texto={String(aberto.modifiedElementId)} rotulo="Copiar ID do documento" />
              </span>
            </dd>
            <dt>Tipo</dt>
            <dd>
              {TIPO[aberto.modifiedDocumentType] || aberto.modifiedDocumentType}
              {aberto.httpMethods && ACAO[aberto.httpMethods] ? ` · ${ACAO[aberto.httpMethods]}` : ""}
            </dd>
            <dt>Quem fez</dt>
            <dd>{aberto.userName || "—"}</dd>
          </dl>
        ) : null}
      </Dialogo>
    </div>
  );
}
