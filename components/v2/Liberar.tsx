"use client";
// Diálogo "Liberar certificados de presença": fila no servidor, sem limite de 100, com barra de progresso.
// Pode fechar a janela: a fila continua no servidor e o progresso volta ao reabrir.
import { useCallback, useEffect, useRef, useState } from "react";
import { Botao, Chave, Dialogo, Icone, Numeros, numBR } from "./ui";
import { CodigoErro } from "./estados";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "./toasts";
import type { Problema } from "@/lib/v2/conferencia";

type Progresso = {
  fila: { id: string; status: "rodando" | "concluida" | "erro" | "parada"; total: number; criados: number; pulados: number; emailAuto: boolean; erro: { codigo: string } | null } | null;
  emails: { pendentes: number; enviados: number; falhos: number };
  falhas: { id: string; nome: string; para: string; codigo: string | null; tentativas: number }[];
};

export function EmailAuto({ extra }: { extra?: string }) {
  return (
    <div className="email-auto">
      <Icone nome="email" tam={16} />
      <div>
        <strong>E-mail automático:</strong> quem tem e-mail coletado recebe o certificado assim que ele é liberado. Vem ligado por padrão.
        {extra ? ` ${extra}` : ""}
      </div>
    </div>
  );
}

export function ListaConferencia({ problemas }: { problemas: Problema[] }) {
  if (!problemas.length)
    return (
      <ul className="confere">
        <li className="confere--ok">
          <Icone nome="sucesso" tam={16} />
          <div className="cresce">
            <b>Tudo certo para emitir</b>
            <span>Nome, textos, fundo e assinaturas conferidos.</span>
          </div>
        </li>
      </ul>
    );
  return (
    <ul className="confere">
      {problemas.map((p, i) => (
        <li key={i} className={p.nivel === "erro" ? "confere--erro" : "confere--atencao"}>
          <Icone nome="alerta" tam={16} />
          <div className="cresce">
            <b>
              {p.linha ? `Linha ${p.linha}: ` : ""}
              {p.mensagem}
            </b>
            {p.nivel === "erro" ? <span>Corrija para liberar o botão Emitir.</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function LiberarCertificados({
  eventoId,
  aberto,
  aoFechar,
  resumo,
  aoTerminar,
}: {
  eventoId: string;
  aberto: boolean;
  aoFechar: () => void;
  resumo?: { podem: number; jaTem: number; naoCumpriram: number; texto?: string };
  aoTerminar?: () => void;
}) {
  const toast = useToast();
  const [prog, setProg] = useState<Progresso | null>(null);
  const [emailAuto, setEmailAuto] = useState(true);
  const [erro, setErro] = useState<{ mensagem: string; codigo?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const avisou = useRef<string | null>(null);

  const ler = useCallback(async () => {
    try {
      setProg(await api<Progresso>(`/api/v2/liberacao/${eventoId}`));
    } catch (e) {
      const x = erroDe(e);
      setErro({ mensagem: x.mensagem, codigo: x.codigo ?? undefined });
    }
  }, [eventoId]);

  useEffect(() => {
    if (aberto) void ler();
  }, [aberto, ler]);

  const rodando = prog?.fila?.status === "rodando";
  useEffect(() => {
    if (!rodando && !(prog?.emails.pendentes ?? 0)) return;
    const t = setInterval(() => void ler(), 1500);
    return () => clearInterval(t);
  }, [rodando, prog?.emails.pendentes, ler]);

  useEffect(() => {
    const f = prog?.fila;
    if (f?.status === "concluida" && avisou.current !== f.id) {
      avisou.current = f.id;
      toast.ok("Certificados liberados", `${numBR(f.criados)} certificado(s) no perfil dos alunos.${f.emailAuto ? " Os e-mails estão saindo." : ""}`);
      aoTerminar?.();
    }
  }, [prog?.fila, toast, aoTerminar]);

  const liberar = async () => {
    setErro(null);
    setEnviando(true);
    try {
      const r = await api<{ progresso: Progresso }>(`/api/v2/liberacao/${eventoId}`, { method: "POST", json: { acao: "liberar", emailAuto } });
      setProg(r.progresso);
    } catch (e) {
      const x = erroDe(e);
      setErro({ mensagem: x.mensagem, codigo: x.codigo ?? undefined });
    } finally {
      setEnviando(false);
    }
  };

  const reenviar = async () => {
    try {
      const r = await api<{ reenviados: number }>(`/api/v2/liberacao/${eventoId}`, { method: "POST", json: { acao: "reenviar" } });
      toast.ok("E-mails de volta à fila", `${r.reenviados} e-mail(s) serão tentados de novo.`);
      void ler();
    } catch (e) {
      toast.falhou("Não foi possível reenviar", e);
    }
  };

  const f = prog?.fila;
  const pct = f && f.total ? Math.round(((f.criados + f.pulados) / f.total) * 100) : 0;
  const parada = f?.status === "parada" || f?.status === "erro";
  const falta = f ? Math.max(0, f.total - f.criados - f.pulados) : 0;

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      icone="certificados"
      titulo="Liberar certificados de presença"
      texto={resumo?.texto || "Para quem cumpriu a presença mínima, com entrada e saída."}
      rodape={
        <>
          <Botao onClick={aoFechar}>Fechar</Botao>
          {rodando ? (
            <Botao tipo="primario" ocupado disabled>
              Liberando…
            </Botao>
          ) : parada ? (
            <Botao tipo="primario" onClick={liberar} ocupado={enviando}>
              Continuar os {numBR(falta)} que faltam
            </Botao>
          ) : f?.status === "concluida" ? null : (
            <Botao tipo="primario" icone="certificados" onClick={liberar} ocupado={enviando} disabled={resumo?.podem === 0}>
              Liberar {resumo ? numBR(resumo.podem) : ""} certificado{resumo?.podem === 1 ? "" : "s"}
            </Botao>
          )}
        </>
      }
    >
      {resumo ? (
        <Numeros
          compacto
          itens={[
            { rotulo: "Podem receber", valor: numBR(resumo.podem) },
            { rotulo: "Já têm certificado", valor: numBR(resumo.jaTem) },
            { rotulo: "Não cumpriram", valor: numBR(resumo.naoCumpriram) },
          ]}
        />
      ) : null}
      {f && f.status !== "concluida" ? (
        <div className="pilha" style={{ gap: 8, marginTop: 12 }}>
          <div className="linha linha--entre">
            <span className="medio">{parada ? "Liberação parada" : "Liberando certificados…"}</span>
            <span className="num pequeno">
              {numBR(f.criados + f.pulados)} de {numBR(f.total)}
            </span>
          </div>
          <div className={`progresso${parada ? " progresso--erro" : ""}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${pct}%` }} />
          </div>
          {!parada ? <span className="campo__ajuda">Pode fechar esta janela ou sair da página: a liberação continua no servidor.</span> : null}
        </div>
      ) : null}
      {f?.status === "concluida" ? (
        <div className="aviso aviso--info" style={{ marginTop: 12 }}>
          <Icone nome="sucesso" />
          <div>
            <strong>{numBR(f.criados)} certificado(s) liberado(s).</strong>
            {f.pulados ? ` ${numBR(f.pulados)} já tinham certificado ou deixaram de cumprir a presença.` : ""}
          </div>
        </div>
      ) : null}
      {parada ? (
        <div className="aviso aviso--perigo faixa-erro" style={{ marginTop: 12 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>A liberação parou em {numBR(f!.criados + f!.pulados)} de {numBR(f!.total)}.</strong> Os já liberados continuam valendo e os e-mails deles já saíram.
            <div>
              <CodigoErro codigo={f!.erro?.codigo || "DADG-CRT-112"} />
            </div>
          </div>
        </div>
      ) : null}
      {erro ? (
        <div className="aviso aviso--perigo faixa-erro" style={{ marginTop: 12 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>{erro.mensagem}</strong>
            {erro.codigo ? (
              <div>
                <CodigoErro codigo={erro.codigo} />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {prog && (prog.emails.enviados || prog.emails.pendentes || prog.emails.falhos) ? (
        <p className="pequeno fraco" style={{ marginTop: 12 }}>
          E-mails: {numBR(prog.emails.enviados)} enviado(s), {numBR(prog.emails.pendentes)} na fila, {numBR(prog.emails.falhos)} com falha.
          {prog.emails.falhos ? (
            <>
              {" "}
              <button type="button" className="link" onClick={reenviar}>
                Tentar de novo
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {prog?.falhas.length ? (
        <ul className="confere" style={{ marginTop: 8 }}>
          {prog.falhas.slice(0, 5).map((x) => (
            <li key={x.id} className="confere--atencao">
              <Icone nome="alerta" tam={16} />
              <div className="cresce">
                <b>
                  {x.nome} ({x.para})
                </b>
                <span>
                  <CodigoErro codigo={x.codigo} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!f || f.status === "concluida" ? (
        <div style={{ marginTop: 12 }}>
          <Chave ligada={emailAuto} aoMudar={setEmailAuto}>
            Mandar o certificado por e-mail a quem tem e-mail coletado
          </Chave>
        </div>
      ) : null}
      <div style={{ marginTop: 12 }}>
        <EmailAuto />
      </div>
    </Dialogo>
  );
}
