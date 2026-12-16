"use client";
import { useRouter } from "next/navigation";
// Todos os fundos da biblioteca, um por linha, com coleção, lado e uso (para conferir que nada ficou de fora).
import Link from "next/link";
import { useMemo, useState } from "react";
import { Botao, Busca, Etiqueta, Selecao, Tabela, TopoPagina, numBR, type Coluna } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { AbasModelos, Miniatura, urlCertificados, useModelos, type Modelo } from "../comum";

function planilha(lista: Modelo[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [["nome", "arquivo", "colecao", "lado", "eventos", "no armazenamento"].join(";")].concat(
    lista.map((m) => [m.nome, m.arquivo, m.colecao, m.tipo === "verso" ? "Verso" : "Frente", m.eventos, m.existe === false ? "não" : "sim"].map(esc).join(";")),
  );
  const url = URL.createObjectURL(new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "fundos-dadg.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const COLUNAS: Coluna<Modelo>[] = [
  {
    titulo: "Fundo",
    cls: "col-fundo",
    celula: (m) => (
      <Link href={`/modelos/${m.id}`} aria-label={`Abrir ${m.nome}`} style={{ display: "block" }}>
        <Miniatura m={m} />
      </Link>
    ),
  },
  {
    titulo: "Arquivo",
    celCls: "cel-titulo",
    celula: (m) => (
      <>
        <span className="mono">{m.arquivo}</span>
        <span className="sub">
          <Link href={`/modelos/${m.id}`}>{m.nome}</Link>
        </span>
      </>
    ),
  },
  { titulo: "Coleção", rotulo: "Coleção", celula: (m) => m.colecao || "Geral" },
  { titulo: "Lado", rotulo: "Lado", celula: (m) => (m.tipo === "verso" ? "Verso" : "Frente") },
  {
    titulo: "Eventos",
    rotulo: "Eventos",
    cls: "direita num",
    celula: (m) => (m.eventos ? <Link href={urlCertificados(m)}>{numBR(m.eventos)}</Link> : <span className="fraco">0</span>),
  },
  {
    titulo: "Armazenamento",
    rotulo: "Armazenamento",
    celula: (m) =>
      m.existe === false ? (
        <Etiqueta tipo="atencao" icone="alerta">
          Arquivo sumiu
        </Etiqueta>
      ) : (
        <Etiqueta tipo="ok">Encontrado</Etiqueta>
      ),
  },
];

export default function Todos() {
  const router = useRouter();
  const { modelos, erro, carregar } = useModelos();
  const [busca, setBusca] = useState("");
  const [colecao, setColecao] = useState("");
  const [lado, setLado] = useState("");
  const [uso, setUso] = useState("");
  const colecoes = useMemo(() => [...new Set((modelos || []).map((m) => m.colecao || "Geral"))].sort((a, b) => a.localeCompare(b, "pt-BR")), [modelos]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (modelos || [])
      .filter((m) => !q || `${m.nome} ${m.arquivo} ${m.colecao}`.toLowerCase().includes(q))
      .filter((m) => !colecao || (m.colecao || "Geral") === colecao)
      .filter((m) => !lado || m.tipo === lado)
      .filter((m) => !uso || (uso === "em-uso" ? m.eventos > 0 : uso === "sem-uso" ? !m.eventos : m.existe === false))
      .sort((a, b) => (a.colecao || "").localeCompare(b.colecao || "", "pt-BR") || b.eventos - a.eventos || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [modelos, busca, colecao, lado, uso]);
  const total = modelos?.length || 0;

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Modelos de certificado"
        trilha={[["Painel", "/"], ["Modelos", "/modelos"], ["Todos os fundos"]]}
        desc="Todos os arquivos de fundo da biblioteca, um por linha, com coleção, lado e uso."
        acoes={
          <Botao icone="baixar" disabled={!lista.length} onClick={() => planilha(lista)}>
            Baixar planilha
          </Botao>
        }
      />
      <AbasModelos ativa="Todos os fundos" />
      {erro !== undefined ? (
        <ErroCarregar titulo="Não foi possível carregar os modelos" codigo={erro} aoTentar={carregar} />
      ) : !modelos ? (
        <Esqueleto texto="Carregando fundos…" />
      ) : !total ? (
        <Vazio icone="modelos" titulo="Nenhum fundo na biblioteca" texto="Envie fundos pela aba Biblioteca." />
      ) : (
        <div>
          <div className="filtros">
            <Busca valor={busca} aoMudar={setBusca} ph="Arquivo, nome ou coleção" />
            <Selecao aria-label="Coleção" value={colecao} onChange={(e) => setColecao(e.target.value)} style={{ width: "auto" }}>
              <option value="">Coleção: todas</option>
              {colecoes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Selecao>
            <Selecao aria-label="Lado" value={lado} onChange={(e) => setLado(e.target.value)} style={{ width: "auto" }}>
              <option value="">Lado: todos</option>
              <option value="frente">Frente</option>
              <option value="verso">Verso</option>
            </Selecao>
            <Selecao aria-label="Uso" value={uso} onChange={(e) => setUso(e.target.value)} style={{ width: "auto" }}>
              <option value="">Uso: todos</option>
              <option value="em-uso">Em uso</option>
              <option value="sem-uso">Sem uso</option>
              <option value="problema">Arquivo sumiu</option>
            </Selecao>
            <span className="cresce" />
            <span className="pequeno fraco">{numBR(total)} fundos</span>
          </div>
          {lista.length ? (
            <Tabela
              aoAbrir={(m) => router.push(`/modelos/${m.id}`)}
              cls="tabela-fundos"
              colunas={COLUNAS}
              linhas={lista}
              chave={(m) => m.id}
              rodape={
                <span>
                  <b>
                    {numBR(lista.length)} de {numBR(total)} fundos
                  </b>{" "}
                  da biblioteca listados
                </span>
              }
            />
          ) : (
            <Vazio titulo="Nenhum fundo com estes filtros" texto="Confira a grafia ou limpe os filtros." />
          )}
        </div>
      )}
    </div>
  );
}
