"use client";
// Peças comuns da área Modelos: lista da biblioteca, miniatura, abas, enviar, renomear e apagar (lixeira com Desfazer).
import { useCallback, useEffect, useRef, useState } from "react";
import { api, erroDe } from "@/lib/v2/api";
import { useToast } from "@/components/v2/toasts";
import { Abas, Aviso, Botao, Campo, Confirmar, Dialogo, Entrada, Icone, Segmentado } from "@/components/v2/ui";
import { CodigoErro } from "@/components/v2/estados";

export type Modelo = { id: string; nome: string; arquivo: string; tipo: "frente" | "verso"; colecao: string; largura?: number; altura?: number; existe?: boolean; eventos: number; criadoEm?: string; criadoPor?: string };

export const ABAS_MODELOS = [
  { rotulo: "Biblioteca", href: "/modelos", icone: "modelos" as const },
  { rotulo: "Todos os fundos", href: "/modelos/todos", icone: "imagem" as const },
  { rotulo: "Ligas da CLAM", href: "/modelos/clam", icone: "clam" as const },
  { rotulo: "Assinaturas", href: "/modelos/assinaturas", icone: "assinatura" as const },
];
export const AbasModelos = ({ ativa }: { ativa: string }) => <Abas itens={ABAS_MODELOS} ativa={ativa} />;

export const ehClam = (m: Modelo) => /clam|liga/i.test(m.colecao);
export const urlCertificados = (m: Modelo) => `/todosCertificados?modelo=${encodeURIComponent(m.nome)}`;
export const usoTxt = (m: Modelo) => (m.eventos ? `${m.eventos} ${m.eventos === 1 ? "evento" : "eventos"}` : "Sem uso");

export function useModelos() {
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [erro, setErro] = useState<string | null | undefined>(undefined);
  const carregar = useCallback(async () => {
    setErro(undefined);
    try {
      const r = await api<{ modelos: Modelo[] }>("/api/v2/modelos");
      setModelos(r.modelos || []);
    } catch (e) {
      setErro(erroDe(e).codigo || "DADG-MOD-102");
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);
  return { modelos, erro, carregar };
}

/** Miniatura do fundo; arquivo que sumiu do armazenamento mostra o aviso com DADG-MOD-103. */
export function Miniatura({ m, grande }: { m: Modelo; grande?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  if (m.existe === false || falhou)
    return (
      <span className="fundo-img" style={{ display: "grid", placeItems: "center", background: "var(--atencao-suave)", color: "var(--atencao)", padding: 8, textAlign: "center", fontSize: "var(--t-12)", gap: 4 }}>
        <span>
          <Icone nome="alerta" tam={16} />
          <br />
          Arquivo não encontrado
          <br />
          <CodigoErro codigo="DADG-MOD-103" />
        </span>
      </span>
    );
  const retrato = !!(m.largura && m.altura && m.altura > m.largura);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`fundo-img${retrato ? " retrato" : ""}`}
      src={`/api/v2/modelos/${m.id}`}
      alt={`Fundo ${m.nome}`}
      loading="lazy"
      decoding="async"
      style={grande ? { maxHeight: "70vh" } : undefined}
      onError={() => setFalhou(true)}
    />
  );
}

export function baixarArquivo(m: Modelo) {
  window.open(`/api/v2/modelos/${m.id}`, "_blank", "noopener");
}

/** Diálogo de enviar modelo novo (PNG, JPG ou PDF até 10 MB). */
export function EnviarModelo({ aberto, aoFechar, colecoes, aoEnviar, colecaoPadrao = "" }: { aberto: boolean; aoFechar: () => void; colecoes: string[]; aoEnviar: (m: Modelo) => void; colecaoPadrao?: string }) {
  const toast = useToast();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"frente" | "verso">("frente");
  const [colecao, setColecao] = useState(colecaoPadrao);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<{ texto: string; codigo: string | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (aberto) {
      setArquivo(null);
      setNome("");
      setTipo("frente");
      setColecao(colecaoPadrao);
      setErro(null);
    }
  }, [aberto, colecaoPadrao]);

  function escolher(f: File | null) {
    setErro(null);
    if (!f) return setArquivo(null);
    if (!/\.(png|jpe?g|pdf)$/i.test(f.name)) return setErro({ texto: "Use PNG, JPG ou PDF.", codigo: "DADG-MOD-002" });
    if (f.size > 10 * 1024 * 1024) return setErro({ texto: "O arquivo passa de 10 MB.", codigo: "DADG-MOD-002" });
    setArquivo(f);
    if (!nome) setNome(f.name.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").trim());
  }

  async function enviar() {
    if (!arquivo || !nome.trim()) return;
    setEnviando(true);
    setErro(null);
    try {
      const fd = new FormData();
      fd.append("file", arquivo);
      fd.append("nome", nome.trim());
      fd.append("tipo", tipo);
      fd.append("colecao", colecao.trim());
      const r = await api<{ modelo: Modelo }>("/api/v2/modelos", { method: "POST", body: fd });
      toast.ok("Modelo enviado", `“${r.modelo.nome}” já pode ser escolhido nos eventos.`);
      aoEnviar(r.modelo);
      aoFechar();
    } catch (e) {
      const ea = erroDe(e);
      setErro({ texto: ea.mensagem, codigo: ea.codigo || "DADG-MOD-101" });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={() => !enviando && aoFechar()}
      icone="enviar"
      largo
      titulo="Enviar modelo"
      texto="O fundo vai para a biblioteca e pode ser escolhido em qualquer evento. Use o fundo limpo, sem nome do participante."
      rodape={
        <>
          <Botao onClick={aoFechar} disabled={enviando}>
            Cancelar
          </Botao>
          <Botao tipo="primario" icone="enviar" ocupado={enviando} disabled={!arquivo || !nome.trim()} onClick={enviar}>
            Enviar modelo
          </Botao>
        </>
      }
    >
      <div className="pilha">
        <div className="upload">
          <span className={`upload__icone${arquivo ? "" : " upload__icone--vazio"}`}>
            <Icone nome={arquivo ? "sucesso" : "enviar"} />
          </span>
          <div className="cresce">
            <div className="medio pequeno">{arquivo ? arquivo.name : "Escolher o arquivo do fundo"}</div>
            <div className="pequeno fraco">{arquivo ? `${(arquivo.size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : "PNG, JPG ou PDF, até 10 MB. A4 deitado (297 × 210 mm)."}</div>
          </div>
          <Botao pequeno onClick={() => input.current?.click()}>
            {arquivo ? "Trocar" : "Escolher"}
          </Botao>
          <input ref={input} type="file" accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf" hidden onChange={(e) => escolher(e.target.files?.[0] || null)} />
        </div>
        <Campo rotulo="Nome do modelo" ajuda="Nome amigável, por exemplo: DADG 2026, frente.">
          <Entrada value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <div className="grade-campos">
          <Campo rotulo="Coleção" opcional ajuda="Agrupa os fundos na biblioteca.">
            <Entrada value={colecao} maxLength={60} list="colecoes-modelos" onChange={(e) => setColecao(e.target.value)} placeholder="Geral" />
          </Campo>
          <div className="campo">
            <span className="campo__rotulo">Lado</span>
            <Segmentado
              valor={tipo}
              aoMudar={setTipo}
              itens={[
                { valor: "frente", rotulo: "Frente" },
                { valor: "verso", rotulo: "Verso" },
              ]}
            />
          </div>
        </div>
        <datalist id="colecoes-modelos">
          {colecoes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {erro ? (
          <Aviso tipo="perigo" icone="alerta">
            {erro.texto} <CodigoErro codigo={erro.codigo} />
          </Aviso>
        ) : null}
      </div>
    </Dialogo>
  );
}

/** Renomear e trocar a coleção. */
export function EditarModelo({ modelo, aoFechar, colecoes, aoSalvar }: { modelo: Modelo | null; aoFechar: () => void; colecoes: string[]; aoSalvar: () => void }) {
  const toast = useToast();
  const [nome, setNome] = useState("");
  const [colecao, setColecao] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (modelo) {
      setNome(modelo.nome);
      setColecao(modelo.colecao);
    }
  }, [modelo]);
  async function salvar() {
    if (!modelo || !nome.trim()) return;
    setSalvando(true);
    try {
      await api(`/api/v2/modelos/${modelo.id}`, { method: "PATCH", json: { nome: nome.trim(), colecao: colecao.trim() } });
      toast.ok("Modelo salvo", "O nome novo já aparece na biblioteca e na escolha do fundo dos eventos.");
      aoSalvar();
      aoFechar();
    } catch (e) {
      toast.falhou("Não foi possível salvar o modelo", e);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Dialogo
      aberto={!!modelo}
      aoFechar={() => !salvando && aoFechar()}
      icone="editar"
      titulo="Renomear modelo"
      texto="O arquivo e os eventos que usam este fundo não mudam."
      rodape={
        <>
          <Botao onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao tipo="primario" ocupado={salvando} disabled={!nome.trim()} onClick={salvar}>
            Salvar
          </Botao>
        </>
      }
    >
      <div className="pilha">
        <Campo rotulo="Nome do modelo">
          <Entrada value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === "Enter" && salvar()} />
        </Campo>
        <Campo rotulo="Coleção">
          <Entrada value={colecao} maxLength={60} list="colecoes-editar" onChange={(e) => setColecao(e.target.value)} placeholder="Geral" />
        </Campo>
        <datalist id="colecoes-editar">
          {colecoes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {modelo ? <p className="pequeno fraco mono">{modelo.arquivo}</p> : null}
      </div>
    </Dialogo>
  );
}

/** Apagar: vai para a lixeira por 7 dias, com Desfazer. Modelo em uso dá DADG-MOD-001. */
export function ApagarModelo({ modelo, aoFechar, aoApagar }: { modelo: Modelo | null; aoFechar: () => void; aoApagar: () => void }) {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  async function apagar() {
    if (!modelo) return;
    const m = modelo;
    setOcupado(true);
    try {
      const r = await api<{ entrada?: string }>(`/api/v2/modelos/${m.id}`, { method: "DELETE" });
      aoFechar();
      aoApagar();
      toast.ok(
        "Modelo na lixeira",
        `“${m.nome}” fica na lixeira por 7 dias.`,
        r.entrada
          ? {
              rotulo: "Desfazer",
              aoClicar: async () => {
                try {
                  await api("/api/v2/lixeira/restaurar", { method: "POST", json: { id: r.entrada } });
                  toast.ok("Modelo restaurado", `“${m.nome}” voltou para a biblioteca.`);
                  aoApagar();
                } catch (e) {
                  toast.falhou("Não foi possível desfazer", e);
                }
              },
            }
          : undefined,
      );
    } catch (e) {
      aoFechar();
      const ea = erroDe(e);
      toast.erro(ea.codigo === "DADG-MOD-001" ? "Este modelo está em uso" : "Não foi possível apagar o modelo", { texto: ea.mensagem, codigo: ea.codigo || "DADG-LIX-104" });
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Confirmar
      aberto={!!modelo}
      aoFechar={() => !ocupado && aoFechar()}
      perigo
      titulo={`Apagar o modelo “${modelo?.nome || ""}”?`}
      texto="Vai para a lixeira por 7 dias e pode ser restaurado nesse tempo. Depois some de vez."
      botao="Mandar para a lixeira"
      ocupado={ocupado}
      aoConfirmar={apagar}
    >
      {modelo?.eventos ? (
        <Aviso tipo="atencao" icone="alerta">
          Este fundo é usado por {modelo.eventos} {modelo.eventos === 1 ? "evento" : "eventos"}. Troque o fundo desses eventos antes de apagar. <CodigoErro codigo="DADG-MOD-001" />
        </Aviso>
      ) : null}
    </Confirmar>
  );
}
