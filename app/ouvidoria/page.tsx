"use client";
// Ouvidoria: caixa de entrada em dois painéis (fila à esquerda, manifestação aberta à direita).
// Mesmas rotas do v1: GET /api/v1/admin/ouvidoria, PATCH /api/v1/admin/ouvidoria/[id] e GET .../[id]/anexo.
// Aceita ?q=<protocolo> (a busca Ctrl K manda para cá) e abre a manifestação encontrada.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AbasBotao, Aviso, AreaTexto, Avatar, Botao, Busca, Campo, Dialogo, Etiqueta, Icone, Selecao, TopoPagina, numBR, type TipoEtiqueta } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";
import { CATEGORIAS, NOTA_MAX, RESPOSTA_MAX, rotuloCategoria, rotuloStatus, rotuloTipo, STATUS, TIPOS, type Status } from "@/lib/ouvidoria";

type Item = {
  _id: string;
  protocolo: string;
  tipo: string;
  categoria: string;
  mensagem: string;
  anonimo: boolean;
  identificacao: { nome: string; email: string; turma: string } | null;
  status: Status;
  anexo: { id: string; nome: string; tipo: string; tamanho: number } | null;
  resposta: { texto: string; em: string; por?: string } | null;
  notaInterna?: { texto: string; em: string; por?: string } | null;
  historico: { status: Status; em: string; por?: string }[];
  criadaEm: string;
  atualizadaEm: string;
};
type Resposta = { data: Item[]; paginacao: { pagina: number; total: number; paginas: number }; abertas: number };
type Aba = "abertas" | "recebida" | "em_analise" | "respondida" | "encerrada" | "todas";

const PRAZO_DIAS = 7;
const DIA = 86_400_000;
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const diaMes = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", ...fuso });
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", ...fuso });
const recebidaEm = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("pt-BR", fuso)} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", ...fuso })}`;
};
const COR_TIPO: Record<string, TipoEtiqueta> = { reclamacao: "atencao", sugestao: "acento", elogio: "ok", denuncia: "perigo", solicitacao: "" };
const COR_STATUS: Record<Status, TipoEtiqueta> = { recebida: "", em_analise: "atencao", respondida: "ok", encerrada: "contorno" };
const aberta = (s: Status) => s === "recebida" || s === "em_analise";

/** Prazo de resposta (7 dias corridos) das manifestações abertas. */
function prazoDe(item: Item): { texto: string; cor: "" | "atencao" | "perigo"; fora: boolean; desde?: string } {
  if (!aberta(item.status)) {
    const ultimo = item.historico[item.historico.length - 1];
    return { texto: `${rotuloStatus(item.status)} em ${diaMes(ultimo?.em || item.atualizadaEm)}`, cor: "", fora: false };
  }
  const limite = new Date(item.criadaEm).getTime() + PRAZO_DIAS * DIA;
  const resta = Math.ceil((limite - Date.now()) / DIA);
  if (resta <= 0) {
    const ha = Math.max(1, -resta + 1);
    return { texto: `Fora do prazo há ${ha} ${ha === 1 ? "dia" : "dias"}`, cor: "perigo", fora: true, desde: diaMes(new Date(limite).toISOString()) };
  }
  return { texto: resta === 1 ? "Vence amanhã" : `Vence em ${resta} dias`, cor: resta <= 2 ? "atencao" : "", fora: false };
}

const RESPOSTAS_PRONTAS = [
  { titulo: "Certificado corrigido", area: "Certificados", texto: "Olá, {nome}! Corrigimos o seu certificado. Ele já aparece certo no site e no PDF. Obrigado por avisar." },
  { titulo: "Estorno encaminhado", area: "Financeiro", texto: "Olá! Encaminhamos o pedido de estorno do protocolo {protocolo} para a tesouraria. O prazo é de até 10 dias úteis." },
  { titulo: "Sugestão recebida", area: "Geral", texto: "Obrigado pela sugestão! Ela foi levada para a próxima reunião da diretoria." },
  { titulo: "Elogio: agradecimento", area: "Geral", texto: "Que bom saber! Vamos repassar o seu recado para quem organizou." },
  { titulo: "Precisamos de mais informações", area: "Geral", texto: "Para seguir com o seu pedido, precisamos de mais detalhes. Responda pelo formulário da ouvidoria citando o protocolo {protocolo}." },
];

/** Código do erro do PATCH (a rota v1 só devolve a mensagem). */
function codigoSalvar(mensagem: string, status: number) {
  if (status === 0 || status >= 500) return "DADG-OUV-102";
  if (status === 404) return "DADG-OUV-005";
  if (status === 403) return "DADG-OUV-006";
  if (/respondida/i.test(mensagem)) return "DADG-OUV-002";
  if (/^Resposta/i.test(mensagem)) return "DADG-OUV-003";
  if (/^Anota/i.test(mensagem)) return "DADG-OUV-004";
  if (/Andamento/i.test(mensagem)) return "DADG-OUV-001";
  return "DADG-OUV-102";
}

export default function OuvidoriaPagina() {
  return (
    <Suspense fallback={<div className="pagina pagina--larga"><Esqueleto texto="Carregando manifestações…" /></div>}>
      <Ouvidoria />
    </Suspense>
  );
}

function Ouvidoria() {
  const params = useSearchParams();
  const qUrl = params.get("q") || "";
  const [aba, setAba] = useState<Aba>(qUrl ? "todas" : "abertas");
  const [filtros, setFiltros] = useState({ tipo: "", categoria: "", protocolo: qUrl });
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<{ mensagem: string; codigo: string | null } | null>(null);
  const [atual, setAtual] = useState<string | null>(null);
  const [abrirPrimeira, setAbrirPrimeira] = useState(!!qUrl);
  const detalheRef = useRef<HTMLDivElement>(null);

  // Ctrl K com a página já aberta: troca a busca sem recarregar
  const qAnterior = useRef(qUrl);
  useEffect(() => {
    if (qUrl === qAnterior.current) return;
    qAnterior.current = qUrl;
    if (!qUrl) return;
    setAba("todas");
    setFiltros({ tipo: "", categoria: "", protocolo: qUrl });
    setPagina(1);
    setAbrirPrimeira(true);
  }, [qUrl]);

  const carregar = useCallback(async () => {
    setErro(null);
    const q = new URLSearchParams({ pagina: String(pagina) });
    if (aba !== "todas") q.set("status", aba);
    for (const [k, v] of Object.entries(filtros)) if (v.trim()) q.set(k, v.trim());
    try {
      const r = await api<Resposta>(`/api/v1/admin/ouvidoria?${q}`);
      setLista(r);
      return r;
    } catch (e) {
      const ea = erroDe(e);
      setErro({ mensagem: ea.mensagem, codigo: ea.codigo && ea.codigo !== "DADG-SIS-101" ? ea.codigo : "DADG-OUV-101" });
      return null;
    }
  }, [aba, filtros, pagina]);

  useEffect(() => {
    let vivo = true;
    void carregar().then((r) => {
      if (!vivo || !r) return;
      if (abrirPrimeira) {
        setAbrirPrimeira(false);
        if (r.data[0]) setAtual(r.data[0]._id);
      }
    });
    return () => {
      vivo = false;
    };
    // abrirPrimeira só vale para a carga que veio da busca
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregar]);

  const mudarFiltro = (k: keyof typeof filtros, v: string) => {
    setPagina(1);
    setFiltros((f) => ({ ...f, [k]: v }));
  };
  const mudarAba = (a: Aba) => {
    setPagina(1);
    setAba(a);
  };
  const limpar = () => {
    setPagina(1);
    setFiltros({ tipo: "", categoria: "", protocolo: "" });
    setAba("abertas");
  };
  const abrir = (id: string) => {
    setAtual(id);
    if (window.matchMedia("(max-width: 899px)").matches) setTimeout(() => detalheRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const item = useMemo(() => lista?.data.find((i) => i._id === atual) || null, [lista, atual]);
  const filtrado = !!(filtros.tipo || filtros.categoria || filtros.protocolo.trim());
  const total = lista?.paginacao.total ?? 0;

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo="Ouvidoria"
        trilha={[["Painel", "/"], ["Ouvidoria"]]}
        desc="Manifestações enviadas em dadg.com.br/ouvidoria. A resposta pública aparece para quem consulta pelo protocolo; a anotação interna fica só aqui."
        aoLado={lista ? <Etiqueta tipo={lista.abertas ? "atencao" : "ok"}>{lista.abertas === 1 ? "1 aberta" : `${numBR(lista.abertas)} abertas`}</Etiqueta> : null}
      />

      <AbasBotao<Aba>
        itens={[
          { valor: "abertas", rotulo: "Abertas", n: lista?.abertas },
          { valor: "recebida", rotulo: "Recebidas", n: aba === "recebida" ? total : undefined },
          { valor: "em_analise", rotulo: "Em análise", n: aba === "em_analise" ? total : undefined },
          { valor: "respondida", rotulo: "Respondidas", n: aba === "respondida" ? total : undefined },
          { valor: "encerrada", rotulo: "Encerradas", n: aba === "encerrada" ? total : undefined },
          { valor: "todas", rotulo: "Todas", n: aba === "todas" ? total : undefined },
        ]}
        ativa={aba}
        aoMudar={mudarAba}
      />
      <div className="filtros">
        <Busca valor={filtros.protocolo} aoMudar={(v) => mudarFiltro("protocolo", v)} ph="Protocolo" rotulo="Buscar por protocolo" />
        <Selecao aria-label="Tipo" style={{ flex: "0 1 200px", width: "auto" }} value={filtros.tipo} onChange={(e) => mudarFiltro("tipo", e.target.value)}>
          <option value="">Todos os tipos</option>
          {TIPOS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Selecao>
        <Selecao aria-label="Assunto" style={{ flex: "0 1 200px", width: "auto" }} value={filtros.categoria} onChange={(e) => mudarFiltro("categoria", e.target.value)}>
          <option value="">Todos os assuntos</option>
          {CATEGORIAS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Selecao>
        {filtrado ? (
          <Botao pequeno tipo="fantasma" icone="fechar" onClick={limpar}>
            Limpar filtros
          </Botao>
        ) : null}
      </div>
      {filtros.protocolo.trim() && filtros.protocolo.replace(/[^0-9a-z]/gi, "").length < 4 ? <p className="pequeno fraco" style={{ marginTop: -8, marginBottom: 12 }}>Digite ao menos 4 letras ou números do protocolo.</p> : null}

      {erro ? (
        <ErroCarregar titulo="Não foi possível carregar as manifestações." texto="A conexão com o servidor falhou. Nada foi perdido." codigo={erro.codigo} aoTentar={() => void carregar()} />
      ) : !lista ? (
        <Esqueleto texto="Carregando manifestações…" linhas={5} />
      ) : !lista.data.length ? (
        <Vazio
          icone="ouvidoria"
          titulo="Nenhuma manifestação com esses filtros."
          texto="Tente outra aba ou tire um filtro. Manifestações novas chegam aqui assim que alguém envia pelo site."
          acoes={
            filtrado || aba !== "abertas" ? (
              <Botao icone="fechar" onClick={limpar}>
                Limpar filtros
              </Botao>
            ) : undefined
          }
        />
      ) : (
        <div className="dois-paineis">
          <div className="dois-paineis__lista">
            {lista.data.map((m) => {
              const pz = prazoDe(m);
              return (
                <a
                  key={m._id}
                  className="fila-item"
                  href={`#${m.protocolo}`}
                  aria-current={m._id === atual ? "true" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    abrir(m._id);
                  }}
                >
                  <div className="fila-item__topo">
                    <Etiqueta tipo={COR_TIPO[m.tipo] ?? ""}>{rotuloTipo(m.tipo)}</Etiqueta>
                    <span>{rotuloCategoria(m.categoria)}</span>
                    <span style={{ marginLeft: "auto" }} className="num">
                      {diaMes(m.criadaEm)}
                    </span>
                  </div>
                  <div className="fila-item__titulo mono" style={{ fontSize: 12 }}>
                    {m.protocolo}
                  </div>
                  <div className="fila-item__texto">{m.mensagem}</div>
                  <div className="fila-item__rodape">
                    <span className={`andamento andamento--${m.status === "recebida" ? "recebida" : m.status === "em_analise" ? "analise" : "fechada"}`}>{rotuloStatus(m.status)}</span>
                    <span>
                      <Icone nome={m.anonimo ? "ocultar" : "cadastro"} tam={12} />
                      {m.anonimo ? "Anônima" : "Identificada"}
                    </span>
                    <span className={`prazo${pz.cor ? ` prazo--${pz.cor}` : ""}`}>
                      <Icone nome="relogio" tam={12} />
                      {pz.texto}
                    </span>
                  </div>
                </a>
              );
            })}
            <div className="fila-rodape">
              <span>
                Página {lista.paginacao.pagina} de {lista.paginacao.paginas} · {numBR(lista.paginacao.total)} no total
              </span>
              <div className="paginacao">
                <Botao so pequeno icone="seta-esquerda" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
                  Página anterior
                </Botao>
                <Botao so pequeno icone="seta-direita" disabled={pagina >= lista.paginacao.paginas} onClick={() => setPagina((p) => p + 1)}>
                  Próxima página
                </Botao>
              </div>
            </div>
          </div>
          <div className="dois-paineis__detalhe" ref={detalheRef}>
            {item ? (
              <Detalhe key={item._id + item.atualizadaEm} item={item} aoSalvar={carregar} />
            ) : (
              <Vazio semCartao icone="ouvidoria" titulo="Escolha uma manifestação" texto="Ela abre aqui, com o andamento, a resposta pública e a anotação interna." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Detalhe({ item, aoSalvar }: { item: Item; aoSalvar: () => Promise<unknown> }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>(item.status === "recebida" ? "em_analise" : item.status);
  const [resposta, setResposta] = useState(item.resposta?.texto ?? "");
  const [nota, setNota] = useState(item.notaInterna?.texto ?? "");
  const [salvando, setSalvando] = useState<"" | "salvar" | "responder">("");
  const [erro, setErro] = useState<{ mensagem: string; codigo: string } | null>(null);
  const [prontas, setProntas] = useState(false);
  const pz = prazoDe(item);
  const nome = item.identificacao?.nome?.split(/\s+/)[0] || "";

  async function salvar(novo: Status, modo: "salvar" | "responder") {
    setSalvando(modo);
    setErro(null);
    try {
      await api(`/api/v1/admin/ouvidoria/${item._id}`, { method: "PATCH", json: { status: novo, resposta, nota } });
      const publicou = resposta.trim() && resposta.trim() !== (item.resposta?.texto ?? "");
      toast.ok(publicou ? "Resposta publicada" : "Salvo.", publicou ? "Quem consultar o protocolo já vê a resposta." : `${item.protocolo}: ${rotuloStatus(novo)}.`);
      await aoSalvar().catch(() => undefined);
    } catch (e) {
      const ea = erroDe(e);
      const mensagem = ea.status === 0 ? "Falha de conexão. A resposta e a anotação continuam na tela." : ea.mensagem;
      setErro({ mensagem, codigo: codigoSalvar(ea.mensagem, ea.status) });
    } finally {
      setSalvando("");
    }
  }

  const fecharProntas = useCallback(() => setProntas(false), []);
  const inserir = (texto: string) => {
    const t = texto.replace(/\{nome\}/g, item.anonimo || !nome ? "tudo bem" : nome).replace(/\{protocolo\}/g, item.protocolo);
    setResposta((r) => (r.trim() ? `${r.trimEnd()}\n\n${t}` : t).slice(0, RESPOSTA_MAX));
    setProntas(false);
  };

  return (
    <>
      <div className="linha linha--entre quebra" style={{ padding: "16px 20px", borderBottom: "1px solid var(--borda)", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="linha">
            <span className="mono">{item.protocolo}</span>
            <Botao
              so
              pequeno
              tipo="fantasma"
              icone="copiar"
              onClick={() => {
                void navigator.clipboard?.writeText(item.protocolo).then(
                  () => toast.ok("Protocolo copiado", item.protocolo),
                  () => undefined,
                );
              }}
            >
              Copiar protocolo
            </Botao>
          </div>
          <div className="pequeno fraco">
            {rotuloTipo(item.tipo)} · {rotuloCategoria(item.categoria)} · recebida em {recebidaEm(item.criadaEm)}
          </div>
        </div>
        <div className="linha quebra">
          {item.anonimo ? (
            <Etiqueta tipo="contorno" icone="ocultar">
              Anônima
            </Etiqueta>
          ) : (
            <Etiqueta tipo="contorno" icone="cadastro">
              Identificada
            </Etiqueta>
          )}
          <Etiqueta tipo={COR_STATUS[item.status]}>{rotuloStatus(item.status)}</Etiqueta>
        </div>
      </div>
      <div style={{ padding: 20 }} className="pilha pilha--6">
        {pz.fora ? (
          <Aviso tipo="perigo" icone="relogio">
            <strong>Fora do prazo desde {pz.desde}.</strong> O prazo de resposta do DADG é de {PRAZO_DIAS} dias corridos.
          </Aviso>
        ) : null}
        {item.anonimo ? (
          <Aviso tipo="info" icone="ocultar">
            <strong>Manifestação anônima.</strong> Só dá para responder pela resposta pública: quem enviou consulta pelo protocolo. O painel não guarda nome, e-mail nem turma.
          </Aviso>
        ) : null}
        <div className="colunas" style={{ ["--lado" as string]: "240px", gap: 24 }}>
          <div className="pilha pilha--2" style={{ minWidth: 0 }}>
            <h3 className="pequeno apoio" style={{ fontWeight: 500 }}>
              Manifestação
            </h3>
            <p style={{ lineHeight: 1.6, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.mensagem}</p>
            {item.anexo ? (
              <>
                <div className="anexo">
                  <span className="lista__icone">
                    <Icone nome={item.anexo.tipo?.startsWith("image/") ? "imagem" : "arquivo"} tam={16} />
                  </span>
                  <div className="cresce" style={{ minWidth: 0 }}>
                    <div className="medio pequeno corta">{item.anexo.nome}</div>
                    <div className="pequeno fraco">{(item.anexo.tamanho / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB</div>
                  </div>
                  <a className="botao botao--pequeno" href={`/api/v1/admin/ouvidoria/${item._id}/anexo`} download>
                    <Icone nome="baixar" />
                    Baixar anexo
                  </a>
                </div>
                <p className="pequeno fraco">O anexo sempre baixa como arquivo; não abre dentro do painel.</p>
              </>
            ) : (
              <p className="pequeno fraco">Sem anexo.</p>
            )}
          </div>
          <div className="pilha pilha--2" style={{ minWidth: 0 }}>
            <h3 className="pequeno apoio" style={{ fontWeight: 500 }}>
              Quem enviou
            </h3>
            {item.identificacao ? (
              <>
                <div className="linha" style={{ minWidth: 0 }}>
                  <Avatar nome={item.identificacao.nome || item.identificacao.email} />
                  <div style={{ minWidth: 0 }}>
                    <div className="medio pequeno">{item.identificacao.nome}</div>
                    <div className="pequeno fraco corta">{item.identificacao.email}</div>
                    {item.identificacao.turma ? <div className="pequeno fraco">Turma {item.identificacao.turma}</div> : null}
                  </div>
                </div>
                <a className="botao botao--pequeno responder-email" href={`mailto:${encodeURIComponent(item.identificacao.email)}?subject=${encodeURIComponent(`Ouvidoria DADG - ${item.protocolo}`)}`}>
                  <Icone nome="email" />
                  Responder por e-mail
                </a>
                <span className="pequeno fraco">Abre o seu e-mail com o assunto “Ouvidoria DADG - {item.protocolo}”.</span>
              </>
            ) : (
              <div className="linha">
                <span className="avatar">
                  <Icone nome="ocultar" tam={16} />
                </span>
                <div>
                  <div className="medio pequeno">Anônima</div>
                  <div className="pequeno fraco">Sem e-mail para responder</div>
                </div>
              </div>
            )}
            <h3 className="pequeno apoio" style={{ fontWeight: 500, marginTop: 12 }}>
              Andamento
            </h3>
            <ol className="tempo">
              {[...item.historico].reverse().map((h, k) => (
                <li key={k} className={k === 0 ? "atual" : undefined}>
                  {rotuloStatus(h.status)}
                  <time>
                    {dataHora(h.em)} · {h.por || "pelo site"}
                  </time>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="campo">
          <div className="linha linha--entre quebra" style={{ gap: 8 }}>
            <label className="campo__rotulo" htmlFor={`resp-${item._id}`}>
              Resposta pública
            </label>
            <Botao pequeno tipo="fantasma" icone="texto" onClick={() => setProntas(true)}>
              Usar resposta pronta
            </Botao>
          </div>
          <AreaTexto
            id={`resp-${item._id}`}
            rows={4}
            maxLength={RESPOSTA_MAX}
            className={erro?.codigo === "DADG-OUV-002" ? "entrada--erro" : ""}
            value={resposta}
            onChange={(e) => setResposta(e.target.value)}
            placeholder="Ex.: Obrigado pelo aviso. Conversamos com a coordenação e..."
          />
          <span className="campo__ajuda">
            Aparece para quem consulta o protocolo. {numBR(resposta.length)} de {numBR(RESPOSTA_MAX)} caracteres.
          </span>
        </div>
        <Campo
          rotulo={
            <span className="linha">
              <Icone nome="cadeado" tam={16} className="fraco" />
              Anotação interna
            </span>
          }
          ajuda={`Só a diretoria vê. ${numBR(nota.length)} de ${numBR(NOTA_MAX)} caracteres.`}
        >
          <AreaTexto rows={2} maxLength={NOTA_MAX} value={nota} onChange={(e) => setNota(e.target.value)} />
        </Campo>

        {erro ? (
          <div className="aviso aviso--perigo" role="alert">
            <Icone nome="alerta" />
            <div>
              <strong>Não foi possível salvar.</strong> {erro.mensagem}
              <div>
                <CodigoErro codigo={erro.codigo} />
              </div>
            </div>
          </div>
        ) : null}

        <div className="linha linha--entre quebra" style={{ gap: 12, alignItems: "flex-end" }}>
          <Campo rotulo="Mudar andamento para" ajuda={item.status === "recebida" ? "Recebida vem marcada como Em análise: ao salvar, sai de Recebida." : undefined}>
            <Selecao value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Selecao>
          </Campo>
          <div className="linha linha--botoes">
            <Botao ocupado={salvando === "salvar"} disabled={!!salvando} onClick={() => void salvar(status, "salvar")}>
              {salvando === "salvar" ? "Salvando…" : "Salvar"}
            </Botao>
            <Botao tipo="primario" ocupado={salvando === "responder"} disabled={!!salvando} onClick={() => void salvar("respondida", "responder")}>
              {salvando === "responder" ? "Salvando…" : "Responder e marcar como respondida"}
            </Botao>
          </div>
        </div>
      </div>
      <RespostasProntas aberto={prontas} aoFechar={fecharProntas} aoInserir={inserir} />
    </>
  );
}

function RespostasProntas({ aberto, aoFechar, aoInserir }: { aberto: boolean; aoFechar: () => void; aoInserir: (texto: string) => void }) {
  const [sel, setSel] = useState(0);
  const r = RESPOSTAS_PRONTAS[sel];
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      icone="texto"
      largo
      titulo="Respostas prontas"
      texto="Escolha um modelo para colocar na resposta pública. Os campos entre chaves são trocados pelos dados da manifestação."
      rodape={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="primario" onClick={() => aoInserir(r.texto)}>
            Inserir no texto
          </Botao>
        </>
      }
    >
      <div className="respostas">
        <ul className="lista" role="listbox" aria-label="Modelos de resposta">
          {RESPOSTAS_PRONTAS.map((p, k) => (
            <li key={p.titulo} className={`lista__item${k === sel ? " ativo" : ""}`} role="option" aria-selected={k === sel} tabIndex={0} onClick={() => setSel(k)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSel(k))}>
              <div className="cresce" style={{ minWidth: 0 }}>
                <div className="lista__titulo corta">{p.titulo}</div>
                <div className="lista__meta">{p.area}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="pilha pilha--2">
          <span className="medio">{r.titulo}</span>
          <div style={{ padding: 14, border: "1px solid var(--borda)", borderRadius: 8, lineHeight: 1.6, fontSize: "var(--t-13)", color: "var(--texto-2)" }}>
            {r.texto.split(/(\{[a-z]+\})/g).map((p, k) =>
              /^\{[a-z]+\}$/.test(p) ? (
                <span key={k} className="var">
                  {p}
                </span>
              ) : (
                <span key={k}>{p}</span>
              ),
            )}
          </div>
          <p className="pequeno fraco">
            Em manifestação anônima, <span className="var">{"{nome}"}</span> vira “tudo bem”.
          </p>
        </div>
      </div>
    </Dialogo>
  );
}
