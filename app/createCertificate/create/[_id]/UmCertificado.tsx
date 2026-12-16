"use client";
// Emitir um certificado: rascunho automático, envio do arquivo (opcional), prévia com conferência e Emitir travado com erro.

import { useEffect, useMemo, useRef, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { AreaTexto, Botao, Campo, Cartao, Dialogo, Entrada, Icone, Opcao, Secao, Segmentado } from "@/components/v2/ui";
import { CodigoErro, RascunhoRecuperado, SalvoAuto } from "@/components/v2/estados";
import { EmailAuto, ListaConferencia } from "@/components/v2/Liberar";
import { useRascunho } from "@/components/v2/useRascunho";
import { useToast } from "@/components/v2/toasts";
import { temErro, type Problema } from "@/lib/v2/conferencia";
import { conferirLocal, conferirNoServidor, entradaDoEvento, juntar } from "./conferencia-emissao";

type Draft = {
  ownerName: string;
  ownerCpf: string;
  ownerEmail: string;
  certificateHours: string;
  certificatePath: string;
  frontTopperText: string;
  frontBottomText: string;
  isReady: boolean;
  useClamFormat: boolean;
  modo: "evento" | "enviar" | "colar";
};

const vazio = (horas: string): Draft => ({
  ownerName: "",
  ownerCpf: "",
  ownerEmail: "",
  certificateHours: horas,
  certificatePath: "",
  frontTopperText: "",
  frontBottomText: "",
  isReady: false,
  useClamFormat: false,
  modo: "evento",
});

const SITE = "https://www.dadg.com.br/certificados/meuCertificado/";
const quando = (d: Date) => {
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400000);
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === hoje.toDateString()) return `hoje às ${h}`;
  if (d.toDateString() === ontem.toDateString()) return `ontem às ${h}`;
  return `${d.toLocaleDateString("pt-BR")} às ${h}`;
};

export default function UmCertificado({ evento, fundoProblemas, aoSair }: { evento: IEventCertificate; fundoProblemas: Problema[]; aoSair: () => void }) {
  const eventoId = String(evento._id);
  const toast = useToast();
  const inicial = vazio(evento.certificateHours || "");
  const rascunho = useRascunho<Draft>(`emitir-um:${eventoId}`, { vazio: (d) => !d.ownerName && !d.ownerCpf && !d.ownerEmail && !d.frontTopperText && !d.frontBottomText });
  const [form, setForm] = useState<Draft>(inicial);
  const [confirmar, setConfirmar] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [emitindo, setEmitindo] = useState(false);
  const [doServidor, setDoServidor] = useState<Problema[]>([]);
  const [emitido, setEmitido] = useState<{ id: string; nome: string; liberado: boolean } | null>(null);
  const [falha, setFalha] = useState<{ mensagem: string; codigo: string } | null>(null);
  const [tocado, setTocado] = useState<Record<string, boolean>>({});

  const mudar = (p: Partial<Draft>) => {
    const n = { ...form, ...p };
    setForm(n);
    rascunho.salvar(n);
    setDoServidor([]);
  };

  const arquivoProprio = form.modo !== "evento" && !!form.certificatePath.trim();
  const problemas = useMemo(() => {
    const local = conferirLocal(
      entradaDoEvento(evento, [{ nome: form.ownerName, cpf: form.ownerCpf, email: form.ownerEmail, topo: form.frontTopperText, base: form.frontBottomText }], { horas: form.certificateHours, arquivoProprio }),
    );
    return juntar(arquivoProprio ? [] : fundoProblemas, local, doServidor);
  }, [evento, form, arquivoProprio, fundoProblemas, doServidor]);
  const travado = temErro(problemas);

  const emailInvalido = form.ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.ownerEmail);

  // Antes de abrir a confirmação, a conferência do servidor checa o fundo no armazenamento.
  const pedirEmissao = async () => {
    setTocado({ ownerName: true, certificateHours: true });
    if (!form.ownerName.trim() || !form.certificateHours.trim() || travado) return;
    setConferindo(true);
    try {
      const r = await conferirNoServidor(
        entradaDoEvento(evento, [{ nome: form.ownerName, cpf: form.ownerCpf, email: form.ownerEmail, topo: form.frontTopperText, base: form.frontBottomText }], { horas: form.certificateHours, arquivoProprio }),
      );
      setDoServidor(r.problemas);
      if (r.travar) {
        toast.erro("A conferência encontrou erro", { texto: "Corrija os itens da conferência para emitir.", codigo: "DADG-EMI-005" });
        return;
      }
      setConfirmar(true);
    } catch {
      // Sem a conferência do servidor, a local já rodou: segue para a confirmação.
      setConfirmar(true);
    } finally {
      setConferindo(false);
    }
  };

  const emitir = async () => {
    setConfirmar(false);
    setEmitindo(true);
    setFalha(null);
    try {
      const update = new FormData();
      update.append("eventId", eventoId);
      update.append("eventName", evento.eventName || "");
      update.append("ownerName", form.ownerName);
      update.append("ownerEmail", form.ownerEmail || "");
      update.append("ownerCpf", form.ownerCpf || "");
      update.append("frontTopperText", form.frontTopperText || "");
      update.append("frontBottomText", form.frontBottomText || "");
      update.append("certificatePath", form.modo === "evento" ? "" : form.certificatePath || "");
      update.append("certificateHours", form.certificateHours);
      update.append("isReady", String(form.isReady));
      update.append("useClamFormat", String(form.useClamFormat));
      const response = await fetch("/api/put/createNewCertificate", { method: "PUT", body: update });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg: string = json.message?.trim() || json.mensagem || "Não foi possível criar o certificado.";
        setFalha({ mensagem: msg, codigo: json.codigo || (/existe|duplic/i.test(msg) ? "DADG-EMI-001" : "DADG-EMI-104") });
        return;
      }
      rascunho.concluir();
      setEmitido({ id: String(json._id), nome: form.ownerName, liberado: form.isReady });
    } catch {
      toast.erro("Não foi possível emitir o certificado", { texto: "O servidor não respondeu. Seus dados continuam na tela.", codigo: "DADG-EMI-104", acao: { rotulo: "Tentar de novo", aoClicar: () => void emitir() } });
    } finally {
      setEmitindo(false);
    }
  };

  const novo = () => {
    setEmitido(null);
    setForm(vazio(evento.certificateHours || ""));
    setTocado({});
  };

  return (
    <>
      <div className="auto-topo">
        <SalvoAuto estado={rascunho.estado} hora={rascunho.salvoEm?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
        {rascunho.recuperado ? (
          <RascunhoRecuperado
            quando={quando(rascunho.recuperado.em)}
            sobre={`Um certificado${rascunho.recuperado.dados.ownerName ? ` para ${rascunho.recuperado.dados.ownerName}` : ""} · ${evento.eventName}`}
            aoContinuar={() => {
              const d = rascunho.continuar();
              if (d) setForm({ ...vazio(evento.certificateHours || ""), ...d });
            }}
            aoDescartar={rascunho.descartar}
          />
        ) : null}
      </div>

      <div className="colunas" style={{ ["--lado" as string]: "380px" }}>
        <div>
          <Secao titulo="Participante" texto="Nome, CPF e e-mail ligam o certificado ao perfil do aluno.">
            <Campo rotulo="Nome completo" erro={tocado.ownerName && !form.ownerName.trim() ? "Digite o nome completo." : undefined}>
              <Entrada value={form.ownerName} placeholder="Ex.: Maria da Silva" erro={tocado.ownerName && !form.ownerName.trim()} onBlur={() => setTocado((t) => ({ ...t, ownerName: true }))} onChange={(e) => mudar({ ownerName: e.target.value })} />
            </Campo>
            <div className="grade-campos">
              <Campo rotulo="CPF">
                <Entrada className="num" inputMode="numeric" placeholder="000.000.000-00" value={form.ownerCpf} onChange={(e) => mudar({ ownerCpf: e.target.value })} />
              </Campo>
              <Campo rotulo="E-mail" erro={emailInvalido ? "Digite um e-mail completo, como nome@dominio.com." : undefined}>
                <Entrada type="email" placeholder="maria@email.com" erro={!!emailInvalido} value={form.ownerEmail} onChange={(e) => mudar({ ownerEmail: e.target.value })} />
              </Campo>
            </div>
          </Secao>

          <Secao titulo="Conteúdo" texto="Textos que aparecem acima e abaixo do nome.">
            <Campo rotulo="Carga horária" erro={tocado.certificateHours && !form.certificateHours.trim() ? "Informe a carga horária." : undefined}>
              <div className="entrada-prefixo">
                <Entrada type="number" min={0} placeholder="8" value={form.certificateHours} erro={tocado.certificateHours && !form.certificateHours.trim()} onChange={(e) => mudar({ certificateHours: e.target.value })} />
                <span>horas</span>
              </div>
            </Campo>
            <Campo rotulo="Texto de cima">
              <Entrada placeholder="Certificamos que" value={form.frontTopperText} onChange={(e) => mudar({ frontTopperText: e.target.value })} />
            </Campo>
            <Campo rotulo="Texto de baixo">
              <AreaTexto rows={3} placeholder="Mensagem que aparece abaixo do nome." value={form.frontBottomText} onChange={(e) => mudar({ frontBottomText: e.target.value })} />
            </Campo>
          </Secao>

          <Secao titulo="Formatação" texto="Fonte, tamanhos e posições padrão dos textos. Vem do evento.">
            <Campo rotulo="Formatação" ajuda="Troque só se este certificado seguir outro padrão, como o da CLAM.">
              <Segmentado
                itens={[
                  { valor: "dadg", rotulo: "Padrão DADG" },
                  { valor: "clam", rotulo: "CLAM" },
                ]}
                valor={form.useClamFormat ? "clam" : "dadg"}
                aoMudar={(v) => mudar({ useClamFormat: v === "clam" })}
              />
            </Campo>
          </Secao>

          <Secao titulo="Modelo" texto="Vem do evento. Troque só se este certificado precisar de um arquivo próprio.">
            <div className="opcoes opcoes-3" role="radiogroup">
              <Opcao titulo="Modelo do evento" sub={evento.templatePath ? evento.templatePath.split("/").pop() : "Modelo da frente pendente"} marcada={form.modo === "evento"} aoEscolher={() => mudar({ modo: "evento" })} />
              <Opcao titulo="Enviar arquivo" sub="Imagem ou PDF até 10 MB" marcada={form.modo === "enviar"} aoEscolher={() => mudar({ modo: "enviar" })} />
              <Opcao titulo="Arquivo já enviado" sub="Cole o ID ou o caminho do arquivo" marcada={form.modo === "colar"} aoEscolher={() => mudar({ modo: "colar" })} />
            </div>
            {form.modo === "enviar" ? <EnviarArquivo aoEnviar={(id) => mudar({ certificatePath: id })} atual={form.certificatePath} /> : null}
            {form.modo === "colar" ? (
              <Campo rotulo="ID ou caminho do arquivo" ajuda="Cole o ID gerado no envio ou o caminho do arquivo no armazenamento. Use para reaproveitar um PDF já enviado.">
                <Entrada className="mono" placeholder="ID ou caminho do arquivo" value={form.certificatePath} onChange={(e) => mudar({ certificatePath: e.target.value })} />
              </Campo>
            ) : null}
          </Secao>

          <Secao titulo="Publicação" texto="Rascunho fica só aqui no painel.">
            <div className="opcoes" role="radiogroup">
              <Opcao titulo="Salvar como rascunho" sub="O aluno ainda não vê" marcada={!form.isReady} aoEscolher={() => mudar({ isReady: false })} />
              <Opcao titulo="Liberar agora" sub="Aparece no site e no perfil do aluno" marcada={form.isReady} aoEscolher={() => mudar({ isReady: true })} />
            </div>
            <EmailAuto extra="Com rascunho, o e-mail sai quando você liberar." />
          </Secao>

          {falha ? (
            <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 16 }}>
              <Icone nome="alerta" />
              <div className="cresce">
                <strong>Não foi possível emitir o certificado</strong>
                <div>{falha.mensagem}</div>
                <CodigoErro codigo={falha.codigo} />
              </div>
            </div>
          ) : null}

          <div className="barra-salvar">
            {emitindo ? (
              <span>
                <Icone nome="atualizar" tam={16} className="gira" />
                Emitindo o certificado de {form.ownerName}
              </span>
            ) : travado ? (
              <span className="barra-erro">Corrija {problemas.filter((p) => p.nivel === "erro").length} erro(s) para emitir</span>
            ) : (
              <span>
                {form.isReady ? "Liberar agora" : "Rascunho"} · {evento.eventName}
              </span>
            )}
            <Botao
              tipo="fantasma"
              disabled={emitindo}
              onClick={() => {
                setForm(vazio(evento.certificateHours || ""));
                rascunho.concluir();
                aoSair();
              }}
            >
              Cancelar
            </Botao>
            <Botao tipo="primario" ocupado={emitindo || conferindo} disabled={travado} onClick={pedirEmissao}>
              {emitindo ? "Emitindo…" : "Emitir certificado"}
            </Botao>
          </div>
        </div>

        <div className="pilha fixo-topo">
          <div className="linha linha--entre">
            <h2 style={{ fontSize: "var(--t-13)" }}>Prévia</h2>
            <span className="pequeno fraco">conferida enquanto você digita</span>
          </div>
          <div className="cartao" style={{ padding: 18, textAlign: "center" }}>
            <div className="pequeno apoio">{form.frontTopperText || "Texto de cima"}</div>
            <div className="medio" style={{ fontSize: "1.2rem", margin: "8px 0", wordBreak: "break-word" }}>
              {(form.ownerName || "NOME DO PARTICIPANTE").toUpperCase()}
            </div>
            <div className="pequeno apoio">{form.frontBottomText || "Texto de baixo"}</div>
            <div className="pequeno fraco" style={{ marginTop: 8 }}>
              {form.certificateHours ? `${form.certificateHours} horas` : "sem carga horária"}
            </div>
          </div>
          <Cartao titulo="Conferência">
            <ListaConferencia problemas={problemas} />
          </Cartao>
        </div>
      </div>

      <Dialogo
        aberto={confirmar}
        aoFechar={() => setConfirmar(false)}
        icone="certificados"
        titulo={`Emitir o certificado de ${form.ownerName}?`}
        texto={form.isReady ? "Confira antes: depois de liberado, ele aparece no perfil do aluno e vai por e-mail." : "Fica como rascunho, só aqui no painel, até você liberar."}
        rodape={
          <>
            <Botao onClick={() => setConfirmar(false)}>Voltar e revisar</Botao>
            <Botao tipo="primario" onClick={emitir}>
              Emitir certificado
            </Botao>
          </>
        }
      >
        <dl className="detalhes" style={{ gridTemplateColumns: "120px 1fr" }}>
          <dt>Evento</dt>
          <dd>{evento.eventName}</dd>
          <dt>Carga horária</dt>
          <dd>{form.certificateHours} horas</dd>
          <dt>Publicação</dt>
          <dd>{form.isReady ? "Liberar agora" : "Salvar como rascunho (o e-mail sai quando liberar)"}</dd>
          <dt>Conferência</dt>
          <dd>{problemas.length ? `${problemas.length} aviso(s)` : "Tudo certo"}</dd>
        </dl>
      </Dialogo>

      <Dialogo
        aberto={!!emitido}
        aoFechar={novo}
        icone="sucesso"
        titulo={`Certificado de ${emitido?.nome ?? ""} emitido`}
        texto={emitido?.liberado ? `Liberado na ${evento.eventName}.` : `Salvo como rascunho na ${evento.eventName}. Libere quando quiser; o e-mail automático sai na liberação.`}
        rodape={
          <>
            <Botao icone="adicionar" onClick={novo}>
              Novo certificado
            </Botao>
            <a className="botao botao--primario" href={`${SITE}${emitido?.id ?? ""}`} target="_blank" rel="noopener noreferrer">
              Ver certificado
            </a>
          </>
        }
      />
    </>
  );
}

/** Envio rápido do arquivo (imagem ou PDF) que devolve o ID e preenche o campo. */
function EnviarArquivo({ aoEnviar, atual }: { aoEnviar: (id: string) => void; atual: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [status, setStatus] = useState<"inicial" | "enviando" | "ok" | "erro">(atual ? "ok" : "inicial");
  const [msg, setMsg] = useState("");
  const xhr = useRef<XMLHttpRequest | null>(null);
  const [pct, setPct] = useState(0);

  useEffect(() => () => xhr.current?.abort(), []);

  const enviar = (f: File) => {
    setArquivo(f);
    setStatus("enviando");
    setPct(0);
    const fd = new FormData();
    fd.append("file", f);
    const x = new XMLHttpRequest();
    xhr.current = x;
    x.open("POST", "/api/put/uploadCertificateTemplate");
    x.upload.onprogress = (e) => e.lengthComputable && setPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      let j: { fileId?: string; message?: string } = {};
      try {
        j = JSON.parse(x.responseText);
      } catch {
        /* resposta não-JSON */
      }
      if (x.status >= 200 && x.status < 300 && j.fileId) {
        aoEnviar(j.fileId);
        setStatus("ok");
        setMsg("");
      } else {
        setStatus("erro");
        setMsg(j.message || "Falha no upload do arquivo.");
      }
    };
    x.onerror = () => {
      setStatus("erro");
      setMsg("A conexão caiu. O arquivo não foi salvo.");
    };
    x.send(fd);
  };

  const tam = arquivo ? `${(arquivo.size / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : "";
  return (
    <>
      <input
        ref={ref}
        type="file"
        hidden
        accept="image/*,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) enviar(f);
        }}
      />
      {status === "enviando" ? (
        <div className="upload">
          <span className="upload__icone upload__icone--vazio">
            <Icone nome="enviar" />
          </span>
          <div className="cresce pilha" style={{ gap: 6 }}>
            <div className="medio pequeno">
              {arquivo?.name} · {tam}
            </div>
            <div className="progresso" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="pequeno fraco">Enviando arquivo… {pct}%</div>
          </div>
          <Botao
            pequeno
            tipo="fantasma"
            onClick={() => {
              xhr.current?.abort();
              setStatus("inicial");
            }}
          >
            Cancelar envio
          </Botao>
        </div>
      ) : status === "ok" ? (
        <div className="upload">
          <span className="upload__icone">
            <Icone nome="visto" />
          </span>
          <div className="cresce">
            <div className="medio pequeno">{arquivo ? `${arquivo.name} · ${tam}` : "Arquivo do certificado"}</div>
            <div className="pequeno" style={{ color: "var(--ok)" }}>
              Arquivo enviado com sucesso · ID <span className="mono">{atual}</span>
            </div>
          </div>
          <Botao pequeno onClick={() => ref.current?.click()}>
            Trocar
          </Botao>
        </div>
      ) : (
        <>
          <div className="upload">
            <span className="upload__icone upload__icone--vazio">
              <Icone nome={status === "erro" ? "alerta" : "enviar"} />
            </span>
            <div className="cresce">
              <div className="medio pequeno">{arquivo ? `${arquivo.name} · ${tam}` : "Nenhum arquivo selecionado"}</div>
              <div className="pequeno fraco">Envie uma imagem ou PDF para obter o identificador do arquivo.</div>
            </div>
            <Botao pequeno icone="enviar" onClick={() => ref.current?.click()}>
              Escolher arquivo
            </Botao>
          </div>
          {status === "erro" ? (
            <div className="aviso aviso--perigo faixa-erro" role="alert">
              <Icone nome="alerta" />
              <div className="cresce">
                <strong>Falha no upload.</strong> {msg}
                <div>
                  <CodigoErro codigo="DADG-ARQ-102" />
                </div>
              </div>
              {arquivo ? (
                <Botao pequeno onClick={() => enviar(arquivo)}>
                  Tentar de novo
                </Botao>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
