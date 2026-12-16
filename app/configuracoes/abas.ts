// Abas de Configurações (/configuracoes?aba=<id>), na ordem da maquete.
import type { NomeIcone } from "@/components/v2/sprite";

export type AbaCfg = "geral" | "organizacao" | "gestao" | "coordenadorias" | "periodos" | "email" | "integracoes" | "privacidade" | "manutencao";
export const GRUPOS_CFG: { titulo: string; itens: { id: AbaCfg; rotulo: string; icone: NomeIcone }[] }[] = [
  { titulo: "Painel", itens: [{ id: "geral", rotulo: "Geral", icone: "configuracoes" }] },
  {
    titulo: "DADG",
    itens: [
      { id: "organizacao", rotulo: "Organização", icone: "predio" },
      { id: "gestao", rotulo: "Gestão do ano", icone: "assinatura" },
      { id: "coordenadorias", rotulo: "Coordenadorias", icone: "equipe" },
      { id: "periodos", rotulo: "Períodos letivos", icone: "eventos" },
    ],
  },
  {
    titulo: "Sistema",
    itens: [
      { id: "email", rotulo: "E-mail", icone: "email" },
      { id: "integracoes", rotulo: "Integrações", icone: "plugue" },
      { id: "privacidade", rotulo: "Privacidade e LGPD", icone: "cadeado" },
      { id: "manutencao", rotulo: "Manutenção", icone: "ferramenta" },
    ],
  },
];
export const ABAS_CFG = GRUPOS_CFG.flatMap((g) => g.itens);
