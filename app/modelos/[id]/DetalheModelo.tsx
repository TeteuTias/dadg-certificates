"use client";
// Detalhe de um modelo: prévia grande, dados do arquivo, uso, renomear, baixar e apagar.
import { useMemo, useState } from "react";
import { Aviso, Botao, BotaoLink, Cartao, Etiqueta, TopoPagina, dataBR, numBR } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, NaoEncontrado } from "@/components/v2/estados";
import { ApagarModelo, EditarModelo, Miniatura, baixarArquivo, urlCertificados, useModelos } from "../comum";
import { useRouter } from "next/navigation";

export default function DetalheModelo({ id }: { id: string }) {
  const router = useRouter();
  const { modelos, erro, carregar } = useModelos();
  const [editar, setEditar] = useState(false);
  const [apagar, setApagar] = useState(false);
  const m = useMemo(() => modelos?.find((x) => x.id === id) || null, [modelos, id]);
  const colecoes = useMemo(() => [...new Set((modelos || []).map((x) => x.colecao || "Geral"))].sort(), [modelos]);

  if (erro !== undefined)
    return (
      <div className="pagina">
        <ErroCarregar titulo="Não foi possível carregar o modelo" codigo={erro} aoTentar={carregar} />
      </div>
    );
  if (!modelos)
    return (
      <div className="pagina">
        <Esqueleto texto="Carregando modelo…" linhas={4} />
      </div>
    );
  if (!m)
    return (
      <div className="pagina">
        <NaoEncontrado titulo="Modelo não encontrado" voltar={["Voltar a Modelos", "/modelos"]} codigo="DADG-MOD-101" />
      </div>
    );

  return (
    <div className="pagina">
      <TopoPagina
        titulo={m.nome}
        trilha={[["Painel", "/"], ["Modelos", "/modelos"], [m.nome]]}
        aoLado={<Etiqueta tipo="acento">{m.tipo === "verso" ? "Verso" : "Frente"}</Etiqueta>}
        desc={`Coleção ${m.colecao || "Geral"}.`}
        acoes={
          <>
            <Botao icone="editar" onClick={() => setEditar(true)}>
              Renomear
            </Botao>
            <BotaoLink href={urlCertificados(m)} icone="certificados">
              Ver certificados emitidos
            </BotaoLink>
            <Botao tipo="perigo-leve" icone="excluir" onClick={() => setApagar(true)}>
              Apagar
            </Botao>
          </>
        }
      />
      <div className="colunas colunas--esq" style={{ ["--lado" as string]: "340px" }}>
        <div className="pilha">
          <Cartao titulo="Arquivo">
            <dl className="detalhes" style={{ gridTemplateColumns: "110px minmax(0,1fr)" }}>
              <dt>Arquivo</dt>
              <dd className="mono" style={{ overflowWrap: "anywhere" }}>
                {m.arquivo}
              </dd>
              <dt>Lado</dt>
              <dd>{m.tipo === "verso" ? "Verso" : "Frente"}</dd>
              <dt>Tamanho</dt>
              <dd>{m.largura && m.altura ? `${m.largura} × ${m.altura} px` : "PDF ou não informado"}</dd>
              <dt>Usado em</dt>
              <dd>{m.eventos ? `${numBR(m.eventos)} ${m.eventos === 1 ? "evento" : "eventos"}` : "Nenhum evento"}</dd>
              {m.criadoEm ? (
                <>
                  <dt>Enviado</dt>
                  <dd>
                    {dataBR(m.criadoEm, true)}
                    {m.criadoPor ? ` por ${m.criadoPor}` : ""}
                  </dd>
                </>
              ) : null}
            </dl>
          </Cartao>
          {m.existe === false ? (
            <Aviso tipo="atencao" icone="alerta">
              <strong>O arquivo deste fundo não foi encontrado no armazenamento.</strong> Os eventos que usam este fundo não conseguem gerar o PDF. Envie o arquivo de novo e troque o fundo nesses eventos. <CodigoErro codigo="DADG-MOD-103" />
            </Aviso>
          ) : null}
          <div className="linha quebra">
            <Botao icone="baixar" disabled={m.existe === false} onClick={() => baixarArquivo(m)}>
              Baixar arquivo original
            </Botao>
          </div>
        </div>
        <div className="cartao" style={{ padding: 16, background: "var(--superficie-3)" }}>
          <Miniatura m={m} grande />
        </div>
      </div>

      <EditarModelo modelo={editar ? m : null} aoFechar={() => setEditar(false)} colecoes={colecoes} aoSalvar={carregar} />
      <ApagarModelo modelo={apagar ? m : null} aoFechar={() => setApagar(false)} aoApagar={() => router.push("/modelos")} />
    </div>
  );
}
