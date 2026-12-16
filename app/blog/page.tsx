"use client";
import { useRouter } from "next/navigation";
// Blog: publicações com situação, autor, interações e datas. Excluir manda para a lixeira por 7 dias
// (POST /api/v2/lixeira {tipo:"post"}), levando comentários, curtidas e favoritos, com Desfazer.
// A lista continua no GET /api/v1/blog/admin/posts (paginação limit/skip do v1).

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AbasBotao, Aviso, Botao, BotaoLink, Busca, Confirmar, Etiqueta, Icone, Paginacao, Tabela, TopoPagina, dataBR, numBR } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, Vazio, CodigoErro } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { api, erroDe } from "@/lib/v2/api";

type Post = {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  authorName?: string;
  status: "DRAFT" | "PUBLISHED";
  tags?: string[];
  likesCount?: number;
  commentsCount?: number;
  createdAt: string;
  updatedAt?: string;
};
type Lista = { data: Post[]; total: number };
type Filtro = "todas" | "PUBLISHED" | "DRAFT";

const POR_PAGINA = 20;
const SITE = "https://dadg.com.br";

export default function BlogPagina() {
  const router = useRouter();
  const toast = useToast();
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState<Lista | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<{ negado: boolean; codigo: string } | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [excluir, setExcluir] = useState<Post | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await api<Lista>(`/api/v1/blog/admin/posts?limit=${POR_PAGINA}&skip=${(pagina - 1) * POR_PAGINA}`);
      const dados = Array.isArray(r.data) ? r.data : [];
      if (pagina > 1 && !dados.length) {
        setPagina((p) => p - 1);
        return;
      }
      setLista({ data: dados, total: Number(r.total) || 0 });
    } catch (e) {
      const ea = erroDe(e);
      const negado = ea.status === 401 || ea.status === 403;
      setErro({ negado, codigo: negado ? "DADG-BLG-001" : "DADG-BLG-101" });
    } finally {
      setCarregando(false);
    }
  }, [pagina]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const restaurar = async (entrada: string, titulo: string) => {
    try {
      await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: entrada } });
      toast.ok("Publicação restaurada", `“${titulo}” voltou para o blog com as interações.`);
      await carregar();
    } catch (e) {
      toast.falhou("Não foi possível restaurar a publicação", e);
    }
  };

  const confirmarExcluir = async () => {
    if (!excluir) return;
    const p = excluir;
    setExcluindo(true);
    try {
      const r = await api<{ entrada: string }>("/api/v2/lixeira", { method: "POST", json: { tipo: "post", id: p._id } });
      setExcluir(null);
      toast.ok("Publicação na lixeira", `“${p.title}” saiu do site. Some de vez em 7 dias.`, r.entrada ? { rotulo: "Desfazer", aoClicar: () => void restaurar(r.entrada, p.title) } : undefined);
      await carregar();
    } catch (e) {
      const ea = erroDe(e);
      toast.erro("Não foi possível excluir a publicação", { texto: `${ea.mensagem} Ela continua no site. Tente de novo.`, codigo: ea.codigo || "DADG-BLG-102" });
    } finally {
      setExcluindo(false);
    }
  };
  const fecharExcluir = useCallback(() => setExcluir(null), []);

  const posts = useMemo(() => lista?.data ?? [], [lista]);
  const contas = useMemo(() => ({ PUBLISHED: posts.filter((p) => p.status === "PUBLISHED").length, DRAFT: posts.filter((p) => p.status === "DRAFT").length }), [posts]);
  const linhas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return posts.filter((p) => (filtro === "todas" || p.status === filtro) && (!t || `${p.title} ${p.slug} ${(p.tags || []).join(" ")}`.toLowerCase().includes(t)));
  }, [posts, filtro, busca]);
  const total = lista?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <div className="pagina">
      <TopoPagina
        semLinha
        titulo="Blog"
        trilha={[["Painel", "/"], ["Blog"]]}
        desc="Crie, edite e publique os artigos de dadg.com.br/blog."
        aoLado={
          <Etiqueta tipo="ok" icone="externo">
            Visível no site
          </Etiqueta>
        }
        acoes={
          <>
            <Botao icone="atualizar" ocupado={carregando && !!lista} onClick={() => void carregar()}>
              Atualizar
            </Botao>
            <BotaoLink tipo="primario" icone="adicionar" href="/blog/editor/novo">
              Nova publicação
            </BotaoLink>
          </>
        }
      />

      {erro?.negado ? (
        <Vazio
          icone="cadeado"
          titulo="Acesso negado"
          texto={
            <>
              Apenas administradores do DADG podem gerenciar o blog. Peça o acesso em Equipe e acessos.
              <br />
              <CodigoErro codigo={erro.codigo} />
            </>
          }
          acoes={<BotaoLink href="/">Voltar ao Início</BotaoLink>}
        />
      ) : erro ? (
        <ErroCarregar titulo="Não foi possível carregar as publicações" texto="A conexão com o servidor falhou. O blog no site continua no ar." codigo={erro.codigo} aoTentar={() => void carregar()} />
      ) : !lista ? (
        <Esqueleto texto="Carregando publicações…" linhas={5} />
      ) : !total ? (
        <Vazio
          icone="blog"
          titulo="Nenhuma publicação cadastrada até o momento"
          texto="Escreva a primeira. Ela fica como rascunho até você publicar."
          acoes={
            <BotaoLink tipo="primario" icone="adicionar" href="/blog/editor/novo">
              Nova publicação
            </BotaoLink>
          }
        />
      ) : (
        <>
          <AbasBotao<Filtro>
            itens={[
              { valor: "todas", rotulo: "Todas", n: posts.length },
              { valor: "PUBLISHED", rotulo: "Publicadas", n: contas.PUBLISHED },
              { valor: "DRAFT", rotulo: "Rascunhos", n: contas.DRAFT },
            ]}
            ativa={filtro}
            aoMudar={setFiltro}
          />
          <div className="filtros">
            <Busca valor={busca} aoMudar={setBusca} ph="Título ou tag" />
            {paginas > 1 ? <span className="pequeno fraco">As abas e a busca valem para esta página.</span> : null}
          </div>
          {linhas.length ? (
            <Tabela<Post>
              aoAbrir={(p) => router.push(`/blog/editor/${p._id}`)}
              colunas={[
                {
                  titulo: "Publicação",
                  celCls: "cel-titulo",
                  celula: (p) => (
                    <>
                      <Link className="principal" href={`/blog/editor/${p._id}`}>
                        {p.title}
                      </Link>
                      <span className="sub mono">/blog/{p.slug}</span>
                    </>
                  ),
                },
                { titulo: "Status", celCls: "cel-canto", celula: (p) => (p.status === "PUBLISHED" ? <Etiqueta tipo="ok">Publicada</Etiqueta> : <Etiqueta>Rascunho</Etiqueta>) },
                { titulo: "Autor", rotulo: "Autor", celula: (p) => p.authorName || <span className="fraco">Equipe DADG</span> },
                {
                  titulo: "Interação",
                  rotulo: "Interação",
                  celula: (p) =>
                    p.likesCount || p.commentsCount ? (
                      <span className="interacoes" title="Curtidas e comentários">
                        <Icone nome="curtir" tam={16} />
                        {numBR(p.likesCount || 0)}
                        <Icone nome="comentario" tam={16} />
                        {numBR(p.commentsCount || 0)}
                      </span>
                    ) : (
                      <span className="fraco">sem interações</span>
                    ),
                },
                { titulo: "Criada em", rotulo: "Criada em", celula: (p) => <span className="num">{dataBR(p.createdAt)}</span> },
                { titulo: "Atualizada", rotulo: "Atualizada", celula: (p) => <span className="num">{dataBR(p.updatedAt || p.createdAt)}</span> },
                {
                  titulo: "",
                  cls: "col-acoes",
                  celCls: "col-acoes",
                  celula: (p) => (
                    <div className="linha">
                      <Link className="botao botao--fantasma botao--pequeno botao--icone" href={`/blog/editor/${p._id}`} aria-label={`Editar ${p.title}`} title="Editar">
                        <Icone nome="editar" />
                      </Link>
                      {p.status === "PUBLISHED" ? (
                        <a className="botao botao--fantasma botao--pequeno botao--icone" href={`${SITE}/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver no site: ${p.title}`} title="Ver no site">
                          <Icone nome="externo" />
                        </a>
                      ) : null}
                      <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => setExcluir(p)}>
                        Excluir
                      </Botao>
                    </div>
                  ),
                },
              ]}
              linhas={linhas}
              chave={(p) => p._id}
              rodape={<Paginacao texto={`${numBR(linhas.length)} de ${numBR(total)} publicações · página ${pagina} de ${paginas}`} pagina={pagina} total={paginas} aoMudar={setPagina} />}
            />
          ) : (
            <Vazio icone="buscar" titulo="Nenhuma publicação neste filtro" texto={busca ? `Nada com “${busca}” nesta página.` : undefined} />
          )}
        </>
      )}

      <Confirmar
        aberto={!!excluir}
        aoFechar={fecharExcluir}
        perigo
        titulo="Excluir a publicação?"
        texto={
          excluir
            ? `“${excluir.title}” sai do site agora e vai para a lixeira por 7 dias, com ${numBR(excluir.likesCount || 0)} curtidas, os favoritos e ${numBR(excluir.commentsCount || 0)} comentários. Dá para restaurar nesse prazo.`
            : undefined
        }
        botao="Excluir publicação"
        ocupado={excluindo}
        aoConfirmar={() => void confirmarExcluir()}
      >
        <Aviso tipo="info">
          Quer só tirar do ar? Mude a situação para <strong>Rascunho</strong> no editor. O texto e as interações ficam guardados.
        </Aviso>
      </Confirmar>
    </div>
  );
}
