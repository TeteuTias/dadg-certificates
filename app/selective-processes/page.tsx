"use client";
import { useRouter } from "next/navigation";
// CLAM: processos seletivos em tabela, com situação pelas datas, criar processo em diálogo e excluir pelo menu de cada linha.
// Mesmas rotas do v1: GET/POST /api/admin/selective-processes/selection-processes e DELETE .../[id]
// (o DELETE só é aceito sem inscrições nem cobranças; processo não tem lixeira, a exclusão é definitiva).

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Aviso, Botao, BotaoLink, Campo, Confirmar, Dialogo, Entrada, MenuMais, Selecao, Tabela, TopoPagina, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { erroDe } from "@/lib/v2/api";
import { ErroCampo, ErroFaixa, EtiquetaSituacao, clamApi, dataHora, tituloProcesso, type Processo } from "./clam-comum";
import "./clam.css";

const VAZIO = { title: "", registrationStartDate: "", registrationEndDate: "", maxExamsPerApplication: "", maxCapacity: "" };
type Erros = Partial<Record<keyof typeof VAZIO | "geral", { msg: string; codigo?: string }>>;

export default function ProcessosClam() {
  const router = useRouter();
  const toast = useToast();
  const [itens, setItens] = useState<Processo[] | null>(null);
  const [erro, setErro] = useState<{ msg: string; codigo: string | null } | null>(null);
  const [criarAberto, setCriarAberto] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Processo | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  // aoFechar estável: o Dialogo refaz o foco quando a função muda
  const fecharCriar = useCallback(() => !salvando && setCriarAberto(false), [salvando]);
  const fecharExcluir = useCallback(() => !excluindo && setExcluir(null), [excluindo]);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const d = await clamApi<{ data?: Processo[] }>("/api/admin/selective-processes/selection-processes", {}, ["Falha ao carregar processos.", "DADG-CLM-102"]);
      setItens(Array.isArray(d.data) ? d.data : []);
    } catch (e) {
      const ea = erroDe(e);
      setErro({ msg: ea.mensagem, codigo: ea.codigo });
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const abrirCriar = () => {
    setForm(VAZIO);
    setErros({});
    setCriarAberto(true);
  };

  const criar = async () => {
    const { title, registrationStartDate, registrationEndDate, maxExamsPerApplication, maxCapacity } = form;
    const e: Erros = {};
    if (title.trim().length < 3) e.title = { msg: title.trim() ? "Use ao menos 3 letras." : "Informe o título." };
    if (!registrationStartDate) e.registrationStartDate = { msg: "Informe a abertura." };
    if (!registrationEndDate) e.registrationEndDate = { msg: "Informe o encerramento." };
    if (!maxExamsPerApplication) e.maxExamsPerApplication = { msg: "Escolha o máximo de ligas." };
    if (maxCapacity === "") e.maxCapacity = { msg: "Informe a capacidade." };
    if (Object.keys(e).length) {
      setErros({ ...e, geral: { msg: "Campos obrigatórios.", codigo: "DADG-CLM-001" } });
      return;
    }
    const maxN = Number(maxExamsPerApplication);
    const capN = Number(maxCapacity);
    if (!Number.isInteger(maxN) || maxN < 1 || maxN > 4 || !Number.isInteger(capN) || capN < 0) {
      setErros({
        ...(!Number.isInteger(maxN) || maxN < 1 || maxN > 4 ? { maxExamsPerApplication: { msg: "O limite de ligas deve ser um inteiro de 1 a 4.", codigo: "DADG-CLM-004" } } : {}),
        ...(!Number.isInteger(capN) || capN < 0 ? { maxCapacity: { msg: "A capacidade deve ser um inteiro igual ou maior que zero.", codigo: "DADG-CLM-004" } } : {}),
      });
      return;
    }
    if (new Date(registrationEndDate) <= new Date(registrationStartDate)) {
      setErros({ registrationEndDate: { msg: "O encerramento precisa ser depois da abertura.", codigo: "DADG-CLM-002" } });
      return;
    }
    setErros({});
    setSalvando(true);
    try {
      const d = await clamApi<{ data?: Processo }>(
        "/api/admin/selective-processes/selection-processes",
        {
          method: "POST",
          json: {
            title: title.trim(),
            registrationStartDate: new Date(registrationStartDate).toISOString(),
            registrationEndDate: new Date(registrationEndDate).toISOString(),
            maxExamsPerApplication: maxN,
            maxCapacity: capN,
          },
        },
        ["Falha ao criar processo.", "DADG-CLM-101"],
      );
      const criado = d.data;
      if (criado?.id) setItens((l) => (l ? [criado, ...l] : [criado]));
      setCriarAberto(false);
      toast.ok("Processo criado", "Agora cadastre as ligas e a tabela de preços para abrir as inscrições.");
    } catch (er) {
      toast.falhou("Falha ao criar processo", er);
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    const p = excluir;
    setExcluindo(true);
    try {
      await clamApi(`/api/admin/selective-processes/selection-processes/${p.id}`, { method: "DELETE" }, ["Falha ao deletar.", "DADG-CLM-115"]);
      setItens((l) => (l ? l.filter((x) => x.id !== p.id) : l));
      setExcluir(null);
      toast.ok("Processo excluído", `${tituloProcesso(p)} foi excluído.`);
    } catch (e) {
      setExcluir(null);
      toast.falhou("Falha ao excluir o processo", e, { rotulo: "Tentar de novo", aoClicar: () => setExcluir(p) });
    } finally {
      setExcluindo(false);
    }
  };

  const campo = (k: keyof typeof VAZIO) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })), erro: !!erros[k] });
  const msgCampo = (k: keyof typeof VAZIO) => (erros[k] ? <ErroCampo msg={erros[k]!.msg} c={erros[k]!.codigo} /> : undefined);

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Processos seletivos da CLAM"
        trilha={[["Painel", "/"], ["CLAM"]]}
        desc="Edições, ligas, preços, inscrições e relatórios da Coordenação de Ligas Acadêmicas."
        acoes={
          <Botao tipo="primario" icone="adicionar" onClick={abrirCriar}>
            Novo processo
          </Botao>
        }
      />

      {erro ? (
        <ErroCarregar titulo="Falha ao carregar processos" texto={`${erro.msg} Nada foi perdido.`} codigo={erro.codigo || "DADG-CLM-102"} aoTentar={() => void carregar()} />
      ) : !itens ? (
        <Esqueleto texto="Carregando processos…" linhas={3} />
      ) : !itens.length ? (
        <Vazio
          icone="clam"
          titulo="Nenhum processo criado"
          texto="Crie uma edição para cadastrar ligas, preços e abrir as inscrições."
          acoes={
            <Botao tipo="primario" icone="adicionar" onClick={abrirCriar}>
              Novo processo
            </Botao>
          }
        />
      ) : (
        <Tabela<Processo>
          aoAbrir={(p) => router.push(`/selective-processes/${p.id}`)}
          colunas={[
            {
              titulo: "Processo",
              celCls: "cel-titulo",
              celula: (p) => (
                <>
                  <Link className="principal" href={`/selective-processes/${p.id}`}>
                    {tituloProcesso(p)}
                  </Link>
                  <span className="sub">Até {p.maxExamsPerApplication} {p.maxExamsPerApplication === 1 ? "liga" : "ligas"} por candidato</span>
                </>
              ),
            },
            { titulo: "Situação", celCls: "cel-canto", celula: (p) => <EtiquetaSituacao p={p} /> },
            { titulo: "Abertura", rotulo: "Abertura", celula: (p) => <span className="num">{dataHora(p.registrationStartDate)}</span> },
            { titulo: "Encerramento", rotulo: "Encerramento", celula: (p) => <span className="num">{dataHora(p.registrationEndDate)}</span> },
            { titulo: "Capacidade", cls: "direita", celCls: "direita num", rotulo: "Capacidade", celula: (p) => `${numBR(p.maxCapacity)} inscrições` },
            {
              titulo: "",
              cls: "col-acoes",
              celCls: "col-acoes",
              celula: (p) => (
                <div className="linha">
                  <BotaoLink pequeno href={`/selective-processes/${p.id}`}>
                    Gerenciar
                  </BotaoLink>
                  <MenuMais
                    largura={260}
                    itens={[
                      { rotulo: "Gerenciar", icone: "editar", href: `/selective-processes/${p.id}` },
                      { rotulo: "Relatórios e correção", icone: "grafico", href: `/selective-processes/${p.id}/reports` },
                      { rotulo: "Ligas e provas", icone: "clam", href: `/selective-processes/${p.id}?aba=ligas` },
                      "-",
                      { rotulo: "Excluir processo", icone: "excluir", perigo: true, nota: "só sem inscrições", aoClicar: () => setExcluir(p) },
                    ]}
                  />
                </div>
              ),
            },
          ]}
          linhas={itens}
          chave={(p) => p.id}
          rodape={<span className="pequeno fraco">{numBR(itens.length)} {itens.length === 1 ? "processo" : "processos"}</span>}
        />
      )}

      <Dialogo
        aberto={criarAberto}
        aoFechar={fecharCriar}
        icone="clam"
        largo
        titulo="Novo processo seletivo"
        texto="Depois de criar, cadastre as ligas e a tabela de preços para abrir as inscrições."
        rodape={
          <>
            <Botao onClick={() => setCriarAberto(false)} disabled={salvando}>
              Cancelar
            </Botao>
            <Botao tipo="primario" ocupado={salvando} onClick={() => void criar()}>
              {salvando ? "Criando…" : "Criar processo"}
            </Botao>
          </>
        }
      >
        <div className="pilha">
          {erros.geral ? <ErroFaixa titulo={erros.geral.msg} texto="Preencha o título, as datas, o máximo de ligas e a capacidade." codigo={erros.geral.codigo} /> : null}
          <Campo rotulo="Título" erro={msgCampo("title")}>
            <Entrada maxLength={120} placeholder="Ex.: Processo Seletivo CLAM 2027.1" {...campo("title")} />
          </Campo>
          <div className="grade-campos">
            <Campo rotulo="Abertura das inscrições" erro={msgCampo("registrationStartDate")}>
              <Entrada type="datetime-local" className="num" {...campo("registrationStartDate")} />
            </Campo>
            <Campo rotulo="Encerramento" erro={msgCampo("registrationEndDate")}>
              <Entrada type="datetime-local" className="num" {...campo("registrationEndDate")} />
            </Campo>
            <Campo rotulo="Máximo de ligas por candidato" erro={msgCampo("maxExamsPerApplication")}>
              <Selecao value={form.maxExamsPerApplication} onChange={(e) => setForm((f) => ({ ...f, maxExamsPerApplication: e.target.value }))} aria-invalid={!!erros.maxExamsPerApplication || undefined}>
                <option value="">Escolha</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Capacidade de inscrições" erro={msgCampo("maxCapacity")}>
              <Entrada type="number" min={0} step={1} className="num" placeholder="150" {...campo("maxCapacity")} />
            </Campo>
          </div>
        </div>
      </Dialogo>

      <Confirmar
        aberto={!!excluir}
        aoFechar={fecharExcluir}
        perigo
        titulo={excluir ? `Excluir ${tituloProcesso(excluir)}?` : ""}
        texto="Só é aceito se ninguém se inscreveu e não há cobranças. Processo não vai para a lixeira: não dá para desfazer."
        botao="Excluir processo"
        ocupado={excluindo}
        aoConfirmar={() => void confirmarExclusao()}
      >
        <Aviso tipo="info">Processo com inscrição ou cobrança não pode ser excluído. Nesse caso, encerre as inscrições pelas datas.</Aviso>
      </Confirmar>
    </div>
  );
}
