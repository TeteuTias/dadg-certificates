"use client";
// Status e cronograma do evento (usado em Criar evento e em Configurações do evento).
// Mesmas props do v1: status, período de inscrição, etapas e o botão opcional de salvar só o status.

import { EventStatusConfig, TimelineItem } from "@/lib/models/EventCertificateModel";
import { toDateTimeLocalValue } from "@/lib/events/formDates";
import { ObjectId } from "bson";
import { useMemo } from "react";
import { Botao, Campo, Entrada, Etiqueta, Icone, Opcao } from "@/components/v2/ui";

type EventStatusManagerProps = {
  status: EventStatusConfig["status"];
  setStatus: (val: EventStatusConfig["status"]) => void;
  registrationStartDate: string;
  setRegistrationStartDate: (val: string) => void;
  registrationEndDate: string;
  setRegistrationEndDate: (val: string) => void;
  timeLine: TimelineItem[];
  setTimeLine: (val: TimelineItem[]) => void;
  saveAction?: {
    dirty: boolean;
    disabled?: boolean;
    label?: string;
    onSave: () => void;
  };
};

export const STATUS_OPCOES: Array<{ value: EventStatusConfig["status"]; label: string; description: string }> = [
  { value: "DRAFT", label: "Rascunho", description: "Oculto do público" },
  { value: "PUBLISHED_OPEN", label: "Inscrições abertas", description: "Pede período de inscrição e etapas" },
  { value: "PUBLISHED_CLOSED", label: "Inscrições fechadas", description: "Aparece no site, sem inscrição" },
  { value: "CERTIFICATE_ONLY", label: "Apenas certificados", description: "Só para emitir certificados" },
];

/** Confere as etapas: fim depois do início e nenhuma cruzando a seguinte. Devolve a mensagem ou null. */
export function erroDasEtapas(timeLine: TimelineItem[]): string | null {
  const ordenadas = [...timeLine]
    .filter((item) => item.startDate && item.endDate)
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  for (let i = 0; i < ordenadas.length; i += 1) {
    const start = new Date(ordenadas[i].startDate).getTime();
    const end = new Date(ordenadas[i].endDate).getTime();
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    if (end <= start) return "A data de fim deve ser posterior à data de início em todas as etapas.";
    const prox = ordenadas[i + 1];
    if (!prox) continue;
    const proxInicio = new Date(prox.startDate).getTime();
    if (!Number.isNaN(proxInicio) && end > proxInicio) return "As etapas não podem se sobrepor. Uma etapa não pode cruzar com outra.";
  }
  return null;
}

const ordenar = (items: TimelineItem[]) =>
  [...items].sort((a, b) => {
    const x = new Date(a.startDate).getTime();
    const y = new Date(b.startDate).getTime();
    if (Number.isNaN(x)) return 1;
    if (Number.isNaN(y)) return -1;
    return x - y;
  });

export default function EventStatusManager({
  status,
  setStatus,
  registrationStartDate,
  setRegistrationStartDate,
  registrationEndDate,
  setRegistrationEndDate,
  timeLine,
  setTimeLine,
  saveAction,
}: EventStatusManagerProps) {
  const aberto = status === "PUBLISHED_OPEN";
  const rascunho = status === "DRAFT";
  const erro = useMemo(() => erroDasEtapas(timeLine), [timeLine]);
  const atual = STATUS_OPCOES.find((o) => o.value === status) ?? STATUS_OPCOES[0];

  const adicionar = () => {
    const agora = new Date();
    setTimeLine(ordenar([...timeLine, { id: new ObjectId(), startDate: agora, endDate: new Date(agora.getTime() + 3600000), description: "" }]));
  };
  const mudar = (index: number, field: keyof TimelineItem, value: string) =>
    setTimeLine(timeLine.map((item, i) => (i === index ? { ...item, [field]: field === "startDate" || field === "endDate" ? new Date(value) : value } : item)));
  const remover = (index: number) => setTimeLine(timeLine.filter((_, i) => i !== index));
  const ordenarAoSair = () => {
    if (!erro) setTimeLine(ordenar(timeLine));
  };

  return (
    <div className="pilha">
      <div className="opcoes" role="radiogroup" aria-label="Status do evento">
        {STATUS_OPCOES.map((o) => (
          <Opcao key={o.value} titulo={o.label} sub={o.description} marcada={status === o.value} aoEscolher={() => setStatus(o.value)} />
        ))}
      </div>
      <div className="linha linha--entre quebra" style={{ gap: 8 }}>
        <span className="pequeno apoio">
          Status atual: <b>{atual.label}</b>. {rascunho ? "Fica escondido do público." : "Mudar para um status publicado mostra o evento no site na hora."}
        </span>
        {saveAction?.dirty ? (
          <Botao pequeno tipo="primario" icone="salvar" onClick={saveAction.onSave} disabled={saveAction.disabled} ocupado={saveAction.disabled}>
            {saveAction.label ?? "Salvar status"}
          </Botao>
        ) : null}
      </div>

      <div className="bloco bloco--suave pilha" style={{ gap: 12 }}>
        <div className="linha linha--entre quebra" style={{ gap: 8 }}>
          <span className="medio">Período de inscrição</span>
          {aberto ? <Etiqueta tipo="atencao">Obrigatório: o status é publicado</Etiqueta> : <Etiqueta>{rascunho ? "Opcional no rascunho" : "Opcional"}</Etiqueta>}
        </div>
        <div className="grade-campos">
          <Campo rotulo="Abre em">
            <Entrada className="num" type="datetime-local" value={registrationStartDate} required={aberto} onChange={(e) => setRegistrationStartDate(e.target.value)} />
          </Campo>
          <Campo rotulo="Fecha em">
            <Entrada className="num" type="datetime-local" value={registrationEndDate} required={aberto} onChange={(e) => setRegistrationEndDate(e.target.value)} />
          </Campo>
        </div>
        <span className="campo__ajuda">Obrigatório com Inscrições abertas. Precisa fechar antes do início da primeira etapa.</span>
      </div>

      <div>
        <div className="linha linha--entre quebra" style={{ marginBottom: 8, gap: 8 }}>
          <span className="campo__rotulo">
            Etapas do evento {rascunho ? <Etiqueta>Opcional</Etiqueta> : <Etiqueta tipo="atencao">Obrigatório: o status é publicado</Etiqueta>}
          </span>
          <Botao pequeno icone="adicionar" onClick={adicionar}>
            Adicionar etapa
          </Botao>
        </div>
        {erro ? (
          <div className="aviso aviso--perigo" role="alert" style={{ marginBottom: 8 }}>
            <Icone nome="alerta" />
            <div>{erro}</div>
          </div>
        ) : null}
        {timeLine.length ? (
          <div className="tabela-caixa">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Início</th>
                  <th>Fim</th>
                  <th>Descrição</th>
                  <th className="col-acoes" />
                </tr>
              </thead>
              <tbody>
                {timeLine.map((item, index) => (
                  <tr key={String(item.id ?? `${index}-${item.startDate}`)}>
                    <td data-rotulo="Início">
                      <input
                        className="entrada entrada--celula num"
                        type="datetime-local"
                        aria-label={`Início da etapa ${index + 1}`}
                        value={toDateTimeLocalValue(item.startDate)}
                        required={!rascunho}
                        onChange={(e) => mudar(index, "startDate", e.target.value)}
                        onBlur={ordenarAoSair}
                      />
                    </td>
                    <td data-rotulo="Fim">
                      <input
                        className="entrada entrada--celula num"
                        type="datetime-local"
                        aria-label={`Fim da etapa ${index + 1}`}
                        value={toDateTimeLocalValue(item.endDate)}
                        required={!rascunho}
                        onChange={(e) => mudar(index, "endDate", e.target.value)}
                        onBlur={ordenarAoSair}
                      />
                    </td>
                    <td data-rotulo="Descrição">
                      <input
                        className="entrada entrada--celula"
                        aria-label={`Descrição da etapa ${index + 1}`}
                        placeholder="Ex.: Palestra de abertura"
                        value={item.description}
                        required={!rascunho}
                        onChange={(e) => mudar(index, "description", e.target.value)}
                      />
                    </td>
                    <td className="col-acoes">
                      <Botao so pequeno tipo="fantasma" icone="excluir" onClick={() => remover(index)}>
                        Remover etapa
                      </Botao>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bloco bloco--suave" style={{ textAlign: "center" }}>
            <strong>Nenhuma etapa adicionada.</strong>
            <div className="pequeno fraco">{rascunho ? "Você pode salvar como rascunho sem cronograma." : "Adicione pelo menos uma etapa para publicar este status."}</div>
          </div>
        )}
        <span className="campo__ajuda" style={{ display: "block", marginTop: 6 }}>
          No rascunho dá para criar sem etapas. Para publicar, o evento precisa de pelo menos uma.
        </span>
      </div>
    </div>
  );
}
