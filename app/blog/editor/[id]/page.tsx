"use client";
// Editor de publicação do blog (nova e edição). Mesmas rotas do v1: GET/PUT /api/v1/blog/admin/posts/[id]
// e POST /api/v1/blog/admin/posts. Publicação nova guarda rascunho automático (aparelho + servidor).

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AreaTexto, Botao, BotaoLink, Campo, Cartao, Entrada, Icone, Segmentado, TopoPagina, dataBR, numBR } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, NaoEncontrado, RascunhoRecuperado, SalvoAuto } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { useRascunho } from "@/components/v2/useRascunho";
import { api, erroDe } from "@/lib/v2/api";
import "./editor.css";

type Form = { title: string; slug: string; excerpt: string; content: string; coverImage: string; authorName: string; tags: string; status: "DRAFT" | "PUBLISHED" };
type Info = { likesCount: number; commentsCount: number; createdAt?: string; updatedAt?: string };
const VAZIO: Form = { title: "", slug: "", excerpt: "", content: "", coverImage: "", authorName: "", tags: "", status: "DRAFT" };
type Erro = { geral?: string; codigo?: string; campo?: "title" | "slug" | "excerpt" | "content" };

function gerarSlug(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .replace(/--+/g, "-");
}

const FERRAMENTAS: { rotulo: string; icone?: "menu" | "vinculos" | "imagem"; marca?: string; antes: string; depois: string; modelo?: string }[] = [
  { rotulo: "Título", marca: "T", antes: "<h2>", depois: "</h2>", modelo: "Título da seção" },
  { rotulo: "Negrito", marca: "B", antes: "<strong>", depois: "</strong>", modelo: "texto" },
  { rotulo: "Itálico", marca: "I", antes: "<em>", depois: "</em>", modelo: "texto" },
  { rotulo: "Lista", icone: "menu", antes: "<ul>\n  <li>", depois: "</li>\n</ul>", modelo: "item" },
  { rotulo: "Link", icone: "vinculos", antes: '<a href="https://">', depois: "</a>", modelo: "texto do link" },
  { rotulo: "Imagem", icone: "imagem", antes: '<img src="https://', depois: '" alt="" />', modelo: "" },
];

export default function EditorBlog() {
  const router = useRouter();
  const toast = useToast();
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "novo";
  const nova = id === "novo";

  const [form, setForm] = useState<Form>(VAZIO);
  const [info, setInfo] = useState<Info | null>(null);
  const [estado, setEstado] = useState<"carregando" | "pronto" | "nao-encontrado" | "erro">(nova ? "pronto" : "carregando");
  const [codigoCarga, setCodigoCarga] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aba, setAba] = useState<"html" | "previa">("html");
  const [erro, setErro] = useState<Erro | null>(null);
  const texto = useRef<HTMLTextAreaElement>(null);
  const rascunho = useRascunho<Form>("blog-novo", { vazio: (d) => !d.title.trim() && !d.excerpt.trim() && !d.content.trim() });

  const carregar = useCallback(async () => {
    setEstado("carregando");
    try {
      const r = await api<{ data: Record<string, unknown> | null }>(`/api/v1/blog/admin/posts/${id}`);
      const p = r.data;
      if (!p) {
        setEstado("nao-encontrado");
        return;
      }
      setForm({
        title: String(p.title ?? ""),
        slug: String(p.slug ?? ""),
        excerpt: String(p.excerpt ?? ""),
        content: String(p.content ?? ""),
        coverImage: String(p.coverImage ?? ""),
        authorName: String(p.authorName ?? ""),
        tags: Array.isArray(p.tags) ? p.tags.join(", ") : "",
        status: p.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      });
      setInfo({ likesCount: Number(p.likesCount) || 0, commentsCount: Number(p.commentsCount) || 0, createdAt: p.createdAt as string, updatedAt: p.updatedAt as string });
      setEstado("pronto");
    } catch (e) {
      const ea = erroDe(e);
      if (ea.status === 404 || ea.status === 400) setEstado("nao-encontrado");
      else {
        setCodigoCarga(ea.status === 403 || ea.status === 401 ? "DADG-BLG-001" : "DADG-BLG-103");
        setEstado("erro");
      }
    }
  }, [id]);

  useEffect(() => {
    if (!nova) void carregar();
  }, [nova, carregar]);

  const mudar = (parcial: Partial<Form>) => {
    const novo = { ...form, ...parcial };
    setForm(novo);
    if (nova) rascunho.salvar(novo);
    if (erro?.campo && erro.campo in parcial) setErro(null);
  };
  const mudarTitulo = (v: string) => {
    const sincroniza = nova && (!form.slug || form.slug === gerarSlug(form.title));
    mudar(sincroniza ? { title: v, slug: gerarSlug(v) } : { title: v });
  };

  const inserir = (f: (typeof FERRAMENTAS)[number]) => {
    const el = texto.current;
    const ini = el?.selectionStart ?? form.content.length;
    const fim = el?.selectionEnd ?? form.content.length;
    const sel = form.content.slice(ini, fim) || f.modelo || "";
    const novo = form.content.slice(0, ini) + f.antes + sel + f.depois + form.content.slice(fim);
    mudar({ content: novo });
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(ini + f.antes.length, ini + f.antes.length + sel.length);
    });
  };

  const salvar = async () => {
    setErro(null);
    if (!form.title.trim()) return setErro({ campo: "title", geral: "Escreva o título da publicação.", codigo: "DADG-BLG-003" });
    if (!form.slug.trim()) return setErro({ campo: "slug", geral: "Informe o endereço da publicação." });
    if (!form.excerpt.trim()) return setErro({ campo: "excerpt", geral: "Escreva o resumo da publicação." });
    if (!form.content.trim()) return setErro({ campo: "content", geral: "Escreva o conteúdo da publicação." });
    setSalvando(true);
    try {
      await api(nova ? "/api/v1/blog/admin/posts" : `/api/v1/blog/admin/posts/${id}`, {
        method: nova ? "POST" : "PUT",
        json: {
          ...form,
          coverImage: form.coverImage.trim() || null,
          tags: form.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      });
      if (nova) rascunho.concluir();
      toast.ok(nova ? "Publicação criada" : "Publicação salva", form.status === "PUBLISHED" ? "As mudanças já aparecem no site." : "Ela fica como rascunho até você publicar.");
      router.push("/blog");
      router.refresh();
    } catch (e) {
      const ea = erroDe(e);
      if (/slug|URL amig/i.test(ea.mensagem)) setErro({ campo: "slug", geral: "Esse endereço já é usado por outra publicação. Escolha outro.", codigo: "DADG-BLG-002" });
      else if (ea.status === 404) setErro({ geral: "Publicação não encontrada. Ela pode ter sido excluída.", codigo: "DADG-BLG-004" });
      else {
        setErro({ geral: `${ea.mensagem} O texto continua na tela.`, codigo: ea.status === 403 ? "DADG-BLG-001" : "DADG-BLG-104" });
        toast.falhou("Não foi possível salvar a publicação", ea);
      }
    } finally {
      setSalvando(false);
    }
  };

  const tituloPagina = nova ? "Nova publicação" : "Editar publicação";
  const trilha: [string, string?][] = [["Painel", "/"], ["Blog", "/blog"], [nova ? "Nova publicação" : form.title || "Publicação"]];

  if (estado === "nao-encontrado")
    return (
      <div className="pagina">
        <TopoPagina titulo="Publicação não encontrada" trilha={[["Painel", "/"], ["Blog", "/blog"], ["Publicação"]]} />
        <NaoEncontrado titulo="Publicação não encontrada" texto="O link pode estar errado ou a publicação foi excluída. O que foi excluído há menos de 7 dias está na Lixeira." voltar={["Voltar ao blog", "/blog"]} codigo="DADG-BLG-004" />
      </div>
    );
  if (estado === "erro")
    return (
      <div className="pagina">
        <TopoPagina titulo="Editar publicação" trilha={[["Painel", "/"], ["Blog", "/blog"], ["Publicação"]]} />
        <ErroCarregar titulo="Não foi possível carregar a publicação" texto="A conexão com o servidor falhou. O texto no site não mudou." codigo={codigoCarga} aoTentar={() => void carregar()} voltar={() => router.push("/blog")} />
      </div>
    );
  if (estado === "carregando")
    return (
      <div className="pagina pagina--larga">
        <TopoPagina titulo="Editar publicação" trilha={[["Painel", "/"], ["Blog", "/blog"], ["Publicação"]]} />
        <div className="colunas" style={{ ["--lado" as string]: "320px" }} aria-busy="true">
          <div className="pilha">
            <span className="esqueleto" style={{ width: "70%", height: 30 }} />
            <span className="esqueleto" style={{ width: "100%", height: 56 }} />
            <div className="cartao" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              {Array.from({ length: 8 }, (_, k) => (
                <span key={k} className="esqueleto" style={{ width: k % 2 ? "75%" : "90%" }} />
              ))}
            </div>
            <span className="pequeno fraco">Carregando publicação…</span>
          </div>
          <div className="pilha">
            {[0, 1].map((k) => (
              <div key={k} className="cartao" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="esqueleto" style={{ width: "40%" }} />
                <span className="esqueleto" style={{ width: "100%", height: 30 }} />
                <span className="esqueleto" style={{ width: "100%", height: 30 }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );

  const botaoSalvar = nova ? "Criar publicação" : form.status === "PUBLISHED" ? "Salvar e publicar" : "Salvar rascunho";

  return (
    <div className="pagina pagina--larga">
      <TopoPagina
        titulo={tituloPagina}
        trilha={trilha}
        aoLado={nova ? <SalvoAuto estado={rascunho.estado} hora={rascunho.salvoEm?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} /> : null}
        acoes={
          <>
            <BotaoLink tipo="fantasma" href="/blog">
              Cancelar
            </BotaoLink>
            <Botao icone={aba === "previa" ? "editar" : "olho"} onClick={() => setAba((a) => (a === "previa" ? "html" : "previa"))}>
              {aba === "previa" ? "Ocultar prévia" : "Ver prévia"}
            </Botao>
            <Botao tipo="primario" icone={nova ? "adicionar" : "salvar"} ocupado={salvando} onClick={() => void salvar()}>
              {salvando ? "Salvando…" : botaoSalvar}
            </Botao>
          </>
        }
      />

      {nova && rascunho.recuperado ? (
        <div style={{ marginBottom: 16 }}>
          <RascunhoRecuperado
            quando={rascunho.recuperado.em.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
            sobre={rascunho.recuperado.dados.title || undefined}
            aoContinuar={() => {
              const d = rascunho.continuar();
              if (d) setForm({ ...VAZIO, ...d });
            }}
            aoDescartar={rascunho.descartar}
          />
        </div>
      ) : null}

      <div className="colunas" style={{ ["--lado" as string]: "320px" }}>
        <div className="pilha">
          {erro?.geral && (erro.codigo || !erro.campo) ? (
            <div className="aviso aviso--perigo" role="alert">
              <Icone nome="alerta" />
              <div>
                <strong>Não foi possível salvar a publicação.</strong> {erro.geral}
                {erro.codigo ? (
                  <div>
                    <CodigoErro codigo={erro.codigo} />
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
          <Entrada className="titulo-post" aria-label="Título" value={form.title} erro={erro?.campo === "title"} placeholder="Título da publicação" onChange={(e) => mudarTitulo(e.target.value)} />
          <Campo rotulo="Resumo" ajuda="Aparece na lista do blog e quando o link é compartilhado." erro={erro?.campo === "excerpt" ? erro.geral : undefined}>
            <AreaTexto rows={2} className={erro?.campo === "excerpt" ? "entrada--erro" : ""} value={form.excerpt} placeholder="Duas frases sobre o texto" onChange={(e) => mudar({ excerpt: e.target.value })} />
          </Campo>
          <div className={`cartao${erro?.campo === "content" ? " cartao--erro" : ""}`}>
            <div className="linha barra-editor" style={{ padding: 6, borderBottom: "1px solid var(--borda)", gap: 2 }}>
              {FERRAMENTAS.map((f) => (
                <button key={f.rotulo} type="button" className="botao botao--fantasma botao--pequeno" title={f.rotulo} disabled={aba === "previa"} onClick={() => inserir(f)}>
                  {f.icone ? <Icone nome={f.icone} tam={16} /> : f.marca === "I" ? <i>I</i> : <b>{f.marca}</b>}
                  <span className="sr">{f.rotulo}</span>
                </button>
              ))}
              <span className="cresce" />
              <Segmentado<"html" | "previa">
                itens={[
                  { valor: "html", rotulo: "HTML" },
                  { valor: "previa", rotulo: "Prévia" },
                ]}
                valor={aba}
                aoMudar={setAba}
              />
            </div>
            {aba === "html" ? (
              <textarea
                ref={texto}
                aria-label="Conteúdo (HTML)"
                className="area-texto mono editor-html"
                rows={18}
                value={form.content}
                onChange={(e) => mudar({ content: e.target.value })}
                placeholder="<p>Escreva o artigo em HTML simples: <h2>, <p>, <ul>, <strong>, <a>…</p>"
              />
            ) : form.content.trim() ? (
              // Conteúdo escrito por administradores autenticados do DADG (o servidor limpa o HTML ao salvar).
              <div className="previa-post" dangerouslySetInnerHTML={{ __html: form.content }} />
            ) : (
              <p className="fraco" style={{ padding: "20px 24px" }}>
                Comece a escrever na aba HTML…
              </p>
            )}
            <p className="pequeno fraco" style={{ padding: "8px 12px", borderTop: "1px solid var(--borda)" }}>
              {erro?.campo === "content" ? (
                <span style={{ color: "var(--perigo)" }}>{erro.geral} </span>
              ) : null}
              O conteúdo é publicado como HTML no site. Use marcações simples como &lt;p&gt;, &lt;h2&gt;, &lt;ul&gt; e &lt;a&gt;.
            </p>
          </div>
        </div>

        <div className="pilha fixo-topo">
          <Cartao titulo="Publicação">
            <div className="pilha">
              <Campo rotulo="Situação" ajuda={form.status === "DRAFT" ? "Rascunho fica privado: não aparece no site." : "Publicada aparece para todos no site."}>
                <Segmentado<Form["status"]>
                  itens={[
                    { valor: "DRAFT", rotulo: "Rascunho" },
                    { valor: "PUBLISHED", rotulo: "Publicada" },
                  ]}
                  valor={form.status}
                  aoMudar={(v) => mudar({ status: v })}
                />
              </Campo>
              <Campo rotulo="Endereço" ajuda={nova && erro?.campo !== "slug" ? "Sai do título; dá para trocar." : undefined} erro={erro?.campo === "slug" ? <>{erro.geral} {erro.codigo ? <span className="codigo-campo">{erro.codigo}</span> : null}</> : undefined}>
                <div className="entrada-prefixo">
                  <span>/blog/</span>
                  <Entrada className="mono" value={form.slug} erro={erro?.campo === "slug"} placeholder="sai-do-titulo" onChange={(e) => mudar({ slug: e.target.value })} />
                </div>
              </Campo>
              <Campo rotulo="Autor" opcional>
                <Entrada value={form.authorName} placeholder="Ex.: Gabriel Ramalho" onChange={(e) => mudar({ authorName: e.target.value })} />
              </Campo>
              <Campo rotulo="Tags" opcional>
                <Entrada value={form.tags} placeholder="Separe por vírgula" onChange={(e) => mudar({ tags: e.target.value })} />
              </Campo>
            </div>
          </Cartao>
          <Cartao titulo="Capa">
            <div className="pilha">
              {form.coverImage.trim() ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.coverImage.trim()} alt="Prévia da capa" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 6, border: "1px solid var(--borda)" }} />
              ) : (
                <div style={{ aspectRatio: "16 / 9", borderRadius: 6, border: "1px dashed var(--borda-forte)", display: "grid", placeItems: "center", color: "var(--texto-3)", fontSize: 13 }}>
                  <Icone nome="imagem" tam={24} />
                </div>
              )}
              <Campo rotulo="Ou cole o endereço da imagem" ajuda="JPG, PNG ou WebP.">
                <Entrada className="mono" type="url" value={form.coverImage} placeholder="https://" onChange={(e) => mudar({ coverImage: e.target.value })} />
              </Campo>
            </div>
          </Cartao>
          {info ? (
            <Cartao titulo="No site">
              <span className="interacoes" title="Curtidas e comentários">
                <Icone nome="curtir" tam={16} />
                {numBR(info.likesCount)}
                <Icone nome="comentario" tam={16} />
                {numBR(info.commentsCount)}
              </span>
              <p className="pequeno fraco" style={{ marginTop: 8 }}>
                Criada em {dataBR(info.createdAt)}
                {info.updatedAt ? ` · atualizada em ${dataBR(info.updatedAt)}` : ""}
              </p>
            </Cartao>
          ) : null}
        </div>
      </div>
    </div>
  );
}
