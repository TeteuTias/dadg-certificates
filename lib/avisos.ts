export const COORDENADORIA_EMAILS = {
  CLEV: "clevimepacaraguari@gmail.com",
  CLAM: "clam.certificados@gmail.com",
  CAEP: "caepimepac2022@gmail.com",
  CAES: "caes.dadg@gmail.com",
  EVENTOS: "eventos.dadg@gmail.com",
} as const;

export const COORDENADORIAS = [
  { sigla: "CLEV", email: COORDENADORIA_EMAILS.CLEV },
  { sigla: "CLAM", email: COORDENADORIA_EMAILS.CLAM },
  { sigla: "CAEP", email: COORDENADORIA_EMAILS.CAEP },
  { sigla: "CAES", email: COORDENADORIA_EMAILS.CAES },
  { sigla: "EVENTOS", email: COORDENADORIA_EMAILS.EVENTOS },
] as const;

export const EMAIL_TESTE = "certificados.dadg@gmail.com";

export type CoordenadoriaKey = keyof typeof COORDENADORIA_EMAILS;
export type AvisoTipo = "pre" | "pos";

export const ALL_AVISOS = [
  "3_dias",
  "2_dias",
  "1_dia",
  "documentacao_faltando",
  "vencido",
  "teste",
  "customizado",
] as const;

export type AvisoCode = (typeof ALL_AVISOS)[number];

export type AvisoOption = {
  value: AvisoCode;
  label: string;
  description: string;
  helper: string;
};

export type AvisosPayload = {
  token?: string;
  tipo: AvisoTipo;
  aviso: AvisoCode;
  nomeEvento?: string;
  destinatarios: CoordenadoriaKey[];
  assuntoCustomizado?: string;
  mensagemCustomizada?: string;
};

export type ValidatedAvisosPayload = {
  tipo: AvisoTipo;
  aviso: AvisoCode;
  nomeEvento: string;
  destinatarios: CoordenadoriaKey[];
  assuntoCustomizado: string;
  mensagemCustomizada: string;
};

const OPCAO_DOCUMENTACAO: AvisoOption = {
  value: "documentacao_faltando",
  label: "Documentação faltando",
  description: "Cobra os documentos que ainda não chegaram",
  helper: "Mensagem pronta pedindo a documentação que falta.",
};
const OPCAO_TESTE: AvisoOption = {
  value: "teste",
  label: "Teste",
  description: "Disparo controlado para conferir a integração",
  helper: `Ignora as coordenadorias marcadas e envia apenas para ${EMAIL_TESTE}.`,
};
const OPCAO_CUSTOMIZADO: AvisoOption = {
  value: "customizado",
  label: "Customizado",
  description: "Assunto e mensagem livres",
  helper: "Exige assunto e mensagem antes de liberar o envio.",
};

/** Modelos por tipo. Os valores (value) são o contrato com o Apps Script: não mudar. */
export const AVISO_GROUPS: Record<AvisoTipo, AvisoOption[]> = {
  pre: [OPCAO_DOCUMENTACAO, OPCAO_TESTE, OPCAO_CUSTOMIZADO],
  pos: [
    {
      value: "3_dias",
      label: "Prazo acaba em 3 dias",
      description: "Lembrete de prestação de contas",
      helper: "Mensagem pronta avisando que o prazo termina em 3 dias.",
    },
    {
      value: "2_dias",
      label: "Prazo acaba em 2 dias",
      description: "Reforço para evitar pendência perto do prazo",
      helper: "Mensagem pronta avisando que o prazo termina em 2 dias.",
    },
    {
      value: "1_dia",
      label: "Prazo acaba em 1 dia",
      description: "Aviso urgente do último dia",
      helper: "Mensagem pronta, em tom de urgência, para o último dia.",
    },
    {
      value: "vencido",
      label: "Prazo vencido",
      description: "Pede justificativa do atraso",
      helper: "Mensagem pronta pedindo a justificativa do atraso e a previsão de envio.",
    },
    OPCAO_DOCUMENTACAO,
    OPCAO_TESTE,
    OPCAO_CUSTOMIZADO,
  ],
};

const DIACRITICS_REGEX = /[\u0300-\u036f]/g;

export function normalizeAvisoText(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "");
}

export function normalizeSigla(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "");
}

export function getDefaultAvisoByType(tipo: AvisoTipo): AvisoCode {
  return tipo === "pre" ? "customizado" : "3_dias";
}

export function isAvisoAllowedForType(tipo: AvisoTipo, aviso: AvisoCode): boolean {
  return AVISO_GROUPS[tipo].some((option) => option.value === aviso);
}

export function getAppsScriptTipo(tipo: AvisoTipo, ..._compat: [AvisoCode]): AvisoTipo {
  void _compat;
  return tipo;
}

export function resolveAvisoTargetEmails({
  aviso,
  destinatarios,
}: Pick<ValidatedAvisosPayload, "aviso" | "destinatarios">): string[] {
  if (aviso === "teste") {
    return [EMAIL_TESTE];
  }

  return destinatarios
    .map((sigla) => COORDENADORIA_EMAILS[sigla])
    .filter(Boolean);
}

function isAvisoTipo(value: string): value is AvisoTipo {
  return value === "pre" || value === "pos";
}

function isAvisoCode(value: string): value is AvisoCode {
  return ALL_AVISOS.includes(value as AvisoCode);
}

function isCoordenadoriaKey(value: string): value is CoordenadoriaKey {
  return value in COORDENADORIA_EMAILS;
}

export function validateAvisosPayload(
  payload: unknown,
): { success: true; data: ValidatedAvisosPayload } | { success: false; message: string } {
  if (!payload || typeof payload !== "object") {
    return { success: false, message: "Body invalido para o disparo de avisos." };
  }

  const rawPayload = payload as Partial<AvisosPayload>;
  const tipo = normalizeAvisoText(rawPayload.tipo);
  const aviso = normalizeAvisoText(rawPayload.aviso);

  if (!isAvisoTipo(tipo)) {
    return { success: false, message: "Selecione um tipo de aviso valido." };
  }

  if (!isAvisoCode(aviso)) {
    return { success: false, message: "Selecione uma opcao de aviso valida." };
  }

  if (!isAvisoAllowedForType(tipo, aviso)) {
    return { success: false, message: "A opcao escolhida nao pertence ao tipo selecionado." };
  }

  const destinatarios = Array.isArray(rawPayload.destinatarios)
    ? Array.from(
        new Set(
          rawPayload.destinatarios
            .map((value) => normalizeSigla(value))
            .filter((value): value is CoordenadoriaKey => isCoordenadoriaKey(value)),
        ),
      )
    : [];

  if (aviso !== "teste" && destinatarios.length === 0) {
    return { success: false, message: "Selecione ao menos uma coordenadoria destinataria." };
  }

  const nomeEvento = String(rawPayload.nomeEvento ?? "").trim();
  const assuntoCustomizado = String(rawPayload.assuntoCustomizado ?? "").trim();
  const mensagemCustomizada = String(rawPayload.mensagemCustomizada ?? "").trim();

  if (aviso === "customizado") {
    if (!assuntoCustomizado) {
      return { success: false, message: "Informe o assunto customizado antes de enviar." };
    }

    if (!mensagemCustomizada) {
      return { success: false, message: "Informe a mensagem customizada antes de enviar." };
    }
  }

  return {
    success: true,
    data: {
      tipo,
      aviso,
      nomeEvento,
      destinatarios,
      assuntoCustomizado,
      mensagemCustomizada,
    },
  };
}
