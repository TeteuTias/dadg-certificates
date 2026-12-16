"use client";
// Avisos às coordenadorias: modelo, evento, destinatários e prévia ao lado; envio com confirmação.
// O envio continua pelo POST /api/v1/warnings (Apps Script), com o mesmo corpo do v1.

import { useCallback, useEffect, useState } from "react";
import { Aviso, AreaTexto, Botao, Campo, Cartao, Chave, Confirmar, Entrada, Etiqueta, Icone, Marcar, Opcao, Secao, Segmentado, TopoPagina } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";
import { AVISO_GROUPS, COORDENADORIAS, EMAIL_TESTE, getDefaultAvisoByType, type AvisoCode, type AvisoTipo, type CoordenadoriaKey } from "@/lib/avisos";

const ASSUNTO_MAX = 120;
const PASSOS = [
  ["Preparando envio", "Conferindo destinatários e texto"],
  ["Gerando os e-mails", "Aplicando o modelo escolhido"],
  ["Enviando", "Entregando ao servidor de e-mail"],
  ["Aguardando confirmação", "O servidor de e-mail confirma a entrega"],
] as const;
const nomeCoord = (s: string) => (s === "EVENTOS" ? "Eventos" : s);
const juntar = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

type Resposta = { ok?: boolean; message?: string; sentTo?: string[]; subject?: string };

export default function AvisosPage() {
  const toast = useToast();
  const [tipo, setTipo] = useState<AvisoTipo>("pos");
  const [aviso, setAviso] = useState<AvisoCode>(getDefaultAvisoByType("pos"));
  const [nomeEvento, setNomeEvento] = useState("");
  const [destinatarios, setDestinatarios] = useState<CoordenadoriaKey[]>([]);
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [modoTeste, setModoTeste] = useState(false);
  const [enviando, setEnviando] = useState<"" | "aviso" | "teste">("");
  const [passo, setPasso] = useState(0);
  const [confirmar, setConfirmar] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [falha, setFalha] = useState<{ mensagem: string; codigo: string } | null>(null);

  // modelos do tipo escolhido, sem o "Teste" (o teste é o botão Mandar teste e o modo teste)
  const opcoes = AVISO_GROUPS[tipo].filter((o) => o.value !== "teste");
  const opcao = opcoes.find((o) => o.value === aviso) ?? opcoes[0];
  const custom = aviso === "customizado";
  const escolhidas = COORDENADORIAS.filter((c) => destinatarios.includes(c.sigla));

  const faltaDest = !modoTeste && destinatarios.length === 0;
  const faltaAssunto = custom && !assunto.trim();
  const faltaMensagem = custom && !mensagem.trim();
  const pode = !enviando && !faltaDest && !faltaAssunto && !faltaMensagem;
  const motivo = [faltaDest ? "Selecione ao menos uma coordenadoria para liberar o envio." : "", faltaAssunto && faltaMensagem ? "Preencha também o assunto e a mensagem." : faltaAssunto ? "Preencha o assunto customizado antes de enviar." : faltaMensagem ? "Preencha a mensagem customizada antes de enviar." : ""]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    if (!enviando) return;
    setPasso(0);
    const id = window.setInterval(() => setPasso((p) => Math.min(p + 1, PASSOS.length - 1)), 1400);
    return () => window.clearInterval(id);
  }, [enviando]);

  const mudarTipo = (t: AvisoTipo) => {
    if (t === tipo) return;
    setTipo(t);
    setAviso(getDefaultAvisoByType(t));
    setFalha(null);
  };
  const alternar = (s: CoordenadoriaKey) => {
    setFalha(null);
    setDestinatarios((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]));
  };

  const enviar = async (teste: boolean) => {
    setConfirmar(false);
    setFalha(null);
    setEnviando(teste ? "teste" : "aviso");
    try {
      const r = await api<Resposta>("/api/v1/warnings", {
        method: "POST",
        json: {
          tipo,
          aviso: teste ? "teste" : aviso,
          nomeEvento,
          destinatarios,
          assuntoCustomizado: teste ? "" : assunto,
          mensagemCustomizada: teste ? "" : mensagem,
        },
      });
      if (!r.ok) throw new Error(r.message || "Não foi possível concluir o disparo do aviso.");
      const para = Array.isArray(r.sentTo) && r.sentTo.length ? r.sentTo : teste ? [EMAIL_TESTE] : escolhidas.map((c) => c.email);
      const titulo = r.subject ? `“${r.subject}”` : teste ? "O teste" : "O aviso";
      toast.ok(teste ? "Teste enviado" : "Aviso enviado com sucesso", `${titulo} foi para ${juntar(para)}.`);
    } catch (e) {
      const ea = erroDe(e);
      const m = ea.mensagem || "Ocorreu um erro inesperado ao disparar o aviso.";
      const codigo = /coordenadoria/i.test(m) ? "DADG-AVI-001" : /assunto/i.test(m) ? "DADG-AVI-002" : /mensagem customizada/i.test(m) ? "DADG-AVI-003" : "DADG-AVI-101";
      setFalha({ mensagem: m, codigo });
      toast.erro("Falha no envio do aviso", { texto: `${m} O texto continua na tela.`, codigo, acao: { rotulo: "Tentar de novo", aoClicar: () => void enviar(teste) } });
    } finally {
      setEnviando("");
    }
  };

  const pedirEnvio = () => {
    setTentou(true);
    if (!pode) return;
    if (modoTeste) void enviar(true);
    else setConfirmar(true);
  };
  const fecharConfirmar = useCallback(() => setConfirmar(false), []);

  const paraTexto = modoTeste ? `Só a caixa de teste (${EMAIL_TESTE})` : escolhidas.length ? juntar(escolhidas.map((c) => nomeCoord(c.sigla))) : null;

  return (
    <div className="pagina">
      <TopoPagina semLinha titulo="Avisos às coordenadorias" trilha={[["Painel", "/"], ["Avisos"]]} desc="Mande por e-mail os avisos de prazo e documentação para as coordenadorias." />

      <div className="colunas" style={{ ["--lado" as string]: "420px" }}>
        <div>
          <Secao titulo="Tipo">
            <Segmentado<AvisoTipo>
              itens={[
                { valor: "pre", rotulo: "Antes do evento" },
                { valor: "pos", rotulo: "Depois do evento" },
              ]}
              valor={tipo}
              aoMudar={mudarTipo}
            />
          </Secao>
          <Secao titulo="Modelo" texto="O texto do e-mail vem pronto. Customizado deixa escrever do zero.">
            <div className="opcoes" role="radiogroup" aria-label="Modelo">
              {opcoes.map((o) => (
                <Opcao
                  key={o.value}
                  titulo={o.label}
                  sub={o.description}
                  marcada={aviso === o.value}
                  aoEscolher={() => {
                    setAviso(o.value);
                    setFalha(null);
                  }}
                />
              ))}
            </div>
            <p className="pequeno fraco">{opcao.helper}</p>
            {custom ? (
              <div className="pilha">
                <Campo rotulo="Assunto" ajuda={!(tentou && faltaAssunto) ? `${assunto.length} de ${ASSUNTO_MAX} caracteres.` : undefined} erro={tentou && faltaAssunto ? <>Assunto obrigatório. <span className="codigo-campo">DADG-AVI-002</span></> : undefined}>
                  <Entrada value={assunto} maxLength={ASSUNTO_MAX} erro={tentou && faltaAssunto} placeholder="Ex.: Reunião de prestação de contas" onChange={(e) => setAssunto(e.target.value)} />
                </Campo>
                <Campo rotulo="Mensagem" erro={tentou && faltaMensagem ? <>Mensagem obrigatória. <span className="codigo-campo">DADG-AVI-003</span></> : undefined}>
                  <AreaTexto rows={7} className={tentou && faltaMensagem ? "entrada--erro" : ""} value={mensagem} placeholder="Escreva a mensagem que será enviada para as coordenadorias selecionadas." onChange={(e) => setMensagem(e.target.value)} />
                </Campo>
              </div>
            ) : null}
          </Secao>
          <Secao titulo="Evento" texto="Opcional: entra no texto do e-mail como referência do evento.">
            <Campo rotulo="Nome do evento" opcional>
              <Entrada value={nomeEvento} placeholder="Ex.: Simpósio de Clínica Médica 2026" onChange={(e) => setNomeEvento(e.target.value)} />
            </Campo>
          </Secao>
          <Secao titulo="Para quem" texto="Uma ou mais coordenadorias recebem o aviso.">
            <div className="linha linha--entre" style={{ padding: "14px 16px", border: "1px solid var(--borda)", borderRadius: 8, gap: 16 }}>
              <div style={{ minWidth: 0 }}>
                <div className="medio">Modo teste: mandar só para a caixa de teste</div>
                <div className="pequeno fraco">As coordenadorias ficam travadas e nenhuma recebe.</div>
              </div>
              <Chave ligada={modoTeste} aoMudar={setModoTeste}>
                <span className="sr">Modo teste</span>
              </Chave>
            </div>
            {modoTeste ? (
              <Aviso tipo="info" icone="email">
                <strong style={{ display: "block" }}>Destino fixo para teste: {EMAIL_TESTE}</strong> O teste sempre vai para a caixa de teste do DADG, nunca para as coordenadorias.
              </Aviso>
            ) : null}
            <div className={`lista${modoTeste ? " lista--travada" : ""}`} aria-disabled={modoTeste || undefined}>
              {COORDENADORIAS.map((c) => (
                <div className="lista__item" key={c.sigla}>
                  <Marcar marcado={destinatarios.includes(c.sigla)} aoMudar={() => alternar(c.sigla)} rotulo={nomeCoord(c.sigla)} />
                  <div className="cresce" style={{ minWidth: 0, cursor: "pointer" }} onClick={() => !modoTeste && alternar(c.sigla)}>
                    <div className="lista__titulo">{nomeCoord(c.sigla)}</div>
                    <div className="lista__meta corta">{c.email}</div>
                  </div>
                </div>
              ))}
            </div>
            {tentou && faltaDest ? (
              <span className="campo__erro" role="alert">
                <Icone nome="alerta" tam={16} />
                Selecione ao menos uma coordenadoria. <span className="codigo-campo">DADG-AVI-001</span>
              </span>
            ) : null}
          </Secao>
        </div>

        <div className="pilha fixo-topo">
          {enviando ? (
            <Cartao titulo={enviando === "teste" ? "Enviando o teste" : "Enviando o aviso"} acoes={<Etiqueta tipo="acento">{`${passo + 1} de ${PASSOS.length}`}</Etiqueta>}>
              <ol className="envio-passos" aria-live="polite">
                {PASSOS.map(([t, s], k) => (
                  <li key={t} className={k < passo ? "feito" : k === passo ? "atual" : ""}>
                    <b>{k < passo ? <Icone nome="visto" tam={12} /> : k === passo ? <Icone nome="atualizar" tam={12} className="gira" /> : k + 1}</b>
                    <div>
                      <div className="medio">{t}</div>
                      <div className="pequeno fraco">{s}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </Cartao>
          ) : null}
          <Cartao
            titulo={modoTeste ? "Prévia do teste" : "Prévia do e-mail"}
            rodape={
              modoTeste ? (
                <>
                  <Botao tipo="fantasma" disabled={!!enviando} onClick={() => setModoTeste(false)}>
                    Sair do modo teste
                  </Botao>
                  <Botao tipo="primario" icone="mandar" ocupado={enviando === "teste"} disabled={!pode} onClick={pedirEnvio}>
                    {enviando === "teste" ? "Enviando…" : "Mandar teste agora"}
                  </Botao>
                </>
              ) : (
                <div className="pilha pilha--2" style={{ width: "100%", alignItems: "flex-end" }}>
                  <div className="linha quebra" style={{ justifyContent: "flex-end", width: "100%" }}>
                    <Botao tipo="fantasma" ocupado={enviando === "teste"} disabled={!!enviando} onClick={() => void enviar(true)}>
                      {enviando === "teste" ? "Enviando…" : "Mandar teste"}
                    </Botao>
                    <Botao tipo="primario" icone="mandar" ocupado={enviando === "aviso"} disabled={!pode} onClick={pedirEnvio}>
                      {enviando === "aviso" ? "Enviando…" : "Enviar aviso"}
                    </Botao>
                  </div>
                  {motivo && !enviando ? (
                    <span className="motivo-botao">
                      <Icone nome="info" tam={16} />
                      {motivo}
                    </span>
                  ) : null}
                </div>
              )
            }
          >
            <dl className="detalhes" style={{ gridTemplateColumns: "64px 1fr", marginBottom: 16 }}>
              <dt>Tipo</dt>
              <dd>{tipo === "pre" ? "Antes do evento" : "Depois do evento"}</dd>
              <dt>Modelo</dt>
              <dd>{modoTeste ? "Teste" : opcao.label}</dd>
              <dt>Evento</dt>
              <dd>{nomeEvento.trim() || <span className="fraco">não informado</span>}</dd>
              <dt>Para</dt>
              <dd>{paraTexto || <span className="fraco">ninguém escolhido</span>}</dd>
              {!modoTeste && custom ? (
                <>
                  <dt>Assunto</dt>
                  <dd className="medio">{assunto.trim() || <span className="fraco">sem assunto</span>}</dd>
                </>
              ) : null}
            </dl>
            <div className="previa-texto">
              {!modoTeste && custom ? (
                mensagem.trim() ? (
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{mensagem}</p>
                ) : (
                  <p className="fraco">A mensagem aparece aqui enquanto você escreve.</p>
                )
              ) : (
                <p>
                  O texto vem pronto do modelo <strong style={{ color: "var(--texto)" }}>{modoTeste ? "Teste" : opcao.label}</strong>
                  {nomeEvento.trim() ? (
                    <>
                      , com o evento <strong style={{ color: "var(--texto)" }}>{nomeEvento.trim()}</strong>
                    </>
                  ) : null}
                  .
                </p>
              )}
            </div>
            {!modoTeste && escolhidas.length ? (
              <div className="linha quebra" style={{ marginTop: 12, gap: 6 }}>
                {escolhidas.map((c) => (
                  <Etiqueta key={c.sigla} tipo="contorno">
                    {c.email}
                  </Etiqueta>
                ))}
              </div>
            ) : null}
            {!modoTeste ? (
              <p className="nota-teste">
                <Icone nome="email" tam={16} />
                <span>O teste vai só para a caixa de teste do DADG ({EMAIL_TESTE}) e ignora as coordenadorias marcadas.</span>
              </p>
            ) : null}
            {falha ? (
              <div className="aviso aviso--perigo" role="alert" style={{ marginTop: 16 }}>
                <Icone nome="alerta" />
                <div>
                  <strong>Falha no envio do aviso.</strong> {falha.mensagem} O texto continua na tela.
                  <div>
                    <CodigoErro codigo={falha.codigo} />
                  </div>
                </div>
              </div>
            ) : null}
          </Cartao>
        </div>
      </div>

      <Confirmar
        aberto={confirmar}
        aoFechar={fecharConfirmar}
        icone="mandar"
        titulo={`Enviar aviso para ${escolhidas.length} ${escolhidas.length === 1 ? "coordenadoria" : "coordenadorias"}?`}
        texto={`${juntar(escolhidas.map((c) => nomeCoord(c.sigla)))} ${escolhidas.length === 1 ? "recebe" : "recebem"} o e-mail agora. Não dá para desfazer o envio.`}
        botao="Enviar agora"
        aoConfirmar={() => void enviar(false)}
      />
    </div>
  );
}
