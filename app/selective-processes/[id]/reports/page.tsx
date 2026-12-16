"use client";
// CLAM: relatórios e correção do processo. Mesmas rotas do v1 em .../selection-processes/[id]/reports/
// (summary, export, template, settings, preview, confirm); o v2 só reorganiza: conferência em números,
// planilhas para baixar, importação em passos e a tabela de dias, vagas e questões.

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Aviso, Botao, BotaoLink, Campo, Cartao, Entrada, Icone, Numeros, Segmentado, Selecao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { erroDe } from "@/lib/v2/api";
import type { ImportKind, ImportPreview, ReportExam, ReportSnapshot } from "@/lib/selective-processes/reports/types";
import { AbasClam, CodCampo, ErroFaixa, EtiquetaSituacao, clamApi, erroCru, tituloProcesso, type Processo } from "../../clam-comum";
import "../../clam.css";

type Summary = {
  total: number;
  pendingChoices: number;
  revision: number;
  config: ReportSnapshot["config"];
  exams: ReportExam[];
  missingProfiles: Array<{ applicationId: string; name: string; missingFields: string[] }>;
  duplicateRegistrations: string[];
  counts: Array<{ examId: string; count: number }>;
};
const fields: Record<string, string> = {
  name: "nome",
  cpf: "CPF",
  period: "período",
  registrationNumber: "matrícula",
  birthDate: "nascimento",
  phone: "telefone",
  contactEmail: "e-mail",
};
const PLANILHAS = [
  ["all", "Todas as inscrições", "inclui CPF e contato"],
  ["day1", "Provas do 1º dia", "uma lista por prova do 1º dia"],
  ["day2", "Provas do 2º dia", "uma lista por prova do 2º dia"],
  ["counts", "Inscritos por liga", "quantos escolheram cada liga"],
  ["registrations", "Matrículas por prova", "matrículas de quem faz cada prova"],
  ["scores", "Correção de todas as ligas", "uma aba por liga, coluna Nota"],
] as const;
const TIPOS: Record<ImportKind, [string, string]> = { scores: ["Notas de correção", "Notas importadas"], days: ["Dias das provas", "Dias importados"], seats: ["Vagas por liga", "Vagas importadas"] };
const dataBr = (iso: string) => (iso ? iso.split("-").reverse().slice(0, 2).join("/") : "");

export default function ReportsPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const base = `/api/admin/selective-processes/selection-processes/${id}/reports`;
  const [processo, setProcesso] = useState<Processo | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [erroCarregar, setErroCarregar] = useState<{ msg: string; codigo: string | null; naoConfigurado: boolean } | null>(null);
  const [config, setConfig] = useState<ReportSnapshot["config"]>({ mode: "dates", day1: "", day2: "" });
  const [exams, setExams] = useState<ReportExam[]>([]);
  const [kind, setKind] = useState<ImportKind>("scores");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [operationId, setOperationId] = useState("");
  const [busy, setBusy] = useState<"" | "carregar" | "baixar" | "conferir" | "confirmar" | "salvar">("");
  const [erroImportar, setErroImportar] = useState<{ msg: string; codigo: string | null } | null>(null);
  const [erroConfig, setErroConfig] = useState<{ msg: string; codigo: string | null } | null>(null);
  const [correcao, setCorrecao] = useState("");

  const load = useCallback(async () => {
    const data = await clamApi<Summary>(`${base}/summary`, {}, ["Falha na operação.", "DADG-CLM-113"]);
    setSummary(data);
    setConfig(data.config);
    setExams(data.exams);
  }, [base]);

  const primeiraCarga = useCallback(async () => {
    setErroCarregar(null);
    clamApi<{ data?: Processo }>(`/api/admin/selective-processes/selection-processes/${id}`, {}, ["Falha ao carregar processo.", "DADG-CLM-103"])
      .then((d) => setProcesso(d.data || null))
      .catch(() => undefined);
    try {
      await load();
    } catch (e) {
      const ea = erroDe(e);
      setErroCarregar({ msg: ea.mensagem, codigo: ea.codigo, naoConfigurado: erroCru(e) === "REPORT_STORAGE_SETUP_REQUIRED" });
    }
  }, [id, load]);
  useEffect(() => {
    void primeiraCarga();
  }, [primeiraCarga]);

  const atualizar = async () => {
    if (busy) return;
    setBusy("carregar");
    try {
      await load();
      toast.ok("Conferência atualizada");
    } catch (e) {
      toast.falhou("Não foi possível atualizar a conferência", e);
    } finally {
      setBusy("");
    }
  };

  const download = async (query: string, template = false) => {
    if (busy) return;
    setBusy("baixar");
    try {
      const response = await fetch(`${base}/${template ? "template" : "export"}?${query}`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw Object.assign(new Error(), { data, status: response.status });
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `clam-${id}-${new URLSearchParams(query).get("kind")}.xlsx`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      // sem resposta do servidor: e.data fica vazio e cai na mensagem padrão
      const d = (e as { data?: { error?: string } }).data;
      const msg = d?.error === "REPORT_STORAGE_SETUP_REQUIRED" ? "A preparação da área de relatórios ainda precisa ser aplicada pelo responsável pelo sistema." : d?.error || "Falha na operação.";
      toast.erro("Não foi possível baixar a planilha", { texto: msg, codigo: d?.error === "REPORT_STORAGE_SETUP_REQUIRED" ? "DADG-CLM-112" : "DADG-CLM-113", acao: { rotulo: "Tentar de novo", aoClicar: () => void download(query, template) } });
    } finally {
      setBusy("");
    }
  };

  const upload = async (confirm: boolean) => {
    if (busy) return;
    setErroImportar(null);
    if (!file) {
      setErroImportar({ msg: "Selecione o arquivo .xlsx.", codigo: "DADG-CLM-025" });
      return;
    }
    if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 10 * 1024 * 1024) {
      setErroImportar({ msg: "Envie um arquivo .xlsx de até 10 MB.", codigo: file.size > 10 * 1024 * 1024 ? "DADG-CLM-026" : "DADG-CLM-025" });
      return;
    }
    setBusy(confirm ? "confirmar" : "conferir");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("kind", kind);
      if (confirm && preview) form.set("previewHash", preview.hash);
      const data = await clamApi<ImportPreview & { applied: number; ignored: number }>(
        `${base}/${confirm ? "confirm" : "preview"}`,
        { method: "POST", body: form, headers: confirm ? { "Idempotency-Key": operationId } : {} },
        ["Falha na operação.", "DADG-CLM-116"],
      );
      if (confirm) {
        toast.ok(TIPOS[kind][1], `${data.applied} alterações salvas. ${data.ignored} linhas sem alteração.`);
        setPreview(null);
        setFile(null);
        setFileKey((k) => k + 1);
        await load().catch(() => undefined);
      } else {
        setPreview(data);
        setOperationId(crypto.randomUUID());
      }
    } catch (e) {
      const ea = erroDe(e);
      setErroImportar({ msg: ea.mensagem, codigo: ea.codigo });
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    if (busy) return;
    setErroConfig(null);
    setBusy("salvar");
    try {
      await clamApi(
        `${base}/settings`,
        {
          method: "POST",
          json: {
            revision: summary?.revision,
            config,
            exams: exams.map(({ id: examId, acronym, seats, questionCount }) => ({ id: examId, acronym, seats, questionCount })),
          },
        },
        ["Falha na operação.", "DADG-CLM-114"],
      );
      await load();
      setPreview(null);
      toast.ok("Dias, vagas e questões salvos", "As planilhas de provas por dia e de correção já usam os números novos.");
    } catch (e) {
      const ea = erroDe(e);
      if (ea.status >= 400 && ea.status < 500 && ea.codigo !== "DADG-AUT-001" && ea.codigo !== "DADG-AUT-002") setErroConfig({ msg: ea.mensagem, codigo: ea.codigo });
      else toast.falhou("Não foi possível salvar dias, vagas e questões", e);
    } finally {
      setBusy("");
    }
  };

  const unassigned = exams.filter((e) => (config.mode === "file" ? !e.reportDay : ![config.day1, config.day2].includes(e.date)));
  const diaDa = (e: ReportExam) => {
    if (config.mode === "file") return e.reportDay ? `${e.reportDay}º dia` : null;
    if (e.date && e.date === config.day1) return `1º dia · ${dataBr(e.date)}`;
    if (e.date && e.date === config.day2) return `2º dia · ${dataBr(e.date)}`;
    return null;
  };
  const muda = (i: number, patch: Partial<ReportExam>) => setExams((all) => all.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const titulo = processo ? tituloProcesso(processo) : "Processo seletivo";
  const trilha: [string, string?][] = [["Painel", "/"], ["CLAM", "/selective-processes"], [titulo, `/selective-processes/${id}`], ["Relatórios"]];
  const etapa = preview ? 3 : file ? 2 : 1;

  return (
    <div className="pagina">
      <TopoPagina
        titulo={titulo}
        aoLado={processo ? <EtiquetaSituacao p={processo} /> : undefined}
        trilha={trilha}
        semLinha
        desc="Listas de candidatos com pagamento aprovado e direito ativo nas provas."
        acoes={
          <>
            <BotaoLink href={`/selective-processes/${id}`} icone="voltar">
              Voltar ao processo
            </BotaoLink>
            <Botao icone="atualizar" ocupado={busy === "carregar"} disabled={!summary || (!!busy && busy !== "carregar")} onClick={() => void atualizar()}>
              Atualizar conferência
            </Botao>
          </>
        }
      />
      <AbasClam id={id} ativa="Relatórios e correção" />

      {erroCarregar ? (
        erroCarregar.naoConfigurado ? (
          <Vazio
            icone="alerta"
            titulo="Área de relatórios ainda não preparada"
            texto={
              <>
                A preparação da área de relatórios ainda precisa ser aplicada pelo responsável pelo sistema. Os downloads e a importação voltam assim que ele terminar.
                <br />
                <CodigoErro codigo="DADG-CLM-112" />
              </>
            }
            acoes={<BotaoLink href={`/selective-processes/${id}`}>Voltar ao processo</BotaoLink>}
          />
        ) : (
          <ErroCarregar titulo="Não foi possível carregar os relatórios" texto={`${erroCarregar.msg} Nada foi perdido.`} codigo={erroCarregar.codigo || "DADG-CLM-113"} aoTentar={() => void primeiraCarga()} />
        )
      ) : !summary ? (
        <Esqueleto texto="Carregando relatórios…" numeros={3} />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={[
              { rotulo: "Inscrições válidas", valor: numBR(summary.total) },
              { rotulo: "Sem prova escolhida", valor: numBR(summary.pendingChoices), icone: summary.pendingChoices ? "alerta" : undefined, nota: "ainda sem provas escolhidas" },
              { rotulo: "Cadastro incompleto", valor: numBR(summary.missingProfiles.length), icone: summary.missingProfiles.length ? "alerta" : undefined, nota: summary.missingProfiles.length ? <a href="#pendencias">ver quem</a> : "nenhum" },
            ]}
          />
          {summary.missingProfiles.length ? (
            <details className="clam-pendencias" id="pendencias">
              <summary>Ver pendências cadastrais ({numBR(summary.missingProfiles.length)})</summary>
              <ul>
                {summary.missingProfiles.map((c) => (
                  <li key={c.applicationId}>
                    <strong className="medio">{c.name}</strong>: {c.missingFields.map((f) => fields[f] || f).join(", ")}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {summary.duplicateRegistrations.length ? (
            <Aviso tipo="atencao" icone="alerta">
              <strong>
                {summary.duplicateRegistrations.length === 1 ? "1 matrícula aparece duas vezes" : `${summary.duplicateRegistrations.length} matrículas aparecem duas vezes`}
              </strong>{" "}
              ({summary.duplicateRegistrations.join(", ")}). A importação das notas dessa matrícula fica bloqueada até corrigir o cadastro. <CodCampo c="DADG-CLM-018" />
            </Aviso>
          ) : null}

          <div className="colunas colunas--meio">
            <Cartao titulo="Baixar planilhas">
              <div className="pilha">
                <p className="pequeno apoio">Os downloads usam a configuração salva. A relação geral inclui CPF e contato; as listas por dia e por liga levam somente os campos necessários.</p>
                <ul className="lista lista--sem-borda">
                  {PLANILHAS.map(([k, rotulo, meta]) => (
                    <li className="lista__item" key={k}>
                      <span className="lista__icone">
                        <Icone nome="planilha" tam={16} />
                      </span>
                      <div className="cresce">
                        <div className="lista__titulo">{rotulo}</div>
                        <div className="lista__meta">{k === "all" ? `${numBR(summary.total)} linhas · ${meta}` : meta}</div>
                      </div>
                      <Botao so pequeno icone="baixar" disabled={!!busy} onClick={() => void download(`kind=${k}`)}>
                        {`Baixar ${rotulo}`}
                      </Botao>
                    </li>
                  ))}
                  {exams.length ? (
                    <li className="lista__item" style={{ flexWrap: "wrap" }}>
                      <span className="lista__icone">
                        <Icone nome="planilha" tam={16} />
                      </span>
                      <div className="cresce">
                        <div className="lista__titulo">Correção de uma liga só</div>
                        <div className="lista__meta">uma planilha com a liga escolhida</div>
                      </div>
                      <div className="clam-correcao">
                        <Selecao aria-label="Liga da correção" value={correcao || exams[0].id} onChange={(e) => setCorrecao(e.target.value)}>
                          {exams.map((e) => (
                            <option key={e.id} value={e.id}>
                              Correção: {e.acronym || e.name}
                            </option>
                          ))}
                        </Selecao>
                        <Botao so pequeno icone="baixar" disabled={!!busy} onClick={() => void download(`kind=scores&examId=${correcao || exams[0].id}`)}>
                          Baixar a correção escolhida
                        </Botao>
                      </div>
                    </li>
                  ) : null}
                </ul>
              </div>
            </Cartao>

            <Cartao titulo="Importar arquivo">
              <div className="pilha">
                <div className="passos" style={{ margin: 0 }}>
                  {["Escolher", "Conferir", "Salvar"].map((t, k) => (
                    <span key={t} style={{ display: "contents" }}>
                      {k ? <span className="passos__linha" /> : null}
                      <span className={`passo${k + 1 < etapa ? " passo--feito" : k + 1 === etapa ? " passo--atual" : ""}`}>
                        <b>{k + 1 < etapa ? <Icone nome="visto" tam={16} /> : k + 1}</b>
                        {t}
                      </span>
                    </span>
                  ))}
                </div>
                <p className="pequeno apoio">Use os modelos. Na correção, preencha só a coluna Nota com acertos inteiros. Célula vazia não muda a nota; zero quer dizer zero acertos.</p>
                <div className="grade-campos">
                  <Campo rotulo="Tipo">
                    <Selecao
                      value={kind}
                      disabled={!!busy}
                      onChange={(e) => {
                        setKind(e.target.value as ImportKind);
                        setPreview(null);
                        setErroImportar(null);
                      }}
                    >
                      {(Object.keys(TIPOS) as ImportKind[]).map((k) => (
                        <option key={k} value={k}>
                          {TIPOS[k][0]}
                        </option>
                      ))}
                    </Selecao>
                  </Campo>
                  <Campo rotulo="Arquivo" ajuda="Excel .xlsx, até 10 MB e 50 mil linhas.">
                    <Entrada
                      key={fileKey}
                      type="file"
                      accept=".xlsx"
                      disabled={!!busy}
                      onChange={(e) => {
                        setFile(e.target.files?.[0] || null);
                        setPreview(null);
                        setErroImportar(null);
                      }}
                    />
                  </Campo>
                </div>
                <div className="linha linha--entre quebra" style={{ gap: 8 }}>
                  {kind !== "scores" ? (
                    <Botao pequeno tipo="fantasma" icone="baixar" disabled={!!busy} onClick={() => void download(`kind=${kind}`, true)}>
                      Baixar modelo
                    </Botao>
                  ) : (
                    <span className="pequeno fraco">O modelo de notas é a planilha de correção, em Baixar planilhas.</span>
                  )}
                  <Botao tipo={preview ? "" : "primario"} icone="conferir" ocupado={busy === "conferir"} disabled={!file || (!!busy && busy !== "conferir")} onClick={() => void upload(false)}>
                    {busy === "conferir" ? "Processando…" : "Conferir arquivo"}
                  </Botao>
                </div>
                {erroImportar ? <ErroFaixa titulo="Arquivo recusado." texto={erroImportar.msg} codigo={erroImportar.codigo} /> : null}
                {preview ? (
                  <div className="pilha">
                    <span className="pequeno fraco">
                      Prévia: {numBR(preview.changes.length)} alterações · {numBR(preview.ignored)} sem alteração · {numBR(preview.errors.length)} erros
                    </span>
                    {preview.errors.length ? (
                      <ErroFaixa titulo={`${numBR(preview.errors.length)} ${preview.errors.length === 1 ? "linha com erro." : "linhas com erro."}`} texto="Corrija na planilha e envie de novo. Nada foi salvo." codigo="DADG-CLM-027">
                        <ul className="clam-erros" role="alert">
                          {preview.errors.map((e, i) => (
                            <li key={i}>
                              {e.sheet}, linha {e.row}: {e.message}
                            </li>
                          ))}
                        </ul>
                      </ErroFaixa>
                    ) : null}
                    {preview.changes.length ? (
                      <div className="clam-rolagem">
                        <Tabela<ImportPreview["changes"][number] & { k: number }>
                          colunas={[
                            { titulo: "Aba / linha", rotulo: "Aba / linha", celula: (c) => <span className="num fraco">{c.sheet} / {c.row}</span> },
                            {
                              titulo: "Candidato / prova",
                              celCls: "cel-titulo",
                              celula: (c) => (
                                <>
                                  {c.candidateName ? <span className="principal">{c.candidateName}</span> : null}
                                  <span className="sub">{c.examName}</span>
                                </>
                              ),
                            },
                            { titulo: "Anterior", cls: "direita", celCls: "direita num fraco", rotulo: "Anterior", celula: (c) => c.before ?? "Não informado" },
                            { titulo: "Novo", cls: "direita", celCls: "direita", rotulo: "Novo", celula: (c) => <span className="num medio" style={{ color: "var(--ok)" }}>{c.after}</span> },
                          ]}
                          linhas={preview.changes.map((c, k) => ({ ...c, k }))}
                          chave={(c) => String(c.k)}
                        />
                      </div>
                    ) : null}
                    <div className="pilha pilha--2" style={{ alignItems: "flex-end" }}>
                      <Botao tipo="primario" icone="salvar" ocupado={busy === "confirmar"} disabled={!!preview.errors.length || !preview.changes.length || (!!busy && busy !== "confirmar")} onClick={() => void upload(true)}>
                        {`Confirmar e salvar ${preview.changes.length} alterações`}
                      </Botao>
                      {preview.errors.length || !preview.changes.length ? (
                        <span className="motivo-botao">
                          <Icone nome="info" tam={16} />
                          {preview.errors.length ? "Corrija os erros indicados antes de confirmar." : "Nada para salvar: o arquivo não muda nenhum valor."}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </Cartao>
          </div>

          <Cartao
            titulo="Dias, vagas e questões"
            rodape={
              <Botao tipo="primario" icone="salvar" ocupado={busy === "salvar"} disabled={!!busy && busy !== "salvar"} onClick={() => void save()}>
                Salvar dias, vagas e questões
              </Botao>
            }
          >
            <div className="pilha">
              <div className="linha linha--entre quebra" style={{ gap: 12 }}>
                <p className="apoio" style={{ maxWidth: "62ch" }}>
                  Em que dia cada liga faz prova, quantas vagas abre e quantas questões tem. Entra nas planilhas de provas por dia e de correção.
                </p>
                <Segmentado
                  itens={[
                    { valor: "dates", rotulo: "Pelas datas das provas" },
                    { valor: "file", rotulo: "Pelo arquivo importado" },
                  ]}
                  valor={config.mode}
                  aoMudar={(v) => setConfig({ ...config, mode: v })}
                />
              </div>
              {config.mode === "dates" ? (
                <div className="grade-campos">
                  {(["day1", "day2"] as const).map((field, i) => (
                    <Campo key={field} rotulo={`Data do ${i + 1}º dia`} ajuda="Pelas datas cadastradas (horário de Brasília).">
                      <Entrada type="date" className="num" value={config[field]} onChange={(e) => setConfig({ ...config, [field]: e.target.value })} />
                    </Campo>
                  ))}
                </div>
              ) : null}
              {erroConfig ? <ErroFaixa titulo="Não deu para salvar." texto={erroConfig.msg} codigo={erroConfig.codigo} /> : null}
              {unassigned.length ? (
                <Aviso tipo="atencao" icone="agendar">
                  <strong>Sem dia definido: {unassigned.map((e) => e.acronym || e.name).join(", ")}.</strong> {unassigned.length === 1 ? "Essa prova não aparece" : "Essas provas não aparecem"} nas listas do 1º e do 2º dia.
                </Aviso>
              ) : null}
              {exams.length ? (
                <Tabela<ReportExam & { i: number }>
                  colunas={[
                    {
                      titulo: "Sigla",
                      rotulo: "Sigla",
                      celula: (e) => <Entrada aria-label={`Sigla da prova de ${e.name}`} className="mono clam-sigla" maxLength={30} value={e.acronym} onChange={(ev) => muda(e.i, { acronym: ev.target.value })} />,
                    },
                    {
                      titulo: "Liga",
                      celCls: "cel-titulo",
                      celula: (e) => (
                        <>
                          <span className="principal">{e.name}</span>
                          <span className="sub">{dataBr(e.date) ? `Prova em ${e.date.split("-").reverse().join("/")}` : "Sem data de prova"}</span>
                        </>
                      ),
                    },
                    { titulo: "Inscritos", cls: "direita", celCls: "direita num", rotulo: "Inscritos", celula: (e) => numBR(summary.counts.find((c) => c.examId === e.id)?.count || 0) },
                    {
                      titulo: "Dia da prova",
                      rotulo: "Dia da prova",
                      celula: (e) => {
                        const d = diaDa(e);
                        return (
                          <>
                            {d || <span className="etiqueta etiqueta--atencao">Sem dia definido</span>}
                            {config.mode === "dates" && e.reportDay ? <span className="sub fraco"> · importado: {e.reportDay}º dia</span> : null}
                          </>
                        );
                      },
                    },
                    {
                      titulo: "Vagas",
                      cls: "direita",
                      celCls: "direita",
                      rotulo: "Vagas",
                      celula: (e) => (
                        <Entrada
                          aria-label={`Vagas ${e.name}`}
                          type="number"
                          min={0}
                          step={1}
                          className="num clam-mini"
                          value={e.seats ?? ""}
                          placeholder="—"
                          title="Não informado"
                          onChange={(ev) => muda(e.i, { seats: ev.target.value === "" ? null : Number(ev.target.value) })}
                        />
                      ),
                    },
                    {
                      titulo: "Questões",
                      cls: "direita",
                      celCls: "direita",
                      rotulo: "Questões",
                      celula: (e) => <Entrada aria-label={`Questões ${e.name}`} type="number" min={1} max={1000} step={1} className="num clam-mini" value={e.questionCount} onChange={(ev) => muda(e.i, { questionCount: Number(ev.target.value) })} />,
                    },
                  ]}
                  linhas={exams.map((e, i) => ({ ...e, i }))}
                  chave={(e) => e.id}
                  rodape={<span>{numBR(exams.length)} {exams.length === 1 ? "liga" : "ligas"}</span>}
                />
              ) : (
                <p className="pequeno fraco">Nenhuma liga neste processo.</p>
              )}
              <p className="pequeno fraco">
                <Icone nome="info" tam={12} /> Vagas por liga são vagas de aprovação. Elas não mudam a capacidade de inscrições do processo.
              </p>
            </div>
          </Cartao>
        </div>
      )}
    </div>
  );
}
