// Sem acesso: diz qual área a pessoa tentou abrir, qual papel ela tem e oferece três saídas
// (pedir acesso por e-mail, voltar ao início e sair desta conta). Página pública: quem não é da equipe vê sem a casca.
import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { staffRole } from "@/lib/security/isAdmin";
import { NAV, itemAtivo } from "@/components/v2/nav";
import { Avatar, Etiqueta, Icone } from "@/components/v2/ui";

export const metadata: Metadata = { title: "Sem acesso", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Plural/artigo de cada área para "Você não tem acesso à Ouvidoria".
const ARTIGO: Record<string, string> = { Ouvidoria: "à", Presença: "à", Lixeira: "à", Dashboard: "ao", Início: "ao", CLAM: "à" };

function areaDe(caminho: string) {
  for (const g of NAV) for (const it of g.itens) if (it.href !== "/" && itemAtivo(it, caminho)) return it.rotulo;
  return null;
}

async function emailContato() {
  try {
    const { connectToDatabase } = await import("@/lib/mongodb");
    const { lerConfiguracoes } = await import("@/lib/v2/configuracoes");
    await connectToDatabase();
    const c = await lerConfiguracoes();
    return c.organizacao.email || c.email.responderPara || "";
  } catch {
    return "";
  }
}

export default async function NotAllowedPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area: caminho } = await searchParams;
  const session = await getSession().catch(() => null);
  const user = session?.user;
  const papel = staffRole(user ?? null);
  const operador = papel === "operator";
  const area = caminho && caminho.startsWith("/") ? areaDe(caminho.slice(0, 200)) : null;
  const contato = await emailContato();
  const nome = String(user?.name || user?.email || "");
  const email = String(user?.email || "");
  const papelNome = operador ? "Operador de presença" : papel === "admin" ? "Administrador" : "Sem papel no painel";
  const ao = (area && ARTIGO[area]) || "a";
  const titulo = area ? `Você não tem acesso ${ao} ${area}` : "Você não tem acesso a esta área";
  const assunto = encodeURIComponent(`Pedido de acesso ao painel${area ? `: ${area}` : ""}`);
  const corpo = encodeURIComponent(`Olá! Peço acesso ${area ? `à área ${area} do` : "ao"} painel do DADG.\n\nNome: ${nome}\nE-mail: ${email}\n`);

  return (
    <div className="pagina">
      <div className="negado">
        <span className="negado__icone">
          <Icone nome="cadeado" tam={24} />
        </span>
        <p className="negado__sobre">Sem permissão</p>
        <h1>{titulo}</h1>
        <p className="negado__texto">
          {operador ? (
            <>
              {area ? `A área ${area}` : "Esta área"} é só para <strong>Administrador</strong>. O seu papel hoje é <strong>Operador de presença</strong>.
            </>
          ) : user ? (
            <>
              O painel é só para a equipe do DADG. Esta conta ainda não tem um papel no painel. Seus certificados de aluno ficam no site do DADG, em Meus certificados.
            </>
          ) : (
            <>Entre com a conta DADG da equipe para usar o painel.</>
          )}
        </p>
        {user ? (
          <div className="negado__conta">
            <Avatar nome={nome || "Conta DADG"} grande />
            <div className="cresce" style={{ minWidth: 0 }}>
              <div className="medio corta">{nome}</div>
              {email && email !== nome ? <div className="pequeno fraco corta">{email}</div> : null}
            </div>
            <Etiqueta tipo="acento">{papelNome}</Etiqueta>
          </div>
        ) : null}
        <div className="negado__acoes">
          {contato ? (
            <a className="botao botao--primario" href={`mailto:${contato}?subject=${assunto}&body=${corpo}`}>
              <Icone nome="email" />
              Pedir acesso a um administrador
            </a>
          ) : null}
          <div className="negado__par">
            {papel || !user ? (
              <a className="botao" href={operador ? "/presenca" : user ? "/" : "/auth/login"}>
                <Icone nome={user ? "voltar" : "entrada"} />
                {operador ? "Voltar à Presença" : user ? "Voltar ao início" : "Entrar"}
              </a>
            ) : (
              <a className="botao" href="https://www.dadg.com.br">
                <Icone nome="voltar" />
                Ir para o site do DADG
              </a>
            )}
            {/* <a> comum: o Link do Next pré-carrega a rota e deslogaria sozinho. */}
            <a className="botao" href="/auth/logout">
              <Icone nome="sair" />
              Sair desta conta
            </a>
          </div>
        </div>
        <p className="pequeno fraco negado__nota">
          {contato ? `O pedido vai por e-mail para ${contato}, com o seu nome e a área. ` : "Para pedir acesso, fale com um administrador do painel. "}
          {operador ? "Voltar leva para a Presença, a sua área." : "Entrou com a conta errada? Use Sair desta conta e entre com outra."}
        </p>
      </div>
    </div>
  );
}
