import { rotaV2, ok, corpoJson } from "@/lib/v2/rota";
import { lerConfiguracoes, salvarSecao } from "@/lib/v2/configuracoes";
import { estadoIntegracoes } from "@/lib/v2/conexoes";

export const GET = rotaV2("DADG-CFG-101", async () => ok({ configuracoes: await lerConfiguracoes(), integracoes: estadoIntegracoes() }));

/** Salva uma seção por vez: { secao, valor }. */
export const PUT = rotaV2("DADG-CFG-102", async (request, ator) => {
  const { secao, valor } = await corpoJson<{ secao?: string; valor?: unknown }>(request);
  return ok({ secao, valor: await salvarSecao(String(secao), valor, ator.email || ator.nome) });
});
