"use client";
// Catálogo dos códigos DADG-ÁREA-NNN para o TI: busca por código ou texto, filtro por área e por tipo, Copiar e Baixar.
import { useEffect, useMemo, useState } from "react";
import { CATALOGO, AREAS_ERRO, type CodigoDadg } from "@/lib/erros/catalogo";
import { Aviso, Botao, Icone, Segmentado, Selecao, Tabela, TopoPagina, numBR, type Coluna } from "@/components/v2/ui";
import { Vazio } from "@/components/v2/estados";

const ORDEM_AREAS = ["AUT", "EVT", "INS", "PRE", "CRT", "EMI", "MOD", "VIN", "PAG", "MAIL", "AVI", "OUV", "BLG", "CLM", "USR", "EQP", "PRD", "CFG", "LIX", "ARQ", "BD", "SIS"];
const numDe = (c: CodigoDadg) => Number(c.codigo.split("-")[2]);
const doSistema = (c: CodigoDadg) => numDe(c) >= 100;
const nomeArea = (a: string) => AREAS_ERRO[a] || a;
const AREAS = [...new Set(CATALOGO.map((c) => c.area))].sort((a, b) => ((ORDEM_AREAS.indexOf(a) + 99) % 99) - ((ORDEM_AREAS.indexOf(b) + 99) % 99));
const TOTAL_SIS = CATALOGO.filter(doSistema).length;
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Copiar({ codigo }: { codigo: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Botao
      so
      pequeno
      tipo="fantasma"
      icone={ok ? "visto" : "copiar"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(codigo);
        } catch {
          /* sem permissão: o código continua visível */
        }
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
    >
      {ok ? `Copiado ${codigo}` : `Copiar ${codigo}`}
    </Botao>
  );
}

const COLUNAS: Coluna<CodigoDadg>[] = [
  {
    titulo: "Código",
    cls: "codigo-col",
    celCls: "cel-canto codigo-col",
    celula: (c) => (
      <>
        <span className="mono medio codigo-celula">{c.codigo}</span>
        <Copiar codigo={c.codigo} />
      </>
    ),
  },
  {
    titulo: "Título",
    celCls: "cel-titulo",
    celula: (c) => (
      <>
        <span className="principal">{c.titulo}</span>
        <span className="sub">
          {nomeArea(c.area)} · {doSistema(c) ? "erro do sistema" : "erro de quem usa"}
        </span>
      </>
    ),
  },
  { titulo: "Causa provável", rotulo: "Causa provável", celula: (c) => <span>{c.causa}</span> },
  { titulo: "O que fazer", rotulo: "O que fazer", celula: (c) => (c.acao ? <span>{c.acao}</span> : <span className="fraco">Ver a causa e a tela onde aparece</span>) },
  {
    titulo: "Onde aparece",
    rotulo: "Onde aparece",
    celula: (c) => (
      <span className="pequeno fraco">
        {c.onde}
        {c.v1 ? <span className="sub">No painel antigo: {c.v1}</span> : null}
      </span>
    ),
  },
];

function baixar() {
  const esc = (v: string | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [["codigo", "area", "titulo", "causa", "o que fazer", "onde aparece", "painel antigo"].join(";")].concat(
    CATALOGO.map((c) => [c.codigo, nomeArea(c.area), c.titulo, c.causa, c.acao, c.onde, c.v1].map(esc).join(";")),
  );
  const blob = new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "codigos-de-erro-dadg.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CodigosDeErro() {
  const [busca, setBusca] = useState("");
  const [area, setArea] = useState("");
  const [tipo, setTipo] = useState<"todos" | "pessoa" | "sistema">("todos");

  // /codigos-de-erro?q=DADG-PAG-101 já abre filtrado (link do toast ou do log)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q") || new URLSearchParams(window.location.search).get("codigo");
    if (q) setBusca(q.slice(0, 80));
  }, []);

  const filtrando = !!(busca.trim() || area || tipo !== "todos");
  const lista = useMemo(() => {
    const q = sem(busca.trim());
    return CATALOGO.filter((c) => !area || c.area === area)
      .filter((c) => tipo === "todos" || (tipo === "sistema" ? doSistema(c) : !doSistema(c)))
      .filter((c) => !q || sem(`${c.codigo} ${c.titulo} ${c.causa} ${c.acao} ${c.onde} ${c.v1 || ""} ${nomeArea(c.area)}`).includes(q));
  }, [busca, area, tipo]);

  const resumo = !filtrando
    ? `${numBR(CATALOGO.length)} códigos em ${AREAS.length} áreas · ${numBR(CATALOGO.length - TOTAL_SIS)} de quem usa (001 a 099) · ${numBR(TOTAL_SIS)} do sistema (100 a 199)`
    : !lista.length
      ? `Nenhum código para “${busca.trim() || nomeArea(area)}”`
      : busca.trim()
        ? `${numBR(lista.length)} ${lista.length === 1 ? "código" : "códigos"} para “${busca.trim()}”`
        : `${numBR(lista.length)} ${lista.length === 1 ? "código" : "códigos"}${area ? ` em ${nomeArea(area)}` : ""}`;

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Códigos de erro"
        trilha={[["Painel", "/"], ["Configurações", "/configuracoes"], ["Manutenção", "/configuracoes?aba=manutencao"], ["Códigos de erro"]]}
        desc="Cada código diz a área, a causa provável e o que fazer. Formato DADG-ÁREA-NNN."
        acoes={
          <Botao icone="baixar" onClick={baixar}>
            Baixar catálogo
          </Botao>
        }
      />
      <div className="pilha pilha--6">
        <Aviso tipo="info" icone="codigo-erro">
          <strong>Este é o catálogo para o TI.</strong> O catálogo completo fica no servidor do DADG e vale para o painel e para o site. Todo erro que aparece na tela mostra o código com o botão <strong>Copiar</strong>: cole o
          código aqui para achar a causa e o que fazer. No servidor, o mesmo código fica no log junto com o ID da requisição.
        </Aviso>
        <div>
          <p className="pequeno fraco" role="status" style={{ marginBottom: 10 }}>
            {resumo}
          </p>
          <div className="filtros codigos-filtros">
            <div className="cresce" style={{ minWidth: 0, maxWidth: 440 }}>
              <div className="com-icone">
                <Icone nome="buscar" />
                <input className="entrada mono-ph" type="search" placeholder="Código ou texto, ex.: DADG-PAG-101" aria-label="Buscar código ou texto" value={busca} onChange={(e) => setBusca(e.target.value)} />
                {busca ? (
                  <button type="button" className="limpar-busca" aria-label="Limpar busca" onClick={() => setBusca("")}>
                    <Icone nome="fechar" tam={16} />
                  </button>
                ) : null}
              </div>
            </div>
            <Selecao aria-label="Área" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Todas as áreas</option>
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {nomeArea(a)} ({a})
                </option>
              ))}
            </Selecao>
            <Segmentado
              valor={tipo}
              aoMudar={setTipo}
              itens={[
                { valor: "todos", rotulo: "Todos" },
                { valor: "pessoa", rotulo: "De quem usa" },
                { valor: "sistema", rotulo: "Do sistema" },
              ]}
            />
          </div>

          {!filtrando ? (
            <>
              <div className="areas-contagem">
                {AREAS.map((a) => (
                  <a key={a} href={`#area-${a}`} className="etiqueta etiqueta--contorno">
                    {nomeArea(a)} <b>{CATALOGO.filter((c) => c.area === a).length}</b>
                  </a>
                ))}
              </div>
              <div className="pilha">
                {AREAS.map((a, k) => {
                  const l = CATALOGO.filter((c) => c.area === a);
                  return (
                    <details className="area-bloco" id={`area-${a}`} key={a} open={k < 2}>
                      <summary>
                        <span className="medio">{nomeArea(a)}</span> <span className="mono pequeno fraco">DADG-{a}</span>
                        <span className="cresce" />
                        <span className="pequeno fraco">
                          {l.length} {l.length === 1 ? "código" : "códigos"}
                        </span>
                      </summary>
                      <Tabela cls="tabela-codigos" colunas={COLUNAS} linhas={l} chave={(c) => c.codigo} />
                    </details>
                  );
                })}
              </div>
            </>
          ) : lista.length ? (
            <Tabela cls="tabela-codigos" colunas={COLUNAS} linhas={lista} chave={(c) => c.codigo} rodape={<span>{resumo}</span>} />
          ) : (
            <Vazio
              icone="codigo-erro"
              titulo="Nenhum código encontrado"
              texto="Confira se copiou o código inteiro, com o DADG- na frente, e se não trocou o zero pela letra O. Código que não está aqui ainda não foi catalogado: mande o print do erro para o TI."
              acoes={
                <Botao
                  icone="fechar"
                  onClick={() => {
                    setBusca("");
                    setArea("");
                    setTipo("todos");
                  }}
                >
                  Limpar busca
                </Botao>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
