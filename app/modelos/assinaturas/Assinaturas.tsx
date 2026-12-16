"use client";
// Assinaturas que entram nos certificados: enviar PNG, editar nome e cargo, ativar/desativar e apagar (lixeira).
import { useCallback, useEffect, useRef, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Aviso, Botao, Busca, Campo, Chave, Confirmar, Dialogo, Entrada, Etiqueta, Icone, Marcar, MenuMais, Segmentado, Tabela, TopoPagina, dataBR, type Coluna } from "@/components/v2/ui";
import { CodigoErro, ErroCarregar, Esqueleto, Vazio } from "@/components/v2/estados";
import { AbasModelos } from "../comum";

type Assinatura = { id: string; nome: string; cargo: string; coordenadoria: string; arquivo: string; ativa: boolean; criadoEm: string; criadoPor: string };
type Form = { nome: string; cargo: string; coordenadoria: string; arquivo: File | null; autorizado: boolean };
const VAZIO: Form = { nome: "", cargo: "", coordenadoria: "DADG", arquivo: null, autorizado: false };

function Imagem({ a }: { a: Assinatura }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <span className="assinatura-img" style={a.ativa ? undefined : { opacity: 0.5 }}>
      {falhou ? (
        <span className="pequeno fraco" title="DADG-MOD-103">
          <Icone nome="alerta" tam={16} />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v2/assinaturas/${a.id}`} alt={`Assinatura de ${a.nome}`} loading="lazy" style={{ maxWidth: 104, maxHeight: 36, objectFit: "contain" }} onError={() => setFalhou(true)} />
      )}
    </span>
  );
}

export default function Assinaturas() {
  const toast = useToast();
  const [lista, setLista] = useState<Assinatura[] | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "ativas" | "inativas">("todas");
  const [form, setForm] = useState<Form | null>(null);
  const [editando, setEditando] = useState<Assinatura | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<{ texto: string; codigo: string | null } | null>(null);
  const [apagar, setApagar] = useState<Assinatura | null>(null);
  const [apagando, setApagando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      setLista((await api<{ assinaturas: Assinatura[] }>("/api/v2/assinaturas")).assinaturas || []);
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-MOD-102");
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const filtradas = (lista || [])
    .filter((a) => filtro === "todas" || (filtro === "ativas" ? a.ativa : !a.ativa))
    .filter((a) => !busca.trim() || `${a.nome} ${a.cargo} ${a.coordenadoria}`.toLowerCase().includes(busca.trim().toLowerCase()));

  async function alternar(a: Assinatura, ativa: boolean) {
    setLista((l) => l?.map((x) => (x.id === a.id ? { ...x, ativa } : x)) || l);
    try {
      await api(`/api/v2/assinaturas/${a.id}`, { method: "PATCH", json: { ativa } });
      toast.ok(ativa ? "Assinatura ativada" : "Assinatura desativada", ativa ? `${a.nome} volta a aparecer na escolha de assinaturas.` : `${a.nome} não aparece mais para certificados novos. Os já emitidos não mudam.`);
    } catch (e) {
      setLista((l) => l?.map((x) => (x.id === a.id ? { ...x, ativa: !ativa } : x)) || l);
      toast.falhou("Não foi possível mudar a assinatura", e);
    }
  }

  function abrirNova() {
    setEditando(null);
    setErroForm(null);
    setForm(VAZIO);
  }
  function abrirEditar(a: Assinatura) {
    setEditando(a);
    setErroForm(null);
    setForm({ nome: a.nome, cargo: a.cargo, coordenadoria: a.coordenadoria, arquivo: null, autorizado: true });
  }

  function escolher(f: File | null) {
    if (!form) return;
    setErroForm(null);
    if (f && !/\.png$/i.test(f.name)) return setErroForm({ texto: "A assinatura precisa ser PNG (de preferência com fundo transparente).", codigo: "DADG-MOD-002" });
    if (f && f.size > 2 * 1024 * 1024) return setErroForm({ texto: "A imagem passa de 2 MB.", codigo: "DADG-MOD-003" });
    setForm({ ...form, arquivo: f });
  }

  async function salvar() {
    if (!form) return;
    setSalvando(true);
    setErroForm(null);
    try {
      if (editando) {
        await api(`/api/v2/assinaturas/${editando.id}`, { method: "PATCH", json: { nome: form.nome, cargo: form.cargo, coordenadoria: form.coordenadoria } });
        toast.ok("Assinatura salva", "Vale para certificados novos. Os já emitidos guardam a assinatura do dia da emissão.");
      } else {
        const fd = new FormData();
        fd.append("file", form.arquivo as File);
        fd.append("nome", form.nome.trim());
        fd.append("cargo", form.cargo.trim());
        fd.append("coordenadoria", form.coordenadoria.trim());
        await api("/api/v2/assinaturas", { method: "POST", body: fd });
        toast.ok("Assinatura cadastrada", `${form.nome.trim()} já pode ser escolhida nos eventos.`);
      }
      setForm(null);
      carregar();
    } catch (e) {
      const ea = erroDe(e);
      setErroForm({ texto: ea.mensagem, codigo: ea.codigo || "DADG-MOD-101" });
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarApagar() {
    if (!apagar) return;
    const a = apagar;
    setApagando(true);
    try {
      const r = await api<{ entrada?: string }>(`/api/v2/assinaturas/${a.id}`, { method: "DELETE" });
      setApagar(null);
      carregar();
      toast.ok(
        "Assinatura na lixeira",
        `A assinatura de ${a.nome} fica na lixeira por 7 dias.`,
        r.entrada
          ? {
              rotulo: "Desfazer",
              aoClicar: async () => {
                try {
                  await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: r.entrada } });
                  toast.ok("Assinatura restaurada", `${a.nome} voltou para a lista.`);
                  carregar();
                } catch (e) {
                  toast.falhou("Não foi possível desfazer", e);
                }
              },
            }
          : undefined,
      );
    } catch (e) {
      setApagar(null);
      toast.falhou("Não foi possível apagar a assinatura", e);
    } finally {
      setApagando(false);
    }
  }

  const colunas: Coluna<Assinatura>[] = [
    { titulo: "Assinatura", celCls: "cel-assina", celula: (a) => <Imagem a={a} /> },
    {
      titulo: "Nome e cargo",
      celCls: "cel-titulo",
      celula: (a) => (
        <>
          <span className="principal">{a.nome}</span>
          <span className="sub">{a.cargo}</span>
        </>
      ),
    },
    { titulo: "Coordenadoria", rotulo: "Coordenadoria", celula: (a) => <Etiqueta tipo="contorno">{a.coordenadoria}</Etiqueta> },
    {
      titulo: "Ativa",
      rotulo: "Ativa",
      celula: (a) => (
        <Chave ligada={a.ativa} aoMudar={(v) => alternar(a, v)}>
          <span className="pequeno">{a.ativa ? "Ativa" : "Inativa"}</span>
        </Chave>
      ),
    },
    { titulo: "Atualizada", rotulo: "Atualizada", celula: (a) => <span className="num">{dataBR(a.criadoEm)}</span> },
    {
      titulo: "",
      cls: "col-acoes",
      celula: (a) => (
        <div className="linha">
          <Botao so pequeno tipo="fantasma" icone="editar" onClick={() => abrirEditar(a)}>
            {`Editar ${a.nome}`}
          </Botao>
          <MenuMais
            itens={[
              { rotulo: a.ativa ? "Desativar" : "Ativar", icone: a.ativa ? "ocultar" : "olho", aoClicar: () => alternar(a, !a.ativa) },
              { rotulo: "Ver imagem", icone: "imagem", aoClicar: () => window.open(`/api/v2/assinaturas/${a.id}`, "_blank", "noopener") },
              "-",
              { rotulo: "Apagar", icone: "excluir", perigo: true, aoClicar: () => setApagar(a) },
            ]}
          />
        </div>
      ),
    },
  ];

  const podeSalvar = !!form && form.nome.trim().length > 1 && form.cargo.trim().length > 1 && (editando ? true : !!form.arquivo && form.autorizado);

  return (
    <div className="pagina">
      <TopoPagina
        titulo="Assinaturas"
        trilha={[["Painel", "/"], ["Modelos", "/modelos"], ["Assinaturas"]]}
        desc="Quem assina os certificados. Cada modelo ou evento usa até 3 assinaturas, à esquerda, ao centro ou à direita."
        acoes={
          <Botao tipo="primario" icone="adicionar" onClick={abrirNova}>
            Nova assinatura
          </Botao>
        }
      />
      <AbasModelos ativa="Assinaturas" />
      {erro !== undefined ? (
        <ErroCarregar titulo="Não foi possível carregar as assinaturas" codigo={erro} aoTentar={carregar} />
      ) : !lista ? (
        <Esqueleto texto="Carregando assinaturas…" linhas={4} />
      ) : !lista.length ? (
        <Vazio
          icone="assinatura"
          titulo="Nenhuma assinatura cadastrada"
          texto="Cadastre quem assina os certificados (PNG com fundo transparente) para usar como camada nos modelos."
          acoes={
            <Botao tipo="primario" icone="adicionar" onClick={abrirNova}>
              Nova assinatura
            </Botao>
          }
        />
      ) : (
        <div className="pilha pilha--6">
          <div>
            <div className="filtros">
              <Busca valor={busca} aoMudar={setBusca} ph="Nome, cargo ou coordenadoria" />
              <Segmentado
                valor={filtro}
                aoMudar={setFiltro}
                itens={[
                  { valor: "todas", rotulo: `Todas (${lista.length})` },
                  { valor: "ativas", rotulo: "Ativas" },
                  { valor: "inativas", rotulo: "Inativas" },
                ]}
              />
            </div>
            {filtradas.length ? (
              <Tabela colunas={colunas} linhas={filtradas} chave={(a) => a.id} linhaCls={(a) => (a.ativa ? "" : "inativa")} />
            ) : (
              <Vazio titulo="Nenhuma assinatura com estes filtros" texto="Confira a grafia ou limpe os filtros." />
            )}
          </div>
          <Aviso tipo="info">
            <strong>Trocar a imagem vale para certificados novos;</strong> os já emitidos guardam a assinatura do dia da emissão. A imagem precisa ser PNG com fundo transparente, com autorização de quem assina.
          </Aviso>
        </div>
      )}

      <Dialogo
        aberto={!!form}
        aoFechar={() => !salvando && setForm(null)}
        icone="assinatura"
        titulo={editando ? "Editar assinatura" : "Cadastrar assinatura"}
        texto={editando ? "Para trocar a imagem, apague esta e cadastre de novo." : "Confira o nome e o cargo como devem sair no certificado."}
        rodape={
          <>
            <Botao onClick={() => setForm(null)} disabled={salvando}>
              Cancelar
            </Botao>
            <Botao tipo="primario" ocupado={salvando} disabled={!podeSalvar} onClick={salvar}>
              Salvar assinatura
            </Botao>
          </>
        }
      >
        {form ? (
          <div className="pilha">
            <Campo rotulo="Nome">
              <Entrada value={form.nome} maxLength={120} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </Campo>
            <Campo rotulo="Cargo">
              <Entrada value={form.cargo} maxLength={120} onChange={(e) => setForm({ ...form, cargo: e.target.value })} placeholder="Presidente do DADG" />
            </Campo>
            <Campo rotulo="Coordenadoria" ajuda="Sigla, por exemplo DADG, CLAM ou CLEV.">
              <Entrada value={form.coordenadoria} maxLength={20} onChange={(e) => setForm({ ...form, coordenadoria: e.target.value.toUpperCase() })} />
            </Campo>
            {!editando ? (
              <>
                <Campo rotulo="Imagem da assinatura" ajuda="Escaneie em fundo branco e tire o fundo. Recortar do fundo antigo não fica bom: a resolução é baixa.">
                  <div className="upload">
                    <span className={`upload__icone${form.arquivo ? "" : " upload__icone--vazio"}`}>
                      <Icone nome={form.arquivo ? "sucesso" : "enviar"} />
                    </span>
                    <div className="cresce">
                      <div className="medio pequeno">{form.arquivo ? form.arquivo.name : "Enviar PNG da assinatura"}</div>
                      <div className="pequeno fraco">Com fundo transparente, até 2 MB</div>
                    </div>
                    <Botao pequeno onClick={() => input.current?.click()}>
                      {form.arquivo ? "Trocar" : "Enviar"}
                    </Botao>
                    <input ref={input} type="file" accept=".png,image/png" hidden onChange={(e) => escolher(e.target.files?.[0] || null)} />
                  </div>
                </Campo>
                <Marcar marcado={form.autorizado} aoMudar={(v) => setForm({ ...form, autorizado: v })}>
                  Tenho autorização de quem assina para usar esta imagem nos certificados do DADG.
                </Marcar>
              </>
            ) : null}
            {erroForm ? (
              <Aviso tipo="perigo" icone="alerta">
                {erroForm.texto} <CodigoErro codigo={erroForm.codigo} />
              </Aviso>
            ) : null}
          </div>
        ) : null}
      </Dialogo>

      <Confirmar
        aberto={!!apagar}
        aoFechar={() => !apagando && setApagar(null)}
        perigo
        titulo={`Apagar a assinatura de ${apagar?.nome || ""}?`}
        texto="Vai para a lixeira por 7 dias e pode ser restaurada nesse tempo. Certificados já emitidos não mudam."
        botao="Mandar para a lixeira"
        ocupado={apagando}
        aoConfirmar={confirmarApagar}
      />
    </div>
  );
}
