"use client";
// Aba Preços da CLAM: tabela de valor total por quantidade de ligas (mesma rota v1 .../pricing-tiers, GET e PUT).
// O checkout do candidato calcula o valor a partir daqui; sem nenhuma faixa as inscrições ficam bloqueadas (PRICING_NOT_CONFIGURED).

import { useCallback, useEffect, useMemo, useState } from "react";
import { Aviso, BotaoLink, Botao, Campo, Cartao, Entrada, Selecao, Tabela } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { erroDe } from "@/lib/v2/api";
import { ErroCampo, ErroFaixa, clamApi, moeda } from "../clam-comum";

type TierRow = { examsCount: string; unitTotalPrice: string };
type Faixa = { examsCount: number; unitTotalPrice: number };

const rota = (id: string) => `/api/admin/selective-processes/selection-processes/${id}/pricing-tiers`;
const numero = (v: string) => Number(String(v).replace(",", "."));
const ligas = (n: number) => `${n} ${n === 1 ? "liga" : "ligas"}`;

/** Resumo só de leitura para a Visão geral. */
export function ResumoPrecos({ selectionProcessId }: { selectionProcessId: string }) {
  const [faixas, setFaixas] = useState<Faixa[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    clamApi<{ data?: Faixa[] }>(rota(selectionProcessId), {}, ["Falha ao carregar as faixas de preço.", "DADG-CLM-109"])
      .then((d) => setFaixas((Array.isArray(d.data) ? d.data : []).slice().sort((a, b) => a.examsCount - b.examsCount)))
      .catch(() => setFalhou(true));
  }, [selectionProcessId]);
  return (
    <Cartao titulo="Preços" corpo="" acoes={<BotaoLink pequeno tipo="fantasma" href={`/selective-processes/${selectionProcessId}?aba=precos`}>Editar</BotaoLink>}>
      {falhou ? (
        <p className="pequeno fraco" style={{ padding: 16 }}>Não foi possível carregar as faixas.</p>
      ) : !faixas ? (
        <p className="pequeno fraco" style={{ padding: 16 }}>Carregando faixas…</p>
      ) : !faixas.length ? (
        <p className="pequeno" style={{ padding: 16, color: "var(--perigo)" }}>Nenhuma faixa cadastrada: as inscrições ficam bloqueadas.</p>
      ) : (
        <Tabela<Faixa>
          colunas={[
            { titulo: "Ligas escolhidas", celCls: "cel-titulo", celula: (f) => ligas(f.examsCount) },
            { titulo: "Valor total", cls: "direita", celCls: "direita cel-canto num", celula: (f) => moeda(f.unitTotalPrice) },
          ]}
          linhas={faixas}
          chave={(f) => String(f.examsCount)}
        />
      )}
    </Cartao>
  );
}

export default function PricingTiersPanel({ selectionProcessId }: { selectionProcessId: string }) {
  const toast = useToast();
  const [rows, setRows] = useState<TierRow[]>([]);
  const [salvas, setSalvas] = useState(0);
  const [loading, setLoading] = useState(true);
  const [erroCarregar, setErroCarregar] = useState<{ msg: string; codigo: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [erroGeral, setErroGeral] = useState<{ msg: string; codigo: string } | null>(null);
  const [errosLinha, setErrosLinha] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setErroCarregar(null);
    try {
      const d = await clamApi<{ data?: Faixa[] }>(rota(selectionProcessId), {}, ["Falha ao carregar as faixas de preço.", "DADG-CLM-109"]);
      const tiers = Array.isArray(d.data) ? d.data : [];
      setRows(tiers.map((t) => ({ examsCount: String(t.examsCount), unitTotalPrice: String(t.unitTotalPrice) })));
      setSalvas(tiers.length);
    } catch (e) {
      const ea = erroDe(e);
      setErroCarregar({ msg: ea.mensagem, codigo: ea.codigo });
    } finally {
      setLoading(false);
    }
  }, [selectionProcessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateRow = (index: number, patch: Partial<TierRow>) => {
    setRows((previous) => previous.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setErrosLinha((e) => {
      const n = { ...e };
      delete n[index];
      return n;
    });
  };

  const resumo = useMemo(
    () =>
      rows
        .map((r) => ({ examsCount: Number(r.examsCount), unitTotalPrice: numero(r.unitTotalPrice) }))
        .filter((t) => Number.isInteger(t.examsCount) && t.examsCount >= 1 && t.examsCount <= 4 && Number.isFinite(t.unitTotalPrice) && t.unitTotalPrice > 0)
        .sort((a, b) => a.examsCount - b.examsCount),
    [rows],
  );

  const save = async () => {
    setErroGeral(null);
    setErrosLinha({});
    const parsed = rows.map((row) => ({ examsCount: Number(row.examsCount), unitTotalPrice: numero(row.unitTotalPrice) }));

    if (parsed.length === 0) {
      setErroGeral({ msg: "Cadastre ao menos a faixa de 1 liga.", codigo: "DADG-CLM-013" });
      return;
    }
    const invalidas: Record<number, string> = {};
    parsed.forEach((t, i) => {
      if (!Number.isInteger(t.examsCount) || t.examsCount < 1 || t.examsCount > 4 || !Number.isFinite(t.unitTotalPrice) || t.unitTotalPrice <= 0) invalidas[i] = "Use quantidade de 1 a 4 ligas e valor maior que zero.";
    });
    if (Object.keys(invalidas).length) {
      setErrosLinha(invalidas);
      setErroGeral({ msg: "A quantidade deve ser um inteiro de 1 a 4 e o valor deve ser maior que zero.", codigo: "DADG-CLM-012" });
      return;
    }
    if (new Set(parsed.map((t) => t.examsCount)).size !== parsed.length) {
      const vistos = new Set<number>();
      const rep: Record<number, string> = {};
      parsed.forEach((t, i) => {
        if (vistos.has(t.examsCount)) rep[i] = "Quantidade repetida.";
        vistos.add(t.examsCount);
      });
      setErrosLinha(rep);
      setErroGeral({ msg: "Há duas faixas com a mesma quantidade de ligas.", codigo: "DADG-CLM-012" });
      return;
    }

    setSaving(true);
    try {
      await clamApi(rota(selectionProcessId), { method: "PUT", json: { pricingTiers: parsed } }, ["Falha ao salvar as faixas de preço.", "DADG-CLM-110"]);
      await load();
      toast.ok("Tabela de preços salva.", "Vale para as próximas inscrições. As já pagas não mudam.");
    } catch (e) {
      toast.falhou("Não foi possível salvar a tabela de preços", e, { rotulo: "Tentar de novo", aoClicar: () => void save() });
    } finally {
      setSaving(false);
    }
  };

  if (erroCarregar) return <ErroCarregar titulo="Não foi possível carregar as faixas" texto={`${erroCarregar.msg} Os preços não mudaram.`} codigo={erroCarregar.codigo || "DADG-CLM-109"} aoTentar={() => void load()} />;
  if (loading && !rows.length) return <Esqueleto texto="Carregando faixas…" linhas={3} />;

  return (
    <div className="pilha pilha--6">
      {salvas === 0 ? (
        <ErroFaixa titulo="Nenhuma faixa cadastrada: as inscrições ficam bloqueadas." texto="Salve pelo menos a faixa de 1 liga para o candidato conseguir pagar." codigo="DADG-CLM-013" />
      ) : null}
      {erroGeral ? <ErroFaixa titulo="Não deu para salvar." texto={erroGeral.msg} codigo={erroGeral.codigo} /> : null}
      <div className="colunas" style={{ ["--lado" as string]: "340px" }}>
        <Cartao
          titulo="Faixas de preço"
          rodape={
            <>
              <span className="pequeno fraco cresce">Salvar troca a tabela inteira; faixa que sair da lista é apagada.</span>
              <Botao tipo="primario" icone="salvar" ocupado={saving} disabled={loading} onClick={() => void save()}>
                Salvar tabela
              </Botao>
            </>
          }
        >
          <p className="pequeno apoio" style={{ marginBottom: 14 }}>
            Valor total da inscrição conforme a quantidade de ligas escolhidas. Sem faixa exata, o sistema multiplica o valor de 1 liga.
          </p>
          <div>
            {rows.map((row, index) => {
              const v = numero(row.unitTotalPrice);
              const q = Number(row.examsCount);
              const previa = row.unitTotalPrice !== "" && Number.isFinite(v) ? `${moeda(v)}${q > 1 ? ` · ${moeda(v / q)} por liga` : q === 1 ? " por liga" : ""}` : undefined;
              const nome = row.examsCount ? ligas(q) : "sem quantidade";
              return (
                <div className="clam-faixa" key={index}>
                  <Campo rotulo="Quantidade de ligas" erro={errosLinha[index] ? <ErroCampo msg={errosLinha[index]} c="DADG-CLM-012" /> : undefined}>
                    <Selecao value={row.examsCount} onChange={(e) => updateRow(index, { examsCount: e.target.value })} aria-invalid={!!errosLinha[index] || undefined}>
                      <option value="">Escolha</option>
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </Selecao>
                  </Campo>
                  <Campo rotulo="Valor total" ajuda={previa}>
                    <div className="entrada-prefixo">
                      <span>R$</span>
                      <Entrada type="number" min={0.01} step="0.01" inputMode="decimal" className="num" placeholder="0,00" value={row.unitTotalPrice} erro={!!errosLinha[index]} onChange={(e) => updateRow(index, { unitTotalPrice: e.target.value })} />
                    </div>
                  </Campo>
                  <Botao so tipo="fantasma" icone="excluir" onClick={() => setRows((p) => p.filter((_, i) => i !== index))}>
                    {`Remover faixa de ${nome}`}
                  </Botao>
                </div>
              );
            })}
            <div style={{ paddingTop: 14 }}>
              <Botao pequeno icone="adicionar" onClick={() => setRows((p) => [...p, { examsCount: "", unitTotalPrice: "" }])}>
                Adicionar faixa
              </Botao>
            </div>
          </div>
        </Cartao>
        <div className="pilha fixo-topo">
          <Cartao titulo="Quanto o candidato paga" corpo="">
            {resumo.length ? (
              <Tabela<Faixa>
                colunas={[
                  { titulo: "Escolhe", celCls: "cel-titulo", celula: (f) => ligas(f.examsCount) },
                  { titulo: "Paga", cls: "direita", celCls: "direita cel-canto num medio", celula: (f) => moeda(f.unitTotalPrice) },
                ]}
                linhas={resumo}
                chave={(f) => String(f.examsCount)}
              />
            ) : (
              <p className="pequeno fraco" style={{ padding: 16 }}>Sem faixa, ninguém consegue pagar a inscrição.</p>
            )}
          </Cartao>
          <Aviso tipo="info">Sem faixa para uma quantidade, o sistema multiplica o valor de 1 liga. A faixa de 1 liga é obrigatória.</Aviso>
          <Aviso icone="pagamentos">Inscrições já pagas não mudam de valor.</Aviso>
        </div>
      </div>
    </div>
  );
}
