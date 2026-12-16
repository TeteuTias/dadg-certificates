"use client";
// Equipe e acessos: quem entra no painel (login do DADG), papel, convite por e-mail e remover acesso (vai para a lixeira).
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, erroDe, ErroApi } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import {
  AreaTexto,
  Avatar,
  Aviso,
  Botao,
  Busca,
  Campo,
  Cartao,
  Confirmar,
  Dialogo,
  Entrada,
  Etiqueta,
  Icone,
  Numeros,
  Opcao,
  Selecao,
  Tabela,
  TopoPagina,
  dataBR,
  numBR,
  type Coluna,
} from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";

type Papel = "admin" | "operator" | "outro";
type Pessoa = { userId: string; grantId: string; nome: string; email: string; papeis: string[]; papel: Papel; situacao: "ativo" | "convidado" | "bloqueado"; ultimoAcesso: string | null };
type Resposta = { configurado: boolean; pessoas: Pessoa[] };

const NOME_PAPEL: Record<Papel, string> = { admin: "Administrador", operator: "Operador de presença", outro: "Outro papel" };
const DESC_PAPEL: Record<"admin" | "operator", string> = {
  admin: "Tudo, inclusive equipe e configurações.",
  operator: "Só a lista de presença, para quem trabalha na porta do evento.",
};
// e = edita, v = vê, - = não vê. Colunas: Administrador, Operador de presença.
const MATRIZ: [string, string][] = [
  ["Início", "v -"],
  ["Dashboard", "v -"],
  ["Eventos", "e -"],
  ["Presença", "e e"],
  ["Certificados e modelos", "e -"],
  ["Vínculos", "e -"],
  ["Avisos", "e -"],
  ["Ouvidoria", "e -"],
  ["Blog e comentários", "e -"],
  ["CLAM", "e -"],
  ["Usuários (alunos)", "e -"],
  ["Histórico", "v -"],
  ["Equipe e acessos", "e -"],
  ["Configurações do painel", "e -"],
  ["Ajuda e preferências pessoais", "e e"],
];
function Pode({ c }: { c: string }) {
  if (c === "e")
    return (
      <span className="pode pode--e">
        <Icone nome="visto" tam={16} />
        Edita
      </span>
    );
  if (c === "v")
    return (
      <span className="pode pode--v">
        <Icone nome="olho" tam={16} />
        Vê
      </span>
    );
  return <span className="pode pode--n">—</span>;
}

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const quandoCurto = (d: string) => {
  const dt = new Date(d);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  const h = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (dt.toDateString() === hoje.toDateString()) return `hoje, ${h}`;
  if (dt.toDateString() === ontem.toDateString()) return `ontem, ${h}`;
  return `${dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: dt.getFullYear() === hoje.getFullYear() ? undefined : "numeric" })}, ${h}`;
};

type Convite = { email: string; nome: string; papel: "admin" | "operator"; recado: string };
const CONVITE_VAZIO: Convite = { email: "", nome: "", papel: "operator", recado: "" };

export default function Equipe({ eu }: { eu: { id: string; email: string } }) {
  const toast = useToast();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const [busca, setBusca] = useState("");
  const [fPapel, setFPapel] = useState("");
  const [fSit, setFSit] = useState("");
  const [trocando, setTrocando] = useState<string | null>(null);
  const [remover, setRemover] = useState<Pessoa | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [ultimo, setUltimo] = useState<Pessoa | null>(null);
  const [convite, setConvite] = useState<Convite | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erroConvite, setErroConvite] = useState<{ campo: "email" | "nome" | ""; texto: string; codigo?: string | null } | null>(null);

  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      setDados(await api<Resposta>("/api/v2/equipe"));
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-EQP-101");
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const pessoas = useMemo(() => dados?.pessoas || [], [dados]);
  const admins = pessoas.filter((p) => p.papel === "admin");
  const ehEu = (p: Pessoa) => (!!eu.id && p.userId === eu.id) || (!!eu.email && p.email.toLowerCase() === eu.email.toLowerCase());
  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return pessoas
      .filter((p) => !q || `${p.nome} ${p.email}`.toLowerCase().includes(q))
      .filter((p) => !fPapel || p.papel === fPapel)
      .filter((p) => !fSit || p.situacao === fSit);
  }, [pessoas, busca, fPapel, fSit]);
  const convites = pessoas.filter((p) => p.situacao === "convidado");

  async function trocarPapel(p: Pessoa, papel: "admin" | "operator") {
    if (p.papel === papel) return;
    if (p.papel === "admin" && admins.length <= 1) {
      setUltimo(p);
      return;
    }
    setTrocando(p.userId);
    try {
      await api(`/api/v2/equipe/${p.userId}`, { method: "PATCH", json: { papel } });
      toast.ok("Papel alterado", `${p.nome} agora é ${NOME_PAPEL[papel]}. Já vale no próximo clique dele.`);
      await carregar();
    } catch (e) {
      const ea = erroDe(e);
      if (ea.codigo === "DADG-EQP-001") setUltimo(p);
      else toast.erro("Não foi possível mudar o papel", { texto: `${ea.mensagem} O papel continua o mesmo.`, codigo: ea.codigo || "DADG-EQP-102" });
    } finally {
      setTrocando(null);
    }
  }

  async function confirmarRemover() {
    if (!remover) return;
    const p = remover;
    setRemovendo(true);
    try {
      const r = await api<{ entrada?: string }>(`/api/v2/equipe/${p.userId}`, { method: "DELETE" });
      setRemover(null);
      toast.ok(
        "Acesso removido",
        `${p.nome} saiu do painel. O acesso fica na lixeira por 7 dias.`,
        r.entrada
          ? {
              rotulo: "Desfazer",
              aoClicar: async () => {
                try {
                  await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: r.entrada } });
                  toast.ok("Acesso devolvido", `${p.nome} voltou com o papel ${NOME_PAPEL[p.papel]}.`);
                  carregar();
                } catch (e) {
                  toast.falhou("Não foi possível desfazer", e);
                }
              },
            }
          : undefined,
      );
      carregar();
    } catch (e) {
      const ea = erroDe(e);
      setRemover(null);
      toast.erro("Não foi possível remover o acesso", { texto: ea.mensagem, codigo: ea.codigo || "DADG-EQP-102" });
    } finally {
      setRemovendo(false);
    }
  }

  function pedirRemover(p: Pessoa) {
    if (p.papel === "admin" && admins.length <= 1) setUltimo(p);
    else setRemover(p);
  }

  async function enviarConvite() {
    if (!convite) return;
    const email = convite.email.trim().toLowerCase();
    if (!emailOk(email)) return setErroConvite({ campo: "email", texto: "Confira o e-mail: falta o @ ou o domínio.", codigo: "DADG-EQP-003" });
    if (convite.nome.trim().length < 3) return setErroConvite({ campo: "nome", texto: "Escreva o nome completo (pelo menos 3 letras).", codigo: "DADG-USR-003" });
    const ja = pessoas.find((p) => p.email.toLowerCase() === email);
    if (ja && ja.papel === convite.papel)
      return setErroConvite({ campo: "email", texto: `${ja.nome} já tem acesso, com o papel ${NOME_PAPEL[ja.papel]}. Para mudar, troque o papel na lista.`, codigo: "DADG-EQP-002" });
    setEnviando(true);
    setErroConvite(null);
    try {
      const r = await api<{ emailEnviado: boolean; codigoEmail?: string | null }>("/api/v2/equipe", { method: "POST", json: { ...convite, email } });
      setConvite(null);
      if (r.emailEnviado) toast.ok(`Convite enviado para ${email}`, "Ele aparece na lista como Convite enviado até criar a senha.");
      else toast.erro("Acesso criado, mas o e-mail não saiu", { texto: "Confira o e-mail em Configurações > E-mail e convide de novo para reenviar.", codigo: r.codigoEmail || "DADG-MAIL-101" });
      carregar();
    } catch (e) {
      const ea = e instanceof ErroApi ? e : erroDe(e);
      const campo = ea.codigo === "DADG-EQP-002" || ea.codigo === "DADG-EQP-003" ? "email" : ea.codigo === "DADG-USR-003" ? "nome" : "";
      setErroConvite({ campo, texto: ea.mensagem, codigo: ea.codigo });
    } finally {
      setEnviando(false);
    }
  }

  const colunas: Coluna<Pessoa>[] = [
    {
      titulo: "Pessoa",
      celCls: "cel-titulo",
      celula: (p) => (
        <div className="linha">
          <Avatar nome={p.nome} />
          <div style={{ minWidth: 0 }}>
            <span className="principal">{p.nome}</span>
            <span className="sub corta">{p.email}</span>
          </div>
        </div>
      ),
    },
    {
      titulo: "Papel",
      rotulo: "Papel",
      celula: (p) =>
        ehEu(p) ? (
          <span className="medio">{NOME_PAPEL[p.papel]}</span>
        ) : (
          <Selecao
            aria-label={`Papel de ${p.nome}`}
            value={p.papel}
            disabled={trocando === p.userId}
            onChange={(e) => trocarPapel(p, e.target.value as "admin" | "operator")}
          >
            {p.papel === "outro" ? <option value="outro">{p.papeis.join(", ") || "Outro papel"}</option> : null}
            <option value="admin">Administrador</option>
            <option value="operator">Operador de presença</option>
          </Selecao>
        ),
    },
    {
      titulo: "Último acesso",
      rotulo: "Último acesso",
      celula: (p) => (p.ultimoAcesso ? <span className="num" title={dataBR(p.ultimoAcesso, true)}>{quandoCurto(p.ultimoAcesso)}</span> : <span className="fraco">nunca entrou</span>),
    },
    {
      titulo: "Situação",
      celCls: "cel-canto",
      celula: (p) =>
        ehEu(p) ? (
          <Etiqueta tipo="acento">Você</Etiqueta>
        ) : p.situacao === "convidado" ? (
          <Etiqueta tipo="atencao">Convite enviado</Etiqueta>
        ) : p.situacao === "bloqueado" ? (
          <Etiqueta tipo="perigo">Bloqueado</Etiqueta>
        ) : (
          <Etiqueta tipo="ok">Ativo</Etiqueta>
        ),
    },
    {
      titulo: "",
      cls: "col-acoes",
      celCls: (p) => (ehEu(p) ? "col-acoes esconde-celular" : "col-acoes"),
      celula: (p) =>
        ehEu(p) ? null : (
          <div className="linha">
            <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => pedirRemover(p)}>
              {`Remover acesso de ${p.nome}`}
            </Botao>
          </div>
        ),
    },
  ];

  const naoConfigurado = dados && !dados.configurado;

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Equipe e acessos"
        trilha={[["Painel", "/"], ["Equipe e acessos"]]}
        desc="Quem entra no painel e o que cada um vê. A entrada usa o login do DADG: senha e verificação em duas etapas ficam lá, não aqui."
        acoes={
          <Botao
            tipo="primario"
            icone="email"
            disabled={!dados?.configurado}
            onClick={() => {
              setErroConvite(null);
              setConvite(CONVITE_VAZIO);
            }}
          >
            Convidar pessoa
          </Botao>
        }
      />

      {erro !== undefined ? (
        <ErroCarregar titulo="Não foi possível carregar a equipe" texto="O login do DADG não respondeu. Ninguém perdeu o acesso." codigo={erro} aoTentar={carregar} />
      ) : !dados ? (
        <Esqueleto texto="Carregando equipe…" numeros={4} />
      ) : naoConfigurado ? (
        <Vazio
          icone="plugue"
          titulo="O login do DADG ainda não está ligado ao painel"
          texto={
            <>
              Sem essa ligação, o painel não consegue listar nem convidar pessoas. Quem já tem acesso continua entrando normalmente. O TI configura as variáveis do servidor.
              <br />
              <CodigoErro codigo="DADG-EQP-103" />
            </>
          }
          acoes={
            <Botao icone="atualizar" onClick={carregar}>
              Tentar novamente
            </Botao>
          }
        />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={[
              { rotulo: "Pessoas com acesso", valor: numBR(pessoas.length) },
              { rotulo: "Administradores", valor: numBR(admins.length) },
              { rotulo: "Operadores de presença", valor: numBR(pessoas.filter((p) => p.papel === "operator").length) },
              { rotulo: "Convites pendentes", valor: numBR(convites.length), notaCls: convites.length ? "alerta" : "" },
            ]}
          />
          <Aviso icone="cadeado">Mudar um papel aqui muda no login do DADG na hora; quem perde o acesso sai do painel no próximo clique. O painel não deixa remover o último administrador.</Aviso>
          <div>
            <div className="filtros">
              <Busca valor={busca} aoMudar={setBusca} ph="Nome ou e-mail" />
              <Selecao aria-label="Papel" value={fPapel} onChange={(e) => setFPapel(e.target.value)} style={{ width: "auto" }}>
                <option value="">Papel: todos</option>
                <option value="admin">Administrador</option>
                <option value="operator">Operador de presença</option>
                {pessoas.some((p) => p.papel === "outro") ? <option value="outro">Outro papel</option> : null}
              </Selecao>
              <Selecao aria-label="Situação" value={fSit} onChange={(e) => setFSit(e.target.value)} style={{ width: "auto" }}>
                <option value="">Situação: todas</option>
                <option value="ativo">Ativo</option>
                <option value="convidado">Convite enviado</option>
                <option value="bloqueado">Bloqueado</option>
              </Selecao>
            </div>
            {filtradas.length ? (
              <Tabela colunas={colunas} linhas={filtradas} chave={(p) => p.userId} rodape={<span>{numBR(filtradas.length)} {filtradas.length === 1 ? "pessoa" : "pessoas"}</span>} />
            ) : (
              <Vazio
                titulo={pessoas.length ? "Ninguém com estes filtros" : "Ninguém tem acesso ao painel ainda"}
                texto={pessoas.length ? "Confira a grafia ou limpe os filtros." : "Convide a primeira pessoa da equipe."}
                acoes={
                  pessoas.length ? (
                    <Botao
                      pequeno
                      onClick={() => {
                        setBusca("");
                        setFPapel("");
                        setFSit("");
                      }}
                    >
                      Limpar filtros
                    </Botao>
                  ) : null
                }
              />
            )}
          </div>
          <Cartao titulo="O que cada papel vê" acoes={<span className="pequeno fraco">2 papéis</span>}>
            <div className="pilha">
              <div className="legenda-papeis pequeno apoio">
                <Pode c="e" />
                <Pode c="v" />
                <span className="pode pode--n">— não aparece no menu</span>
              </div>
              <div className="so-computador">
                <Tabela
                  cls="matriz"
                  colunas={[
                    { titulo: "Área", celula: (l: [string, string]) => <span className="principal">{l[0]}</span> },
                    { titulo: "Administrador", celula: (l: [string, string]) => <Pode c={l[1].split(" ")[0]} /> },
                    { titulo: "Operador de presença", celula: (l: [string, string]) => <Pode c={l[1].split(" ")[1]} /> },
                  ]}
                  linhas={MATRIZ}
                  chave={(l) => l[0]}
                />
              </div>
              <ul className="lista so-celular papeis-celular">
                {(["admin", "operator"] as const).map((p, k) => (
                  <li key={p} className="lista__item" style={{ alignItems: "flex-start" }}>
                    <div className="cresce" style={{ minWidth: 0 }}>
                      <span className="lista__titulo">{NOME_PAPEL[p]}</span>
                      <div className="lista__meta">{DESC_PAPEL[p]}</div>
                      <div className="lista__meta">
                        Vê:{" "}
                        {MATRIZ.filter(([, c]) => c.split(" ")[k] !== "-")
                          .map(([a]) => a)
                          .join(", ")}
                        .
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="pequeno fraco">Hoje o login do DADG só tem Administrador e Operador de presença. Papéis por área (Ouvidoria, Blog, CLAM, Certificados) ainda são proposta.</p>
            </div>
          </Cartao>
        </div>
      )}

      <Dialogo
        aberto={!!convite}
        aoFechar={() => !enviando && setConvite(null)}
        icone="email"
        largo
        titulo="Convidar pessoa"
        texto="Ela recebe um e-mail do login do DADG para criar a senha. O convite vale por 7 dias."
        rodape={
          <>
            <Botao onClick={() => setConvite(null)} disabled={enviando}>
              Cancelar
            </Botao>
            <Botao tipo="primario" icone="mandar" ocupado={enviando} disabled={!convite?.email || erroConvite?.codigo === "DADG-EQP-002"} onClick={enviarConvite}>
              Enviar convite
            </Botao>
          </>
        }
      >
        {convite ? (
          <div className="pilha">
            <div className="grade-campos">
              <Campo
                rotulo="E-mail"
                erro={
                  erroConvite?.campo === "email" ? (
                    <>
                      {erroConvite.texto} <CodigoErro codigo={erroConvite.codigo} />
                    </>
                  ) : undefined
                }
              >
                <Entrada
                  type="email"
                  autoComplete="off"
                  value={convite.email}
                  erro={erroConvite?.campo === "email"}
                  onChange={(e) => {
                    setConvite({ ...convite, email: e.target.value });
                    if (erroConvite?.campo === "email") setErroConvite(null);
                  }}
                />
              </Campo>
              <Campo
                rotulo="Nome"
                erro={
                  erroConvite?.campo === "nome" ? (
                    <>
                      {erroConvite.texto} <CodigoErro codigo={erroConvite.codigo} />
                    </>
                  ) : undefined
                }
              >
                <Entrada value={convite.nome} erro={erroConvite?.campo === "nome"} onChange={(e) => setConvite({ ...convite, nome: e.target.value })} />
              </Campo>
            </div>
            <div className="campo">
              <span className="campo__rotulo">Papel</span>
              <div className="opcoes" role="radiogroup" aria-label="Papel">
                {(["admin", "operator"] as const).map((p) => (
                  <Opcao key={p} titulo={NOME_PAPEL[p]} sub={DESC_PAPEL[p]} marcada={convite.papel === p} aoEscolher={() => setConvite({ ...convite, papel: p })} />
                ))}
              </div>
            </div>
            <Campo rotulo="Recado no convite" opcional>
              <AreaTexto rows={2} maxLength={400} value={convite.recado} onChange={(e) => setConvite({ ...convite, recado: e.target.value })} />
            </Campo>
            {erroConvite && !erroConvite.campo ? (
              <Aviso tipo="perigo" icone="alerta">
                {erroConvite.texto} <CodigoErro codigo={erroConvite.codigo} />
              </Aviso>
            ) : null}
          </div>
        ) : null}
      </Dialogo>

      <Confirmar
        aberto={!!remover}
        aoFechar={() => !removendo && setRemover(null)}
        perigo
        titulo={`Remover o acesso de ${remover?.nome || ""}?`}
        texto={`Sai do painel no próximo clique. A conta no login do DADG continua (para o site e o perfil de aluno); só o papel ${remover ? NOME_PAPEL[remover.papel] : ""} é retirado.`}
        botao="Remover acesso"
        ocupado={removendo}
        aoConfirmar={confirmarRemover}
      >
        <Aviso icone="lixeira">O acesso vai para a lixeira por 7 dias: restaurar devolve o mesmo papel. O que a pessoa fez continua no Histórico.</Aviso>
      </Confirmar>

      <Dialogo
        aberto={!!ultimo}
        aoFechar={() => setUltimo(null)}
        icone="alerta"
        perigo
        titulo="Não dá para tirar o último administrador"
        texto={`${ultimo?.nome || "Esta pessoa"} é o único administrador. Para tirar o papel dele, dê o papel Administrador a outra pessoa antes.`}
        rodape={
          <Botao tipo="primario" onClick={() => setUltimo(null)}>
            Entendi
          </Botao>
        }
      >
        <div>
          <CodigoErro codigo="DADG-EQP-001" />
        </div>
      </Dialogo>
    </div>
  );
}
