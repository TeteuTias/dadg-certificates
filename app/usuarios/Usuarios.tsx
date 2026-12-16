"use client";
// Usuários: perfis de alunos (POST /api/v1/admin/profiles/query, igual ao v1) + Criar usuário com convite
// (POST /api/v2/usuarios/convite). E-mails não aparecem nesta lista; a planilha sai com o CPF mascarado.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { AreaTexto, Avatar, Botao, Busca, Campo, Dialogo, Entrada, Etiqueta, Numeros, Opcao, Paginacao, Selecao, Tabela, TopoPagina, numBR, type Coluna } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";

type Linha = { id: string; name: string; period: number; cpfMasked: string; complete: boolean; privacyAccepted: boolean; updatedAt: string };
type Resposta = { data: Linha[]; pagination: { page: number; pageSize: number; total: number; pages: number }; totals: { profiles: number; privacyAccepted: number; privacyRequired: number } };
type Filtros = { search: string; period: string; completeness: string; lgpd: string };

const consultar = (f: Filtros, page: number, pageSize = 20) =>
  api<Resposta>("/api/v1/admin/profiles/query", { method: "POST", json: { search: f.search, period: f.period ? Number(f.period) : undefined, completeness: f.completeness, lgpd: f.lgpd, page, pageSize } });

function PreviaConvite({ nome, painel, recado }: { nome: string; painel: boolean; recado: string }) {
  const primeiro = nome.trim().split(/\s+/)[0] || "Tiago";
  return (
    <div className="email-previa" aria-label="Prévia do e-mail de convite">
      <div className="email-previa__meta">
        <span>
          <b>De</b> DADG &lt;nao-responda@dadg.com.br&gt;
        </span>
        <span>
          <b>Assunto</b> Sua conta no DADG está pronta
        </span>
      </div>
      <div className="email-previa__carta">
        <div className="email-previa__topo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/v2/dadg-simbolo.png" alt="Logo do DADG" width={34} height={34} />
          <span>DADG</span>
        </div>
        <div className="email-previa__corpo">
          <p className="email-previa__ola">Olá, {primeiro}!</p>
          <p>O DADG criou a sua conta. Com ela você vê seus certificados, se inscreve em eventos e participa da CLAM.{painel ? " Você também vai entrar no painel do DADG." : ""}</p>
          {recado.trim() ? <p style={{ whiteSpace: "pre-line", fontStyle: "italic" }}>“{recado.trim()}”</p> : null}
          <p>Para entrar, defina a sua senha:</p>
          <span className="email-previa__botao">Definir minha senha</span>
          <p className="email-previa__fraco">O link vale por 7 dias e só funciona uma vez. Se não foi você, ignore este e-mail.</p>
        </div>
        <div className="email-previa__rodape">
          <span>
            DADG · dadg.com.br
            <br />
            Este é um e-mail automático; não responda.
          </span>
        </div>
      </div>
    </div>
  );
}

type Nova = { nome: string; email: string; papel: "aluno" | "painel"; recado: string };
type ErroCampo = { campo: "nome" | "email" | "geral"; texto: string; codigo: string | null };

export default function Usuarios() {
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState<Filtros>({ search: "", period: "", completeness: "", lgpd: "" });
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [tentativa, setTentativa] = useState(0);
  const [exportando, setExportando] = useState(false);
  const [nova, setNova] = useState<Nova | null>(null);
  const [criando, setCriando] = useState(false);
  const [erroNova, setErroNova] = useState<ErroCampo | null>(null);

  useEffect(() => {
    let vivo = true;
    const t = window.setTimeout(async () => {
      setCarregando(true);
      setErro(null);
      try {
        const r = await consultar(f, pagina);
        if (vivo) setDados(r);
      } catch (e) {
        if (vivo) setErro(erroDe(e).codigo || "DADG-USR-101");
      } finally {
        if (vivo) setCarregando(false);
      }
    }, 250);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [f, pagina, tentativa]);

  const mudar = (p: Partial<Filtros>) => {
    setF((x) => ({ ...x, ...p }));
    setPagina(1);
  };
  const filtrado = !!(f.search || f.period || f.completeness || f.lgpd);

  async function exportar() {
    setExportando(true);
    try {
      const linhas: Linha[] = [];
      let p = 1, paginas = 1;
      do {
        const r = await consultar(f, p, 50);
        linhas.push(...r.data);
        paginas = Math.min(r.pagination.pages, 200);
        p++;
      } while (p <= paginas);
      const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = [["Nome", "CPF", "Período", "Cadastro", "LGPD", "Atualizado em"], ...linhas.map((l) => [l.name, l.cpfMasked, `${l.period}º`, l.complete ? "Completo" : "Incompleto", l.privacyAccepted ? "Em dia" : "Novo aceite", new Date(l.updatedAt).toLocaleDateString("pt-BR")])].map((x) => x.map(esc).join(";")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "alunos-dadg.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.ok("Planilha baixada", `${numBR(linhas.length)} perfis, com os filtros aplicados e o CPF mascarado.`);
    } catch (e) {
      toast.falhou("Não foi possível exportar a lista", e);
    } finally {
      setExportando(false);
    }
  }

  async function criar() {
    if (!nova) return;
    const nome = nova.nome.trim().replace(/\s+/g, " ");
    const email = nova.email.trim().toLowerCase();
    if (nome.split(" ").length < 2) return setErroNova({ campo: "nome", texto: "Escreva o nome e o sobrenome.", codigo: "DADG-USR-003" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErroNova({ campo: "email", texto: "Confira o e-mail.", codigo: "DADG-EQP-003" });
    setCriando(true);
    setErroNova(null);
    try {
      const r = await api<{ userId: string; nova?: boolean; emailEnviado: boolean; codigo?: string; mensagem?: string }>("/api/v2/usuarios/convite", { method: "POST", json: { nome, email, papel: nova.papel, recado: nova.recado.trim() || undefined } });
      setNova(null);
      if (!r.emailEnviado) {
        toast.erro("Usuário criado, mas o convite não saiu", { texto: `${nome} já tem a conta. Tente criar de novo com o mesmo e-mail para reenviar o convite.`, codigo: r.codigo || "DADG-USR-104" });
      } else {
        toast.ok(
          `Convite enviado para ${email}`,
          r.nova === false ? `${nome} já tinha conta no DADG: o link para definir a senha foi enviado de novo.` : `O link para definir a senha vale por 7 dias. O perfil aparece na lista quando ${nome.split(" ")[0]} completar o cadastro no site.`,
        );
      }
      if (nova.papel === "painel") toast.ok("Acesso ao painel liberado como Operador de presença", "Para trocar o papel, use Equipe e acessos.", { rotulo: "Abrir Equipe", aoClicar: () => router.push("/equipe") });
    } catch (e) {
      const ea = erroDe(e);
      const campo = ea.codigo === "DADG-USR-003" ? "nome" : ea.codigo === "DADG-EQP-003" || ea.codigo === "DADG-USR-002" ? "email" : "geral";
      setErroNova({ campo, texto: ea.mensagem, codigo: ea.codigo || "DADG-USR-105" });
    } finally {
      setCriando(false);
    }
  }

  const colunas: Coluna<Linha>[] = [
    {
      titulo: "Aluno",
      celCls: "cel-titulo",
      celula: (l) => (
        <Link className="linha" href={`/usuarios/${l.id}`}>
          <Avatar nome={l.name} />
          <span className="principal">{l.name}</span>
        </Link>
      ),
    },
    { titulo: "CPF", rotulo: "CPF", celula: (l) => <span className="mono">{l.cpfMasked || "não informado"}</span> },
    { titulo: "Período", rotulo: "Período", celula: (l) => (l.period ? `${l.period}º` : <span className="fraco">—</span>) },
    { titulo: "Cadastro", rotulo: "Cadastro", celula: (l) => <Etiqueta tipo={l.complete ? "ok" : "atencao"}>{l.complete ? "Completo" : "Incompleto"}</Etiqueta> },
    { titulo: "LGPD", celCls: "cel-canto", celula: (l) => <Etiqueta tipo={l.privacyAccepted ? "ok" : "atencao"}>{l.privacyAccepted ? "Em dia" : "Novo aceite"}</Etiqueta> },
    {
      titulo: "",
      cls: "col-acoes esconde-celular",
      celula: (l) => (
        <Botao so pequeno tipo="fantasma" icone="seta-direita" onClick={() => router.push(`/usuarios/${l.id}`)}>
          {`Abrir o perfil de ${l.name}`}
        </Botao>
      ),
    },
  ];

  const t = dados?.totals;
  return (
    <div className="pagina">
      <TopoPagina
        titulo="Alunos cadastrados"
        trilha={[["Painel", "/"], ["Usuários"]]}
        desc="Perfis de alunos. A maioria é criada pelo próprio aluno no site; daqui também dá para criar e mandar convite. E-mails não aparecem nesta lista."
        acoes={
          <>
            <Botao icone="baixar" ocupado={exportando} disabled={!dados?.pagination.total} onClick={exportar}>
              Exportar lista
            </Botao>
            <Botao
              tipo="primario"
              icone="adicionar"
              onClick={() => {
                setErroNova(null);
                setNova({ nome: "", email: "", papel: "aluno", recado: "" });
              }}
            >
              Criar usuário
            </Botao>
          </>
        }
      />
      {erro && !dados ? (
        <ErroCarregar titulo="Não foi possível carregar os perfis." texto="A conexão com o servidor falhou. Nada foi perdido." codigo={erro} aoTentar={() => setTentativa((x) => x + 1)} />
      ) : !dados ? (
        <Esqueleto texto="Carregando perfis…" numeros={4} />
      ) : (
        <div className="pilha pilha--6">
          <Numeros
            compacto
            itens={[
              { rotulo: "Perfis", valor: numBR(t!.profiles) },
              { rotulo: "LGPD em dia", valor: numBR(t!.privacyAccepted) },
              { rotulo: "Precisam de novo aceite", valor: numBR(t!.privacyRequired), icone: t!.privacyRequired ? "alerta" : undefined },
            ]}
          />
          <div>
            <div className="filtros">
              <Busca valor={f.search} aoMudar={(v) => mudar({ search: v })} ph="Nome ou CPF completo" />
              <Selecao aria-label="Período" value={f.period} onChange={(e) => mudar({ period: e.target.value })} style={{ width: "auto" }}>
                <option value="">Período: todos</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1}º período
                  </option>
                ))}
              </Selecao>
              <Selecao aria-label="Cadastro" value={f.completeness} onChange={(e) => mudar({ completeness: e.target.value })} style={{ width: "auto" }}>
                <option value="">Cadastro: todos</option>
                <option value="complete">Completo</option>
                <option value="incomplete">Incompleto</option>
              </Selecao>
              <Selecao aria-label="LGPD" value={f.lgpd} onChange={(e) => mudar({ lgpd: e.target.value })} style={{ width: "auto" }}>
                <option value="">LGPD: todos</option>
                <option value="current">Em dia</option>
                <option value="required">Novo aceite</option>
              </Selecao>
              <span className="cresce" />
              <span className="pequeno fraco">A planilha sai com os filtros aplicados e o CPF mascarado.</span>
            </div>
            {erro ? (
              <div className="aviso aviso--perigo" role="alert" style={{ marginBottom: 12 }}>
                Não foi possível atualizar a lista. <CodigoErro codigo={erro} />
              </div>
            ) : null}
            {!dados.data.length && !carregando ? (
              <Vazio
                icone="usuarios"
                titulo="Nenhum perfil encontrado."
                texto={filtrado ? "Confira o nome ou digite o CPF completo, só os números. O aluno precisa ter criado o perfil no site, ou ser criado aqui." : "Nenhum aluno criou o perfil ainda."}
                acoes={
                  filtrado ? (
                    <Botao icone="fechar" onClick={() => mudar({ search: "", period: "", completeness: "", lgpd: "" })}>
                      Limpar filtros
                    </Botao>
                  ) : undefined
                }
              />
            ) : (
              <div aria-busy={carregando} style={{ opacity: carregando ? 0.6 : 1 }}>
                <Tabela
                  aoAbrir={(l) => router.push(`/usuarios/${l.id}`)}
                  colunas={colunas}
                  linhas={dados.data}
                  chave={(l) => l.id}
                  rodape={<Paginacao texto={`Página ${dados.pagination.page} de ${dados.pagination.pages} · ${numBR(dados.pagination.total)} ${dados.pagination.total === 1 ? "perfil" : "perfis"}`} pagina={pagina} total={dados.pagination.pages} aoMudar={setPagina} />}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <Dialogo
        aberto={!!nova}
        aoFechar={() => !criando && setNova(null)}
        icone="adicionar"
        xl
        titulo="Criar usuário"
        texto="Cria a conta no login do DADG e manda um convite para a pessoa definir a senha."
        rodape={
          <>
            <Botao onClick={() => setNova(null)} disabled={criando}>
              Cancelar
            </Botao>
            <Botao tipo="primario" icone="mandar" ocupado={criando} disabled={!nova?.nome.trim() || !nova?.email.trim()} onClick={criar}>
              Criar e enviar convite
            </Botao>
          </>
        }
      >
        {nova ? (
          <div className="criar-usuario">
            <div className="pilha">
              <Campo rotulo="Nome completo" erro={erroNova?.campo === "nome" ? <>{erroNova.texto} <CodigoErro codigo={erroNova.codigo} /></> : undefined}>
                <Entrada value={nova.nome} maxLength={120} erro={erroNova?.campo === "nome"} onChange={(e) => (setNova({ ...nova, nome: e.target.value }), setErroNova(null))} />
              </Campo>
              <Campo rotulo="E-mail" ajuda="É o login dele no DADG." erro={erroNova?.campo === "email" ? <>{erroNova.texto} <CodigoErro codigo={erroNova.codigo} /></> : undefined}>
                <Entrada type="email" value={nova.email} maxLength={120} erro={erroNova?.campo === "email"} onChange={(e) => (setNova({ ...nova, email: e.target.value }), setErroNova(null))} />
              </Campo>
              <div className="campo">
                <span className="campo__rotulo">Papel</span>
                <div className="opcoes">
                  <Opcao titulo="Aluno" sub="Perfil no site: certificados, inscrições e CLAM." marcada={nova.papel === "aluno"} aoEscolher={() => setNova({ ...nova, papel: "aluno" })} />
                  <Opcao titulo="Acesso ao painel" sub="Também entra no painel, como Operador de presença. O papel muda em Equipe e acessos." marcada={nova.papel === "painel"} aoEscolher={() => setNova({ ...nova, papel: "painel" })} />
                </div>
              </div>
              <Campo rotulo="Recado no convite" opcional>
                <AreaTexto rows={2} maxLength={400} value={nova.recado} onChange={(e) => setNova({ ...nova, recado: e.target.value })} />
              </Campo>
              <p className="pequeno fraco">CPF e período o próprio aluno informa ao completar o perfil no site; depois dá para corrigir aqui no perfil dele.</p>
              {erroNova?.campo === "geral" ? (
                <div className="aviso aviso--perigo" role="alert">
                  {erroNova.texto} <CodigoErro codigo={erroNova.codigo} />
                </div>
              ) : null}
            </div>
            <div className="pilha pilha--2">
              <span className="campo__rotulo">Prévia do convite</span>
              <PreviaConvite nome={nova.nome} painel={nova.papel === "painel"} recado={nova.recado} />
            </div>
          </div>
        ) : null}
      </Dialogo>
    </div>
  );
}
