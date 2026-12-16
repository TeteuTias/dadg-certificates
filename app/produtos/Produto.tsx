"use client";
// Produtos DADG: CRM WhatsApp e caixas de e-mail @dadg.com.br. Listar, criar (senha mostrada uma vez, com Copiar),
// redefinir senha, apagar com a frase APAGAR e abrir a plataforma. Contas do sistema não têm o botão apagar.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Avatar, Aviso, Botao, BotaoLink, Busca, Cartao, Campo, Confirmar, ConfirmarFrase, Dialogo, Entrada, Etiqueta, Numeros, Opcao, Tabela, TopoPagina, dataBR, numBR, type Coluna } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";

type Produto = "crm" | "email";
type ItemCrm = { id: string; nome: string; email: string; papel: string; status: string; criado?: string };
type Caixa = { id: string; nome: string; endereco: string; descricao: string; usadoBytes: number; criada: string | null; sistema: boolean };
type Resposta = { configurado: boolean; link: string; dominio?: string; itens: (ItemCrm | Caixa)[] };

const PAPEL_CRM: Record<string, string> = { admin: "Administrador", gerente: "Gerente", atendente: "Atendente" };
const DESC_PAPEL: Record<string, string> = { atendente: "Atende as conversas da fila dele.", gerente: "Vê as filas da equipe e os relatórios.", admin: "Vê tudo, relatórios e configura o robô." };
const tamanho = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB` : b >= 1024 ** 2 ? `${Math.round(b / 1024 ** 2)} MB` : b > 0 ? `${Math.max(1, Math.round(b / 1024))} KB` : "vazia");

function SenhaGerada({ senha }: { senha: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="senha-gerada">
      <span className="mono">{senha}</span>
      <Botao
        so
        pequeno
        tipo="fantasma"
        icone={ok ? "visto" : "copiar"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(senha);
          } catch {
            /* sem permissão: a senha continua visível para copiar à mão */
          }
          setOk(true);
        }}
      >
        {ok ? "Senha copiada" : "Copiar senha"}
      </Botao>
    </div>
  );
}

type Nova = { nome: string; email: string; papel: string; local: string };

export default function ProdutoTela({ produto }: { produto: Produto }) {
  const crm = produto === "crm";
  const toast = useToast();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState<Nova | null>(null);
  const [criando, setCriando] = useState(false);
  const [erroNova, setErroNova] = useState<{ texto: string; codigo: string | null } | null>(null);
  const [senhaMostrar, setSenhaMostrar] = useState<{ titulo: string; texto: string; senha: string } | null>(null);
  const [pedirSenha, setPedirSenha] = useState<{ id: string; rotulo: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [apagar, setApagar] = useState<{ id: string; rotulo: string } | null>(null);
  const [apagando, setApagando] = useState(false);

  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      setDados(await api<Resposta>(`/api/v2/produtos/${produto}`));
    } catch (e) {
      setErro(erroDe(e).codigo || (crm ? "DADG-PRD-101" : "DADG-PRD-102"));
    }
  }, [produto, crm]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const dominio = dados?.dominio || "dadg.com.br";
  const itens = useMemo(() => dados?.itens || [], [dados]);
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itens.filter((i) => !q || JSON.stringify(i).toLowerCase().includes(q));
  }, [itens, busca]);

  async function criar() {
    if (!nova) return;
    setCriando(true);
    setErroNova(null);
    try {
      if (crm) {
        const email = nova.email.trim().toLowerCase();
        if ((itens as ItemCrm[]).some((i) => i.email.toLowerCase() === email)) {
          const ja = (itens as ItemCrm[]).find((i) => i.email.toLowerCase() === email)!;
          setErroNova({ texto: `${ja.nome} já usa o CRM, como ${PAPEL_CRM[ja.papel] || ja.papel}.`, codigo: "DADG-PRD-002" });
          return;
        }
        const r = await api<{ email: string; senha: string }>("/api/v2/produtos/crm", { method: "POST", json: { nome: nova.nome.trim(), email, papel: nova.papel } });
        setNova(null);
        setSenhaMostrar({ titulo: `${nova.nome.trim()} já pode entrar no CRM`, texto: `Passe esta senha para ${r.email} por um canal seguro. Ela aparece só agora.`, senha: r.senha });
      } else {
        const r = await api<{ endereco: string; senha: string }>("/api/v2/produtos/email", { method: "POST", json: { local: nova.local.trim().toLowerCase(), nome: nova.nome.trim() } });
        setNova(null);
        setSenhaMostrar({ titulo: `Caixa ${r.endereco} criada`, texto: "Passe a senha temporária para a pessoa por um canal seguro. Ela aparece só agora; no primeiro acesso ao webmail, a pessoa cria a própria.", senha: r.senha });
      }
      carregar();
    } catch (e) {
      const ea = erroDe(e);
      setErroNova({ texto: ea.mensagem, codigo: ea.codigo || "DADG-PRD-101" });
    } finally {
      setCriando(false);
    }
  }

  async function gerarSenha() {
    if (!pedirSenha) return;
    setGerando(true);
    try {
      const r = await api<{ senha: string }>(`/api/v2/produtos/${produto}/${encodeURIComponent(pedirSenha.id)}/senha`, { method: "POST" });
      setSenhaMostrar({ titulo: `Senha nova de ${pedirSenha.rotulo}`, texto: "A senha antiga já parou de funcionar. Passe esta por um canal seguro; ela aparece só agora.", senha: r.senha });
      setPedirSenha(null);
    } catch (e) {
      toast.erro("Não foi possível redefinir a senha", { texto: `A senha de ${pedirSenha.rotulo} continua a mesma. ${erroDe(e).mensagem}`, codigo: erroDe(e).codigo || "DADG-PRD-104" });
      setPedirSenha(null);
    } finally {
      setGerando(false);
    }
  }

  async function confirmarApagar() {
    if (!apagar) return;
    setApagando(true);
    try {
      await api(`/api/v2/produtos/${produto}/${encodeURIComponent(apagar.id)}`, { method: "DELETE", json: { frase: "APAGAR" } });
      toast.ok(crm ? "Acesso ao CRM apagado" : "Caixa apagada", crm ? `${apagar.rotulo} não entra mais no CRM. As conversas que atendeu continuam lá.` : `${apagar.rotulo} foi apagada com as mensagens.`);
      setApagar(null);
      carregar();
    } catch (e) {
      toast.falhou(crm ? "Não foi possível apagar o acesso" : "Não foi possível apagar a caixa", e);
      setApagar(null);
    } finally {
      setApagando(false);
    }
  }

  const colCrm: Coluna<ItemCrm>[] = [
    {
      titulo: "Pessoa",
      celCls: "cel-titulo",
      celula: (u) => (
        <span className="linha" style={{ minWidth: 0 }}>
          <Avatar nome={u.nome} />
          <span style={{ minWidth: 0 }}>
            <span className="principal">{u.nome}</span>
            <span className="sub corta">{u.email}</span>
          </span>
        </span>
      ),
    },
    { titulo: "Papel", rotulo: "Papel", celula: (u) => <Etiqueta tipo={u.papel === "admin" ? "acento" : ""}>{PAPEL_CRM[u.papel] || u.papel}</Etiqueta> },
    { titulo: "Situação", rotulo: "Situação", celula: (u) => (/ativ|online|ok/i.test(u.status) || !u.status ? <Etiqueta tipo="ok">Ativo</Etiqueta> : <Etiqueta>{u.status}</Etiqueta>) },
    { titulo: "Criado", rotulo: "Criado", celula: (u) => (u.criado ? <span className="num">{dataBR(u.criado)}</span> : <span className="fraco">—</span>) },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (u) => (
        <div className="linha">
          <Botao so pequeno tipo="fantasma" icone="senha" onClick={() => setPedirSenha({ id: u.id, rotulo: u.nome })}>
            {`Redefinir senha de ${u.nome}`}
          </Botao>
          <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => setApagar({ id: u.id, rotulo: u.nome })}>
            {`Apagar acesso de ${u.nome}`}
          </Botao>
        </div>
      ),
    },
  ];
  const colCaixa: Coluna<Caixa>[] = [
    {
      titulo: "Endereço",
      celCls: "cel-titulo",
      celula: (c) => (
        <>
          <span className="principal mono" style={{ fontSize: "var(--t-13)" }}>
            {c.endereco}
          </span>
          <span className="sub">{c.descricao || c.nome}</span>
        </>
      ),
    },
    { titulo: "Tipo", rotulo: "Tipo", celCls: "cel-canto", celula: (c) => (c.sistema ? <Etiqueta tipo="contorno" icone="cadeado">Do sistema</Etiqueta> : <Etiqueta>Caixa</Etiqueta>) },
    { titulo: "Espaço usado", rotulo: "Espaço usado", celula: (c) => <span className="pequeno num">{tamanho(c.usadoBytes)}</span> },
    { titulo: "Criada", rotulo: "Criada", celula: (c) => (c.criada ? <span className="num">{dataBR(c.criada)}</span> : <span className="fraco">—</span>) },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (c) => (
        <div className="linha">
          <Botao so pequeno tipo="fantasma" icone="senha" onClick={() => setPedirSenha({ id: c.id, rotulo: c.endereco })}>
            {`Redefinir senha de ${c.endereco}`}
          </Botao>
          {c.sistema ? null : (
            <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => setApagar({ id: c.id, rotulo: c.endereco })}>
              {`Apagar caixa ${c.endereco}`}
            </Botao>
          )}
        </div>
      ),
    },
  ];

  const titulo = crm ? "CRM WhatsApp" : "E-mail do DADG";
  const linkTexto = crm ? "Abrir o CRM" : "Abrir o webmail";
  const totalBytes = crm ? 0 : (itens as Caixa[]).reduce((s, c) => s + (c.usadoBytes || 0), 0);
  const podeCriar = !!nova && nova.nome.trim().length > 1 && (crm ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nova.email.trim()) : /^[a-z0-9](?:[a-z0-9._-]{0,40}[a-z0-9])?$/.test(nova.local.trim().toLowerCase()));

  return (
    <div className="pagina">
      <TopoPagina
        titulo={titulo}
        trilha={[["Painel", "/"], ["Produtos DADG"], [crm ? "CRM WhatsApp" : "E-mail"]]}
        desc={crm ? "Atendimento do DADG pelo WhatsApp. Aqui você vê quem tem acesso ao CRM e cria, redefine ou apaga acessos." : `Caixas @${dominio} de pessoas, coordenadorias e compartilhadas.`}
        acoes={
          <BotaoLink href={dados?.link || (crm ? "https://crm.dadg.com.br" : "https://webmail.dadg.com.br")} tipo="primario" externo>
            {linkTexto}
          </BotaoLink>
        }
      />
      {erro !== undefined ? (
        <ErroCarregar
          titulo={crm ? "O CRM não respondeu" : "O servidor de e-mail não respondeu"}
          texto={crm ? "Não deu para ler os usuários. Tente abrir o CRM direto." : "As mensagens não se perdem. Tente de novo em alguns minutos ou abra o webmail."}
          codigo={erro}
          aoTentar={carregar}
        />
      ) : !dados ? (
        <Esqueleto texto={crm ? "Carregando o CRM…" : "Carregando caixas…"} numeros={3} />
      ) : !dados.configurado ? (
        <Vazio
          icone="plugue"
          titulo={crm ? "O CRM ainda não está ligado ao painel" : "O servidor de e-mail ainda não está ligado ao painel"}
          texto={
            <>
              {crm ? "O CRM continua funcionando no endereço dele; só a gestão de acessos por aqui fica desligada." : "As caixas continuam funcionando no webmail; só a gestão por aqui fica desligada."} O TI configura as variáveis do servidor.
              <br />
              <CodigoErro codigo="DADG-PRD-105" />
            </>
          }
          acoes={
            <>
              <Botao icone="atualizar" onClick={carregar}>
                Tentar novamente
              </Botao>
              <BotaoLink href={dados.link} externo>
                {linkTexto}
              </BotaoLink>
            </>
          }
        />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={
              crm
                ? [
                    { rotulo: "Pessoas com acesso", valor: numBR(itens.length) },
                    { rotulo: "Administradores", valor: numBR((itens as ItemCrm[]).filter((u) => u.papel === "admin").length) },
                    { rotulo: "Atendentes", valor: numBR((itens as ItemCrm[]).filter((u) => u.papel === "atendente").length) },
                  ]
                : [
                    { rotulo: "Caixas", valor: numBR(itens.length) },
                    { rotulo: "Espaço usado", valor: tamanho(totalBytes) },
                    { rotulo: "Do sistema", valor: numBR((itens as Caixa[]).filter((c) => c.sistema).length), nota: "não podem ser apagadas" },
                  ]
            }
          />
          <Cartao
            titulo={
              <>
                {crm ? "Quem usa o CRM" : `Caixas @${dominio}`} <span className="contador-cartao">{itens.length}</span>
              </>
            }
            corpo=""
            acoes={
              <Botao
                tipo="primario"
                pequeno
                icone="adicionar"
                onClick={() => {
                  setErroNova(null);
                  setNova({ nome: "", email: "", papel: "atendente", local: "" });
                }}
              >
                {crm ? "Criar usuário" : "Criar caixa"}
              </Botao>
            }
          >
            {itens.length > 6 ? (
              <div className="filtros" style={{ padding: "12px 16px 0" }}>
                <Busca valor={busca} aoMudar={setBusca} ph={crm ? "Nome ou e-mail" : "Endereço ou nome"} />
              </div>
            ) : null}
            {!itens.length ? (
              <Vazio semCartao icone={crm ? "crm-whatsapp" : "caixa-email"} titulo={crm ? "Ninguém tem acesso ao CRM ainda" : "Nenhuma caixa ainda"} texto={crm ? "Crie o primeiro usuário." : "Crie a primeira caixa."} />
            ) : !filtrados.length ? (
              <Vazio semCartao titulo={`Nada encontrado para “${busca}”`} />
            ) : crm ? (
              <Tabela colunas={colCrm} linhas={filtrados as ItemCrm[]} chave={(u) => u.id} />
            ) : (
              <Tabela colunas={colCaixa} linhas={filtrados as Caixa[]} chave={(c) => c.id} />
            )}
          </Cartao>
          <Aviso icone="info">
            {crm
              ? "Administrador vê todas as conversas, relatórios e configura o robô. Atendente vê as conversas da fila dele. Quem é apagado não entra mais, mas as conversas que atendeu continuam no CRM."
              : "Contas do sistema (como a de envios automáticos) não podem ser apagadas por aqui. Apagar uma caixa apaga também as mensagens dela."}
          </Aviso>
        </div>
      )}

      <Dialogo
        aberto={!!nova}
        aoFechar={() => !criando && setNova(null)}
        icone={crm ? "adicionar" : "caixa-email"}
        largo
        titulo={crm ? "Criar usuário do CRM" : "Criar caixa de e-mail"}
        texto={crm ? "A pessoa entra no CRM com o e-mail e a senha que aparece em seguida." : "A caixa já nasce com uma senha temporária. A pessoa troca no primeiro acesso ao webmail."}
        rodape={
          <>
            <Botao onClick={() => setNova(null)} disabled={criando}>
              Cancelar
            </Botao>
            <Botao tipo="primario" ocupado={criando} disabled={!podeCriar} onClick={criar}>
              {crm ? "Criar usuário" : "Criar caixa"}
            </Botao>
          </>
        }
      >
        {nova ? (
          <div className="pilha">
            {crm ? (
              <>
                <Campo rotulo="Nome">
                  <Entrada value={nova.nome} maxLength={120} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
                </Campo>
                <Campo rotulo="E-mail" ajuda="De preferência o @dadg.com.br da pessoa." erro={erroNova?.codigo === "DADG-PRD-002" ? <>{erroNova.texto} <CodigoErro codigo={erroNova.codigo} /></> : undefined}>
                  <Entrada type="email" value={nova.email} erro={erroNova?.codigo === "DADG-PRD-002"} onChange={(e) => (setNova({ ...nova, email: e.target.value }), setErroNova(null))} />
                </Campo>
                <div className="campo">
                  <span className="campo__rotulo">Papel</span>
                  <div className="opcoes" style={{ ["--n" as string]: 3 }}>
                    {["atendente", "gerente", "admin"].map((p) => (
                      <Opcao key={p} titulo={PAPEL_CRM[p]} sub={DESC_PAPEL[p]} marcada={nova.papel === p} aoEscolher={() => setNova({ ...nova, papel: p })} />
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="grade-campos">
                <Campo rotulo="Endereço" ajuda="Letras minúsculas, números, ponto e hífen." erro={erroNova?.codigo === "DADG-PRD-001" || erroNova?.codigo === "DADG-PRD-005" ? <>{erroNova.texto} <CodigoErro codigo={erroNova.codigo} /></> : undefined}>
                  <div className="entrada-sufixo">
                    <Entrada className="mono" value={nova.local} maxLength={42} autoComplete="off" onChange={(e) => (setNova({ ...nova, local: e.target.value.toLowerCase() }), setErroNova(null))} />
                    <span>@{dominio}</span>
                  </div>
                </Campo>
                <Campo rotulo="Nome">
                  <Entrada value={nova.nome} maxLength={120} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
                </Campo>
              </div>
            )}
            <p className="pequeno fraco">A senha é gerada pelo painel e aparece só uma vez, com o botão Copiar.</p>
            {erroNova && !["DADG-PRD-001", "DADG-PRD-002", "DADG-PRD-005"].includes(erroNova.codigo || "") ? (
              <Aviso tipo="perigo" icone="alerta">
                {erroNova.texto} <CodigoErro codigo={erroNova.codigo} />
              </Aviso>
            ) : null}
          </div>
        ) : null}
      </Dialogo>

      <Dialogo
        aberto={!!senhaMostrar}
        aoFechar={() => setSenhaMostrar(null)}
        icone="senha"
        titulo={senhaMostrar?.titulo || ""}
        texto={senhaMostrar?.texto}
        rodape={
          <Botao tipo="primario" onClick={() => setSenhaMostrar(null)}>
            Já copiei a senha
          </Botao>
        }
      >
        {senhaMostrar ? (
          <Campo rotulo={crm ? "Senha" : "Senha temporária"} ajuda="Mostrada só uma vez. Ao fechar, não dá para ver de novo: só redefinindo.">
            <SenhaGerada senha={senhaMostrar.senha} />
          </Campo>
        ) : null}
      </Dialogo>

      <Confirmar
        aberto={!!pedirSenha}
        aoFechar={() => !gerando && setPedirSenha(null)}
        icone="senha"
        titulo={`Redefinir a senha de ${pedirSenha?.rotulo || ""}?`}
        texto="A senha atual para de funcionar agora. Uma senha nova é gerada e aparece só uma vez."
        botao="Redefinir senha"
        ocupado={gerando}
        aoConfirmar={gerarSenha}
      />

      <ConfirmarFrase
        aberto={!!apagar}
        aoFechar={() => !apagando && setApagar(null)}
        titulo={crm ? `Apagar o acesso de ${apagar?.rotulo || ""} ao CRM?` : `Apagar a caixa ${apagar?.rotulo || ""}?`}
        texto={crm ? "A pessoa deixa de entrar no CRM agora. As conversas que atendeu continuam no CRM." : "Ninguém mais entra nela e as mensagens novas voltam para quem enviou."}
        frase="APAGAR"
        botao={crm ? "Apagar acesso" : "Apagar caixa"}
        ocupado={apagando}
        aoConfirmar={confirmarApagar}
      >
        <Aviso tipo="perigo" icone="alerta">
          <strong>Não tem volta.</strong> {crm ? "Para voltar, é preciso criar o acesso de novo." : "A caixa e as mensagens são apagadas de vez no servidor de e-mail."}
        </Aviso>
      </ConfirmarFrase>
    </div>
  );
}
