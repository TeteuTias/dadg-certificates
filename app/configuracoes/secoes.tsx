"use client";
// Abas de Configurações que gravam em /api/v2/configuracoes (uma seção por vez, PUT {secao, valor}).
// Erro de campo volta com { codigo: DADG-CFG-00x, campo } e aparece embaixo do campo, com o código e Copiar.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api, erroDe, ErroApi } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { AreaTexto, Aviso, Botao, Campo, Chave, Dialogo, Entrada, Etiqueta, Icone, Secao, Tabela, type Coluna } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";
import type { Configuracoes as Cfg } from "@/lib/v2/configuracoes";

export const Escopo = ({ t }: { t: string }) => (
  <span className="etiqueta etiqueta--contorno" style={{ marginTop: 12 }}>
    {t}
  </span>
);

type ErroCampo = { texto: string; codigo: string | null };
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Estado de uma seção: valor, original, alterado, erros por campo, salvar e descartar. */
function useSecao<T>(secao: string, inicial: T, toastOk: [string, string?], aoSalvar: () => void) {
  const toast = useToast();
  const [original, setOriginal] = useState<T>(inicial);
  const [v, setV] = useState<T>(inicial);
  const [erros, setErros] = useState<Record<string, ErroCampo>>({});
  const [salvando, setSalvando] = useState(false);
  const alterado = !igual(v, original);

  useEffect(() => {
    if (!alterado) return;
    const f = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [alterado]);

  async function salvar() {
    setSalvando(true);
    setErros({});
    try {
      const r = await api<{ valor: T }>("/api/v2/configuracoes", { method: "PUT", json: { secao, valor: v } });
      setOriginal(r.valor);
      setV(r.valor);
      toast.ok(toastOk[0], toastOk[1]);
      aoSalvar();
    } catch (e) {
      const ea = e instanceof ErroApi ? e : erroDe(e);
      const campo = typeof ea.dados?.campo === "string" ? (ea.dados.campo as string) : "";
      if (campo) setErros({ [campo]: { texto: ea.mensagem, codigo: ea.codigo } });
      toast.erro("Não foi possível salvar a configuração", { texto: campo ? `${ea.mensagem} Confira o campo marcado.` : "A configuração anterior continua valendo.", codigo: ea.codigo || "DADG-CFG-102" });
    } finally {
      setSalvando(false);
    }
  }
  const mudar = (p: Partial<T>) => setV((x) => ({ ...x, ...p }));
  const erro = (campo: string): ReactNode =>
    erros[campo] ? (
      <>
        {erros[campo].texto} <CodigoErro codigo={erros[campo].codigo} />
      </>
    ) : undefined;
  const barra = (
    <div className="barra-salvar">
      <span>{Object.keys(erros).length ? <span className="barra-erro">{`${Object.keys(erros).length} campo com erro`}</span> : alterado ? "Alterações não salvas" : "Nenhuma alteração"}</span>
      <Botao tipo="fantasma" disabled={!alterado || salvando} onClick={() => (setV(original), setErros({}))}>
        Descartar
      </Botao>
      <Botao tipo="primario" disabled={!alterado} ocupado={salvando} onClick={salvar}>
        {salvando ? "Salvando…" : "Salvar"}
      </Botao>
    </div>
  );
  return { v, setV, mudar, erro, erros, barra, salvando, alterado };
}

type Props<K extends keyof Cfg> = { inicial: Cfg[K]; aoSalvar: () => void };

/** Contraste do texto branco sobre a cor (mesma conta do servidor). */
function contraste(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 0;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
}

function CampoCor({ valor, aoMudar, erro, rotulo, ajuda }: { valor: string; aoMudar: (v: string) => void; erro?: ReactNode; rotulo: string; ajuda?: ReactNode }) {
  return (
    <Campo rotulo={rotulo} erro={erro} ajuda={erro ? undefined : ajuda}>
      <div className="linha">
        <input type="color" aria-label={`${rotulo}: escolher`} value={/^#[0-9a-f]{6}$/i.test(valor) ? valor : "#000000"} onChange={(e) => aoMudar(e.target.value.toUpperCase())} style={{ width: 40, height: 36, padding: 0, border: "1px solid var(--borda)", borderRadius: 6, background: "none", flex: "none" }} />
        <Entrada className="mono" value={valor} maxLength={7} erro={!!erro} onChange={(e) => aoMudar(e.target.value.trim())} />
      </div>
    </Campo>
  );
}

export function Organizacao({ inicial, aoSalvar }: Props<"organizacao">) {
  const s = useSecao("organizacao", inicial, ["Dados da organização salvos", "O site e os próximos e-mails já usam os dados novos."], aoSalvar);
  const v = s.v;
  const c = contraste(v.corPrincipal);
  return (
    <>
      <Secao titulo="Identificação" texto="Aparece no rodapé do site, nos certificados e nos e-mails." extra={<Escopo t="Todo o painel" />}>
        <Campo rotulo="Nome completo" erro={s.erro("nome")}>
          <Entrada value={v.nome} maxLength={200} erro={!!s.erros.nome} onChange={(e) => s.mudar({ nome: e.target.value })} />
        </Campo>
        <div className="grade-campos">
          <Campo rotulo="Sigla" erro={s.erro("sigla")}>
            <Entrada value={v.sigla} maxLength={20} erro={!!s.erros.sigla} onChange={(e) => s.mudar({ sigla: e.target.value })} />
          </Campo>
          <Campo rotulo="CNPJ" opcional erro={s.erro("cnpj")}>
            <Entrada className="num" inputMode="numeric" placeholder="00.000.000/0000-00" value={v.cnpj} maxLength={20} erro={!!s.erros.cnpj} onChange={(e) => s.mudar({ cnpj: e.target.value })} />
          </Campo>
        </div>
        <Campo rotulo="Endereço">
          <AreaTexto rows={2} maxLength={300} value={v.endereco} onChange={(e) => s.mudar({ endereco: e.target.value })} />
        </Campo>
      </Secao>
      <Secao titulo="Cores" texto="A cor principal entra nos botões do site, nos e-mails e nos certificados.">
        <div className="grade-campos">
          <CampoCor
            rotulo="Cor principal"
            valor={v.corPrincipal}
            aoMudar={(x) => s.mudar({ corPrincipal: x })}
            erro={s.erro("corPrincipal")}
            ajuda={c ? <>Texto branco sobre ela: contraste {c.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}:1{c < 4.5 ? " (pouco; use uma cor mais escura)" : ""}.</> : undefined}
          />
          <CampoCor rotulo="Cor de apoio" valor={v.corApoio} aoMudar={(x) => s.mudar({ corApoio: x })} erro={s.erro("corApoio")} />
        </div>
      </Secao>
      <Secao titulo="Site e redes" texto="Links do rodapé do site e da assinatura dos e-mails.">
        <div className="grade-campos">
          <Campo rotulo="Site" erro={s.erro("site")}>
            <Entrada value={v.site} placeholder="https://www.dadg.com.br" erro={!!s.erros.site} onChange={(e) => s.mudar({ site: e.target.value })} />
          </Campo>
          <Campo rotulo="Instagram" opcional>
            <Entrada value={v.instagram} placeholder="@dadg" onChange={(e) => s.mudar({ instagram: e.target.value })} />
          </Campo>
          <Campo rotulo="WhatsApp de contato" opcional>
            <Entrada className="num" inputMode="tel" value={v.whatsapp} onChange={(e) => s.mudar({ whatsapp: e.target.value })} />
          </Campo>
          <Campo rotulo="E-mail de contato" opcional erro={s.erro("email")}>
            <Entrada type="email" value={v.email} erro={!!s.erros.email} onChange={(e) => s.mudar({ email: e.target.value })} />
          </Campo>
        </div>
      </Secao>
      {s.barra}
    </>
  );
}

const DATA_BR = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : "—");

export function Gestao({ inicial, aoSalvar }: Props<"gestao">) {
  const s = useSecao("gestao", inicial, ["Gestão salva", "As assinaturas dos próximos e-mails já usam os cargos novos."], aoSalvar);
  const v = s.v;
  type L = Cfg["gestao"]["cargos"][number] & { i: number };
  const linhas: L[] = v.cargos.map((c, i) => ({ ...c, i }));
  const mudarCargo = (i: number, p: Partial<Cfg["gestao"]["cargos"][number]>) => s.mudar({ cargos: v.cargos.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const colunas: Coluna<L>[] = [
    { titulo: "Cargo", celCls: "cel-titulo", celula: (c) => <Entrada aria-label="Cargo" value={c.cargo} maxLength={80} placeholder="Presidência" onChange={(e) => mudarCargo(c.i, { cargo: e.target.value })} /> },
    { titulo: "Pessoa", rotulo: "Pessoa", celula: (c) => <Entrada aria-label="Pessoa" value={c.nome} maxLength={120} onChange={(e) => mudarCargo(c.i, { nome: e.target.value })} /> },
    { titulo: "Início", rotulo: "Início", celula: (c) => <Entrada type="date" aria-label="Início" value={c.inicio} onChange={(e) => mudarCargo(c.i, { inicio: e.target.value })} /> },
    {
      titulo: "Fim",
      rotulo: "Fim",
      celula: (c) => (
        <>
          <Entrada type="date" aria-label="Fim" value={c.fim} erro={!!s.erros[`cargos.${c.i}.fim`]} onChange={(e) => mudarCargo(c.i, { fim: e.target.value })} />
          {s.erros[`cargos.${c.i}.fim`] ? <span className="campo__erro">{s.erro(`cargos.${c.i}.fim`)}</span> : null}
        </>
      ),
    },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (c) => (
        <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => s.mudar({ cargos: v.cargos.filter((_, k) => k !== c.i) })}>
          {`Tirar o cargo ${c.cargo || c.i + 1}`}
        </Botao>
      ),
    },
  ];
  const novo = () => s.mudar({ cargos: [...v.cargos, { cargo: "", nome: "", inicio: v.inicio, fim: v.fim }] });
  return (
    <>
      <Secao titulo="Gestão atual" texto="Nome e vigência da diretoria do ano." extra={<Escopo t="Todo o painel" />}>
        <div className="grade-campos">
          <Campo rotulo="Nome da gestão">
            <Entrada value={v.nome} maxLength={120} placeholder="Gestão 2026" onChange={(e) => s.mudar({ nome: e.target.value })} />
          </Campo>
          <Campo rotulo="Vigência" erro={s.erro("fim")}>
            <div className="linha vigencia">
              <Entrada type="date" aria-label="Início da vigência" value={v.inicio} onChange={(e) => s.mudar({ inicio: e.target.value })} />
              <span className="fraco">a</span>
              <Entrada type="date" aria-label="Fim da vigência" value={v.fim} erro={!!s.erros.fim} onChange={(e) => s.mudar({ fim: e.target.value })} />
            </div>
          </Campo>
        </div>
      </Secao>
      <Secao titulo="Diretoria e cargos" texto="Quem está em cada cargo e por quanto tempo.">
        {v.cargos.length ? (
          <Tabela
            colunas={colunas}
            linhas={linhas}
            chave={(c) => String(c.i)}
            rodape={
              <>
                <span>
                  {v.cargos.length} {v.cargos.length === 1 ? "cargo" : "cargos"}
                </span>
                <Botao pequeno icone="adicionar" onClick={novo}>
                  Adicionar cargo
                </Botao>
              </>
            }
          />
        ) : (
          <div className="linha quebra" style={{ gap: 12 }}>
            <span className="pequeno fraco">Nenhum cargo cadastrado.</span>
            <Botao pequeno icone="adicionar" onClick={novo}>
              Adicionar cargo
            </Botao>
          </div>
        )}
        <p className="pequeno fraco">
          As assinaturas que entram nos certificados ficam em <Link href="/modelos/assinaturas">Modelos › Assinaturas</Link>.
        </p>
      </Secao>
      {s.barra}
    </>
  );
}

type Coord = Cfg["coordenadorias"][number];
export function Coordenadorias({ inicial, aoSalvar }: Props<"coordenadorias">) {
  const s = useSecao("coordenadorias", inicial, ["Coordenadorias salvas", "Os próximos avisos já vão para os e-mails novos."], aoSalvar);
  const [edit, setEdit] = useState<{ i: number; c: Coord } | null>(null);
  type L = Coord & { i: number };
  const linhas: L[] = s.v.map((c, i) => ({ ...c, i }));
  const erroLinha = (i: number) => Object.keys(s.erros).find((k) => k.startsWith(`${i}.`));
  const colunas: Coluna<L>[] = [
    {
      titulo: "Coordenadoria",
      celCls: "cel-titulo",
      celula: (c) => (
        <span className="linha">
          <span className="cor-ponto" style={{ background: c.cor }} />
          <span style={{ minWidth: 0 }}>
            <span className="principal">{c.sigla}</span>
            {c.nome && c.nome !== c.sigla ? <span className="sub">{c.nome}</span> : null}
            {erroLinha(c.i) ? <span className="campo__erro">{s.erro(erroLinha(c.i) as string)}</span> : null}
          </span>
        </span>
      ),
    },
    { titulo: "Responsável", rotulo: "Responsável", celula: (c) => c.responsavel || <span className="fraco">não definido</span> },
    { titulo: "E-mail", rotulo: "E-mail", celula: (c) => (c.email ? <span className="mono pequeno">{c.email}</span> : <span className="fraco">sem e-mail</span>) },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (c) => (
        <div className="linha">
          <Botao so pequeno tipo="fantasma" icone="editar" onClick={() => setEdit({ i: c.i, c: { ...c } })}>
            {`Editar ${c.sigla}`}
          </Botao>
          <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => s.setV(s.v.filter((_, k) => k !== c.i))}>
            {`Tirar ${c.sigla}`}
          </Botao>
        </div>
      ),
    },
  ];
  return (
    <>
      <div className="linha linha--entre quebra" style={{ marginBottom: 12, gap: 12 }}>
        <span className="pequeno fraco">{s.v.length} coordenadorias</span>
        <Botao icone="adicionar" onClick={() => setEdit({ i: -1, c: { sigla: "", nome: "", cor: "#02568A", responsavel: "", email: "" } })}>
          Nova coordenadoria
        </Botao>
      </div>
      {s.v.length ? <Tabela colunas={colunas} linhas={linhas} chave={(c) => `${c.i}-${c.sigla}`} /> : <Aviso>Nenhuma coordenadoria. Adicione a primeira.</Aviso>}
      <div style={{ marginTop: 20 }}>
        <Aviso icone="info">A cor marca a coordenadoria nas listas e no Dashboard. Mudar o e-mail vale para os próximos avisos; os já enviados continuam no histórico com o e-mail da época.</Aviso>
      </div>
      {s.erros.sigla ? (
        <div style={{ marginTop: 12 }}>
          <Aviso tipo="perigo" icone="alerta">
            {s.erro("sigla")}
          </Aviso>
        </div>
      ) : null}
      {s.barra}
      <Dialogo
        aberto={!!edit}
        aoFechar={() => setEdit(null)}
        icone={edit?.i === -1 ? "adicionar" : "editar"}
        titulo={edit?.i === -1 ? "Nova coordenadoria" : `Editar ${edit?.c.sigla || ""}`}
        texto="As mudanças entram quando você clicar em Salvar na barra de baixo."
        rodape={
          <>
            <Botao onClick={() => setEdit(null)}>Cancelar</Botao>
            <Botao
              tipo="primario"
              disabled={!edit?.c.sigla.trim()}
              onClick={() => {
                if (!edit) return;
                const c = { ...edit.c, sigla: edit.c.sigla.trim().toUpperCase() };
                s.setV(edit.i === -1 ? [...s.v, c] : s.v.map((x, k) => (k === edit.i ? c : x)));
                setEdit(null);
              }}
            >
              Aplicar
            </Botao>
          </>
        }
      >
        {edit ? (
          <div className="pilha">
            <div className="grade-campos">
              <Campo rotulo="Sigla">
                <Entrada value={edit.c.sigla} maxLength={20} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, sigla: e.target.value.toUpperCase() } })} />
              </Campo>
              <CampoCor rotulo="Cor" valor={edit.c.cor} aoMudar={(x) => setEdit({ ...edit, c: { ...edit.c, cor: x } })} />
            </div>
            <Campo rotulo="Nome" opcional>
              <Entrada value={edit.c.nome} maxLength={120} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, nome: e.target.value } })} />
            </Campo>
            <Campo rotulo="Responsável" opcional>
              <Entrada value={edit.c.responsavel} maxLength={120} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, responsavel: e.target.value } })} />
            </Campo>
            <Campo rotulo="E-mail" opcional ajuda="É o e-mail usado em Avisos > Para quem.">
              <Entrada type="email" value={edit.c.email} maxLength={120} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, email: e.target.value } })} />
            </Campo>
          </div>
        ) : null}
      </Dialogo>
    </>
  );
}

export function Periodos({ inicial, aoSalvar }: Props<"periodos">) {
  const s = useSecao("periodos", inicial, ["Períodos salvos", "O filtro de semestre do Dashboard já usa as datas novas."], aoSalvar);
  type P = Cfg["periodos"][number] & { i: number };
  const hoje = new Date().toISOString().slice(0, 10);
  const linhas: P[] = s.v.map((p, i) => ({ ...p, i }));
  const mudarP = (i: number, x: Partial<Cfg["periodos"][number]>) => s.setV(s.v.map((p, k) => (k === i ? { ...p, ...x } : p)));
  const erroP = (p: P) => s.erros[`${p.i}`] || s.erros[`${p.i}.fim`] || s.erros[p.nome];
  const colunas: Coluna<P>[] = [
    {
      titulo: "Período",
      celCls: "cel-titulo",
      celula: (p) => (
        <>
          <Entrada aria-label="Nome do período" className="num" placeholder="2027.1" value={p.nome} maxLength={20} erro={!!erroP(p)} onChange={(e) => mudarP(p.i, { nome: e.target.value })} />
          {erroP(p) ? (
            <span className="campo__erro">
              {erroP(p)?.texto} <CodigoErro codigo={erroP(p)?.codigo} />
            </span>
          ) : null}
        </>
      ),
    },
    { titulo: "Início", rotulo: "Início", celula: (p) => <Entrada type="date" aria-label="Início" value={p.inicio} onChange={(e) => mudarP(p.i, { inicio: e.target.value })} /> },
    { titulo: "Fim", rotulo: "Fim", celula: (p) => <Entrada type="date" aria-label="Fim" value={p.fim} onChange={(e) => mudarP(p.i, { fim: e.target.value })} /> },
    {
      titulo: "Situação",
      rotulo: "Situação",
      celula: (p) =>
        !p.inicio || !p.fim ? <span className="fraco">—</span> : p.inicio <= hoje && hoje <= p.fim ? <Etiqueta tipo="ok">Atual</Etiqueta> : p.inicio > hoje ? <Etiqueta>Próximo</Etiqueta> : <Etiqueta tipo="contorno">Encerrado</Etiqueta>,
    },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (p) => (
        <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => s.setV(s.v.filter((_, k) => k !== p.i))}>
          {`Tirar o período ${p.nome || p.i + 1}`}
        </Botao>
      ),
    },
  ];
  const novo = () => s.setV([{ nome: "", inicio: "", fim: "" }, ...s.v]);
  return (
    <>
      <Secao titulo="Períodos letivos" texto="O período atual define o filtro Semestre do Dashboard. Os períodos não podem se sobrepor." extra={<Escopo t="Todo o painel" />}>
        {s.v.length ? (
          <Tabela
            colunas={colunas}
            linhas={linhas}
            chave={(p) => String(p.i)}
            rodape={
              <>
                <span>
                  {s.v.length} {s.v.length === 1 ? "período" : "períodos"} · {s.v.filter((p) => p.inicio && p.fim).map((p) => `${p.nome}: ${DATA_BR(p.inicio)} a ${DATA_BR(p.fim)}`)[0] || ""}
                </span>
                <Botao pequeno icone="adicionar" onClick={novo}>
                  Novo período
                </Botao>
              </>
            }
          />
        ) : (
          <div className="linha quebra" style={{ gap: 12 }}>
            <span className="pequeno fraco">Nenhum período cadastrado.</span>
            <Botao pequeno icone="adicionar" onClick={novo}>
              Novo período
            </Botao>
          </div>
        )}
      </Secao>
      {s.barra}
    </>
  );
}

export function Email({ inicial, smtp, aoSalvar }: Props<"email"> & { smtp: boolean }) {
  const toast = useToast();
  const s = useSecao("email", inicial, ["Configuração de e-mail salva", "Vale para os próximos e-mails."], aoSalvar);
  const v = s.v;
  const [para, setPara] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [falhaTeste, setFalhaTeste] = useState<ErroCampo | null>(null);
  async function testar() {
    setEnviando(true);
    setFalhaTeste(null);
    try {
      const r = await api<{ ok: boolean; detalhe?: string; codigo?: string }>("/api/v2/configuracoes/testar", { method: "POST", json: { integracao: "smtp", para: para.trim() } });
      if (r.ok) toast.ok(`E-mail de teste enviado para ${para.trim()}`, "Confira também a caixa de spam.");
      else setFalhaTeste({ texto: r.detalhe || "O envio de teste falhou.", codigo: r.codigo || "DADG-MAIL-106" });
    } catch (e) {
      const ea = erroDe(e);
      setFalhaTeste({ texto: ea.mensagem, codigo: ea.codigo || "DADG-MAIL-106" });
    } finally {
      setEnviando(false);
    }
  }
  return (
    <>
      {!smtp ? (
        <div style={{ marginBottom: 20 }}>
          <Aviso tipo="atencao" icone="alerta">
            <strong>O envio de e-mail ainda não está configurado no servidor.</strong> Certificados, avisos e convites não saem por e-mail até o TI configurar o SMTP. <CodigoErro codigo="DADG-MAIL-104" />
          </Aviso>
        </div>
      ) : null}
      {falhaTeste ? (
        <div style={{ marginBottom: 20 }}>
          <Aviso tipo="perigo" icone="alerta">
            <strong>O e-mail de teste não saiu.</strong> {falhaTeste.texto}
            <div>
              <CodigoErro codigo={falhaTeste.codigo} />
            </div>
          </Aviso>
        </div>
      ) : null}
      <Secao titulo="Remetente" texto="Como os e-mails do painel chegam: certificados, avisos, convites e senhas." extra={<Escopo t="Todo o painel" />}>
        <div className="grade-campos">
          <Campo rotulo="Nome do remetente">
            <Entrada value={v.remetenteNome} maxLength={80} onChange={(e) => s.mudar({ remetenteNome: e.target.value })} />
          </Campo>
          <Campo rotulo="Endereço" erro={s.erro("endereco")}>
            <Entrada type="email" value={v.endereco} maxLength={120} erro={!!s.erros.endereco} onChange={(e) => s.mudar({ endereco: e.target.value })} />
          </Campo>
          <Campo rotulo="Responder para" opcional ajuda="Quem responde o e-mail escreve para cá." erro={s.erro("responderPara")}>
            <Entrada type="email" value={v.responderPara} maxLength={120} erro={!!s.erros.responderPara} onChange={(e) => s.mudar({ responderPara: e.target.value })} />
          </Campo>
        </div>
        <div className="linha linha--entre" style={{ padding: "14px 16px", border: "1px solid var(--borda)", borderRadius: 8, gap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <div className="medio">Mandar o certificado por e-mail ao liberar</div>
            <div className="pequeno fraco">Padrão para eventos novos; cada evento pode mudar na liberação.</div>
          </div>
          <Chave ligada={v.certificadoAuto} aoMudar={(x) => s.mudar({ certificadoAuto: x })}>
            <span className="sr">Mandar o certificado por e-mail ao liberar</span>
          </Chave>
        </div>
      </Secao>
      <Secao titulo="Assinatura e rodapé" texto="Entra no fim de todos os e-mails, com a logo do DADG no topo.">
        <Campo rotulo="Assinatura">
          <AreaTexto rows={2} maxLength={600} value={v.assinatura} onChange={(e) => s.mudar({ assinatura: e.target.value })} />
        </Campo>
        <Campo rotulo="Rodapé">
          <AreaTexto rows={2} maxLength={600} value={v.rodape} onChange={(e) => s.mudar({ rodape: e.target.value })} />
        </Campo>
        <div className="email-previa" aria-label="Prévia do rodapé dos e-mails">
          <div className="email-previa__meta">
            <span>
              <b>De</b> {v.remetenteNome || "DADG"} &lt;{v.endereco}&gt;
            </span>
            {v.responderPara ? (
              <span>
                <b>Responder para</b> {v.responderPara}
              </span>
            ) : null}
          </div>
          <div className="email-previa__carta" style={{ margin: 12 }}>
            <div className="email-previa__topo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/v2/dadg-simbolo.png" alt="Logo do DADG" width={34} height={34} />
              <span>DADG</span>
            </div>
            <div className="email-previa__corpo">
              <p className="email-previa__ola">Olá, Gabriel!</p>
              <p>(corpo do e-mail)</p>
              <p style={{ whiteSpace: "pre-line" }}>{v.assinatura}</p>
            </div>
            <div className="email-previa__rodape">
              <span style={{ whiteSpace: "pre-line" }}>{v.rodape || "Este é um e-mail automático; não responda."}</span>
            </div>
          </div>
        </div>
      </Secao>
      <Secao titulo="Enviar teste" texto="Manda um e-mail de exemplo pelo servidor de e-mail configurado. Salve antes para testar o texto novo.">
        <div className="linha quebra" style={{ alignItems: "flex-end", gap: 12 }}>
          <div className="cresce" style={{ minWidth: 220 }}>
            <Campo rotulo="Para">
              <Entrada type="email" value={para} placeholder="voce@dadg.com.br" onChange={(e) => setPara(e.target.value)} />
            </Campo>
          </div>
          <Botao icone="mandar" ocupado={enviando} disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para.trim()) || !smtp} onClick={testar}>
            {enviando ? "Enviando teste…" : "Enviar e-mail de teste"}
          </Botao>
        </div>
      </Secao>
      {s.barra}
    </>
  );
}

function Numero({ rotulo, sufixo, valor, aoMudar, erro, ajuda, min, max }: { rotulo: string; sufixo: string; valor: number; aoMudar: (n: number) => void; erro?: ReactNode; ajuda?: string; min: number; max: number }) {
  return (
    <Campo rotulo={rotulo} erro={erro} ajuda={erro ? undefined : ajuda}>
      <div className="entrada-prefixo" style={{ flexDirection: "row-reverse" }}>
        <span style={{ borderRadius: "0 var(--raio-2) var(--raio-2) 0", borderLeft: 0, borderRight: "1px solid var(--borda-forte)" }}>{sufixo}</span>
        <Entrada type="number" className="num" min={min} max={max} value={Number.isFinite(valor) ? valor : ""} erro={!!erro} style={{ borderRadius: "var(--raio-2) 0 0 var(--raio-2)" }} onChange={(e) => aoMudar(e.target.value === "" ? NaN : Number(e.target.value))} />
      </div>
    </Campo>
  );
}

export function Privacidade({ inicial, aoSalvar }: Props<"privacidade">) {
  const s = useSecao("privacidade", inicial, ["Configuração de privacidade salva", "Os prazos novos valem a partir da próxima limpeza."], aoSalvar);
  const v = s.v;
  return (
    <>
      <Secao titulo="Prazos de guarda" texto="Depois do prazo, os dados são apagados ou ficam anônimos." extra={<Escopo t="Todo o site" />}>
        <div className="grade-campos">
          <Numero rotulo="Inscrições e presença" sufixo="meses" min={1} max={240} valor={v.retencaoInscricoesMeses} aoMudar={(n) => s.mudar({ retencaoInscricoesMeses: n })} erro={s.erro("retencaoInscricoesMeses")} ajuda="Para emitir segunda via de certificados." />
          <Numero rotulo="Certificados emitidos" sufixo="anos" min={1} max={100} valor={v.retencaoCertificadosAnos} aoMudar={(n) => s.mudar({ retencaoCertificadosAnos: n })} erro={s.erro("retencaoCertificadosAnos")} ajuda="O código de autenticidade vale enquanto o certificado existir." />
          <Numero rotulo="Manifestações da ouvidoria" sufixo="meses" min={1} max={240} valor={v.retencaoOuvidoriaMeses} aoMudar={(n) => s.mudar({ retencaoOuvidoriaMeses: n })} erro={s.erro("retencaoOuvidoriaMeses")} />
          <Numero rotulo="Registro de acessos" sufixo="dias" min={7} max={3650} valor={v.retencaoAcessosDias} aoMudar={(n) => s.mudar({ retencaoAcessosDias: n })} erro={s.erro("retencaoAcessosDias")} />
        </div>
        <Aviso icone="info">O administrador não pode aceitar o aviso de privacidade pelo aluno: cada aluno aceita no próprio acesso ao site.</Aviso>
      </Secao>
      <Secao titulo="Lixeira" texto="O que é apagado no painel fica 7 dias na lixeira antes de sumir de vez.">
        <div className="linha" style={{ gap: 12, padding: "14px 16px", border: "1px solid var(--borda)", borderRadius: 8 }}>
          <Icone nome="lixeira" tam={16} className="fraco" />
          <span className="cresce">
            <span className="medio">7 dias</span>
            <span className="pequeno fraco" style={{ display: "block" }}>
              Prazo fixo para todos. Dá para restaurar dentro do prazo em Lixeira.
            </span>
          </span>
          <Link className="pequeno apoio" href="/lixeira">
            Abrir a Lixeira
          </Link>
        </div>
      </Secao>
      <Secao titulo="Pedidos de titulares" texto="Quando um aluno pede cópia ou exclusão dos próprios dados.">
        <div className="grade-campos">
          <Campo rotulo="Encarregado de dados" opcional>
            <Entrada value={v.encarregado} maxLength={120} onChange={(e) => s.mudar({ encarregado: e.target.value })} />
          </Campo>
          <Campo rotulo="E-mail para pedidos" opcional erro={s.erro("emailPedidos")}>
            <Entrada type="email" value={v.emailPedidos} maxLength={120} erro={!!s.erros.emailPedidos} onChange={(e) => s.mudar({ emailPedidos: e.target.value })} />
          </Campo>
        </div>
      </Secao>
      {s.barra}
    </>
  );
}

export function Manutencao({ inicial, aoSalvar }: Props<"manutencao">) {
  const s = useSecao("manutencao", inicial, ["Configuração salva com sucesso.", "O modo manutenção já vale para o site."], aoSalvar);
  const v = s.v;
  return (
    <>
      {v.ativa ? (
        <div style={{ marginBottom: 20 }}>
          <Aviso tipo="atencao" icone="ferramenta">
            <strong>{s.alterado ? "Ao salvar, o site entra em modo manutenção." : "O site está em modo manutenção."}</strong> Os alunos veem a mensagem abaixo no lugar do site. O painel continua funcionando para a equipe.
          </Aviso>
        </div>
      ) : null}
      <Secao titulo="Modo manutenção" texto="Tira o site do ar para os alunos durante uma atualização. O painel continua." extra={<Escopo t="Todo o site" />}>
        <div className="linha linha--entre" style={{ padding: "14px 16px", border: "1px solid var(--borda)", borderRadius: 8, gap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <div className="medio">Site em manutenção</div>
            <div className="pequeno fraco">{v.ativa ? "Ligado." : "Desligado. O site está no ar."}</div>
          </div>
          <Chave ligada={v.ativa} aoMudar={(x) => s.mudar({ ativa: x })}>
            <span className="sr">Site em manutenção</span>
          </Chave>
        </div>
        <Campo rotulo="Mensagem para os alunos" erro={s.erro("mensagem")}>
          <AreaTexto rows={3} maxLength={400} value={v.mensagem} placeholder="Estamos atualizando o site do DADG. Volte em alguns minutos. Certificados continuam válidos." onChange={(e) => s.mudar({ mensagem: e.target.value })} />
        </Campo>
        <Campo rotulo="Previsão de volta" opcional>
          <Entrada type="datetime-local" value={v.ate} onChange={(e) => s.mudar({ ate: e.target.value })} />
        </Campo>
      </Secao>
      <Secao titulo="Para o TI" texto="Referências para investigar um erro relatado.">
        <div className="lista">
          <Link className="lista__item" href="/codigos-de-erro">
            <span className="lista__icone">
              <Icone nome="codigo-erro" tam={16} />
            </span>
            <div className="cresce">
              <div className="lista__titulo">Códigos de erro</div>
              <div className="lista__meta">Catálogo com causa e o que fazer</div>
            </div>
            <Icone nome="seta-direita" tam={16} />
          </Link>
          <Link className="lista__item" href="/configuracoes?aba=integracoes">
            <span className="lista__icone">
              <Icone nome="plugue" tam={16} />
            </span>
            <div className="cresce">
              <div className="lista__titulo">Integrações</div>
              <div className="lista__meta">Testar conexão com banco, armazenamento, e-mail e login</div>
            </div>
            <Icone nome="seta-direita" tam={16} />
          </Link>
          <div className="lista__item">
            <span className="lista__icone">
              <Icone nome="info" tam={16} />
            </span>
            <div className="cresce">
              <div className="lista__titulo">Versão do painel</div>
              <div className="lista__meta">2.0</div>
            </div>
          </div>
        </div>
      </Secao>
      {s.barra}
    </>
  );
}
