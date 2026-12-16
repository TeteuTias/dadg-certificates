"use client";
// CLAM: gerenciar um processo seletivo em abas (Visão geral, Ligas e provas, Preços, Ferramentas; Relatórios é outra rota).
// Mesmas rotas do v1: GET/PUT .../selection-processes/[id], GET/POST .../exams, PUT/DELETE .../exams/[examId],
// GET /api/v1/leagues (catálogo) e POST /api/admin/selective-processes/payments/[sessionId]/reconcile.
// Remover liga continua o DELETE do v1: tira a liga da inscrição de quem escolheu e devolve o crédito (não é lixeira).

import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Aviso, Botao, BotaoLink, Busca, Campo, Cartao, Confirmar, Dialogo, Entrada, Numeros, Segmentado, Selecao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, NaoEncontrado, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { erroDe } from "@/lib/v2/api";
import { toLocalDateTime } from "@/lib/selective-processes/domain";
import PricingTiersPanel, { ResumoPrecos } from "./PricingTiersPanel";
import { AbasClam, ErroCampo, ErroFaixa, EtiquetaSituacao, clamApi, dataHora, erroCru, periodoProva, tituloProcesso, type AbaClam, type Processo } from "../clam-comum";
import "../clam.css";

type Exam = { id: string; name: string; acronym?: string; academicLeagueId?: string; examStartDate: string | Date; examEndDate: string | Date };
type AcademicLeague = { _id: string; name: string; acronym: string; type: "clinic" | "basic" };
type FormLiga = { source: "catalog" | "custom"; academicLeagueId: string; name: string; acronym: string; examStartDate: string; examEndDate: string };
type ErroLiga = { geral?: { titulo: string; msg: string; codigo: string }; liga?: [string, string]; sigla?: [string, string]; fim?: [string, string] } | null;

const EMPTY_EXAM_FORM: FormLiga = { source: "catalog", academicLeagueId: "", name: "", acronym: "", examStartDate: "", examEndDate: "" };
const BASE = "/api/admin/selective-processes/selection-processes";
const ABAS: Record<string, AbaClam> = { ligas: "Ligas e provas", precos: "Preços", ferramentas: "Ferramentas" };
const VEREDITO: Record<string, [string, string]> = {
  PAID: ["Pagamento confirmado e inscrição atualizada.", "O candidato passa a constar como pago."],
  PENDING: ["Sem mudança: o pagamento continua pendente na operadora.", "Se a cobrança já venceu, a reserva foi liberada."],
  CANCELLED: ["A cobrança expirou na operadora.", "A reserva da vaga foi liberada."],
  EXPIRED: ["A cobrança expirou na operadora.", "A reserva da vaga foi liberada."],
  REVERSED: ["Pagamento estornado na operadora.", "Confira a inscrição do candidato."],
  REVIEW_REQUIRED: ["O pagamento precisa de revisão manual.", "Confira a cobrança na operadora antes de mudar a inscrição."],
};

export default function Pagina() {
  return (
    <Suspense
      fallback={
        <div className="pagina">
          <Esqueleto texto="Carregando processo…" />
        </div>
      }
    >
      <SelectionProcessDetail />
    </Suspense>
  );
}

function SelectionProcessDetail() {
  const { id } = useParams<{ id: string }>();
  const aba = ABAS[useSearchParams().get("aba") || ""] || "Visão geral";
  const toast = useToast();

  const [processo, setProcesso] = useState<Processo | null>(null);
  const [processForm, setProcessForm] = useState({ title: "", registrationStartDate: "", registrationEndDate: "", maxExamsPerApplication: "", maxCapacity: "" });
  const [loading, setLoading] = useState(true);
  const [erroCarregar, setErroCarregar] = useState<{ msg: string; codigo: string | null; naoAchou?: boolean } | null>(null);
  const [salvandoProc, setSalvandoProc] = useState(false);
  const [erroProc, setErroProc] = useState<{ campo?: "datas" | "capacidade"; geral?: boolean; msg: string; codigo: string } | null>(null);

  const [exams, setExams] = useState<Exam[]>([]);
  const [examsLoading, setExamsLoading] = useState(false);
  const [examsErro, setExamsErro] = useState<{ msg: string; codigo: string | null } | null>(null);
  const [catalog, setCatalog] = useState<AcademicLeague[]>([]);
  const [catalogErro, setCatalogErro] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [examForm, setExamForm] = useState<FormLiga>(EMPTY_EXAM_FORM);
  const [erroNovo, setErroNovo] = useState<ErroLiga>(null);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [editForm, setEditForm] = useState<FormLiga>(EMPTY_EXAM_FORM);
  const [erroEdicao, setErroEdicao] = useState<ErroLiga>(null);
  const [savingExam, setSavingExam] = useState(false);
  const [confirmDeleteExam, setConfirmDeleteExam] = useState<Exam | null>(null);
  const [removendo, setRemovendo] = useState(false);

  const [paymentSessionId, setPaymentSessionId] = useState("");
  const [reconciling, setReconciling] = useState(false);
  const [resultado, setResultado] = useState<{ ok: true; sessao: string; veredito: string } | { ok: false; sessao: string; msg: string; codigo: string | null } | null>(null);

  // aoFechar estável: o Dialogo refaz o foco quando a função muda
  const fecharEdicao = useCallback(() => !savingExam && setEditingExam(null), [savingExam]);
  const fecharRemover = useCallback(() => !removendo && setConfirmDeleteExam(null), [removendo]);

  const loadExams = useCallback(async (pId: string) => {
    setExamsLoading(true);
    setExamsErro(null);
    try {
      const d = await clamApi<{ data?: Exam[] }>(`${BASE}/${pId}/exams`, {}, ["Falha ao carregar exames.", "DADG-CLM-105"]);
      setExams(Array.isArray(d.data) ? d.data : []);
    } catch (e) {
      const ea = erroDe(e);
      setExamsErro({ msg: ea.mensagem, codigo: ea.codigo });
    } finally {
      setExamsLoading(false);
    }
  }, []);

  const load = useCallback(
    async (pId: string, silencioso = false) => {
      if (!silencioso) setLoading(true);
      setErroCarregar(null);
      try {
        const d = await clamApi<{ data?: Processo | null }>(`${BASE}/${pId}`, {}, ["Falha ao carregar processo.", "DADG-CLM-103"]);
        const loaded = d.data || null;
        setProcesso(loaded);
        if (loaded) {
          setProcessForm({
            title: tituloProcesso(loaded),
            registrationStartDate: toLocalDateTime(loaded.registrationStartDate),
            registrationEndDate: toLocalDateTime(loaded.registrationEndDate),
            maxExamsPerApplication: String(loaded.maxExamsPerApplication),
            maxCapacity: String(loaded.maxCapacity),
          });
          await loadExams(pId);
        } else setErroCarregar({ msg: "Processo não encontrado", codigo: "DADG-CLM-028", naoAchou: true });
      } catch (e) {
        const ea = erroDe(e);
        setErroCarregar({ msg: ea.mensagem, codigo: ea.codigo, naoAchou: ea.status === 404 || erroCru(e) === "INVALID_ID" });
      } finally {
        setLoading(false);
      }
    },
    [loadExams],
  );

  useEffect(() => {
    if (id) void load(id);
  }, [id, load]);

  const carregarCatalogo = useCallback(() => {
    setCatalogErro(false);
    fetch("/api/v1/leagues", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("Não foi possível carregar o catálogo de ligas.");
        setCatalog(Array.isArray(body?.data) ? body.data : []);
      })
      .catch(() => setCatalogErro(true));
  }, []);
  useEffect(() => {
    carregarCatalogo();
  }, [carregarCatalogo]);

  // ---------- dados do processo ----------
  const salvarProcesso = async () => {
    if (!processo) return;
    setErroProc(null);
    if (!processForm.registrationStartDate || !processForm.registrationEndDate) {
      setErroProc({ campo: "datas", msg: "Informe a abertura e o encerramento das inscrições.", codigo: "DADG-CLM-003" });
      return;
    }
    const payload = {
      title: processForm.title.trim(),
      registrationStartDate: new Date(processForm.registrationStartDate).toISOString(),
      registrationEndDate: new Date(processForm.registrationEndDate).toISOString(),
      maxExamsPerApplication: Number(processForm.maxExamsPerApplication),
      maxCapacity: Number(processForm.maxCapacity),
    };
    if (
      payload.title.length < 3 ||
      !Number.isInteger(payload.maxExamsPerApplication) ||
      payload.maxExamsPerApplication < 1 ||
      payload.maxExamsPerApplication > 4 ||
      !Number.isInteger(payload.maxCapacity) ||
      payload.maxCapacity < 0 ||
      new Date(payload.registrationEndDate) <= new Date(payload.registrationStartDate)
    ) {
      setErroProc({ geral: true, msg: "Confira o título, o período e os limites do processo.", codigo: "DADG-CLM-004" });
      return;
    }
    setSalvandoProc(true);
    try {
      await clamApi(`${BASE}/${processo.id}`, { method: "PUT", json: payload }, ["Não foi possível salvar o processo.", "DADG-CLM-104"]);
      await load(processo.id, true);
      toast.ok("Configurações do processo salvas.", "As novas datas já valem no site da CLAM.");
    } catch (e) {
      const c = erroCru(e);
      const ea = erroDe(e);
      if (c === "CAPACITY_BELOW_ALLOCATED") setErroProc({ campo: "capacidade", msg: ea.mensagem, codigo: ea.codigo || "DADG-CLM-005" });
      else if (c === "INVALID_PROCESS") setErroProc({ geral: true, msg: ea.mensagem, codigo: ea.codigo || "DADG-CLM-004" });
      else toast.falhou("Não foi possível salvar o processo", e);
    } finally {
      setSalvandoProc(false);
    }
  };

  // ---------- ligas ----------
  const salvarLiga = async (form: FormLiga, editId: string | null, setErro: (e: ErroLiga) => void) => {
    if (!processo) return false;
    setErro(null);
    const dates = {
      examStartDate: form.examStartDate ? new Date(form.examStartDate).toISOString() : null,
      examEndDate: form.examEndDate ? new Date(form.examEndDate).toISOString() : null,
    };
    const payload =
      form.source === "catalog"
        ? { source: "catalog", academicLeagueId: form.academicLeagueId, ...dates }
        : { source: "custom", name: form.name.trim(), acronym: form.acronym.trim().toUpperCase(), ...dates };
    if (!payload.examStartDate || !payload.examEndDate || (form.source === "catalog" ? !form.academicLeagueId : !form.name.trim() || !form.acronym.trim())) {
      setErro({ geral: { titulo: "Não deu para adicionar.", msg: "Selecione a liga ou informe nome e sigla, além do período da prova.", codigo: "DADG-CLM-006" } });
      return false;
    }
    setSavingExam(true);
    try {
      if (editId) await clamApi(`${BASE}/${processo.id}/exams/${editId}`, { method: "PUT", json: payload }, ["Falha ao editar liga.", "DADG-CLM-108"]);
      else await clamApi(`${BASE}/${processo.id}/exams`, { method: "POST", json: payload }, ["Falha ao criar liga.", "DADG-CLM-108"]);
      await loadExams(processo.id);
      const nome = form.source === "catalog" ? catalog.find((l) => l._id === form.academicLeagueId)?.acronym || "A liga" : form.acronym.trim().toUpperCase();
      toast.ok("Liga salva.", `${nome} ${editId ? "foi atualizada" : "entrou no processo"}, com prova em ${periodoProva(dates.examStartDate!, dates.examEndDate!)}.`);
      return true;
    } catch (e) {
      const c = erroCru(e);
      const ea = erroDe(e);
      const par: [string, string] = [ea.mensagem, ea.codigo || "DADG-CLM-108"];
      if (c === "INVALID_EXAM") setErro({ fim: par });
      else if (c === "DUPLICATE_EXAM" || c === "INVALID_EXAM_ACRONYM") setErro(form.source === "custom" ? { sigla: par } : { liga: par });
      else if (c === "ACADEMIC_LEAGUE_NOT_FOUND" || c === "INVALID_ACADEMIC_LEAGUE") setErro({ liga: par });
      else toast.falhou(editId ? "Falha ao editar liga" : "Falha ao criar liga", e);
      return false;
    } finally {
      setSavingExam(false);
    }
  };

  const abrirEdicao = (ex: Exam) => {
    setErroEdicao(null);
    setEditingExam(ex);
    setEditForm({
      source: ex.academicLeagueId ? "catalog" : "custom",
      academicLeagueId: ex.academicLeagueId || "",
      name: ex.name,
      acronym: ex.acronym || "",
      examStartDate: toLocalDateTime(ex.examStartDate),
      examEndDate: toLocalDateTime(ex.examEndDate),
    });
  };

  const removerLiga = async () => {
    if (!processo || !confirmDeleteExam) return;
    const ex = confirmDeleteExam;
    setRemovendo(true);
    try {
      await clamApi(`${BASE}/${processo.id}/exams/${ex.id}`, { method: "DELETE" }, ["Falha ao apagar liga.", "DADG-CLM-107"]);
      setConfirmDeleteExam(null);
      if (editingExam?.id === ex.id) setEditingExam(null);
      await loadExams(processo.id);
      toast.ok("Liga apagada", `${ex.acronym || ex.name} saiu do processo.`);
    } catch (e) {
      setConfirmDeleteExam(null);
      toast.falhou("Falha ao apagar liga", e, { rotulo: "Tentar de novo", aoClicar: () => setConfirmDeleteExam(ex) });
    } finally {
      setRemovendo(false);
    }
  };

  // ---------- reconciliar ----------
  const reconciliar = async () => {
    if (!processo || !paymentSessionId.trim()) return;
    const sessao = paymentSessionId.trim();
    setReconciling(true);
    setResultado(null);
    try {
      const d = await clamApi<{ data?: { verdict?: string } }>(`/api/admin/selective-processes/payments/${encodeURIComponent(sessao)}/reconcile`, { method: "POST" }, ["Falha ao consultar pagamento.", "DADG-CLM-111"]);
      setResultado({ ok: true, sessao, veredito: String(d.data?.verdict || "") });
      await load(processo.id, true);
      toast.ok("Pagamento consultado e situação reconciliada.");
    } catch (e) {
      const ea = erroDe(e);
      setResultado({ ok: false, sessao, msg: ea.mensagem, codigo: ea.codigo });
    } finally {
      setReconciling(false);
    }
  };

  // ---------- tela ----------
  const paidCount = processo?.paidCount ?? 0;
  const remainingCapacity = processo?.remainingCapacity ?? Math.max((processo?.maxCapacity ?? 0) - paidCount, 0);
  const ocupadas = paidCount + (processo?.reservedCount ?? 0);
  const titulo = processo ? tituloProcesso(processo) : "Processo seletivo";

  if (loading && !processo)
    return (
      <div className="pagina">
        <TopoPagina titulo="Processo seletivo" trilha={[["Painel", "/"], ["CLAM", "/selective-processes"], ["Processo"]]} semLinha />
        {id ? <AbasClam id={id} ativa={aba} /> : null}
        <Esqueleto texto="Carregando processo…" numeros={aba === "Visão geral" ? 4 : 0} />
      </div>
    );
  if (erroCarregar && !processo)
    return (
      <div className="pagina">
        <TopoPagina titulo="Processo seletivo" trilha={[["Painel", "/"], ["CLAM", "/selective-processes"], ["Processo"]]} />
        {erroCarregar.naoAchou ? (
          <NaoEncontrado titulo="Processo não encontrado" texto="O link pode estar errado ou o processo foi excluído." voltar={["Voltar à CLAM", "/selective-processes"]} codigo="DADG-CLM-028" />
        ) : (
          <ErroCarregar titulo="Falha ao carregar processo" texto={`${erroCarregar.msg} Nada foi perdido.`} codigo={erroCarregar.codigo || "DADG-CLM-103"} aoTentar={() => void load(id)} />
        )}
      </div>
    );
  if (!processo) return null;

  const visibleCatalog = catalog.filter((league) => `${league.acronym} ${league.name}`.toLocaleLowerCase("pt-BR").includes(catalogSearch.trim().toLocaleLowerCase("pt-BR")));

  const camposLiga = (form: FormLiga, setForm: (f: (x: FormLiga) => FormLiga) => void, erro: ErroLiga, comBusca: boolean): ReactNode => (
    <>
      <Segmentado
        itens={[
          { valor: "catalog", rotulo: "Catálogo oficial" },
          { valor: "custom", rotulo: "Liga avulsa" },
        ]}
        valor={form.source}
        aoMudar={(v) => setForm((f) => (v === "catalog" ? { ...f, source: "catalog", name: "", acronym: "" } : { ...f, source: "custom", academicLeagueId: "" }))}
      />
      {form.source === "catalog" ? (
        <>
          {comBusca ? (
            <Campo rotulo="Buscar no catálogo">
              <Busca valor={catalogSearch} aoMudar={setCatalogSearch} ph="Nome ou sigla, ex.: LACOR" rotulo="Buscar por nome ou sigla" />
            </Campo>
          ) : null}
          <Campo rotulo="Liga" ajuda={catalogErro ? "Use Liga avulsa enquanto o catálogo não carrega." : undefined} erro={erro?.liga ? <ErroCampo msg={erro.liga[0]} c={erro.liga[1]} /> : undefined}>
            <Selecao value={form.academicLeagueId} onChange={(e) => setForm((f) => ({ ...f, academicLeagueId: e.target.value }))} aria-invalid={!!erro?.liga || undefined}>
              <option value="">{catalogErro ? "Catálogo indisponível" : "Selecione uma liga"}</option>
              {(comBusca ? visibleCatalog : catalog).map((league) => (
                <option key={league._id} value={league._id}>
                  {league.acronym} · {league.name}
                </option>
              ))}
            </Selecao>
          </Campo>
        </>
      ) : (
        <>
          <Campo rotulo="Nome completo">
            <Entrada value={form.name} placeholder="Ex.: Liga Acadêmica de Cardiologia" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </Campo>
          <Campo rotulo="Sigla" ajuda="Até 30 letras, números, hífen ou sublinhado. Não pode repetir no processo." erro={erro?.sigla ? <ErroCampo msg={erro.sigla[0]} c={erro.sigla[1]} /> : undefined}>
            <Entrada className="mono" maxLength={30} value={form.acronym} placeholder="Ex.: LACOR" erro={!!erro?.sigla} onChange={(e) => setForm((f) => ({ ...f, acronym: e.target.value.toUpperCase() }))} />
          </Campo>
        </>
      )}
      <div className="grade-campos">
        <Campo rotulo="Início da prova">
          <Entrada type="datetime-local" className="num" value={form.examStartDate} onChange={(e) => setForm((f) => ({ ...f, examStartDate: e.target.value }))} />
        </Campo>
        <Campo rotulo="Fim da prova" erro={erro?.fim ? <ErroCampo msg={erro.fim[0]} c={erro.fim[1]} /> : undefined}>
          <Entrada type="datetime-local" className="num" value={form.examEndDate} erro={!!erro?.fim} onChange={(e) => setForm((f) => ({ ...f, examEndDate: e.target.value }))} />
        </Campo>
      </div>
    </>
  );

  const cartaoAdicionar = (
    <Cartao
      titulo="Adicionar liga"
      rodape={
        <Botao
          tipo="primario"
          icone="adicionar"
          ocupado={savingExam && !editingExam}
          onClick={async () => {
            if (await salvarLiga(examForm, null, setErroNovo)) setExamForm(EMPTY_EXAM_FORM);
          }}
        >
          {savingExam && !editingExam ? "Salvando…" : "Adicionar ao processo"}
        </Botao>
      }
    >
      <div className="pilha">
        {erroNovo?.geral ? <ErroFaixa titulo={erroNovo.geral.titulo} texto={erroNovo.geral.msg} codigo={erroNovo.geral.codigo} /> : null}
        {catalogErro ? (
          <ErroFaixa titulo="Não foi possível carregar o catálogo de ligas." codigo="DADG-CLM-106">
            <div style={{ marginTop: 8 }}>
              <Botao pequeno icone="atualizar" onClick={carregarCatalogo}>
                Tentar de novo
              </Botao>
            </div>
          </ErroFaixa>
        ) : null}
        {camposLiga(examForm, (f) => setExamForm(f), erroNovo, true)}
      </div>
    </Cartao>
  );

  const tabelaLigas = (lista: Exam[], resumo = false) => (
    <Tabela<Exam>
      colunas={[
        { titulo: "Sigla", rotulo: "Sigla", celula: (ex) => (ex.acronym ? <span className="mono">{ex.acronym}</span> : <span className="mono clam-sem-sigla">SEM SIGLA · LEGADO</span>) },
        {
          titulo: "Liga",
          celCls: "cel-titulo",
          celula: (ex) => (
            <>
              <span className="principal">{ex.name}</span>
              {resumo ? null : <span className="sub">{ex.academicLeagueId ? "Catálogo oficial" : ex.acronym ? "Liga avulsa" : "Cadastrada antes das siglas; edite para dar uma"}</span>}
            </>
          ),
        },
        { titulo: "Prova", rotulo: "Prova", celula: (ex) => <span className="num">{periodoProva(ex.examStartDate, ex.examEndDate)}</span> },
        ...(resumo
          ? []
          : [
              {
                titulo: "",
                cls: "col-acoes",
                celCls: "col-acoes",
                celula: (ex: Exam) => (
                  <div className="linha">
                    <Botao so pequeno tipo="fantasma" icone="editar" onClick={() => abrirEdicao(ex)}>
                      {`Editar ${ex.acronym || "liga legado"}`}
                    </Botao>
                    <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => setConfirmDeleteExam(ex)}>
                      {`Remover ${ex.acronym || "liga legado"}`}
                    </Botao>
                  </div>
                ),
              },
            ])
      ]}
      linhas={lista}
      chave={(ex) => ex.id}
      rodape={resumo ? undefined : <span>{numBR(lista.length)} {lista.length === 1 ? "liga" : "ligas"} · remover liga com inscritos devolve o crédito aos candidatos</span>}
    />
  );

  let conteudo: ReactNode;
  if (aba === "Visão geral") {
    const datasErro = erroProc?.campo === "datas" ? <ErroCampo msg={erroProc.msg} c={erroProc.codigo} /> : undefined;
    conteudo = (
      <div className="pilha pilha--6">
        <Numeros
          compacto
          itens={[
            { rotulo: "Capacidade", valor: numBR(processo.maxCapacity ?? 0) },
            { rotulo: "Pagamentos confirmados", valor: numBR(paidCount) },
            { rotulo: "Vagas restantes", valor: numBR(remainingCapacity) },
            { rotulo: "Ligas", valor: numBR(exams.length) },
          ]}
        />
        {erroProc?.geral ? <ErroFaixa titulo="Não foi possível salvar." texto={erroProc.msg} codigo={erroProc.codigo} /> : null}
        <div className="colunas colunas--meio">
          <Cartao
            titulo="Dados do processo"
            rodape={
              <Botao tipo="primario" icone="salvar" ocupado={salvandoProc} onClick={() => void salvarProcesso()}>
                Salvar dados
              </Botao>
            }
          >
            <div className="pilha">
              <Campo rotulo="Título">
                <Entrada maxLength={120} value={processForm.title} onChange={(e) => setProcessForm({ ...processForm, title: e.target.value })} />
              </Campo>
              <div className="grade-campos">
                <Campo rotulo="Abertura" erro={datasErro}>
                  <Entrada type="datetime-local" className="num" erro={erroProc?.campo === "datas" && !processForm.registrationStartDate} value={processForm.registrationStartDate} onChange={(e) => setProcessForm({ ...processForm, registrationStartDate: e.target.value })} />
                </Campo>
                <Campo rotulo="Encerramento">
                  <Entrada type="datetime-local" className="num" erro={erroProc?.campo === "datas" && !processForm.registrationEndDate} value={processForm.registrationEndDate} onChange={(e) => setProcessForm({ ...processForm, registrationEndDate: e.target.value })} />
                </Campo>
                <Campo rotulo="Ligas por candidato">
                  <Selecao value={processForm.maxExamsPerApplication} onChange={(e) => setProcessForm({ ...processForm, maxExamsPerApplication: e.target.value })}>
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        Até {n}
                      </option>
                    ))}
                  </Selecao>
                </Campo>
                <Campo
                  rotulo="Capacidade"
                  ajuda={erroProc?.campo === "capacidade" ? undefined : `Não pode ser menor que ${numBR(ocupadas)} (vagas ocupadas ou reservadas).`}
                  erro={erroProc?.campo === "capacidade" ? <ErroCampo msg={erroProc.msg} c={erroProc.codigo} /> : undefined}
                >
                  <Entrada type="number" min={0} step={1} className="num" erro={erroProc?.campo === "capacidade"} value={processForm.maxCapacity} onChange={(e) => setProcessForm({ ...processForm, maxCapacity: e.target.value })} />
                </Campo>
              </div>
              <p className="pequeno fraco">
                Hoje: {dataHora(processo.registrationStartDate)} a {dataHora(processo.registrationEndDate)}.
              </p>
            </div>
          </Cartao>
          <div className="pilha pilha--6">
            <Cartao titulo="Ligas e provas" corpo="" acoes={<BotaoLink pequeno tipo="fantasma" href={`/selective-processes/${processo.id}?aba=ligas`}>{exams.length ? `Ver as ${exams.length}` : "Adicionar"}</BotaoLink>}>
              {examsErro ? (
                <p className="pequeno fraco" style={{ padding: 16 }}>Não foi possível carregar as ligas.</p>
              ) : exams.length ? (
                tabelaLigas(exams.slice(0, 4), true)
              ) : (
                <p className="pequeno fraco" style={{ padding: 16 }}>Nenhuma liga foi adicionada a este processo.</p>
              )}
            </Cartao>
            <ResumoPrecos selectionProcessId={processo.id} />
          </div>
        </div>
      </div>
    );
  } else if (aba === "Ligas e provas") {
    conteudo = (
      <div className="colunas" style={{ ["--lado" as string]: "360px" }}>
        <div>
          {examsErro ? (
            <ErroCarregar titulo="Não foi possível carregar as ligas" texto={`${examsErro.msg} Nada foi perdido.`} codigo={examsErro.codigo || "DADG-CLM-105"} aoTentar={() => void loadExams(processo.id)} />
          ) : examsLoading && !exams.length ? (
            <Esqueleto texto="Carregando ligas…" />
          ) : !exams.length ? (
            <Vazio icone="clam" titulo="Nenhuma liga foi adicionada a este processo." texto="Adicione as ligas pelo cartão ao lado. Sem liga, o candidato não tem o que escolher." />
          ) : (
            tabelaLigas(exams)
          )}
        </div>
        <div className="pilha fixo-topo">
          {cartaoAdicionar}
          <Aviso tipo="info">Escolha uma liga do catálogo oficial ou cadastre uma opção excepcional para esta edição. Liga avulsa é a que não está no catálogo oficial da CLAM: você digita nome e sigla.</Aviso>
        </div>
      </div>
    );
  } else if (aba === "Preços") {
    conteudo = <PricingTiersPanel selectionProcessId={processo.id} />;
  } else {
    const v = resultado?.ok ? VEREDITO[resultado.veredito] : undefined;
    conteudo = (
      <div className="colunas" style={{ ["--lado" as string]: "340px" }}>
        <div className="pilha pilha--6">
          <Cartao titulo="Reconciliar pagamento">
            <div className="pilha">
              <p className="apoio">Use quando o candidato pagou e a inscrição continua como aguardando pagamento. O painel consulta a cobrança na operadora e corrige a situação.</p>
              <div className="linha quebra" style={{ alignItems: "flex-end", gap: 12 }}>
                <div className="cresce" style={{ minWidth: 220 }}>
                  <Campo rotulo="ID da sessão de pagamento" ajuda="Está no comprovante que o candidato recebe por e-mail.">
                    <Entrada className="mono" value={paymentSessionId} onChange={(e) => setPaymentSessionId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void reconciliar()} />
                  </Campo>
                </div>
                <Botao tipo="primario" icone="atualizar" ocupado={reconciling} disabled={!paymentSessionId.trim()} onClick={() => void reconciliar()}>
                  Consultar e reconciliar
                </Botao>
              </div>
            </div>
          </Cartao>
          {resultado ? (
            <Cartao titulo="Resultado">
              <div className="pilha">
                {resultado.ok ? (
                  <Aviso tipo="info" icone="sucesso">
                    <strong>{v?.[0] || "Pagamento consultado e situação reconciliada."}</strong> {v?.[1] || ""}
                  </Aviso>
                ) : (
                  <ErroFaixa titulo={resultado.codigo === "DADG-PAG-102" ? "Pagamento não encontrado na conciliação." : "Falha ao consultar pagamento."} texto={resultado.codigo === "DADG-PAG-102" ? `A sessão ${resultado.sessao} não existe na operadora. Confira o ID no comprovante do candidato.` : `${resultado.msg} Nada mudou na inscrição; tente de novo em alguns minutos.`} codigo={resultado.codigo || "DADG-CLM-111"} />
                )}
                <dl className="detalhes">
                  <dt>Sessão</dt>
                  <dd className="mono">{resultado.sessao}</dd>
                  {resultado.ok && resultado.veredito ? (
                    <>
                      <dt>Na operadora</dt>
                      <dd className="mono">{resultado.veredito}</dd>
                    </>
                  ) : null}
                </dl>
              </div>
            </Cartao>
          ) : null}
        </div>
        <div className="pilha fixo-topo">
          <Aviso tipo="info">Pagamentos confirmados agora: {numBR(paidCount)}. Vagas restantes: {numBR(remainingCapacity)}.</Aviso>
        </div>
      </div>
    );
  }

  return (
    <div className="pagina">
      <TopoPagina
        titulo={titulo}
        aoLado={<EtiquetaSituacao p={processo} />}
        trilha={aba === "Visão geral" ? [["Painel", "/"], ["CLAM", "/selective-processes"], [titulo]] : [["Painel", "/"], ["CLAM", "/selective-processes"], [titulo, `/selective-processes/${processo.id}`], [aba]]}
        semLinha
        acoes={
          <>
            <Botao icone="atualizar" ocupado={loading || examsLoading} onClick={() => void load(processo.id, true)}>
              Atualizar
            </Botao>
            <BotaoLink icone="grafico" href={`/selective-processes/${processo.id}/reports`}>
              Relatórios
            </BotaoLink>
          </>
        }
      />
      <AbasClam id={processo.id} ativa={aba} />
      {conteudo}

      <Dialogo
        aberto={!!editingExam}
        aoFechar={fecharEdicao}
        icone="editar"
        largo
        titulo={`Editar ${editingExam?.acronym || "liga"}`}
        texto={editingExam?.academicLeagueId ? "Liga do catálogo oficial: troque a liga ou o período da prova." : "Liga avulsa: nome e sigla podem mudar."}
        rodape={
          <>
            <Botao onClick={() => setEditingExam(null)} disabled={savingExam}>
              Cancelar
            </Botao>
            <Botao
              tipo="primario"
              ocupado={savingExam}
              onClick={async () => {
                if (editingExam && (await salvarLiga(editForm, editingExam.id, setErroEdicao))) setEditingExam(null);
              }}
            >
              {savingExam ? "Salvando…" : "Salvar liga"}
            </Botao>
          </>
        }
      >
        <div className="pilha">
          {erroEdicao?.geral ? <ErroFaixa titulo="Não deu para salvar." texto={erroEdicao.geral.msg} codigo={erroEdicao.geral.codigo} /> : null}
          {camposLiga(editForm, (f) => setEditForm(f), erroEdicao, false)}
        </div>
      </Dialogo>

      <Confirmar
        aberto={!!confirmDeleteExam}
        aoFechar={fecharRemover}
        perigo
        titulo={`Remover ${confirmDeleteExam?.acronym || "liga"} do processo?`}
        texto="Isso remove a liga da inscrição de quem a escolheu e devolve o crédito da liga para cada um."
        botao="Remover e devolver crédito"
        ocupado={removendo}
        aoConfirmar={() => void removerLiga()}
      >
        {confirmDeleteExam ? (
          <>
            <div className="clam-liga-resumo">
              <div className="mono pequeno">{confirmDeleteExam.acronym || "SEM SIGLA"}</div>
              <div className="medio">{confirmDeleteExam.name}</div>
              <div className="pequeno fraco">Prova: {dataHora(confirmDeleteExam.examStartDate)} a {dataHora(confirmDeleteExam.examEndDate)}</div>
            </div>
            <Aviso tipo="atencao" icone="alerta">
              <strong>Não dá para desfazer:</strong> a liga não vai para a lixeira e as escolhas dos candidatos não voltam. Avise quem se inscreveu nela.
            </Aviso>
          </>
        ) : null}
      </Confirmar>
    </div>
  );
}
