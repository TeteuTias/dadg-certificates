"use client";
// Emitir por planilha: 1 enviar, 2 conferir linhas (editar células, linhas e colunas), 3 textos e publicação.
// Rascunho automático e conferência antes de criar (o botão fica travado com erro).

import { useMemo, useRef, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { readCertificateSheet } from "@/lib/certificates/read-spreadsheet";
import { buildBulkRows, detectSheetColumns, isTemplateId, SHEET_FIELD_LABELS, type SheetField } from "@/lib/certificates/sheet-columns";
import { AreaTexto, Aviso, Botao, Campo, Cartao, Confirmar, Dialogo, Entrada, Icone, Opcao, Secao } from "@/components/v2/ui";
import { CodigoErro, RascunhoRecuperado, SalvoAuto } from "@/components/v2/estados";
import { EmailAuto, ListaConferencia } from "@/components/v2/Liberar";
import { useRascunho } from "@/components/v2/useRascunho";
import { useToast } from "@/components/v2/toasts";
import { temErro, type Problema } from "@/lib/v2/conferencia";
import { baixarModeloPlanilha, conferirLocal, conferirNoServidor, entradaDoEvento, juntar, limparPlanilha } from "./conferencia-emissao";

type Estado = {
  data: string[][];
  fileName: string;
  passo: 1 | 2 | 3;
  topo: string;
  base: string;
  horas: string;
  arquivo: string;
  isReady: boolean;
};

const quando = (d: Date) => `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

export function Passos({ n, nomes }: { n: number; nomes: string[] }) {
  return (
    <div className="passos">
      {nomes.map((t, k) => (
        <span key={t} style={{ display: "contents" }}>
          {k > 0 ? <span className="passos__linha" /> : null}
          <span className={`passo${k + 1 < n ? " passo--feito" : k + 1 === n ? " passo--atual" : ""}`}>
            <b>{k + 1 < n ? <Icone nome="visto" tam={16} /> : k + 1}</b>
            {t}
          </span>
        </span>
      ))}
    </div>
  );
}

export default function Planilha({ evento, fundoProblemas, aoSair }: { evento: IEventCertificate; fundoProblemas: Problema[]; aoSair: () => void }) {
  const eventoId = String(evento._id);
  const toast = useToast();
  const inicial: Estado = { data: [], fileName: "", passo: 1, topo: "", base: "", horas: evento.certificateHours || "", arquivo: "", isReady: false };
  const rascunho = useRascunho<Estado>(`emitir-planilha:${eventoId}`, { vazio: (d) => !d.data?.length });
  const [st, setSt] = useState<Estado>(inicial);
  const [invalida, setInvalida] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [doServidor, setDoServidor] = useState<Problema[]>([]);
  const [falha, setFalha] = useState<{ mensagem: string; codigo: string } | null>(null);
  const [criados, setCriados] = useState<string | null>(null);
  const [sair, setSair] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const mudar = (p: Partial<Estado>) => {
    const n = { ...st, ...p };
    setSt(n);
    rascunho.salvar(n);
    setDoServidor([]);
  };

  const { data } = st;
  const sheetColumns = useMemo(() => detectSheetColumns(data[0] ?? []), [data]);
  const columnLabels = useMemo(() => {
    const labels: Record<number, string> = {};
    (Object.entries(sheetColumns.columns) as [SheetField, number][]).forEach(([field, index]) => (labels[index] = SHEET_FIELD_LABELS[field]));
    return labels;
  }, [sheetColumns]);
  const hasRowTopText = sheetColumns.columns.frontTopperText !== undefined;
  const hasRowBottomText = sheetColumns.columns.frontBottomText !== undefined;
  const hasRowHours = sheetColumns.columns.certificateHours !== undefined;
  const fieldsFromSheet = (["frontTopperText", "frontBottomText", "certificateHours"] as const).filter((f) => sheetColumns.columns[f] !== undefined).map((f) => SHEET_FIELD_LABELS[f]);
  const bulkPreview = useMemo(() => buildBulkRows(data.slice(1), sheetColumns.columns, { frontTopperText: st.topo, frontBottomText: st.base, certificateHours: st.horas }), [data, sheetColumns, st.topo, st.base, st.horas]);
  const rowsWithoutText = bulkPreview.rows.filter((r) => !r.frontTopperText && !r.frontBottomText).length;
  const pathError = st.arquivo.trim() && !isTemplateId(st.arquivo.trim()) ? "Arquivo do certificado aceita só o ID gerado pelo envio. Para usar o modelo do evento com os textos, deixe em branco." : "";
  const blockingErrors = [...bulkPreview.errors, ...(pathError ? [pathError] : [])];

  const arquivoProprio = !!st.arquivo.trim();
  const entrada = () =>
    entradaDoEvento(
      evento,
      bulkPreview.rows.map((r) => ({ nome: r.ownerName, cpf: r.ownerCpf.trim(), email: r.ownerEmail.trim(), topo: r.frontTopperText, base: r.frontBottomText })),
      { arquivoProprio },
    );
  const problemas = useMemo(() => {
    const doV1: Problema[] = blockingErrors.map((m) => ({ nivel: "erro", campo: "planilha", mensagem: m, codigo: "DADG-EMI-005" }));
    const avisoTexto: Problema[] = rowsWithoutText ? [{ nivel: "aviso", campo: "texto", mensagem: `${rowsWithoutText} certificado(s) vão sair sem texto de cima e de baixo, só com o nome.`, codigo: "DADG-EMI-005" }] : [];
    return juntar(doV1, arquivoProprio ? [] : fundoProblemas, conferirLocal(entrada()), avisoTexto, doServidor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkPreview, blockingErrors.join("|"), rowsWithoutText, arquivoProprio, fundoProblemas, doServidor]);
  const travado = temErro(problemas);

  const processFile = (file: File) => {
    setInvalida(null);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const buf = event.target?.result;
      if (!buf || typeof buf === "string") return;
      let raw: unknown[][] = [];
      try {
        raw = await readCertificateSheet(buf as ArrayBuffer);
      } catch (error) {
        setInvalida(error instanceof Error ? error.message : "Planilha inválida.");
        return;
      }
      const limpa = limparPlanilha(raw);
      if (!limpa.length) {
        setInvalida(`O arquivo ${file.name} está vazio ou sem a linha de cabeçalhos.`);
        return;
      }
      mudar({ data: limpa, fileName: file.name, passo: 2 });
    };
    reader.readAsArrayBuffer(file);
  };

  const setCell = (r: number, c: number, v: string) => mudar({ data: data.map((row, i) => (i !== r ? row : row.map((cell, j) => (j === c ? v : cell)))) });
  const addRow = () => mudar({ data: [...data, new Array(data[0]?.length || 1).fill("")] });
  const removeRow = (r: number) => mudar({ data: data.filter((_, i) => i !== r) });
  const addColumn = () => mudar({ data: data.map((row) => [...row, ""]) });
  const removeColumn = (c: number) => mudar({ data: data.map((row) => row.filter((_, i) => i !== c)) });
  const reset = () => {
    setSt(inicial);
    rascunho.concluir();
    setFalha(null);
  };

  const criar = async () => {
    if (blockingErrors.length || travado) return;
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
      const response = await fetch("/api/put/createManyCertificates", {
        method: "POST",
        body: JSON.stringify({
          // Planilha inteira com o cabeçalho: o servidor reconhece as colunas pelo nome.
          table: data.filter((row) => row.length !== 0),
          frontText: st.topo,
          bottomText: st.base,
          eventName: evento.eventName,
          eventId: eventoId,
          hours: st.horas,
          isReady: String(st.isReady),
          path: st.arquivo.trim(),
          useClamFormat: false,
        }),
      });
      const json: { message?: string; codigo?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFalha({ mensagem: json.message || "Não foi possível criar os certificados.", codigo: json.codigo || "DADG-EMI-102" });
        return;
      }
      setCriados(json.message || "Certificados criados com sucesso.");
      reset();
    } catch (error) {
      setFalha({ mensagem: error instanceof Error ? error.message : "Erro inesperado ao criar os certificados.", codigo: "DADG-EMI-102" });
    } finally {
      setEnviando(false);
    }
  };

  const nomesPassos = ["Enviar planilha", "Conferir linhas", "Textos e publicação"];
  return (
    <>
      <div className="auto-topo">
        <SalvoAuto estado={rascunho.estado} hora={rascunho.salvoEm?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
        {rascunho.recuperado ? (
          <RascunhoRecuperado
            quando={quando(rascunho.recuperado.em)}
            sobre={`Planilha ${rascunho.recuperado.dados.fileName || ""} · passo ${rascunho.recuperado.dados.passo} de 3`}
            aoContinuar={() => {
              const d = rascunho.continuar();
              if (d) setSt({ ...inicial, ...d });
            }}
            aoDescartar={rascunho.descartar}
          />
        ) : null}
      </div>
      <Passos n={st.passo} nomes={nomesPassos} />

      {falha ? (
        <div className="aviso aviso--perigo faixa-erro" role="alert" style={{ marginBottom: 16 }}>
          <Icone nome="alerta" />
          <div className="cresce">
            <strong>Não foi possível criar os certificados</strong>
            <div>{falha.mensagem} A planilha e os textos continuam na tela.</div>
            <CodigoErro codigo={falha.codigo} />
          </div>
        </div>
      ) : null}

      {st.passo === 1 ? (
        <>
          <div className="colunas" style={{ ["--lado" as string]: "340px" }}>
            <div className="pilha">
              {invalida ? (
                <div className="aviso aviso--perigo faixa-erro" role="alert">
                  <Icone nome="alerta" />
                  <div className="cresce">
                    <strong>Planilha inválida.</strong> {invalida}
                    <div>
                      <CodigoErro codigo="DADG-EMI-002" />
                    </div>
                  </div>
                </div>
              ) : null}
              <label
                className={`soltar${invalida ? " soltar--erro" : ""}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) processFile(f);
                }}
              >
                <span className="soltar__icone">
                  <Icone nome="planilha" tam={24} />
                </span>
                <strong>Selecione ou arraste sua planilha</strong>
                <span className="pequeno fraco">.xlsx ou .csv · até 5 MB · uma linha por pessoa</span>
                <span className="botao botao--primario">
                  <Icone nome="enviar" />
                  Escolher planilha
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  hidden
                  accept=".xlsx,.csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) processFile(f);
                  }}
                />
              </label>
              <div className="linha quebra" style={{ gap: 8 }}>
                <Botao pequeno tipo="fantasma" icone="baixar" onClick={() => baixarModeloPlanilha()}>
                  Baixar modelo
                </Botao>
                <span className="pequeno fraco">A planilha modelo já vem com os cabeçalhos certos.</span>
              </div>
            </div>
            <Cartao titulo="Confira o arquivo">
              <p className="pequeno apoio" style={{ margin: "0 0 10px" }}>
                A primeira linha precisa ter estes cabeçalhos:
              </p>
              <ul className="cabecalhos">
                {[
                  ["Nome completo", "obrigatório"],
                  ["CPF", "obrigatório"],
                  ["E-mail", "obrigatório"],
                  ["Primeiro texto", "vem antes do nome"],
                  ["Segundo texto", "vem depois do nome"],
                  ["Carga horária", "em horas, só o número"],
                ].map(([c, d]) => (
                  <li key={c}>
                    <span className="mono">{c}</span>
                    <small>{d}</small>
                  </li>
                ))}
              </ul>
              <p className="pequeno fraco" style={{ margin: "10px 0 0" }}>
                Se cada certificado tem um texto diferente (trabalhos, pôsteres), use as colunas Primeiro texto e Segundo texto. Depois da importação dá para revisar e editar cada célula.
              </p>
            </Cartao>
          </div>
          <div className="barra-salvar">
            <span>Envie a planilha para conferir as linhas</span>
            <Botao tipo="fantasma" icone="fechar" onClick={aoSair}>
              Sair sem criar
            </Botao>
            <Botao tipo="primario" depois="seta-direita" disabled>
              Continuar
            </Botao>
          </div>
        </>
      ) : null}

      {st.passo === 2 ? (
        <>
          <div className="linha linha--entre quebra" style={{ marginBottom: 12, gap: 12 }}>
            <div className="linha">
              <Icone nome="planilha" className="fraco" />
              <span className="medio">{st.fileName || "Planilha"}</span>
              <span className="pequeno fraco">{Math.max(0, data.length - 1)} linhas</span>
            </div>
            <div className="linha">
              <Botao pequeno tipo="fantasma" icone="baixar" onClick={() => baixarModeloPlanilha()}>
                Baixar modelo
              </Botao>
              <Botao pequeno icone="enviar" onClick={reset}>
                Trocar planilha
              </Botao>
            </div>
          </div>
          {bulkPreview.errors.length ? (
            <Aviso tipo="atencao" icone="alerta">
              <strong>
                {bulkPreview.rows.length} linha(s) prontas e {bulkPreview.errors.length} com problema.
              </strong>{" "}
              Corrija aqui mesmo clicando na célula. Enquanto houver linha com problema, a criação fica travada.
            </Aviso>
          ) : null}
          <div className="tabela-caixa" style={{ marginTop: 16, overflowX: "auto" }}>
            <div className="tabela-topo">
              <span className="pequeno fraco cresce">Clique numa célula para corrigir. A primeira linha é o cabeçalho.</span>
              <Botao pequeno icone="adicionar" onClick={addRow}>
                Adicionar linha
              </Botao>
              <Botao pequeno icone="adicionar" onClick={addColumn}>
                Adicionar coluna
              </Botao>
            </div>
            <table className="tabela">
              <thead>
                <tr>
                  <th className="num">Linha</th>
                  {data[0]?.map((_, c) => (
                    <th key={c}>
                      <span className="linha" style={{ gap: 2 }}>
                        Coluna {c + 1}
                        {columnLabels[c] ? <b style={{ fontWeight: 500 }}> · {columnLabels[c]}</b> : null}
                        <Botao so pequeno tipo="fantasma" icone="fechar" onClick={() => removeColumn(c)}>
                          {`Remover coluna ${c + 1}`}
                        </Botao>
                      </span>
                    </th>
                  ))}
                  <th className="col-acoes" />
                </tr>
              </thead>
              <tbody>
                {data.map((row, r) => (
                  <tr key={r}>
                    <td className="fraco num">{r === 0 ? "Cabeçalho" : r + 1}</td>
                    {row.map((cell, c) => (
                      <td key={c}>
                        <input className="entrada entrada--celula" aria-label={`Linha ${r + 1}, coluna ${c + 1}`} value={cell} onChange={(e) => setCell(r, c, e.target.value)} style={r === 0 ? { fontWeight: 500 } : undefined} />
                      </td>
                    ))}
                    <td className="col-acoes">
                      <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => removeRow(r)}>
                        {`Remover linha ${r + 1}`}
                      </Botao>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bulkPreview.errors.length ? (
            <ul className="confere" style={{ marginTop: 12 }}>
              {bulkPreview.errors.slice(0, 8).map((e) => (
                <li key={e} className="confere--erro">
                  <Icone nome="alerta" tam={16} />
                  <div className="cresce">
                    <b>{e}</b>
                  </div>
                </li>
              ))}
              {bulkPreview.errors.length > 8 ? <li className="confere--info">E mais {bulkPreview.errors.length - 8} linha(s).</li> : null}
            </ul>
          ) : null}
          <div className="barra-salvar">
            <span>{bulkPreview.rows.length} certificado(s) serão criados</span>
            <Botao tipo="fantasma" icone="fechar" onClick={() => setSair(true)}>
              Sair sem criar
            </Botao>
            <Botao tipo="fantasma" onClick={reset}>
              Voltar
            </Botao>
            <Botao tipo="primario" depois="seta-direita" disabled={!bulkPreview.rows.length} onClick={() => mudar({ passo: 3 })}>
              Continuar
            </Botao>
          </div>
        </>
      ) : null}

      {st.passo === 3 ? (
        <div className="colunas" style={{ ["--lado" as string]: "380px" }}>
          <div>
            <Aviso tipo="info">
              <strong>{bulkPreview.rows.length} certificado(s) prontos para criar.</strong>{" "}
              {fieldsFromSheet.length
                ? `Vem da planilha, linha a linha: ${fieldsFromSheet.join(", ")}. Cada certificado usa o valor da própria linha; os campos abaixo só completam as células vazias.`
                : "A planilha não tem as colunas Primeiro texto / Segundo texto, então os textos abaixo valem para todos. Para textos diferentes por pessoa, adicione essas colunas na planilha."}
            </Aviso>
            <Secao titulo="Textos" texto="Use a coluna da planilha ou um texto só para todos.">
              <Campo rotulo={hasRowTopText ? "Texto de cima (opcional)" : "Texto de cima"} ajuda={hasRowTopText ? "Só para linhas com Primeiro texto vazio." : undefined}>
                <Entrada placeholder="Certificamos que" value={st.topo} onChange={(e) => mudar({ topo: e.target.value })} />
              </Campo>
              <Campo rotulo={hasRowBottomText ? "Texto de baixo (opcional)" : "Texto de baixo"} ajuda={hasRowBottomText ? "Só para linhas com Segundo texto vazio." : undefined}>
                <AreaTexto rows={3} placeholder="Mensagem aplicada em lote." value={st.base} onChange={(e) => mudar({ base: e.target.value })} />
              </Campo>
            </Secao>
            <Secao titulo="Horas e arquivo">
              <Campo rotulo="Carga horária (opcional)" ajuda={hasRowHours ? "Da planilha (coluna Horas). Este valor só completa linhas com a carga horária vazia." : "Deixe em branco se a carga horária já estiver no texto."}>
                <div className="entrada-prefixo">
                  <Entrada placeholder="8" value={st.horas} onChange={(e) => mudar({ horas: e.target.value })} />
                  <span>horas</span>
                </div>
              </Campo>
              <Campo
                rotulo="Arquivo do certificado (opcional)"
                ajuda="Em branco, usa o modelo do evento com os textos. Cole aqui só o ID de um certificado já pronto, enviado pelo envio de arquivo; nesse caso os textos não são impressos."
                erro={
                  pathError ? (
                    <>
                      {pathError} <CodigoErro codigo="DADG-EMI-003" />
                    </>
                  ) : undefined
                }
              >
                <Entrada className="mono" placeholder="Em branco: modelo do evento" erro={!!pathError} value={st.arquivo} onChange={(e) => mudar({ arquivo: e.target.value })} />
              </Campo>
            </Secao>
            <Secao titulo="Publicação" texto="Rascunho fica só aqui no painel.">
              <div className="opcoes" role="radiogroup">
                <Opcao titulo="Liberar agora" sub="Aparece no site e no perfil" marcada={st.isReady} aoEscolher={() => mudar({ isReady: true })} />
                <Opcao titulo="Salvar como rascunho" sub="Para conferir antes" marcada={!st.isReady} aoEscolher={() => mudar({ isReady: false })} />
              </div>
              <EmailAuto extra="Linhas sem e-mail recebem só no perfil." />
            </Secao>
            <div className="barra-salvar">
              {travado ? <span className="barra-erro">Corrija {problemas.filter((p) => p.nivel === "erro").length} erro(s) para criar</span> : <span>{bulkPreview.rows.length} certificado(s) serão criados</span>}
              <Botao tipo="fantasma" icone="fechar" onClick={() => setSair(true)}>
                Sair sem criar
              </Botao>
              <Botao tipo="fantasma" onClick={() => mudar({ passo: 2 })}>
                Voltar para a planilha
              </Botao>
              <Botao tipo="primario" ocupado={enviando || conferindo} disabled={travado || !bulkPreview.rows.length} onClick={criar}>
                {enviando ? `Criando ${bulkPreview.rows.length} certificados…` : `Criar ${bulkPreview.rows.length} certificados`}
              </Botao>
            </div>
          </div>
          <div className="pilha fixo-topo">
            <Cartao titulo={`Conferência das ${bulkPreview.rows.length} linhas`}>
              <ListaConferencia problemas={problemas} />
            </Cartao>
          </div>
        </div>
      ) : null}

      <Confirmar
        aberto={sair}
        aoFechar={() => setSair(false)}
        titulo="Sair sem criar os certificados?"
        texto="Nada é criado. O rascunho com a planilha e os textos fica guardado para continuar depois."
        botao="Sair sem criar"
        aoConfirmar={() => {
          setSair(false);
          aoSair();
        }}
      />
      <Dialogo
        aberto={!!criados}
        aoFechar={() => setCriados(null)}
        icone="sucesso"
        titulo="Certificados criados"
        texto={criados || ""}
        rodape={
          <>
            <Botao onClick={() => setCriados(null)}>Fechar</Botao>
            <a className="botao botao--primario" href={`/todosCertificados/${eventoId}`}>
              Ver certificados do evento
            </a>
          </>
        }
      />
    </>
  );
}
