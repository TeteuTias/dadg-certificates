"use client";

import Link from "next/link";
import React, { use, useCallback, useEffect, useState } from "react";
import { libSourceSerif4 } from "@/public/fonts/lib/libSourceSerif4";
import { AreaTexto, Aviso, Botao, Campo, Cartao, Confirmar, Entrada, Etiqueta, Icone, MenuMais, Secao, TopoPagina } from "@/components/v2/ui";
import { ErroCarregar, Esqueleto, NaoEncontrado } from "@/components/v2/estados";
import { useToast } from "@/components/v2/toasts";
import { CertificateActionBody, CertificateColorKey, CertificateWithLifecycle, formatDateBR, postCertificateAction, revokeConfirmText } from "@/components/certificates/CertificateLifecycleApi";
import type { ICertificateWithEventPopulate } from "@/lib/models/CertificateModel";

type CertificateFormState = {
  ownerName: string;
  ownerCpf: string;
  eventName: string;
  ownerEmail: string;
  certificateHours: string;
  certificatePath: string;
  frontTopperText: string;
  frontBottomText: string;
};
type FieldName = keyof CertificateFormState;

const SITE = "https://www.dadg.com.br/certificados/meuCertificado/";

const COLOR_FIELDS: Array<{ key: CertificateColorKey; label: string }> = [
  { key: "styleFrontTopperText", label: "Texto de cima" },
  { key: "styleNameText", label: "Nome" },
  { key: "styleFrontBottomText", label: "Texto de baixo" },
];

const ROTULOS: Record<FieldName, string> = {
  ownerName: "Nome",
  ownerCpf: "CPF",
  ownerEmail: "E-mail",
  eventName: "Nome do evento impresso",
  certificateHours: "Carga horária",
  certificatePath: "Arquivo do certificado",
  frontTopperText: "Texto de cima",
  frontBottomText: "Texto de baixo",
};

// <input type="color"> só aceita #rrggbb; cores do evento em outro formato caem no preto.
const toHexColor = (value?: unknown) => {
  const raw = typeof value === "string" ? value.trim() : "";
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(raw);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toUpperCase() : "#000000";
};

const buildFormState = (c: ICertificateWithEventPopulate): CertificateFormState => ({
  ownerName: c.ownerName || "",
  ownerCpf: c.ownerCpf || "",
  eventName: c.eventName || "",
  ownerEmail: c.ownerEmail || "",
  certificateHours: c.certificateHours || "",
  certificatePath: c.certificatePath || "",
  frontTopperText: c.frontTopperText || "",
  frontBottomText: c.frontBottomText || "",
});

type Cert = CertificateWithLifecycle & { isReady?: boolean };

export default function Page({ params }: { params: Promise<{ _id: string }> }) {
  const certificateId = use(params)._id;
  const toast = useToast();
  const [certificateData, setCertificateData] = useState<Cert | null>(null);
  // chave ausente = sem alteração; null = voltar à cor do evento
  const [colorDraft, setColorDraft] = useState<Partial<Record<CertificateColorKey, string | null>>>({});
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<{ status: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [falhaSalvar, setFalhaSalvar] = useState<string | null>(null);
  const [formData, setFormData] = useState<CertificateFormState | null>(null);
  const [originalFormData, setOriginalFormData] = useState<CertificateFormState | null>(null);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const response = await fetch(`/api/get/CertificateWithPopulateByEvent/${certificateId}`, { cache: "no-store" });
      if (!response.ok) {
        setErro({ status: response.status });
        return;
      }
      const dataJson: { data: Cert } = await response.json();
      if (!dataJson.data) {
        setErro({ status: 404 });
        return;
      }
      const next = buildFormState(dataJson.data);
      setCertificateData(dataJson.data);
      setFormData(next);
      setOriginalFormData(next);
      setColorDraft({});
    } catch {
      setErro({ status: 0 });
    } finally {
      setLoading(false);
    }
  }, [certificateId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const campos = formData && originalFormData ? (Object.keys(formData) as FieldName[]).filter((k) => formData[k] !== originalFormData[k]) : [];
  const alteracoes = campos.length + Object.keys(colorDraft).length;

  const mudar = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => (prev ? { ...prev, [name as FieldName]: value } : prev));
  };

  const eventIdDe = (c: Cert | null) => (c?.eventId?._id ? String(c.eventId._id) : "");

  const acao = async (body: CertificateActionBody) => {
    const ev = eventIdDe(certificateData);
    if (!ev) throw Object.assign(new Error("Este certificado não está vinculado a um evento."), { codigo: "DADG-CRT-111" });
    await postCertificateAction(ev, body);
  };

  const salvar = async () => {
    if (!formData || !certificateData) return;
    setSaving(true);
    setFalhaSalvar(null);
    try {
      if (campos.length) {
        const fd = new FormData();
        fd.append("_id", certificateId);
        for (const k of campos) fd.append(k, formData[k]);
        const response = await fetch("/api/put/updateCertificate/", { method: "PUT", body: fd });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) throw new Error(result.message || `Não foi possível salvar ${campos.map((k) => ROTULOS[k]).join(", ")}.`);
        setOriginalFormData(formData);
        setCertificateData((prev) => (prev ? ({ ...prev, ...formData } as Cert) : prev));
      }
      if (Object.keys(colorDraft).length) {
        await acao({ action: "colors", certificateIds: [certificateId], colors: colorDraft });
        toast.ok("Cores salvas", "As cores do texto deste certificado foram atualizadas.");
        await carregar();
      } else toast.ok("Alterações salvas", "O certificado foi atualizado no site e no PDF.");
    } catch (error) {
      const m = error instanceof Error ? error.message : "Ocorreu um erro inesperado.";
      setFalhaSalvar(m);
      toast.erro("Não foi possível salvar o certificado", { texto: m, codigo: (error as { codigo?: string }).codigo || "DADG-CRT-110", acao: { rotulo: "Tentar de novo", aoClicar: () => void salvar() } });
    } finally {
      setSaving(false);
    }
  };

  const descartar = () => {
    setFormData(originalFormData);
    setColorDraft({});
    setFalhaSalvar(null);
  };

  const excluir = async () => {
    setConfirmarExcluir(false);
    setSaving(true);
    try {
      await acao({ action: "revoke", certificateIds: [certificateId] });
      await carregar();
      toast.ok("Certificado excluído", "Saiu do site, do PDF e do perfil do aluno. Dá para restaurar por 7 dias.", { rotulo: "Desfazer", aoClicar: () => void restaurar() });
    } catch (error) {
      toast.erro("Erro na ação", { texto: error instanceof Error ? error.message : "Ocorreu um erro inesperado.", codigo: (error as { codigo?: string }).codigo || "DADG-CRT-108" });
    } finally {
      setSaving(false);
    }
  };

  async function restaurar() {
    setSaving(true);
    try {
      await acao({ action: "restore", certificateIds: [certificateId] });
      await carregar();
      toast.ok("Certificado restaurado", "O certificado voltou ao estado anterior à exclusão.");
    } catch (error) {
      toast.erro("Erro na ação", { texto: error instanceof Error ? error.message : "Ocorreu um erro inesperado.", codigo: (error as { codigo?: string }).codigo || "DADG-CRT-108" });
    } finally {
      setSaving(false);
    }
  }

  const getColorState = (key: CertificateColorKey) => {
    const eventColor = toHexColor(certificateData?.eventId?.[key]?.color);
    const savedOverride = certificateData?.styleOverrides?.[key]?.color;
    const draft = colorDraft[key];
    const own = draft !== undefined ? draft !== null : Boolean(savedOverride);
    const value = draft !== undefined ? (draft ?? eventColor) : savedOverride ? toHexColor(savedOverride) : eventColor;
    return { own, value, dirty: draft !== undefined, eventColor };
  };

  if (loading && !certificateData)
    return (
      <div className="pagina">
        <TopoPagina titulo="Certificado" trilha={[["Painel", "/"], ["Certificados", "/todosCertificados"], ["Certificado"]]} />
        <Esqueleto texto="Carregando certificado…" linhas={5} />
      </div>
    );

  if (erro || !certificateData || !formData)
    return (
      <div className="pagina">
        <TopoPagina titulo="Certificado" trilha={[["Painel", "/"], ["Certificados", "/todosCertificados"], ["Certificado"]]} />
        {erro?.status === 404 || erro?.status === 400 ? (
          <NaoEncontrado titulo="Certificado não encontrado" voltar={["Voltar para certificados", "/todosCertificados"]} />
        ) : (
          <ErroCarregar titulo="Não foi possível carregar este certificado." texto="O servidor não respondeu. Nada foi alterado." codigo="DADG-CRT-109" aoTentar={carregar} />
        )}
      </div>
    );

  const eventId = eventIdDe(certificateData);
  const status = certificateData.revokedAt ? (
    <Etiqueta tipo="perigo">Excluído</Etiqueta>
  ) : certificateData.isReady ? (
    <Etiqueta tipo="ok">Liberado</Etiqueta>
  ) : (
    <Etiqueta>Rascunho</Etiqueta>
  );
  const alt = (k: FieldName) => (originalFormData && formData[k] !== originalFormData[k] ? "alterado" : undefined);

  return (
    <div className="pagina">
      <TopoPagina
        titulo={certificateData.ownerName}
        aoLado={status}
        trilha={[["Painel", "/"], ["Certificados", eventId ? `/todosCertificados/${eventId}` : "/todosCertificados"], [certificateData.ownerName]]}
        acoes={
          <>
            <a className="botao" href={`${SITE}${certificateId}`} target="_blank" rel="noopener noreferrer">
              <Icone nome="externo" />
              Ver no site
            </a>
            <MenuMais
              largura={260}
              itens={[
                ...(eventId ? [{ rotulo: "Ir para o evento", icone: "eventos" as const, href: `/todosEventos/modificar/${eventId}` }] : []),
                ...(eventId ? [{ rotulo: "Certificados do evento", icone: "certificados" as const, href: `/todosCertificados/${eventId}` }] : []),
                "-",
                certificateData.revokedAt ? { rotulo: "Restaurar", icone: "restaurar", aoClicar: () => void restaurar() } : { rotulo: "Restaurar", icone: "restaurar", desabilitado: true, nota: "não está excluído" },
                { rotulo: "Excluir certificado", icone: "excluir", perigo: true, desabilitado: !!certificateData.revokedAt, aoClicar: () => setConfirmarExcluir(true) },
              ]}
            />
          </>
        }
      />

      {certificateData.revokedAt ? (
        <div className="aviso aviso--perigo" style={{ marginBottom: 24 }}>
          <Icone nome="excluir" />
          <div className="cresce">
            <strong>Este certificado está na lixeira e será apagado de vez em {formatDateBR(certificateData.purgeAfter) || "breve"}.</strong>
            <div className="pequeno">Até lá, ele não aparece no site nem no perfil do aluno. Restaurar volta ao estado anterior.</div>
          </div>
          <Botao tipo="primario" icone="restaurar" ocupado={saving} onClick={() => void restaurar()}>
            Restaurar
          </Botao>
        </div>
      ) : null}

      <div className="colunas" style={{ ["--lado" as string]: "360px" }}>
        <div>
          <Secao titulo="Titular" texto="Mudar CPF ou e-mail pode ligar o certificado a outro aluno.">
            <div className={alt("ownerName")}>
              <Campo rotulo="Nome">
                <Entrada name="ownerName" value={formData.ownerName} onChange={mudar} />
              </Campo>
            </div>
            <div className="grade-campos">
              <div className={alt("ownerCpf")}>
                <Campo rotulo="CPF">
                  <Entrada name="ownerCpf" className="num" value={formData.ownerCpf} onChange={mudar} />
                </Campo>
              </div>
              <div className={alt("ownerEmail")}>
                <Campo rotulo="E-mail">
                  <Entrada name="ownerEmail" type="email" value={formData.ownerEmail} onChange={mudar} />
                </Campo>
              </div>
            </div>
          </Secao>

          <Secao titulo="Evento e horas">
            <div className={alt("eventName")}>
              <Campo rotulo="Nome do evento impresso" ajuda="Só muda o texto impresso no certificado. O vínculo com o evento continua o mesmo.">
                <Entrada name="eventName" value={formData.eventName} onChange={mudar} />
              </Campo>
            </div>
            <div className="grade-campos">
              <div className={alt("certificateHours")}>
                <Campo rotulo="Carga horária">
                  <div className="entrada-prefixo">
                    <Entrada name="certificateHours" value={formData.certificateHours} onChange={mudar} />
                    <span>horas</span>
                  </div>
                </Campo>
              </div>
            </div>
            <div className={alt("certificatePath")}>
              <Campo rotulo="Arquivo do certificado" ajuda="Caminho ou ID do arquivo enviado, usado para montar o certificado.">
                <Entrada name="certificatePath" className="mono" value={formData.certificatePath} onChange={mudar} />
              </Campo>
            </div>
          </Secao>

          <Secao titulo="Textos">
            <div className={alt("frontTopperText")}>
              <Campo rotulo="Texto de cima">
                <AreaTexto name="frontTopperText" rows={2} value={formData.frontTopperText} onChange={mudar} />
              </Campo>
            </div>
            <div className={alt("frontBottomText")}>
              <Campo rotulo="Texto de baixo">
                <AreaTexto name="frontBottomText" rows={3} value={formData.frontBottomText} onChange={mudar} />
              </Campo>
            </div>
          </Secao>

          <Secao titulo="Cores do texto" texto="Por padrão o certificado usa as cores do evento.">
            <div className="grade-campos grade-campos--3">
              {COLOR_FIELDS.map(({ key, label }) => {
                const c = getColorState(key);
                return (
                  <div key={key} className={c.dirty ? "alterado" : undefined}>
                    <Campo rotulo={label} ajuda={c.own ? `Cor própria. A do evento é ${c.eventColor}.` : "Cor do evento"}>
                      <div className="pilha pilha--2">
                        <span className="cor-amostra" style={{ alignSelf: "flex-start" }}>
                          <input
                            type="color"
                            aria-label={`Cor: ${label}`}
                            value={c.value}
                            onChange={(e) => setColorDraft((prev) => ({ ...prev, [key]: e.target.value.toUpperCase() }))}
                            style={{ width: 22, height: 22, padding: 0, border: 0, background: "none" }}
                          />
                          {c.value}
                        </span>
                        {c.own ? (
                          <Botao pequeno icone="restaurar" onClick={() => setColorDraft((prev) => ({ ...prev, [key]: null }))}>
                            Voltar à cor do evento
                          </Botao>
                        ) : null}
                      </div>
                    </Campo>
                  </div>
                );
              })}
            </div>
          </Secao>

          {alteracoes > 0 || falhaSalvar ? (
            <div className="barra-salvar">
              {falhaSalvar ? <span className="barra-erro">{falhaSalvar}</span> : <span>{alteracoes === 1 ? "1 alteração não salva" : `${alteracoes} alterações não salvas`}</span>}
              <Botao tipo="fantasma" disabled={saving} onClick={descartar}>
                Descartar
              </Botao>
              <Botao tipo="primario" ocupado={saving} disabled={!alteracoes} onClick={salvar}>
                {saving ? "Salvando o certificado…" : "Salvar alterações"}
              </Botao>
            </div>
          ) : null}
        </div>

        <div className="pilha fixo-topo">
          <div
            className="cartao"
            style={{
              ...libSourceSerif4.style,
              fontFamily: certificateData.eventId?.styleNameText?.fontFamily ?? libSourceSerif4.style.fontFamily,
              fontWeight: certificateData.eventId?.styleNameText?.fontWeight,
              color: getColorState("styleNameText").value,
              background: "#ffffff",
              padding: "18px 16px",
              fontSize: "1.4rem",
              textAlign: "center",
            }}
          >
            {formData.ownerName.toUpperCase()}
          </div>
          <Cartao titulo="Resumo">
            <dl className="detalhes" style={{ gridTemplateColumns: "110px 1fr" }}>
              <dt>Evento</dt>
              <dd>{certificateData.eventId?.eventName || certificateData.eventName}</dd>
              <dt>Código</dt>
              <dd className="mono" style={{ wordBreak: "break-all" }}>
                {certificateId}
              </dd>
              <dt>CPF</dt>
              <dd className="num">{certificateData.ownerCpf || "CPF não informado"}</dd>
              <dt>E-mail</dt>
              <dd style={{ wordBreak: "break-all" }}>{certificateData.ownerEmail || "Não informado"}</dd>
              <dt>Carga horária</dt>
              <dd>{certificateData.certificateHours || "Não informada"}</dd>
              <dt>Arquivo</dt>
              <dd className="mono" style={{ wordBreak: "break-all" }}>
                {certificateData.certificatePath || "Modelo do evento"}
              </dd>
            </dl>
            {eventId ? (
              <p className="pequeno" style={{ marginTop: 12 }}>
                <Link href={`/todosEventos/modificar/${eventId}`} style={{ color: "var(--acento-texto)" }}>
                  Ir para o evento
                </Link>
              </p>
            ) : (
              <Aviso tipo="atencao">Este certificado não está vinculado a um evento.</Aviso>
            )}
          </Cartao>
        </div>
      </div>

      <Confirmar
        aberto={confirmarExcluir}
        aoFechar={() => setConfirmarExcluir(false)}
        perigo
        titulo={`Excluir o certificado de ${certificateData.ownerName}?`}
        texto={`${revokeConfirmText(certificateData.ownerName)} Vai para a lixeira por 7 dias.`}
        botao="Excluir certificado"
        ocupado={saving}
        aoConfirmar={excluir}
      />
    </div>
  );
}
