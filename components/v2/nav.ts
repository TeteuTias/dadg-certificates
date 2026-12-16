import type { NomeIcone } from "./sprite";

// Ordem e textos iguais aos da maquete aprovada (painel-v2/ferramentas/montar.mjs > NAV).
export type ItemNav = { id: string; icone: NomeIcone; rotulo: string; href: string; contador?: "vinculos" | "ouvidoria"; ativo?: RegExp };
export type GrupoNav = { titulo?: string; itens: ItemNav[] };

export const NAV: GrupoNav[] = [
  {
    itens: [
      { id: "inicio", icone: "inicio", rotulo: "Início", href: "/", ativo: /^\/$/ },
      { id: "dashboard", icone: "dashboard", rotulo: "Dashboard", href: "/dashboard" },
    ],
  },
  {
    titulo: "Operação",
    itens: [
      { id: "eventos", icone: "eventos", rotulo: "Eventos", href: "/todosEventos", ativo: /^\/(todosEventos(?!\/[0-9a-f]{24}\/presenca)|criarEvento|event-payments)/ },
      { id: "presenca", icone: "presenca", rotulo: "Presença", href: "/presenca", ativo: /^\/(presenca|todosEventos\/[0-9a-f]{24}\/presenca)/ },
      { id: "certificados", icone: "certificados", rotulo: "Certificados", href: "/todosCertificados", ativo: /^\/(todosCertificados|createCertificate)/ },
      { id: "modelos", icone: "modelos", rotulo: "Modelos", href: "/modelos" },
      { id: "vinculos", icone: "vinculos", rotulo: "Vínculos", href: "/certificate-claims", contador: "vinculos" },
    ],
  },
  {
    titulo: "Comunicação",
    itens: [
      { id: "avisos", icone: "avisos", rotulo: "Avisos", href: "/Avisos" },
      { id: "ouvidoria", icone: "ouvidoria", rotulo: "Ouvidoria", href: "/ouvidoria", contador: "ouvidoria" },
      { id: "blog", icone: "blog", rotulo: "Blog", href: "/blog" },
    ],
  },
  { titulo: "Seleção", itens: [{ id: "clam", icone: "clam", rotulo: "CLAM", href: "/selective-processes" }] },
  {
    titulo: "Produtos DADG",
    itens: [
      { id: "crm-whatsapp", icone: "crm-whatsapp", rotulo: "CRM WhatsApp", href: "/produtos/crm" },
      { id: "caixa-email", icone: "caixa-email", rotulo: "E-mail", href: "/produtos/email" },
    ],
  },
  {
    titulo: "Sistema",
    itens: [
      { id: "usuarios", icone: "usuarios", rotulo: "Usuários", href: "/usuarios" },
      { id: "equipe", icone: "equipe", rotulo: "Equipe e acessos", href: "/equipe" },
      { id: "historico", icone: "historico", rotulo: "Histórico", href: "/historicoDeModificacoes" },
      { id: "lixeira", icone: "lixeira", rotulo: "Lixeira", href: "/lixeira" },
      { id: "configuracoes", icone: "configuracoes", rotulo: "Configurações", href: "/configuracoes", ativo: /^\/(configuracoes|codigos-de-erro)/ },
    ],
  },
];

/** Papel "operador": só Presença (e Ajuda, no rodapé). */
export const NAV_OPERADOR: GrupoNav[] = [{ titulo: "Operação", itens: [{ id: "presenca", icone: "presenca", rotulo: "Presença", href: "/presenca", ativo: /^\/(presenca|todosEventos\/[0-9a-f]{24}\/presenca)/ }] }];

export const ACOES_RAPIDAS: { rotulo: string; href: string; icone: NomeIcone; atalho: string }[] = [
  { rotulo: "Criar evento", href: "/criarEvento", icone: "adicionar", atalho: "C E" },
  { rotulo: "Emitir certificado", href: "/createCertificate", icone: "certificados", atalho: "C C" },
  { rotulo: "Abrir lista de presença", href: "/presenca", icone: "qrcode", atalho: "G P" },
];

export function itemAtivo(item: ItemNav, caminho: string) {
  if (item.ativo) return item.ativo.test(caminho);
  return caminho === item.href || caminho.startsWith(item.href + "/");
}
