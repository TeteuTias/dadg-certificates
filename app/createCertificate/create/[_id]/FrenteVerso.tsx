"use client";
// Emitir frente e verso: duas planilhas (frente com as pessoas, verso com a programação), ambas editáveis,
// rascunho automático e conferência antes de criar.

import { useMemo, useState, type ChangeEvent } from "react";
import { ObjectId } from "bson";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import type { ICertificate } from "@/lib/models/CertificateModel";
import { readCertificateSheet } from "@/lib/certificates/read-spreadsheet";
import { matchSheetHeader, type SheetField } from "@/lib/certificates/sheet-columns";
import { Aviso, Botao, Cartao, Dialogo, Icone, Segmentado } from "@/components/v2/ui";
import { CodigoErro, RascunhoRecuperado, SalvoAuto } from "@/components/v2/estados";
import { EmailAuto, ListaConferencia } from "@/components/v2/Liberar";
import { useRascunho } from "@/components/v2/useRascunho";
import { useToast } from "@/components/v2/toasts";
import { temErro, type Problema } from "@/lib/v2/conferencia";
import { conferirLocal, conferirNoServidor, entradaDoEvento, juntar, limparPlanilha } from "./conferencia-emissao";

const VERSE_SHEET_KEYS: Record<SheetField, string> = {
  ownerName: "NOME COMPLETO",
  ownerCpf: "CPF",
  ownerEmail: "EMAIL",
  frontTopperText: "PRIMEIRO TEXTO",
  frontBottomText: "SEGUNDO TEXTO",
  certificateHours: "CARGA HORARIA",
};
const COLUNAS_FRENTE: [string, string, string][] = [
  ["NOME COMPLETO", "Nome", "Nome completo"],
  ["CPF", "CPF", "000.000.000-00"],
  ["EMAIL", "E-mail", "email@exemplo.com"],
  ["PRIMEIRO TEXTO", "Primeiro texto (topo)", "Certificamos que…"],
  ["SEGUNDO TEXTO", "Segundo texto (base)", "Mensagem de rodapé…"],
];

type Estado = { frontRows: Record<string, string>[]; verso: { headers: string[]; rows: string[][] }; aba: "front" | "verse"; arquivos: { frente?: string; verso?: string } };
const quando = (d: Date) => `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

export default function FrenteVerso({ evento, fundoProblemas, aoSair }: { evento: IEventCertificate; fundoProblemas: Problema[]; aoSair: () => void }) {
  const eventoId = String(evento._id);
  const toast = useToast();
  const inicial: Estado = { frontRows: [], verso: { headers: [], rows: [] }, aba: "front", arquivos: {} };
  const rascunho = useRascunho<Estado>(`emitir-frente-verso:${eventoId}`, { vazio: (d) => !d.frontRows?.length && !d.verso?.headers?.length });
  const [st, setSt] = useState<Estado>(inicial);
  const [enviando, setEnviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [doServidor, setDoServidor] = useState<Problema[]>([]);
  const [falha, setFalha] = useState<string | null>(null);
  const [concluido, setConcluido] = useState<number | null>(null);

  const mudar = (p: Partial<Estado>) => {
    const n = { ...st, ...p };
    setSt(n);
    rascunho.salvar(n);
    setDoServidor([]);
  };
  const { frontRows, verso } = st;

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>, type: "front" | "verse") => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.erro("Envie uma planilha de até 5 MB.", { texto: `${file.name} tem ${(file.size / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB. Tire imagens e abas extras ou divida em duas.`, codigo: "DADG-EMI-004" });
      return;
    }
    const reader = new FileReader();
    reader.onload = async (evt) => {
      let raw: unknown[][] = [];
      try {
        raw = await readCertificateSheet(evt.target?.result as string);
      } catch (error) {
        toast.erro("Planilha inválida.", { texto: error instanceof Error ? error.message : `${file.name} não é .xlsx nem .csv.`, codigo: "DADG-EMI-002" });
        return;
      }
      const limpa = limparPlanilha(raw);
      if (!limpa.length || !limpa[0].length) {
        if (type === "front") mudar({ frontRows: [] });
        else mudar({ verso: { headers: [], rows: [] } });
        return;
      }
      const headers = limpa[0];
      if (type === "front") {
        // "Nome completo", "E-mail", "Primeiro texto"... em qualquer caixa ou acento caem nas chaves da tela.
        const matched = Object.entries(matchSheetHeader(headers)) as [SheetField, number][];
        const rows = limpa.slice(1).map((row) => {
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => (obj[h] = row[i]));
          matched.forEach(([field, i]) => (obj[VERSE_SHEET_KEYS[field]] = row[i] ?? ""));
          return obj;
        });
        mudar({ frontRows: rows, aba: "front", arquivos: { ...st.arquivos, frente: file.name } });
      } else {
        mudar({ verso: { headers, rows: limpa.slice(1) }, aba: "verse", arquivos: { ...st.arquivos, verso: file.name } });
      }
    };
    reader.readAsBinaryString(file);
  };

  const updateFrontRow = (i: number, field: string, value: string) => mudar({ frontRows: frontRows.map((r, k) => (k === i ? { ...r, [field]: value } : r)) });
  const updateVerseRow = (r: number, c: number, value: string) => mudar({ verso: { ...verso, rows: verso.rows.map((row, k) => (k === r ? row.map((x, j) => (j === c ? value : x)) : row)) } });
  const updateVerseHeader = (c: number, value: string) => mudar({ verso: { ...verso, headers: verso.headers.map((h, j) => (j === c ? value : h)) } });
  const removeVerseColumn = (c: number) => mudar({ verso: { headers: verso.headers.filter((_, i) => i !== c), rows: verso.rows.map((row) => row.filter((_, i) => i !== c)) } });
  const addVerseColumn = () => mudar({ verso: { headers: [...verso.headers, `Nova coluna ${verso.headers.length + 1}`], rows: verso.rows.map((row) => [...row, ""]) } });
  const addVerseRow = () => mudar({ verso: { ...verso, rows: [...verso.rows, new Array(verso.headers.length).fill("")] } });

  const entrada = () =>
    entradaDoEvento(
      evento,
      frontRows.map((r) => ({ nome: r["NOME COMPLETO"] || "", cpf: r["CPF"] || "", email: r["EMAIL"] || "", topo: r["PRIMEIRO TEXTO"] || "", base: r["SEGUNDO TEXTO"] || "" })),
      { verso: { ativo: verso.headers.length > 0, itens: verso.rows.length } },
    );
  const problemas = useMemo(
    () => (frontRows.length ? juntar(fundoProblemas, conferirLocal(entrada()), doServidor) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frontRows, verso, fundoProblemas, doServidor],
  );
  const travado = temErro(problemas);

  const generateCertificates = async () => {
    setConferindo(true);
    try {
      const r = await conferirNoServidor(entrada());
      setDoServidor(r.problemas);
      if (r.travar) {
        toast.erro("A conferência encontrou erro", { texto: "Corrija os itens da conferência para criar.", codigo: "DADG-EMI-005" });
        return;
      }
    } catch {
      /* sem a conferência do servidor, vale a local */
    } finally {
      setConferindo(false);
    }
    setEnviando(true);
    setFalha(null);
    try {
      const certificates = frontRows.map((row) => ({
        ownerName: row["NOME COMPLETO"] || "",
        ownerCpf: row["CPF"] || "",
        ownerEmail: row["EMAIL"] || "",
        eventName: evento.eventName,
        certificateHours: (row["CARGA HORARIA"] || "").trim() || "0",
        frontTopperText: row["PRIMEIRO TEXTO"] || "",
        frontBottomText: row["SEGUNDO TEXTO"] || "",
        eventId: new ObjectId(eventoId),
        isReady: true,
        useClamFormat: false,
        verse: { showVerse: verso.headers.length > 0, headers: verso.headers, rows: verso.rows as unknown as [string[]] },
      })) as unknown as (Omit<ICertificate, "_id"> & { useClamFormat: boolean })[];
      const response = await fetch("/api/v1/certificates/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationType: verso.headers.length > 0 ? "verse-bulk" : "simple-bulk", certificates }),
      });
      if (!response.ok) throw new Error("Falha ao salvar no servidor.");
      rascunho.concluir();
      setConcluido(certificates.length);
      setSt(inicial);
    } catch {
      setFalha("Erro ao gerar os certificados.");
    } finally {
      setEnviando(false);
    }
  };

  const soltar = (titulo: string, sub: string, type: "front" | "verse", nome?: string) => (
    <label className="soltar" style={{ minHeight: 180 }}>
      <span className="soltar__icone">
        <Icone nome={type === "front" ? "planilha" : "copiar"} tam={24} />
      </span>
      <strong>{titulo}</strong>
      <span className="pequeno fraco">{nome ? `${nome} · carregada` : sub}</span>
      <span className="botao">
        <Icone nome="enviar" />
        {nome ? "Trocar planilha" : "Escolher planilha"}
      </span>
      <input type="file" hidden accept=".xlsx,.csv" title="XLSX ou CSV. Converta arquivos XLS antigos antes de importar." onChange={(e) => handleFileUpload(e, type)} />
    </label>
  );

  return (
    <>
      <div className="auto-topo">
        <SalvoAuto estado={rascunho.estado} hora={rascunho.salvoEm?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
        {rascunho.recuperado ? (
          <RascunhoRecuperado
            quando={quando(rascunho.recuperado.em)}
            sobre={`Frente e verso · ${rascunho.recuperado.dados.frontRows?.length ?? 0} linha(s) na frente`}
            aoContinuar={() => {
              const d = rascunho.continuar();
              if (d) setSt({ ...inicial, ...d });
            }}
            aoDescartar={rascunho.descartar}
          />
        ) : null}
      </div>

      {!evento.templatePath ? <Aviso tipo="atencao">Modelo da frente pendente: cadastre o fundo nas Configurações do evento antes de criar.</Aviso> : null}

      <div className="grade-campos" style={{ marginBottom: 16 }}>
        {soltar("Planilha da frente", "Uma linha por pessoa: nome, CPF, e-mail e textos", "front", st.arquivos.frente)}
        {soltar("Planilha do verso", "A programação: cabeçalhos e linhas da tabela do verso", "verse", st.arquivos.verso)}
      </div>

      {falha ? (
        <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 16 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>{falha}</strong>
            <div>O servidor não gravou o lote. Os dados continuam na tela; tente de novo.</div>
            <CodigoErro codigo="DADG-EMI-103" />
          </div>
        </div>
      ) : null}

      {frontRows.length > 0 || verso.headers.length > 0 ? (
        <div className="colunas" style={{ ["--lado" as string]: "360px" }}>
          <div>
            <div style={{ marginBottom: 12 }}>
              <Segmentado
                itens={[
                  { valor: "front", rotulo: `Frente (${frontRows.length})`, icone: "planilha" },
                  { valor: "verse", rotulo: `Verso (${verso.rows.length})`, icone: "copiar" },
                ]}
                valor={st.aba}
                aoMudar={(v) => mudar({ aba: v })}
              />
            </div>
            {st.aba === "front" ? (
              <div className="tabela-caixa" style={{ overflowX: "auto" }}>
                <div className="tabela-topo">
                  <span className="pequeno fraco cresce">Clique numa célula para corrigir.</span>
                  <Botao pequeno icone="adicionar" onClick={() => mudar({ frontRows: [...frontRows, { "NOME COMPLETO": "", CPF: "", EMAIL: "", "PRIMEIRO TEXTO": "", "SEGUNDO TEXTO": "" }] })}>
                    Adicionar linha
                  </Botao>
                </div>
                <table className="tabela grade-frente">
                  <thead>
                    <tr>
                      {COLUNAS_FRENTE.map(([, t]) => (
                        <th key={t}>{t}</th>
                      ))}
                      <th className="col-acoes" />
                    </tr>
                  </thead>
                  <tbody>
                    {frontRows.map((row, idx) => (
                      <tr key={idx}>
                        {COLUNAS_FRENTE.map(([k, t, ph]) => (
                          <td key={k} data-rotulo={t}>
                            {k.endsWith("TEXTO") ? (
                              <textarea className="area-texto entrada--celula" rows={2} placeholder={ph} aria-label={`${t}, linha ${idx + 1}`} value={row[k] || ""} onChange={(e) => updateFrontRow(idx, k, e.target.value)} />
                            ) : (
                              <input className="entrada entrada--celula" placeholder={ph} aria-label={`${t}, linha ${idx + 1}`} value={row[k] || ""} onChange={(e) => updateFrontRow(idx, k, e.target.value)} />
                            )}
                          </td>
                        ))}
                        <td className="col-acoes">
                          <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => mudar({ frontRows: frontRows.filter((_, i) => i !== idx) })}>
                            {`Remover linha ${idx + 1}`}
                          </Botao>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="tabela-caixa grade-verso" style={{ overflowX: "auto" }}>
                <div className="tabela-topo">
                  <span className="pequeno fraco cresce">Os cabeçalhos também são editáveis.</span>
                  <Botao pequeno icone="adicionar" onClick={addVerseRow} disabled={!verso.headers.length}>
                    Adicionar linha
                  </Botao>
                  <Botao pequeno icone="adicionar" onClick={addVerseColumn}>
                    Adicionar coluna
                  </Botao>
                </div>
                {verso.headers.length ? (
                  <table className="tabela">
                    <thead>
                      <tr>
                        {verso.headers.map((h, i) => (
                          <th key={i}>
                            <span className="cab-editavel" style={{ display: "flex", alignItems: "center", gap: 2 }}>
                              <input className="entrada" aria-label={`Cabeçalho da coluna ${i + 1}`} placeholder={`Coluna ${i + 1}`} value={h} onChange={(e) => updateVerseHeader(i, e.target.value)} />
                              <Botao so pequeno tipo="fantasma" icone="fechar" onClick={() => removeVerseColumn(i)}>
                                {`Remover coluna ${i + 1}`}
                              </Botao>
                            </span>
                          </th>
                        ))}
                        <th className="col-acoes" />
                      </tr>
                    </thead>
                    <tbody>
                      {verso.rows.map((row, r) => (
                        <tr key={r}>
                          {verso.headers.map((h, c) => (
                            <td key={c} data-rotulo={h || `Coluna ${c + 1}`}>
                              <textarea className="area-texto entrada--celula" rows={2} aria-label={`${h || `Coluna ${c + 1}`}, linha ${r + 1}`} value={row[c] || ""} onChange={(e) => updateVerseRow(r, c, e.target.value)} />
                            </td>
                          ))}
                          <td className="col-acoes">
                            <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => mudar({ verso: { ...verso, rows: verso.rows.filter((_, i) => i !== r) } })}>
                              {`Remover linha ${r + 1}`}
                            </Botao>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="pequeno fraco" style={{ padding: 16 }}>
                    Sem planilha do verso: os certificados saem só com a frente.
                  </p>
                )}
              </div>
            )}
            <div className="barra-salvar">
              {travado ? (
                <span className="barra-erro">Corrija {problemas.filter((p) => p.nivel === "erro").length} erro(s) para criar</span>
              ) : (
                <span>
                  {frontRows.length} certificado(s) {verso.headers.length ? "com frente e verso" : "só com a frente"} serão liberados
                </span>
              )}
              <Botao tipo="fantasma" onClick={aoSair}>
                Cancelar
              </Botao>
              <Botao tipo="primario" icone="certificados" ocupado={enviando || conferindo} disabled={!frontRows.length || travado} onClick={generateCertificates}>
                {enviando ? "Processando…" : `Criar ${frontRows.length} certificados`}
              </Botao>
            </div>
          </div>
          <div className="pilha fixo-topo">
            <Cartao titulo="Conferência">
              {frontRows.length ? <ListaConferencia problemas={problemas} /> : <p className="pequeno fraco">Envie a planilha da frente para conferir.</p>}
            </Cartao>
            <EmailAuto extra="Os certificados de frente e verso saem liberados." />
          </div>
        </div>
      ) : null}

      <Dialogo
        aberto={concluido !== null}
        aoFechar={() => setConcluido(null)}
        icone="sucesso"
        titulo={`Lote processado com sucesso: ${concluido ?? 0} certificados criados`}
        texto={`Liberados na ${evento.eventName}.`}
        rodape={
          <>
            <Botao onClick={() => setConcluido(null)}>Fechar</Botao>
            <a className="botao botao--primario" href={`/todosCertificados/${eventoId}`}>
              Ver certificados do evento
            </a>
          </>
        }
      >
        <EmailAuto />
      </Dialogo>
    </>
  );
}
