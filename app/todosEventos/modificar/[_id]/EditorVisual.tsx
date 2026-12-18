"use client";
// Editor visual: controles à esquerda, prévia fixa à direita com o fundo do evento. Mesmos campos e a mesma
// gravação do v1 (PUT /api/put/updateEvent com os 5 estilos).

import React, { useEffect, useRef, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import GetUserCertificateByEventId from "@/lib/models/src/certificatesHandler/get/GetUserCertificateByEventId";
import { libSourceSerif4 } from "@/public/fonts/lib/libSourceSerif4";
import { AreaTexto, Botao, Campo, Cartao, Chave, Entrada, Icone, Segmentado } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";

export type EstilosVisuais = Pick<IEventCertificate, "styleContainer" | "styleContainerVerse" | "styleFrontTopperText" | "styleFrontBottomText" | "styleNameText">;
type Secao = "styleContainer" | "styleFrontTopperText" | "styleFrontBottomText" | "styleNameText";

const TEXTO_BASE = "participou com êxito do evento organizado pela DADG,\ndemonstrando excelente aproveitamento nas atividades propostas.";
const NOME_LONGO = "Maria Eduarda Vasconcelos de Albuquerque Figueiredo";

const iniciais = (e: IEventCertificate): EstilosVisuais => ({
  styleContainer: e.styleContainer || {},
  styleContainerVerse: e.styleContainerVerse || {},
  styleFrontTopperText: e.styleFrontTopperText || {},
  styleFrontBottomText: e.styleFrontBottomText || {},
  styleNameText: e.styleNameText || {},
});

export default function EditorVisual({ evento, aoSalvar }: { evento: IEventCertificate; aoSalvar: (s: EstilosVisuais) => void }) {
  const toast = useToast();
  const [cert, setCert] = useState<{ _id: string; ownerName: string } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [topo, setTopo] = useState("Certificamos que");
  const [base, setBase] = useState(TEXTO_BASE);
  const [nomeLongo, setNomeLongo] = useState(false);
  const [escala, setEscala] = useState<"ajustar" | "100">("ajustar");
  const [estilos, setEstilos] = useState<EstilosVisuais>(() => iniciais(evento));
  const [salvos, setSalvos] = useState<EstilosVisuais>(() => iniciais(evento));
  const alterado = JSON.stringify(estilos) !== JSON.stringify(salvos);
  // Folha do v1 tem 2000 x 1414 px; a prévia escala para caber (ou 100%, com rolagem).
  const palco = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(900);
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(200, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const k = escala === "100" ? 1 : largura / 2000;

  useEffect(() => {
    GetUserCertificateByEventId(String(evento._id))
      .then((c) => {
        setCert(c);
        if (c) {
          setTopo(c.frontTopperText ?? "Certificamos que");
          setBase(c.frontBottomText ?? TEXTO_BASE);
        }
      })
      .catch(() => undefined)
      .finally(() => setCarregando(false));
  }, [evento._id]);

  const mudar = (secao: Secao, prop: string, valor: string) => setEstilos((p) => ({ ...p, [secao]: { ...(p[secao] as React.CSSProperties), [prop]: valor } }));
  const v = (secao: Secao, prop: string) => String((estilos[secao] as Record<string, unknown>)[prop] ?? "");

  const salvar = async () => {
    setSalvando(true);
    setFalha(null);
    try {
      const r = await fetch("/api/put/updateEvent/", { method: "PUT", body: JSON.stringify({ _id: evento._id, ...estilos }) });
      const j: { success?: boolean; message?: string } = await r.json().catch(() => ({}));
      if (!r.ok && !j.success) {
        setFalha(j.message || "O servidor não gravou os estilos. Suas alterações continuam na tela.");
        return;
      }
      setSalvos(estilos);
      aoSalvar(estilos);
      toast.ok("Estilos salvos", "Valem para todos os certificados deste evento que seguem o estilo do evento.");
    } catch {
      setFalha("A conexão caiu. Suas alterações continuam na tela.");
    } finally {
      setSalvando(false);
    }
  };

  const cor = (secao: Secao, rotulo: string) => (
    <Campo rotulo={rotulo} className="inteiro">
      <span className="cor-amostra">
        <input type="color" aria-label={rotulo} value={/^#[0-9a-f]{6}$/i.test(v(secao, "color")) ? v(secao, "color") : "#02425A"} onChange={(e) => mudar(secao, "color", e.target.value)} />
        <span className="mono">{(v(secao, "color") || "#02425A").toUpperCase()}</span>
      </span>
    </Campo>
  );

  const nome = nomeLongo ? NOME_LONGO : cert?._id ? cert.ownerName : "Nome do participante";

  return (
    <>
      <div className="linha linha--entre quebra" style={{ marginBottom: 12, gap: 8 }}>
        <span className="pequeno fraco">{alterado ? "Alterações não salvas: valem para os certificados ao clicar em Salvar estilos." : "A prévia usa o modelo do evento."}</span>
        <span className="linha" style={{ gap: 8 }}>
          <Botao tipo="fantasma" disabled={!alterado || salvando} onClick={() => setEstilos(salvos)}>
            Descartar
          </Botao>
          <Botao tipo="primario" icone="salvar" ocupado={salvando || carregando} disabled={!alterado} onClick={salvar}>
            {salvando ? "Salvando estilos…" : "Salvar estilos"}
          </Botao>
        </span>
      </div>
      {falha ? (
        <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 12 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>Não foi possível salvar os estilos</strong>
            <div>{falha}</div>
            <CodigoErro codigo="DADG-MOD-101" />
          </div>
        </div>
      ) : null}
      <div className="colunas colunas--esq" style={{ ["--lado" as string]: "340px" }}>
        <div className="pilha">
          <Cartao titulo="Posição geral">
            <div className="grade-campos grade-campos--3">
              <Campo rotulo="Largura">
                <Entrada value={v("styleContainer", "width")} placeholder="90%" onChange={(e) => mudar("styleContainer", "width", e.target.value)} />
              </Campo>
              <Campo rotulo="Do topo">
                <Entrada value={v("styleContainer", "top")} placeholder="-30px" onChange={(e) => mudar("styleContainer", "top", e.target.value)} />
              </Campo>
              <Campo rotulo="Da esquerda">
                <Entrada value={v("styleContainer", "left")} placeholder="55px" onChange={(e) => mudar("styleContainer", "left", e.target.value)} />
              </Campo>
            </div>
          </Cartao>
          <Cartao titulo="Nome">
            <div className="grade-campos">
              <Campo rotulo="Tamanho">
                <Entrada value={v("styleNameText", "fontSize")} placeholder="72px" onChange={(e) => mudar("styleNameText", "fontSize", e.target.value)} />
              </Campo>
              <Campo rotulo="Peso">
                <Entrada value={v("styleNameText", "fontWeight")} placeholder="700" onChange={(e) => mudar("styleNameText", "fontWeight", e.target.value)} />
              </Campo>
              {cor("styleNameText", "Cor")}
            </div>
          </Cartao>
          <Cartao titulo="Texto superior">
            <div className="pilha">
              <Campo rotulo="Texto de teste" ajuda="Só para testar aqui. Não muda o texto dos certificados.">
                <AreaTexto rows={2} value={topo} onChange={(e) => setTopo(e.target.value)} />
              </Campo>
              <div className="grade-campos">
                <Campo rotulo="Tamanho">
                  <Entrada value={v("styleFrontTopperText", "fontSize")} placeholder="45px" onChange={(e) => mudar("styleFrontTopperText", "fontSize", e.target.value)} />
                </Campo>
                <Campo rotulo="Altura da linha">
                  <Entrada value={v("styleFrontTopperText", "lineHeight")} placeholder="1.6" onChange={(e) => mudar("styleFrontTopperText", "lineHeight", e.target.value)} />
                </Campo>
                {cor("styleFrontTopperText", "Cor")}
              </div>
            </div>
          </Cartao>
          <Cartao titulo="Texto inferior">
            <div className="pilha">
              <Campo rotulo="Texto de teste" ajuda="Só para testar aqui. Não muda o texto dos certificados.">
                <AreaTexto rows={3} value={base} onChange={(e) => setBase(e.target.value)} />
              </Campo>
              <div className="grade-campos">
                <Campo rotulo="Tamanho">
                  <Entrada value={v("styleFrontBottomText", "fontSize")} placeholder="36px" onChange={(e) => mudar("styleFrontBottomText", "fontSize", e.target.value)} />
                </Campo>
                <Campo rotulo="Altura da linha">
                  <Entrada value={v("styleFrontBottomText", "lineHeight")} placeholder="1.5" onChange={(e) => mudar("styleFrontBottomText", "lineHeight", e.target.value)} />
                </Campo>
                {cor("styleFrontBottomText", "Cor")}
              </div>
            </div>
          </Cartao>
        </div>
        <div className="pilha fixo-topo">
          <div className="linha linha--entre quebra" style={{ gap: 8 }}>
            <Chave ligada={nomeLongo} aoMudar={setNomeLongo}>
              Testar com nome longo
            </Chave>
            <Segmentado
              itens={[
                { valor: "ajustar", rotulo: "Ajustar" },
                { valor: "100", rotulo: "100%" },
              ]}
              valor={escala}
              aoMudar={setEscala}
            />
          </div>
          <div ref={palco} className="cert-palco editor-palco" data-escala={escala}>
            <div className="editor-caixa" style={{ width: 2000 * k, height: 1414 * k }}>
            <div className="editor-folha" style={{ transform: `scale(${k})` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v1/admin/events/${evento._id}/template`} alt="Prévia do certificado" className="editor-fundo" />
              {/* Mesma montagem da página pública do certificado (site, meuCertificado): o estilo do evento
                  vale DENTRO da moldura de 85%, senão a prévia sai torta e diferente do certificado real. */}
              <div className="editor-camada">
                <div className="editor-moldura">
                  <div className="editor-pilha">
                    <div className="editor-conteudo" style={{ ...estilos.styleContainer }}>
                      <p style={{ ...libSourceSerif4.style, ...estilos.styleFrontTopperText }}>{topo}</p>
                      {/* O site imprime o nome em caixa alta e o código do certificado, sem acento (igual ao PDF baixado). */}
                      <p style={{ ...libSourceSerif4.style, ...estilos.styleNameText }}>{nome.toUpperCase()}</p>
                      <p className="editor-codigo">Codigo de verificacao: {String(cert?._id || evento._id)}</p>
                      <p style={{ ...libSourceSerif4.style, ...estilos.styleFrontBottomText, whiteSpace: "pre-wrap" }}>
                        {base.replace(/\\n/g, "\n").split("\n").map((l, i) => (
                          <React.Fragment key={i}>
                            {l}
                            <br />
                          </React.Fragment>
                        ))}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>
          <p className="pequeno fraco">Salvar muda todos os certificados deste evento que usam o estilo do evento. Para a cor de só alguns, use a aba Certificados.</p>
        </div>
      </div>
    </>
  );
}
