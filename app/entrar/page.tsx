import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { staffRole } from "@/lib/security/isAdmin";
import Link from "next/link";
import { Icone } from "@/components/v2/ui";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Só caminhos internos do painel (nada de //outro-site ou http). */
function voltaSegura(v: unknown) {
  return typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/auth") && v.length < 300 ? v : "/";
}

const NOMES: [RegExp, string][] = [
  [/^\/createCertificate/, "Certificados › Emitir certificado"],
  [/^\/todosCertificados/, "Certificados"],
  [/^\/(todosEventos|criarEvento)/, "Eventos"],
  [/^\/presenca/, "Presença"],
  [/^\/ouvidoria/, "Ouvidoria"],
  [/^\/blog/, "Blog"],
  [/^\/selective-processes/, "CLAM"],
  [/^\/usuarios/, "Usuários"],
  [/^\/configuracoes/, "Configurações"],
];

export default async function EntrarPage({ searchParams }: Props) {
  const q = await searchParams;
  const volta = voltaSegura(q.volta);
  const sessao = await getSession().catch(() => null);
  if (sessao && staffRole(sessao.user)) redirect(volta);
  const expirou = q.expirou === "1";
  const saiu = q.saiu === "1";
  const lugar = NOMES.find(([r]) => r.test(volta))?.[1];
  const href = `/auth/login${volta !== "/" ? `?returnTo=${encodeURIComponent(volta)}` : ""}`;

  return (
    <div className="entrar v2">
      <section className="entrar__marca">
        <div className="marca entrar__logo">
          <span className="marca__simbolo">
            <i />
          </span>
          <span className="marca__nome">
            DADG<small>Painel de certificados</small>
          </span>
        </div>
        <div className="entrar__frase">
          <h2>Eventos, presença, certificados e CLAM num lugar só.</h2>
          <p>O painel da equipe do DADG. Cada pessoa vê só a área do seu papel.</p>
        </div>
        <p className="entrar__versao">Versão 2.0</p>
      </section>
      <section className="entrar__lado">
        <div className="entrar__caixa">
          {expirou ? (
            <div className="aviso aviso--atencao">
              <Icone nome="relogio" />
              <div>
                <strong>Sua sessão expirou.</strong> Entre de novo para continuar. O que estava em rascunho ficou guardado neste aparelho.
              </div>
            </div>
          ) : saiu ? (
            <div className="aviso aviso--info">
              <Icone nome="sucesso" />
              <div>
                <strong>Você saiu do painel.</strong> Em computador compartilhado, feche também o navegador.
              </div>
            </div>
          ) : null}
          <h1>Entrar no painel</h1>
          <p className="entrar__texto">Use a sua conta DADG, a mesma do site. O painel não tem senha própria: senha e verificação em duas etapas ficam no login do DADG.</p>
          {/* <a> comum: o Link do Next pré-carregaria a rota de login. */}
          <a className="botao botao--primario entrar__botao" href={href}>
            <Icone nome="entrada" />
            {expirou || saiu ? "Entrar de novo" : "Entrar com a conta DADG"}
          </a>
          <p className="pequeno fraco">
            Você vai para a página de login do DADG e volta para cá já conectado.
            {lugar ? (
              <>
                {" "}
                Depois de entrar, você volta para <strong style={{ color: "var(--texto-2)", fontWeight: 500 }}>{lugar}</strong>.
              </>
            ) : null}
          </p>
          <hr />
          <ul className="entrar__links">
            <li>
              <Link href="/ajuda">
                <Icone nome="ajuda" tam={16} />
                <span>
                  <strong>Central de Ajuda</strong>Como entrar, papéis e problemas comuns
                </span>
                <Icone nome="seta-direita" tam={16} />
              </Link>
            </li>
            <li className="entrar__nota">
              <Icone nome="email" tam={16} />
              <span>Primeiro acesso? Peça um convite a um administrador do painel.</span>
            </li>
          </ul>
        </div>
        <p className="entrar__pe">Acesso só para a equipe. Aluno: seus certificados ficam no site do DADG, em Meus certificados.</p>
      </section>
    </div>
  );
}
