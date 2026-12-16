"use client";
// Configurações: menu lateral em grupos (Painel, DADG, Sistema) e uma aba por vez (/configuracoes?aba=<id>).
// Geral mantém o liga/desliga do blog do v1 (GET/PUT /api/v1/settings {blogEnabled}); o resto usa /api/v2/configuracoes.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Aviso, Botao, Chave, Etiqueta, Icone, Secao, Situacao, TopoPagina } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar } from "@/components/v2/estados";
import type { Configuracoes as Cfg } from "@/lib/v2/configuracoes";
import { GRUPOS_CFG, ABAS_CFG, type AbaCfg } from "./abas";
import { Coordenadorias, Email, Escopo, Gestao, Manutencao, Organizacao, Periodos, Privacidade } from "./secoes";

export type Integracoes = Record<"banco" | "armazenamento" | "smtp" | "login" | "crm" | "email", { configurado: boolean }>;
export type DadosCfg = { configuracoes: Cfg; integracoes: Integracoes };

const DESC: Record<AbaCfg, string> = {
  geral: "O que vale para o painel, para o DADG e para os sistemas ligados a ele.",
  organizacao: "Dados do DADG usados no site, nos certificados e nos e-mails.",
  gestao: "Diretoria, cargos e vigência. Usada nas assinaturas dos certificados e dos e-mails.",
  coordenadorias: "Cada coordenadoria com responsável, e-mail e cor. O e-mail é o usado em Avisos.",
  periodos: "Semestres do calendário acadêmico.",
  email: "Remetente, assinatura e rodapé dos e-mails que o painel manda.",
  integracoes: "Sistemas ligados ao painel, com situação e teste de conexão.",
  privacidade: "Prazos de guarda, lixeira e pedidos de titulares.",
  manutencao: "Modo manutenção do site e referências para o TI.",
};

function Nav({ aba }: { aba: AbaCfg }) {
  return (
    <nav className="cfg__nav" aria-label="Seções de Configurações">
      {GRUPOS_CFG.map((g) => (
        <div className="cfg__grupo" key={g.titulo}>
          <span className="cfg__titulo">{g.titulo}</span>
          {g.itens.map((it) => (
            <Link key={it.id} href={it.id === "geral" ? "/configuracoes" : `/configuracoes?aba=${it.id}`} aria-current={it.id === aba ? "page" : undefined}>
              <Icone nome={it.icone} tam={16} />
              <span>{it.rotulo}</span>
            </Link>
          ))}
        </div>
      ))}
      <div className="cfg__grupo cfg__grupo--ref">
        <span className="cfg__titulo">Referência</span>
        <Link href="/codigos-de-erro">
          <Icone nome="codigo-erro" tam={16} />
          <span>Códigos de erro</span>
        </Link>
      </div>
    </nav>
  );
}

function EsqueletoCfg() {
  return (
    <div className="pilha pilha--6" aria-busy="true" aria-label="Carregando">
      {[0, 1, 2].map((k) => (
        <div className="secao" key={k}>
          <div className="pilha pilha--2">
            <span className="esqueleto" style={{ width: "60%" }} />
            <span className="esqueleto" style={{ width: "90%" }} />
          </div>
          <span className="esqueleto" style={{ width: "100%", height: 52 }} />
        </div>
      ))}
      <span className="pequeno fraco">Carregando configurações…</span>
    </div>
  );
}

/** Geral: blog no site (mesma função do v1) e atalhos de teclado. */
function Geral() {
  const toast = useToast();
  const [blog, setBlog] = useState<boolean | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await api<{ blogEnabled?: boolean }>("/api/v1/settings");
      if (typeof r.blogEnabled !== "boolean") throw new Error();
      setBlog(r.blogEnabled);
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-CFG-101");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function alternar() {
    if (blog === null || salvando) return;
    const novo = !blog;
    setSalvando(true);
    try {
      const r = await api<{ blogEnabled?: boolean }>("/api/v1/settings", { method: "PUT", json: { blogEnabled: novo } });
      setBlog(typeof r.blogEnabled === "boolean" ? r.blogEnabled : novo);
      toast.ok("Configuração salva com sucesso.", novo ? "O blog já aparece no site para todos." : "O blog saiu do site. O conteúdo continua guardado e pode voltar depois.");
    } catch (e) {
      const ea = erroDe(e);
      toast.erro("Não foi possível salvar a configuração", { texto: "O blog continua como estava no site.", codigo: ea.codigo || "DADG-CFG-102", acao: { rotulo: "Tentar de novo", aoClicar: alternar } });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Secao titulo="Blog no site" texto="Liga ou desliga o blog no site do DADG: menu, perfil do aluno e páginas públicas." extra={<Escopo t="Todo o painel" />}>
        {carregando ? (
          <span className="esqueleto" style={{ width: "100%", height: 64 }} aria-busy="true" />
        ) : erro || blog === null ? (
          <Aviso tipo="perigo" icone="alerta">
            <strong>Configuração indisponível.</strong> Não deu para ler a configuração do blog. O site continua como estava.
            <div style={{ marginTop: 6 }} className="linha quebra">
              <CodigoErro codigo={erro || "DADG-CFG-101"} />
              <Botao pequeno icone="atualizar" onClick={carregar}>
                Tentar novamente
              </Botao>
            </div>
          </Aviso>
        ) : (
          <div className="linha linha--entre" style={{ padding: "14px 16px", border: "1px solid var(--borda)", borderRadius: 8, gap: 16 }}>
            <div style={{ minWidth: 0 }}>
              <div className="linha quebra" style={{ gap: 8 }}>
                <span className="medio">Mostrar o blog no site</span>
                <Etiqueta tipo={blog ? "ok" : ""}>{blog ? "Blog publicado" : "Blog oculto"}</Etiqueta>
              </div>
              <div className="pequeno fraco">Muda na hora para todos os visitantes. Ao desligar, o conteúdo fica guardado e pode voltar depois.</div>
            </div>
            <span className="linha" style={{ gap: 8, color: "var(--texto-2)", fontSize: "var(--t-13)" }}>
              {salvando ? (
                <>
                  <Icone nome="atualizar" tam={16} className="gira" />
                  Salvando…
                </>
              ) : (
                <span>{blog ? "Visível" : "Não visível"}</span>
              )}
              <Chave ligada={blog} desabilitada={salvando} aoMudar={alternar}>
                <span className="sr">{blog ? "Ocultar blog do site principal" : "Exibir blog no site principal"}</span>
              </Chave>
            </span>
          </div>
        )}
        <Aviso icone="escudo">
          <strong>Configuração protegida.</strong> Só administradores do painel podem mudar o que aparece no site.
        </Aviso>
      </Secao>
      <Secao titulo="Coordenadorias" texto="Os e-mails usados em Avisos ficam na seção Coordenadorias, com responsável e cor." extra={<Escopo t="Todo o painel" />}>
        <Link className="linha cartao-link" href="/configuracoes?aba=coordenadorias">
          <Icone nome="equipe" tam={16} />
          <span className="cresce">Abrir Coordenadorias</span>
          <Icone nome="seta-direita" tam={16} />
        </Link>
      </Secao>
      <Secao titulo="Atalhos de teclado" texto="Funcionam em qualquer tela do painel.">
        <div className="lista">
          {(
            [
              ["Buscar em todo o painel", ["Ctrl", "K"]],
              ["Recolher ou abrir o menu", ["Ctrl", "B"]],
              ["Trocar tema claro ou escuro", ["Ctrl", "J"]],
              ["Criar evento", ["C", "E"]],
              ["Emitir certificado", ["C", "C"]],
              ["Abrir lista de presença", ["G", "P"]],
            ] as const
          ).map(([t, k]) => (
            <div className="lista__item" key={t}>
              <span className="cresce">{t}</span>
              <span className="linha" style={{ gap: 3 }}>
                {k.map((x) => (
                  <kbd key={x}>{x}</kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </Secao>
    </>
  );
}

type Teste = { ok: boolean; ms?: number; detalhe?: string; codigo?: string };
const INTEGRACOES: { id: keyof Integracoes; icone: "banco-dados" | "arquivo" | "email" | "cadeado" | "crm-whatsapp" | "caixa-email"; nome: string; desc: string; link?: string }[] = [
  { id: "banco", icone: "banco-dados", nome: "Banco de dados", desc: "Eventos, inscrições, certificados e tudo o que o painel guarda." },
  { id: "armazenamento", icone: "arquivo", nome: "Armazenamento de arquivos", desc: "Fundos dos certificados, PDFs, imagens do blog e anexos da ouvidoria." },
  { id: "smtp", icone: "email", nome: "E-mail (SMTP)", desc: "Envio de certificados, avisos, convites e senhas." },
  { id: "login", icone: "cadeado", nome: "Login do DADG", desc: "Entrada no painel e no site com a mesma conta; equipe e convites." },
  { id: "crm", icone: "crm-whatsapp", nome: "WhatsApp (CRM)", desc: "Número do DADG no CRM de atendimento.", link: "/produtos/crm" },
  { id: "email", icone: "caixa-email", nome: "Caixas de e-mail", desc: "Caixas @dadg.com.br de pessoas e coordenadorias.", link: "/produtos/email" },
];

export function IntegracoesAba({ integracoes }: { integracoes: Integracoes }) {
  const toast = useToast();
  const [testando, setTestando] = useState<string | null>(null);
  const [res, setRes] = useState<Record<string, Teste & { em: Date }>>({});
  async function testar(id: keyof Integracoes, nome: string) {
    setTestando(id);
    try {
      const r = await api<Teste>("/api/v2/configuracoes/testar", { method: "POST", json: { integracao: id } });
      setRes((x) => ({ ...x, [id]: { ...r, em: new Date() } }));
      if (r.ok) toast.ok(`Conexão com ${nome} funcionando`, `Resposta em ${r.ms ?? 0} ms. ${r.detalhe || ""}`.trim());
      else toast.erro(`O teste de ${nome} falhou`, { texto: r.detalhe, codigo: r.codigo || "DADG-CFG-104" });
    } catch (e) {
      const ea = erroDe(e);
      setRes((x) => ({ ...x, [id]: { ok: false, detalhe: ea.mensagem, codigo: ea.codigo || "DADG-CFG-104", em: new Date() } }));
      toast.falhou(`O teste de ${nome} falhou`, e);
    } finally {
      setTestando(null);
    }
  }
  return (
    <>
      <section className="cartao">
        <div className="cartao__corpo">
          {INTEGRACOES.map((it) => {
            const conf = integracoes[it.id]?.configurado;
            const r = res[it.id];
            return (
              <div className="integracao" key={it.id}>
                <span className="integracao__icone">
                  <Icone nome={it.icone} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="linha quebra" style={{ gap: "6px 12px" }}>
                    <span className="medio">{it.nome}</span>
                    {testando === it.id ? (
                      <Situacao tipo="neutro">Testando…</Situacao>
                    ) : r ? (
                      <Situacao tipo={r.ok ? "ok" : "perigo"}>{r.ok ? "Conectado" : "Falhou"}</Situacao>
                    ) : conf ? (
                      <Situacao tipo="ok">Configurado</Situacao>
                    ) : (
                      <Situacao tipo="atencao">Não configurado</Situacao>
                    )}
                  </div>
                  <p className="pequeno fraco" style={{ marginTop: 2 }}>
                    {it.desc}
                  </p>
                  <dl>
                    <dt>Variáveis no servidor</dt>
                    <dd>{conf ? "presentes" : "faltando: o TI configura (docs/v2-variaveis.md)"}</dd>
                    {r ? (
                      <>
                        <dt>Último teste</dt>
                        <dd>
                          {r.em.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {r.ok ? `${r.ms ?? 0} ms` : "falhou"}
                          {r.detalhe ? ` · ${r.detalhe}` : ""} {r.codigo && !r.ok ? <CodigoErro codigo={r.codigo} /> : null}
                        </dd>
                      </>
                    ) : null}
                    {it.link ? (
                      <>
                        <dt>Gerenciar</dt>
                        <dd>
                          <Link className="apoio" href={it.link}>
                            Ver em Produtos DADG
                          </Link>
                        </dd>
                      </>
                    ) : null}
                  </dl>
                </div>
                <div className="linha" style={{ gap: 8 }}>
                  <Botao pequeno icone="atualizar" ocupado={testando === it.id} disabled={!!testando && testando !== it.id} aria-label={`Testar conexão: ${it.nome}`} onClick={() => testar(it.id, it.nome)}>
                    {testando === it.id ? "Testando…" : "Testar conexão"}
                  </Botao>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <div style={{ marginTop: 20 }}>
        <Aviso icone="cadeado">Credenciais nunca aparecem no painel. O teste só lê: nada é gravado. Trocar uma credencial é feito pelo TI no servidor.</Aviso>
      </div>
    </>
  );
}

export default function Configuracoes({ aba }: { aba: AbaCfg }) {
  const [dados, setDados] = useState<DadosCfg | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const precisaV2 = aba !== "geral";

  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      setDados(await api<DadosCfg>("/api/v2/configuracoes"));
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-CFG-101");
    }
  }, []);
  useEffect(() => {
    if (precisaV2 && !dados) carregar();
  }, [precisaV2, dados, carregar]);

  const nome = ABAS_CFG.find((a) => a.id === aba)?.rotulo || "Geral";
  const c = dados?.configuracoes;

  let conteudo: React.ReactNode;
  if (aba === "geral") conteudo = <Geral />;
  else if (erro !== undefined) conteudo = <ErroCarregar titulo="Configuração indisponível" texto="Não deu para ler as configurações. O site e o painel continuam como estavam." codigo={erro} aoTentar={carregar} />;
  else if (!dados || !c) conteudo = <EsqueletoCfg />;
  else if (aba === "organizacao") conteudo = <Organizacao inicial={c.organizacao} aoSalvar={carregar} />;
  else if (aba === "gestao") conteudo = <Gestao inicial={c.gestao} aoSalvar={carregar} />;
  else if (aba === "coordenadorias") conteudo = <Coordenadorias inicial={c.coordenadorias} aoSalvar={carregar} />;
  else if (aba === "periodos") conteudo = <Periodos inicial={c.periodos} aoSalvar={carregar} />;
  else if (aba === "email") conteudo = <Email inicial={c.email} smtp={dados.integracoes.smtp.configurado} aoSalvar={carregar} />;
  else if (aba === "integracoes") conteudo = <IntegracoesAba integracoes={dados.integracoes} />;
  else if (aba === "privacidade") conteudo = <Privacidade inicial={c.privacidade} aoSalvar={carregar} />;
  else conteudo = <Manutencao inicial={c.manutencao} aoSalvar={carregar} />;

  return (
    <div className="pagina">
      <TopoPagina titulo="Configurações" trilha={aba === "geral" ? [["Painel", "/"], ["Configurações"]] : [["Painel", "/"], ["Configurações", "/configuracoes"], [nome]]} desc={DESC[aba]} />
      <div className="cfg">
        <Nav aba={aba} />
        <div className="cfg__conteudo" key={aba}>
          {conteudo}
          {c?.atualizadoEm && aba !== "geral" && aba !== "integracoes" ? (
            <p className="pequeno fraco" style={{ marginTop: 16 }}>
              Última alteração em {new Date(c.atualizadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              {c.atualizadoPor ? ` por ${c.atualizadoPor}` : ""}.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
