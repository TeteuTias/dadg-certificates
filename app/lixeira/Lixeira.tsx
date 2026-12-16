"use client";
// Lixeira geral de 7 dias: filtro por tipo, quem apagou e quando; restaurar (um ou vários), Apagar agora e Esvaziar
// (só administrador, com a frase digitada).
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Avatar, Aviso, AbasBotao, Botao, Busca, ConfirmarFrase, Etiqueta, Icone, Marcar, Numeros, Paginacao, Selecao, Tabela, TopoPagina, dataBR, numBR, type Coluna } from "@/components/v2/ui";
import { ErroCarregar, Vazio } from "@/components/v2/estados";
import type { NomeIcone } from "@/components/v2/sprite";

type Item = { id: string; tipo: string; rotulo: string; titulo: string; apagadoPor: string; apagadoEm: string; purgeAfter: string; extra?: string };
type Resposta = { itens: Item[]; dias: number; tipos: { id: string; rotulo: string }[] };

const ICONE: Record<string, NomeIcone> = {
  certificado: "certificados",
  evento: "eventos",
  modelo: "modelos",
  assinatura: "assinatura",
  post: "blog",
  liga: "clam",
  aviso: "agendar",
  equipe: "equipe",
};
// Nome do grupo nas abas (plural), na ordem da maquete.
const GRUPO: Record<string, string> = {
  certificado: "Certificados",
  evento: "Eventos",
  modelo: "Modelos",
  assinatura: "Assinaturas",
  post: "Blog",
  liga: "CLAM",
  aviso: "Avisos agendados",
  equipe: "Acessos da equipe",
};
const ORDEM = Object.keys(GRUPO);
const POR_PAGINA = 25;
const DIA = 86_400_000;

const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Dias de calendário até sumir (0 = some hoje). */
const diasAte = (p: string) => Math.max(0, Math.round((inicioDia(new Date(p)) - inicioDia(new Date())) / DIA));
const hora = (d: string) => new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const quandoCurto = (d: string) => `${new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora(d)}`;
const curto = (n: string) => {
  if (!n || n === "—") return "—";
  if (n.includes("@")) return n.split("@")[0];
  const p = n.split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : n;
};

function SomeEm({ item }: { item: Item }) {
  const d = diasAte(item.purgeAfter);
  if (d === 0)
    return (
      <>
        <Etiqueta tipo="perigo" icone="relogio">
          Some hoje
        </Etiqueta>
        <span className="sub some-hora">às {hora(item.purgeAfter)}</span>
      </>
    );
  if (d === 1)
    return (
      <Etiqueta tipo="atencao" icone="relogio">
        Some amanhã
      </Etiqueta>
    );
  return <Etiqueta>Some em {d} dias</Etiqueta>;
}

export default function Lixeira() {
  const toast = useToast();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const [tipo, setTipo] = useState("tudo");
  const [busca, setBusca] = useState("");
  const [quem, setQuem] = useState("");
  const [quando, setQuando] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(1);
  const [apagar, setApagar] = useState<Item[] | null>(null);
  const [esvaziar, setEsvaziar] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      setDados(await api<Resposta>("/api/v2/lixeira"));
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-LIX-101");
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const itens = useMemo(() => dados?.itens || [], [dados]);
  const pessoas = useMemo(() => [...new Set(itens.map((i) => i.apagadoPor).filter((p) => p && p !== "—"))].sort(), [itens]);
  const contagem = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of itens) c[i.tipo] = (c[i.tipo] || 0) + 1;
    return c;
  }, [itens]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const agora = Date.now();
    return itens
      .filter((i) => tipo === "tudo" || i.tipo === tipo)
      .filter((i) => !quem || i.apagadoPor === quem)
      .filter((i) => !quando || (quando === "hoje" ? inicioDia(new Date(i.apagadoEm)) === inicioDia(new Date()) : agora - +new Date(i.apagadoEm) <= Number(quando) * DIA))
      .filter((i) => !q || `${i.titulo} ${i.extra || ""} ${i.rotulo}`.toLowerCase().includes(q))
      .sort((a, b) => +new Date(a.purgeAfter) - +new Date(b.purgeAfter));
  }, [itens, tipo, quem, quando, busca]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pag = Math.min(pagina, totalPaginas);
  const visiveis = filtrados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA);
  const selecionados = itens.filter((i) => sel.has(i.id));

  const somemHoje = itens.filter((i) => diasAte(i.purgeAfter) === 0).length;
  const domingo = new Date();
  domingo.setDate(domingo.getDate() + ((7 - domingo.getDay()) % 7));
  const somemSemana = itens.filter((i) => inicioDia(new Date(i.purgeAfter)) <= inicioDia(domingo)).length;
  const nTipos = Object.keys(contagem).length;

  const marcar = (id: string, v: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  const todosVisiveis = visiveis.length > 0 && visiveis.every((i) => sel.has(i.id));
  const algunsVisiveis = visiveis.some((i) => sel.has(i.id));

  async function restaurar(lista: Item[]) {
    setOcupado("restaurar");
    let feitos = 0;
    for (const it of lista) {
      try {
        await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: it.id } });
        feitos++;
      } catch (e) {
        toast.erro("Não foi possível restaurar", {
          texto: `${it.titulo} continua na lixeira. ${erroDe(e).mensagem}`,
          codigo: erroDe(e).codigo || "DADG-LIX-102",
          acao: { rotulo: "Tentar de novo", aoClicar: () => restaurar([it]) },
        });
        break;
      }
    }
    setOcupado(null);
    setSel(new Set());
    if (feitos === 1 && lista.length === 1) toast.ok(`${lista[0].rotulo} restaurado`, `“${lista[0].titulo}” voltou para o lugar de onde saiu, com o mesmo link e código.`);
    else if (feitos > 0) toast.ok(`${numBR(feitos)} itens restaurados`, "Voltaram para o lugar de onde saíram, com o mesmo link e código.");
    carregar();
  }

  async function confirmarApagar() {
    if (!apagar) return;
    setOcupado("apagar");
    let feitos = 0;
    for (const it of apagar) {
      try {
        await api("/api/v2/lixeira/apagar", { method: "POST", json: { id: it.id, frase: "APAGAR" } });
        feitos++;
      } catch (e) {
        toast.erro("Não foi possível apagar", { texto: `${it.titulo} continua na lixeira. ${erroDe(e).mensagem}`, codigo: erroDe(e).codigo || "DADG-LIX-103" });
        break;
      }
    }
    setOcupado(null);
    setApagar(null);
    setSel(new Set());
    if (feitos) toast.ok(feitos === 1 ? "Apagado de vez" : `${numBR(feitos)} itens apagados de vez`, "Fica registrado no Histórico quem apagou e quando.");
    carregar();
  }

  async function confirmarEsvaziar() {
    setOcupado("esvaziar");
    try {
      const r = await api<{ itens: number; certificados: number }>("/api/v2/lixeira/esvaziar", { method: "POST", json: { frase: "ESVAZIAR LIXEIRA" } });
      toast.ok("Lixeira esvaziada", `${numBR((r.itens || 0) + (r.certificados || 0))} itens foram apagados de vez.`);
      setEsvaziar(false);
      setSel(new Set());
      carregar();
    } catch (e) {
      toast.falhou("Não foi possível esvaziar a lixeira", e);
    } finally {
      setOcupado(null);
    }
  }

  const colunas: Coluna<Item>[] = [
    {
      titulo: <Marcar rotulo="Selecionar todos desta página" marcado={todosVisiveis ? true : algunsVisiveis ? "mixed" : false} aoMudar={(v) => setSel((s) => { const n = new Set(s); for (const i of visiveis) if (v) n.add(i.id); else n.delete(i.id); return n; })} />,
      cls: "col-marcar",
      celula: (i) => <Marcar rotulo={`Selecionar ${i.titulo}`} marcado={sel.has(i.id)} aoMudar={(v) => marcar(i.id, v)} />,
    },
    {
      titulo: "Item",
      celCls: "cel-titulo",
      celula: (i) => (
        <div className="item-lixo">
          <span className="lista__icone">
            <Icone nome={ICONE[i.tipo] || "arquivo"} tam={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <span className="principal">{i.tipo === "certificado" ? `Certificado de ${i.titulo}` : i.titulo}</span>
            {i.extra ? <span className="sub">{i.extra}</span> : null}
            <div className="meta-movel so-celular">
              {i.rotulo} · {i.apagadoPor === "—" ? "" : `por ${curto(i.apagadoPor)}, `}
              {quandoCurto(i.apagadoEm)}
            </div>
          </div>
        </div>
      ),
    },
    { titulo: "Tipo", rotulo: "Tipo", celula: (i) => <span className="apoio">{i.rotulo}</span> },
    {
      titulo: "Quem apagou",
      rotulo: "Quem apagou",
      celula: (i) =>
        i.apagadoPor === "—" ? (
          <span className="fraco" title="Quem retirou o certificado fica no Histórico de modificações">
            ver no Histórico
          </span>
        ) : (
          <span className="linha quem" title={i.apagadoPor}>
            <Avatar nome={curto(i.apagadoPor)} />
            <span>{curto(i.apagadoPor)}</span>
          </span>
        ),
    },
    { titulo: "Quando", rotulo: "Quando", celula: (i) => <span className="num" title={dataBR(i.apagadoEm, true)}>{quandoCurto(i.apagadoEm)}</span> },
    { titulo: "Some em", celCls: "cel-canto", celula: (i) => <SomeEm item={i} /> },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (i) => (
        <div className="linha">
          <Botao pequeno icone="restaurar" ocupado={ocupado === "restaurar" && sel.size === 0} disabled={!!ocupado} onClick={() => restaurar([i])}>
            Restaurar
          </Botao>
          <button className="botao botao--pequeno botao--fantasma apagar-agora" type="button" title="Apagar agora (só administrador)" disabled={!!ocupado} onClick={() => setApagar([i])}>
            <Icone nome="excluir" />
            <span>Apagar agora</span>
          </button>
        </div>
      ),
    },
  ];

  const barra = (cls: string) =>
    sel.size ? (
      <div className={`barra-selecao ${cls}`}>
        <strong>{numBR(sel.size)} selecionados</strong>
        <Botao pequeno tipo="fantasma" onClick={() => setSel(new Set())}>
          Limpar seleção
        </Botao>
        <Botao pequeno tipo="perigo-leve" icone="excluir" disabled={!!ocupado} onClick={() => setApagar(selecionados)}>
          Apagar agora
        </Botao>
        <Botao pequeno tipo="primario" icone="restaurar" ocupado={ocupado === "restaurar"} onClick={() => restaurar(selecionados)}>
          Restaurar selecionados
        </Botao>
      </div>
    ) : null;

  const abas = [{ valor: "tudo", rotulo: "Tudo", n: itens.length }, ...ORDEM.filter((t) => contagem[t]).map((t) => ({ valor: t, rotulo: GRUPO[t], n: contagem[t] }))];
  const filtrando = !!(busca || quem || quando || tipo !== "tudo");

  // resumo por tipo no diálogo de Esvaziar
  const resumo = ORDEM.filter((t) => contagem[t]).map((t) => [contagem[t], GRUPO[t].toLowerCase()] as const);

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Lixeira"
        trilha={[["Painel", "/"], ["Lixeira"]]}
        aoLado={
          <Etiqueta tipo="contorno" icone="relogio">
            Guarda por {dados?.dias || 7} dias
          </Etiqueta>
        }
        desc={`Tudo o que é apagado no painel fica aqui por ${dados?.dias || 7} dias e pode ser restaurado. Depois disso, some de vez. Apagar agora e Esvaziar são só para administrador.`}
        acoes={
          <Botao tipo="perigo-leve" icone="excluir" title="Só administrador" disabled={!itens.length} onClick={() => setEsvaziar(true)}>
            Esvaziar lixeira
          </Botao>
        }
      />

      {erro !== undefined ? (
        <ErroCarregar texto="A lixeira não carregou. Os itens continuam guardados e nada foi apagado." codigo={erro} aoTentar={carregar} />
      ) : !dados ? (
        <EsqueletoLixeira />
      ) : !itens.length ? (
        <Vazio
          icone="lixeira"
          titulo="A lixeira está vazia"
          texto={
            <>
              Tudo o que for apagado no painel fica aqui por {dados.dias} dias, e dá para restaurar nesse tempo. Depois disso, some de vez.
              <span className="pequeno fraco" style={{ display: "block", marginTop: 4 }}>
                Vale para certificados, eventos, modelos, assinaturas, blog, CLAM, avisos agendados e acessos da equipe.
              </span>
            </>
          }
        />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={[
              { rotulo: "Itens na lixeira", valor: numBR(itens.length), nota: `de ${nTipos} ${nTipos === 1 ? "tipo" : "tipos diferentes"}`, icone: "lixeira" },
              { rotulo: "Somem hoje", valor: numBR(somemHoje), nota: "restaure a tempo", icone: "relogio", notaCls: somemHoje ? "alerta" : "" },
              { rotulo: "Somem esta semana", valor: numBR(somemSemana), nota: `até domingo, ${domingo.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`, icone: "agendar" },
            ]}
          />
          <Aviso tipo="info">Certificados excluídos já funcionavam assim no painel atual. Agora vale para tudo o que se apaga no painel.</Aviso>
          <div className="lixo">
            <AbasBotao
              itens={abas}
              ativa={tipo}
              aoMudar={(v) => {
                setTipo(v);
                setPagina(1);
              }}
            />
            <div className="filtros">
              <Busca valor={busca} aoMudar={(v) => (setBusca(v), setPagina(1))} ph="Buscar pelo nome do item" />
              <Selecao aria-label="Quem apagou" value={quem} onChange={(e) => (setQuem(e.target.value), setPagina(1))} style={{ width: "auto" }}>
                <option value="">Quem apagou: todos</option>
                {pessoas.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Selecao>
              <Selecao aria-label="Apagado em" value={quando} onChange={(e) => (setQuando(e.target.value), setPagina(1))} style={{ width: "auto" }}>
                <option value="">Apagado em: qualquer dia</option>
                <option value="hoje">Apagado hoje</option>
                <option value="3">Nos últimos 3 dias</option>
                <option value="7">Nos últimos 7 dias</option>
              </Selecao>
              <span className="cresce" />
              <span className="pequeno fraco linha" style={{ gap: 4 }}>
                <Icone nome="seta-baixo" tam={16} />
                Some primeiro
              </span>
            </div>
            {filtrados.length ? (
              <Tabela
                cls="lixo"
                colunas={colunas}
                linhas={visiveis}
                chave={(i) => i.id}
                linhaCls={(i) => `${sel.has(i.id) ? "selecionada" : ""}${diasAte(i.purgeAfter) === 0 ? " some-hoje" : ""}`}
                topo={barra("so-computador")}
                rodape={
                  <Paginacao
                    texto={`Mostrando ${numBR(visiveis.length)} de ${numBR(filtrados.length)} · restaurar devolve o item ao lugar de onde saiu, com o mesmo link e código`}
                    pagina={pag}
                    total={totalPaginas}
                    aoMudar={setPagina}
                  />
                }
              />
            ) : (
              <Vazio
                titulo={busca ? `Nada encontrado para “${busca}”` : "Nenhum item com estes filtros"}
                texto="Confira a grafia ou limpe os filtros."
                acoes={
                  filtrando ? (
                    <Botao
                      pequeno
                      onClick={() => {
                        setBusca("");
                        setQuem("");
                        setQuando("");
                        setTipo("tudo");
                      }}
                    >
                      Limpar filtros
                    </Botao>
                  ) : null
                }
              />
            )}
            {barra("barra-selecao--movel so-celular")}
          </div>
          <p className="pequeno fraco">
            Quem retirou um certificado fica registrado no <Link href="/historicoDeModificacoes">Histórico de modificações</Link>.
          </p>
        </div>
      )}

      <ConfirmarFrase
        aberto={!!apagar}
        aoFechar={() => !ocupado && setApagar(null)}
        titulo={apagar?.length === 1 ? `Apagar agora ${apagar[0].tipo === "certificado" ? `o certificado de ${apagar[0].titulo}` : `“${apagar[0].titulo}”`}?` : `Apagar agora ${apagar?.length || 0} itens?`}
        texto={`${apagar?.length === 1 ? "Ele sai" : "Eles saem"} da lixeira e ${apagar?.length === 1 ? "é apagado" : "são apagados"} de vez, sem esperar os ${dados?.dias || 7} dias.`}
        frase="APAGAR"
        botao="Apagar de vez"
        ocupado={ocupado === "apagar"}
        aoConfirmar={confirmarApagar}
      >
        <Aviso tipo="perigo" icone="alerta">
          <strong>Não tem volta.</strong> Depois de apagado, ninguém recupera: nem administrador, nem suporte. O código deixa de ser válido na verificação do site.
        </Aviso>
        <p className="pequeno fraco">Fica registrado no Histórico quem apagou e quando.</p>
      </ConfirmarFrase>

      <ConfirmarFrase
        aberto={esvaziar}
        aoFechar={() => !ocupado && setEsvaziar(false)}
        titulo="Esvaziar a lixeira?"
        texto={`Os ${numBR(itens.length)} itens são apagados de vez agora, sem esperar os ${dados?.dias || 7} dias.`}
        frase="ESVAZIAR LIXEIRA"
        botao="Esvaziar lixeira"
        ocupado={ocupado === "esvaziar"}
        aoConfirmar={confirmarEsvaziar}
      >
        <ul className="lista-tipos">
          {resumo.map(([n, t]) => (
            <li key={t}>
              <b>{numBR(n)}</b>
              {t}
            </li>
          ))}
        </ul>
        <Aviso tipo="perigo" icone="alerta">
          <strong>Não tem volta.</strong> Se algo aqui ainda puder ser útil, restaure antes de esvaziar.
        </Aviso>
      </ConfirmarFrase>
    </div>
  );
}

function EsqueletoLixeira() {
  return (
    <div className="pilha pilha--6" aria-busy="true" aria-label="Carregando">
      <div className="numeros numeros--compacto numeros--impar" style={{ ["--colunas" as string]: 3 }}>
        {[0, 1, 2].map((k) => (
          <div className="numero" key={k}>
            <span className="esqueleto" style={{ width: "40%" }} />
            <span className="esqueleto" style={{ width: "22%", height: 22, marginTop: 10 }} />
          </div>
        ))}
      </div>
      <div className="linha quebra" style={{ gap: 10 }}>
        {[0, 1, 2, 3, 4].map((k) => (
          <span key={k} className="esqueleto" style={{ width: 84, height: 24 }} />
        ))}
      </div>
      <div className="tabela-caixa" style={{ padding: 16 }}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <div key={k} className="linha" style={{ gap: 16, padding: "12px 0", borderBottom: "1px solid var(--borda)" }}>
            <span className="esqueleto" style={{ width: 28, height: 28, borderRadius: 6 }} />
            <span className="esqueleto" style={{ width: "30%" }} />
            <span className="esqueleto" style={{ width: "14%" }} />
            <span className="esqueleto" style={{ width: "12%" }} />
            <span className="esqueleto" style={{ width: "10%", marginLeft: "auto" }} />
          </div>
        ))}
      </div>
      <span className="pequeno fraco">Carregando a lixeira…</span>
    </div>
  );
}
