"use client";
// Certificados do evento (antes "Gerenciar certificados" em modal): tabela com seleção e barra de ações em lote
// (trocar texto, trocar cor, restaurar, excluir). Mesma rota e mesmos lotes de 2000 do v1.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { AreaTexto, Aviso, Botao, BotaoLink, Busca, Chave, ConfirmarFrase, Dialogo, Etiqueta, Icone, Marcar, Segmentado, Tabela } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";

type CorCampo = "styleFrontTopperText" | "styleNameText" | "styleFrontBottomText";
type ModoCor = "keep" | "reset" | "color";
type TextoCampo = "frontTopperText" | "frontBottomText";
type Linha = {
  _id: string;
  ownerName: string;
  isReady?: boolean;
  revokedAt?: string;
  purgeAfter?: string;
  styleOverrides?: Partial<Record<CorCampo, { color?: string }>>;
  frontTopperText?: string;
  frontBottomText?: string;
};

const TEXTOS: { k: TextoCampo; rotulo: string; dica: string }[] = [
  { k: "frontTopperText", rotulo: "texto de cima", dica: "Vem antes do nome do participante." },
  { k: "frontBottomText", rotulo: "texto de baixo", dica: "Vem depois do nome do participante." },
];
const CORES: { k: CorCampo; rotulo: string }[] = [
  { k: "styleFrontTopperText", rotulo: "Texto superior" },
  { k: "styleNameText", rotulo: "Nome" },
  { k: "styleFrontBottomText", rotulo: "Texto inferior" },
];
const LOTE = 2000;
const SITE = "https://www.dadg.com.br/certificados/meuCertificado/";
const HEX = /^#[0-9a-fA-F]{6}$/;
const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const dia = (v: string) => new Intl.DateTimeFormat("pt-BR").format(new Date(v));
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

// Texto que mais aparece, para servir de ponto de partida.
const maisComum = (linhas: Linha[], k: TextoCampo) => {
  const c = new Map<string, number>();
  linhas.forEach((l) => l[k] && c.set(l[k] as string, (c.get(l[k] as string) || 0) + 1));
  let melhor = "";
  let n = 0;
  c.forEach((q, t) => {
    if (q > n) {
      melhor = t;
      n = q;
    }
  });
  return { texto: melhor, distintos: c.size };
};

export default function CertificadosEvento({ eventoId, evento }: { eventoId: string; evento: Pick<IEventCertificate, "eventName" | CorCampo> }) {
  const endpoint = `/api/v1/admin/events/${eventoId}/certificates`;
  const toast = useToast();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [verExcluidos, setVerExcluidos] = useState(true);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [andamento, setAndamento] = useState<{ titulo: string; feitos: number; total: number } | null>(null);
  const [dlg, setDlg] = useState<"texto" | "cor" | "excluir" | null>(null);
  const [textos, setTextos] = useState<Record<TextoCampo, { trocar: boolean; valor: string }>>({ frontTopperText: { trocar: false, valor: "" }, frontBottomText: { trocar: false, valor: "" } });
  const [cores, setCores] = useState<Record<CorCampo, { modo: ModoCor; valor: string }>>(() => {
    const ini = (k: CorCampo) => {
      const c = evento[k]?.color;
      return { modo: "keep" as ModoCor, valor: typeof c === "string" && HEX.test(c) ? c : "#000000" };
    };
    return { styleFrontTopperText: ini("styleFrontTopperText"), styleNameText: ini("styleNameText"), styleFrontBottomText: ini("styleFrontBottomText") };
  });

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await fetch(endpoint, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(d.error || "Não foi possível carregar os certificados.");
        return;
      }
      const l: Linha[] = d.certificates || [];
      setLinhas(l);
      const ids = new Set(l.map((c) => c._id));
      setSel((s) => new Set(Array.from(s).filter((id) => ids.has(id))));
    } catch {
      setErro("Não foi possível carregar os certificados.");
    }
  }, [endpoint]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const filtradas = useMemo(() => {
    const t = norm(busca.trim());
    return (linhas || []).filter((c) => (verExcluidos || !c.revokedAt) && norm(c.ownerName || "").includes(t));
  }, [linhas, busca, verExcluidos]);
  const selecionadas = (linhas || []).filter((c) => sel.has(c._id));
  const selExcluidas = selecionadas.filter((c) => c.revokedAt);
  const selAtivas = selecionadas.filter((c) => !c.revokedAt);
  const todasMarcadas = filtradas.length > 0 && filtradas.every((c) => sel.has(c._id));
  const algumaMarcada = filtradas.some((c) => sel.has(c._id));
  const fonteTexto = selecionadas.length ? selecionadas : linhas || [];

  const marcarTodas = () =>
    setSel((s) => {
      const n = new Set(s);
      filtradas.forEach((c) => (todasMarcadas ? n.delete(c._id) : n.add(c._id)));
      return n;
    });
  const marcar = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const rodar = async (
    acao: "revoke" | "restore" | "colors" | "texts",
    ids: string[],
    feito: string,
    titulo: string,
    extra?: { colors: Partial<Record<CorCampo, string | null>> } | { texts: Partial<Record<TextoCampo, string>> },
    desfazer?: () => void,
  ) => {
    setAndamento({ titulo, feitos: 0, total: ids.length });
    let afetados = 0;
    let pulados = 0;
    try {
      for (let i = 0; i < ids.length; i += LOTE) {
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: acao, certificateIds: ids.slice(i, i + LOTE), ...extra }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          toast.erro(`${titulo.replace("…", "")} parou no meio`, {
            texto: `${d.error || "Erro ao aplicar a ação."}${afetados ? ` (${afetados} já foram afetados antes do erro)` : ""}. Tente de novo: só o que falta é alterado.`,
            codigo: "DADG-CRT-104",
          });
          return;
        }
        afetados += Number(d.affected) || 0;
        pulados += Number(d.skipped) || 0;
        setAndamento({ titulo, feitos: Math.min(ids.length, i + LOTE), total: ids.length });
      }
      if (pulados)
        toast.erro(`${afetados} restaurado(s), ${pulados} não restaurado(s)`, {
          texto: `${plural(pulados, "não restaurado", "não restaurados")}: o inscrito já tem outro certificado.`,
          codigo: "DADG-CRT-001",
        });
      else toast.ok(`${plural(afetados, "certificado", "certificados")} ${feito}`, acao === "revoke" ? "Ficam restauráveis por 7 dias." : undefined, desfazer ? { rotulo: "Desfazer", aoClicar: desfazer } : undefined);
    } catch {
      toast.erro("Falha de conexão ao aplicar a ação.", {
        texto: afetados ? `${afetados} já foram afetados antes da falha. Confira a internet e tente de novo.` : "Nenhum certificado foi alterado. Confira a internet e tente de novo.",
        codigo: "DADG-CRT-105",
      });
    } finally {
      setAndamento(null);
      await carregar();
    }
  };

  const corPayload: Partial<Record<CorCampo, string | null>> = {};
  CORES.forEach(({ k }) => {
    if (cores[k].modo === "color") corPayload[k] = cores[k].valor;
    if (cores[k].modo === "reset") corPayload[k] = null;
  });
  const textoPayload: Partial<Record<TextoCampo, string>> = {};
  TEXTOS.forEach(({ k }) => {
    if (textos[k].trocar) textoPayload[k] = textos[k].valor;
  });
  const textoVazio = TEXTOS.some(({ k }) => textos[k].trocar && !textos[k].valor.trim());
  const n = sel.size;

  if (erro && !linhas) return <ErroCarregar titulo="Não foi possível carregar os certificados." texto={`${erro} Nenhum certificado foi alterado.`} codigo="DADG-CRT-103" aoTentar={carregar} />;
  if (!linhas) return <Esqueleto texto="Carregando certificados…" linhas={6} />;
  if (!linhas.length)
    return (
      <Vazio
        icone="certificados"
        titulo="Nenhum certificado gerado para este evento."
        texto="Os certificados aparecem aqui quando forem liberados pela presença, emitidos um a um ou por planilha."
        acoes={
          <>
            <BotaoLink href={`/createCertificate/create/${eventoId}`}>Emitir certificados</BotaoLink>
            <BotaoLink href={`/todosEventos/${eventoId}/presenca`} tipo="primario" icone="certificados">
              Liberar pela presença
            </BotaoLink>
          </>
        }
      />
    );

  return (
    <>
      <div className="filtros">
        <Busca valor={busca} aoMudar={setBusca} ph="Buscar por nome" />
        <span className="cresce" />
        <Chave ligada={verExcluidos} aoMudar={setVerExcluidos}>
          Mostrar excluídos
        </Chave>
        <span className="pequeno fraco">{plural(linhas.length, "certificado", "certificados")}</span>
      </div>
      {!filtradas.length ? (
        <Vazio
          titulo="Nenhum certificado encontrado para essa busca."
          texto={busca ? `Ninguém com “${busca}” entre os ${linhas.length} certificados deste evento.` : "Nenhum certificado ativo. Ligue Mostrar excluídos para ver os excluídos."}
          acoes={busca ? <Botao onClick={() => setBusca("")}>Limpar busca</Botao> : undefined}
        />
      ) : (
        <Tabela
          linhas={filtradas}
          chave={(c) => c._id}
          linhaCls={(c) => `${sel.has(c._id) ? "selecionada" : ""}${c.revokedAt ? " apagada" : ""}`}
          topo={
            n ? (
              <div className="barra-selecao">
                <strong>{plural(n, "selecionado", "selecionados")}</strong>
                <Botao
                  pequeno
                  icone="texto"
                  onClick={() => {
                    setTextos((t) => ({
                      frontTopperText: { ...t.frontTopperText, valor: t.frontTopperText.valor || maisComum(fonteTexto, "frontTopperText").texto },
                      frontBottomText: { ...t.frontBottomText, valor: t.frontBottomText.valor || maisComum(fonteTexto, "frontBottomText").texto },
                    }));
                    setDlg("texto");
                  }}
                >
                  Trocar texto
                </Botao>
                <Botao pequeno icone="cor" onClick={() => setDlg("cor")}>
                  Trocar cor
                </Botao>
                <Botao
                  pequeno
                  icone="restaurar"
                  disabled={!selExcluidas.length}
                  onClick={() => void rodar("restore", selExcluidas.map((c) => c._id), "restaurados", "Restaurando certificados…")}
                >
                  Restaurar ({selExcluidas.length})
                </Botao>
                <Botao pequeno tipo="perigo-leve" icone="excluir" disabled={!selAtivas.length} onClick={() => setDlg("excluir")}>
                  Excluir ({selAtivas.length})
                </Botao>
              </div>
            ) : undefined
          }
          colunas={[
            {
              titulo: <Marcar marcado={todasMarcadas ? true : algumaMarcada ? "mixed" : false} aoMudar={marcarTodas} rotulo={`Selecionar todos (${filtradas.length})`} />,
              cls: "col-marcar",
              celCls: "col-marcar",
              celula: (c) => <Marcar marcado={sel.has(c._id)} aoMudar={() => marcar(c._id)} rotulo={`Selecionar ${c.ownerName}`} />,
            },
            {
              titulo: "Participante",
              celCls: "cel-titulo",
              celula: (c) => {
                const propria = c.styleOverrides?.styleNameText?.color;
                return (
                  <>
                    {c.revokedAt ? (
                      <span className="principal">{c.ownerName}</span>
                    ) : (
                      <a className="principal" href={`${SITE}${c._id}`} target="_blank" rel="noopener noreferrer" title="Abrir o certificado como o aluno vê (nova aba)">
                        {c.ownerName}
                      </a>
                    )}
                    {propria ? (
                      <span className="cor-propria" title={`Cor própria do nome: ${propria}`}>
                        <span className="amostra" style={{ background: propria }} />
                        cor própria no nome
                      </span>
                    ) : null}
                  </>
                );
              },
            },
            {
              titulo: "Status",
              celCls: "cel-canto",
              celula: (c) => (c.revokedAt ? <Etiqueta tipo="perigo">Excluído</Etiqueta> : c.isReady === false ? <Etiqueta>Rascunho</Etiqueta> : <Etiqueta tipo="ok">Liberado</Etiqueta>),
            },
            {
              titulo: "Situação",
              rotulo: "Situação",
              celula: (c) => (c.revokedAt ? <span className="pequeno fraco">{c.purgeAfter ? `apaga de vez em ${dia(c.purgeAfter)}` : "na lixeira"}</span> : <span className="pequeno fraco">ativo</span>),
            },
            {
              titulo: "",
              cls: "col-acoes",
              celCls: "col-acoes",
              celula: (c) =>
                c.revokedAt ? null : (
                  <a className="botao botao--fantasma botao--pequeno botao--icone" href={`${SITE}${c._id}`} target="_blank" rel="noopener noreferrer" title="Ver no site" aria-label={`Ver o certificado de ${c.ownerName} no site`}>
                    <Icone nome="olho" />
                  </a>
                ),
            },
          ]}
          rodape={
            <>
              <span>
                {filtradas.length} de {linhas.length} certificados
              </span>
              <span className="pequeno fraco">Para trocar em todos, marque a caixa do cabeçalho.</span>
            </>
          }
        />
      )}

      <Dialogo
        aberto={dlg === "texto"}
        aoFechar={() => setDlg(null)}
        icone="texto"
        largo
        titulo={`Trocar o texto de ${plural(n, "certificado", "certificados")}`}
        texto="Marque o que vai mudar. O que não for marcado fica como está em cada certificado."
        rodape={
          <>
            <Botao onClick={() => setDlg(null)}>Voltar</Botao>
            <Botao
              tipo="primario"
              disabled={!Object.keys(textoPayload).length || textoVazio}
              onClick={() => {
                setDlg(null);
                void rodar("texts", Array.from(sel), "com o texto trocado", "Trocando o texto…", { texts: textoPayload });
              }}
            >
              Sim, trocar o texto
            </Botao>
          </>
        }
      >
        {TEXTOS.map(({ k, rotulo, dica }) => {
          const { distintos } = maisComum(fonteTexto, k);
          return (
            <div key={k} className="pilha" style={{ gap: 8 }}>
              <Marcar marcado={textos[k].trocar} aoMudar={(v) => setTextos((t) => ({ ...t, [k]: { ...t[k], trocar: v } }))}>
                Trocar o {rotulo}
              </Marcar>
              {textos[k].trocar ? <AreaTexto rows={3} maxLength={3000} aria-label={rotulo} value={textos[k].valor} onChange={(e) => setTextos((t) => ({ ...t, [k]: { trocar: true, valor: e.target.value } }))} /> : null}
              <span className="campo__ajuda">
                {dica}
                {textos[k].trocar && distintos > 1 ? ` Os certificados escolhidos têm ${distintos} textos diferentes aqui; todos vão ficar com o texto acima.` : ""}
              </span>
            </div>
          );
        })}
        <Aviso tipo="atencao" icone="alerta">
          <strong>Confirme:</strong> o texto de {plural(n, "certificado", "certificados")} muda na hora no site, no PDF e no perfil do aluno. O texto antigo fica guardado no histórico.
        </Aviso>
      </Dialogo>

      <Dialogo
        aberto={dlg === "cor"}
        aoFechar={() => setDlg(null)}
        icone="cor"
        largo
        titulo={`Trocar a cor de ${plural(n, "certificado", "certificados")}`}
        texto="Para cada parte do texto, escolha manter, voltar à cor do evento ou usar uma cor nova."
        rodape={
          <>
            <Botao onClick={() => setDlg(null)}>Cancelar</Botao>
            <Botao
              tipo="primario"
              disabled={!Object.keys(corPayload).length}
              onClick={() => {
                setDlg(null);
                void rodar("colors", Array.from(sel), "com cores atualizadas", "Trocando as cores…", { colors: corPayload });
              }}
            >
              Aplicar cores em {n}
            </Botao>
          </>
        }
      >
        {CORES.map(({ k, rotulo }) => (
          <div key={k} className="troca-cor">
            <span className="medio">{rotulo}</span>
            <Segmentado
              itens={[
                { valor: "keep", rotulo: "Manter" },
                { valor: "reset", rotulo: "Cor do evento" },
                { valor: "color", rotulo: "Cor nova" },
              ]}
              valor={cores[k].modo}
              aoMudar={(m) => setCores((c) => ({ ...c, [k]: { ...c[k], modo: m } }))}
            />
            {cores[k].modo === "color" ? (
              <span className="cor-amostra">
                <input type="color" aria-label={`Cor do ${rotulo.toLowerCase()}`} value={cores[k].valor} onChange={(e) => setCores((c) => ({ ...c, [k]: { ...c[k], valor: e.target.value } }))} />
                <span className="mono">{cores[k].valor.toUpperCase()}</span>
              </span>
            ) : (
              <span className="pequeno fraco">{cores[k].modo === "reset" ? "volta à cor do evento" : "cada um fica como está"}</span>
            )}
          </div>
        ))}
        <p className="pequeno fraco" style={{ margin: 0 }}>
          Para mudar a cor de todos, inclusive dos certificados que ainda vão ser emitidos, use o Editor visual do evento.
        </p>
      </Dialogo>

      <ConfirmarFrase
        aberto={dlg === "excluir"}
        aoFechar={() => setDlg(null)}
        titulo={`Excluir ${plural(selAtivas.length, "certificado", "certificados")}?`}
        texto="Eles saem do site, do PDF e do perfil dos alunos agora. Vão para a lixeira por 7 dias e dá para restaurar nesse prazo; depois são apagados de vez, junto com os pedidos de vínculo deles."
        frase={`EXCLUIR ${selAtivas.length} CERTIFICADOS`}
        botao="Excluir"
        aoConfirmar={() => {
          const ids = selAtivas.map((c) => c._id);
          setDlg(null);
          void rodar("revoke", ids, "excluídos", "Excluindo certificados…", undefined, () => void rodar("restore", ids, "restaurados", "Restaurando certificados…"));
        }}
      >
        <Aviso tipo="atencao" icone="alerta">
          Nos de inscritos, a presença volta a poder ser editada e um novo Liberar certificados pode emitir outro. Para impedir, remova a presença na Lista de presença.
        </Aviso>
      </ConfirmarFrase>

      <Dialogo
        aberto={!!andamento}
        aoFechar={() => undefined}
        icone="atualizar"
        titulo={andamento?.titulo || ""}
        texto="Não feche esta janela: os botões voltam quando terminar."
        rodape={
          <Botao tipo="primario" ocupado disabled>
            Aplicando…
          </Botao>
        }
      >
        {andamento ? (
          <div className="pilha" style={{ gap: 8 }}>
            <div className="linha linha--entre">
              <span className="medio">
                {andamento.feitos} de {andamento.total}
              </span>
              <span className="pequeno fraco num">{Math.round((andamento.feitos / Math.max(1, andamento.total)) * 100)}%</span>
            </div>
            <div className="progresso">
              <i style={{ width: `${(andamento.feitos / Math.max(1, andamento.total)) * 100}%` }} />
            </div>
          </div>
        ) : null}
      </Dialogo>
    </>
  );
}
