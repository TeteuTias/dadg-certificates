"use client";
// Biblioteca de modelos (fundos de certificado) por coleção, com miniatura, uso e menu de ações. A aba "Ligas da CLAM"
// é a mesma biblioteca filtrada pelas coleções da CLAM.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Aviso, Botao, Busca, Etiqueta, MenuMais, Numeros, Segmentado, Selecao, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { AbasModelos, ApagarModelo, EditarModelo, EnviarModelo, Miniatura, baixarArquivo, ehClam, urlCertificados, usoTxt, useModelos, type Modelo } from "./comum";

type Lado = "todos" | "frente" | "verso";
type Uso = "" | "em-uso" | "sem-uso" | "problema";

export default function Biblioteca({ clam = false }: { clam?: boolean }) {
  const { modelos, erro, carregar } = useModelos();
  const [busca, setBusca] = useState("");
  const [colecao, setColecao] = useState("");
  const [lado, setLado] = useState<Lado>("todos");
  const [uso, setUso] = useState<Uso>("");
  const [ordem, setOrdem] = useState<"uso" | "az">("uso");
  const [enviar, setEnviar] = useState(false);
  const [editar, setEditar] = useState<Modelo | null>(null);
  const [apagar, setApagar] = useState<Modelo | null>(null);

  const base = useMemo(() => (modelos || []).filter((m) => !clam || ehClam(m)), [modelos, clam]);
  const colecoes = useMemo(() => [...new Set((modelos || []).map((m) => m.colecao || "Geral"))].sort((a, b) => a.localeCompare(b, "pt-BR")), [modelos]);
  const colecoesAqui = useMemo(() => [...new Set(base.map((m) => m.colecao || "Geral"))].sort((a, b) => a.localeCompare(b, "pt-BR")), [base]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return base
      .filter((m) => !q || `${m.nome} ${m.arquivo} ${m.colecao}`.toLowerCase().includes(q))
      .filter((m) => !colecao || (m.colecao || "Geral") === colecao)
      .filter((m) => lado === "todos" || m.tipo === lado)
      .filter((m) => !uso || (uso === "em-uso" ? m.eventos > 0 : uso === "sem-uso" ? m.eventos === 0 : m.existe === false))
      .sort((a, b) => (ordem === "uso" ? b.eventos - a.eventos || a.nome.localeCompare(b.nome, "pt-BR") : a.nome.localeCompare(b.nome, "pt-BR")));
  }, [base, busca, colecao, lado, uso, ordem]);

  const grupos = useMemo(() => {
    const g = new Map<string, Modelo[]>();
    for (const m of filtrados) {
      const c = m.colecao || "Geral";
      g.set(c, [...(g.get(c) || []), m]);
    }
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }, [filtrados]);

  const usos = base.reduce((s, m) => s + m.eventos, 0);
  const problemas = base.filter((m) => m.existe === false).length;
  const filtrando = !!(busca || colecao || lado !== "todos" || uso);

  const cartao = (m: Modelo) => (
    <article className="fundo" key={m.id}>
      <Link className="fundo__img" href={`/modelos/${m.id}`} aria-label={`Abrir ${m.nome}`}>
        <Miniatura m={m} />
        {m.tipo === "verso" ? <span className="fundo__lado">Verso</span> : null}
      </Link>
      <div className="fundo__corpo">
        <div className="linha linha--entre" style={{ gap: 4, alignItems: "flex-start" }}>
          <div className="fundo__nome">{m.nome}</div>
          <MenuMais
            largura={250}
            itens={[
              { rotulo: "Ver certificados emitidos", icone: "certificados", href: urlCertificados(m) },
              { rotulo: "Abrir detalhes", icone: "olho", href: `/modelos/${m.id}` },
              { rotulo: "Renomear", icone: "editar", aoClicar: () => setEditar(m) },
              { rotulo: "Baixar arquivo original", icone: "baixar", aoClicar: () => baixarArquivo(m), desabilitado: m.existe === false },
              "-",
              { rotulo: "Apagar", icone: "excluir", perigo: true, aoClicar: () => setApagar(m), desabilitado: m.eventos > 0, nota: m.eventos > 0 ? "em uso" : undefined },
            ]}
          />
        </div>
        <div className="fundo__arq" title={m.arquivo}>
          {m.arquivo}
        </div>
        <div className="fundo__uso">{usoTxt(m)}</div>
        {m.existe === false ? (
          <div className="fundo__tags">
            <Etiqueta tipo="atencao" icone="alerta">
              Arquivo sumiu
            </Etiqueta>
          </div>
        ) : null}
        <Link className="fundo__ver" href={urlCertificados(m)}>
          Ver certificados emitidos
        </Link>
      </div>
    </article>
  );

  return (
    <div className="pagina">
      <TopoPagina
        titulo={clam ? "Ligas da CLAM" : "Modelos de certificado"}
        trilha={clam ? [["Painel", "/"], ["Modelos", "/modelos"], ["Ligas da CLAM"]] : [["Painel", "/"], ["Modelos"]]}
        desc={clam ? "Os fundos das ligas da CLAM: um por liga, por semestre e por 2ª via." : "Os fundos que os eventos usam hoje, organizados por coleção."}
        acoes={
          <Botao tipo="primario" icone="enviar" onClick={() => setEnviar(true)}>
            Enviar modelo
          </Botao>
        }
      />
      <AbasModelos ativa={clam ? "Ligas da CLAM" : "Biblioteca"} />

      {erro !== undefined ? (
        <ErroCarregar titulo="Não foi possível carregar os modelos" texto="O servidor não respondeu. Os fundos continuam guardados e os eventos não mudaram." codigo={erro} aoTentar={carregar} />
      ) : !modelos ? (
        <Esqueleto texto="Carregando modelos…" numeros={4} />
      ) : !base.length ? (
        <Vazio
          icone="modelos"
          titulo={clam ? "Nenhum fundo da CLAM na biblioteca" : "Nenhum modelo na biblioteca"}
          texto={clam ? "Os fundos com coleção CLAM aparecem aqui. Envie um fundo e escolha a coleção CLAM." : "Envie o primeiro fundo para usar nos eventos."}
          acoes={
            <Botao tipo="primario" icone="enviar" onClick={() => setEnviar(true)}>
              Enviar modelo
            </Botao>
          }
        />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={[
              { rotulo: "Fundos", valor: numBR(base.length), nota: `em ${colecoesAqui.length} ${colecoesAqui.length === 1 ? "coleção" : "coleções"}`, icone: "imagem" },
              { rotulo: "Usos em eventos", valor: numBR(usos), nota: "frente ou verso", icone: "eventos" },
              { rotulo: "Sem uso", valor: numBR(base.filter((m) => !m.eventos).length), nota: "nenhum evento usa", icone: "modelos" },
              { rotulo: "Arquivo sumiu", valor: numBR(problemas), nota: problemas ? "veja os avisos" : "todos no armazenamento", icone: "alerta", notaCls: problemas ? "alerta" : "" },
            ]}
          />
          {problemas ? (
            <Aviso tipo="atencao" icone="alerta">
              {problemas === 1 ? "1 fundo não foi encontrado" : `${problemas} fundos não foram encontrados`} no armazenamento. Os eventos que usam {problemas === 1 ? "este fundo" : "esses fundos"} não conseguem gerar o PDF até trocar o fundo.{" "}
              <a href="#" onClick={(e) => (e.preventDefault(), setUso("problema"))}>
                Mostrar só eles
              </a>
            </Aviso>
          ) : null}
          <div>
            <div className="filtros">
              <Busca valor={busca} aoMudar={setBusca} ph={clam ? "Sigla da liga ou arquivo" : "Arquivo, liga, edição ou coleção"} />
              <Selecao aria-label="Coleção" value={colecao} onChange={(e) => setColecao(e.target.value)} style={{ width: "auto" }}>
                <option value="">Coleção: todas</option>
                {colecoesAqui.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Selecao>
              <Segmentado
                valor={lado}
                aoMudar={setLado}
                itens={[
                  { valor: "todos", rotulo: "Frente e verso" },
                  { valor: "frente", rotulo: "Só frente" },
                  { valor: "verso", rotulo: "Só verso" },
                ]}
              />
              <Selecao aria-label="Uso" value={uso} onChange={(e) => setUso(e.target.value as Uso)} style={{ width: "auto" }}>
                <option value="">Uso: todos</option>
                <option value="em-uso">Em uso</option>
                <option value="sem-uso">Sem uso</option>
                <option value="problema">Arquivo sumiu</option>
              </Selecao>
              <span className="cresce" />
              <Segmentado
                valor={ordem}
                aoMudar={setOrdem}
                itens={[
                  { valor: "uso", rotulo: "Mais usados" },
                  { valor: "az", rotulo: "A a Z" },
                ]}
              />
            </div>
            {!filtrados.length ? (
              <Vazio
                titulo={busca ? `Nada encontrado para “${busca}”` : "Nenhum fundo com estes filtros"}
                texto="Confira a grafia ou limpe os filtros."
                acoes={
                  filtrando ? (
                    <Botao
                      pequeno
                      onClick={() => {
                        setBusca("");
                        setColecao("");
                        setLado("todos");
                        setUso("");
                      }}
                    >
                      Limpar filtros
                    </Botao>
                  ) : null
                }
              />
            ) : (
              grupos.map(([c, lista]) => (
                <section className="colecao" key={c} id={`col-${c}`}>
                  <header className="colecao__topo">
                    <div className="cresce">
                      <h2>
                        {c}
                        <span>
                          {lista.length} {lista.length === 1 ? "fundo" : "fundos"} · {numBR(lista.reduce((s, m) => s + m.eventos, 0))} usos em eventos
                        </span>
                      </h2>
                    </div>
                  </header>
                  <div className="fundos">{lista.map(cartao)}</div>
                </section>
              ))
            )}
          </div>
          <Aviso icone="info">O evento guarda o arquivo do fundo escolhido. Renomear um modelo aqui não muda nenhum evento nem certificado já emitido.</Aviso>
        </div>
      )}

      <EnviarModelo aberto={enviar} aoFechar={() => setEnviar(false)} colecoes={colecoes} colecaoPadrao={clam ? "CLAM" : ""} aoEnviar={() => carregar()} />
      <EditarModelo modelo={editar} aoFechar={() => setEditar(null)} colecoes={colecoes} aoSalvar={carregar} />
      <ApagarModelo modelo={apagar} aoFechar={() => setApagar(null)} aoApagar={carregar} />
    </div>
  );
}
