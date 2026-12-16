// E-mails do painel pelo servidor de e-mail do próprio DADG (Stalwart na mesma VPS), como o aviso da ouvidoria
// do site (dadg-site-principal 39ed81b): nodemailer, SMTPS 465, servername mail.dadg.com.br.
// Modelo visual: izi/clientes/dadg/painel-v2/login-e-emails/gerar.mjs (tabela, compatível com Gmail/Outlook), logo do DADG
// anexada como imagem embutida (cid), para aparecer mesmo sem carregar imagens externas.
import path from "node:path";
import fs from "node:fs";

const AZUL = "#02568A";
export const SITE = () => (process.env.STUDENT_SITE_URL || "https://www.dadg.com.br").replace(/\/$/, "");
export const PAINEL = () => (process.env.APP_BASE_URL || "https://certificados.dadg.com.br").replace(/\/$/, "");

export type SmtpConfig = { host: string; porta: number; usuario: string; senha: string; nomeTls: string; remetente: string; nome: string };

/** Lê o SMTP das variáveis (docs/v2-variaveis.md). Sem senha = envio desligado (DADG-MAIL-104). */
export function smtpConfig(): SmtpConfig | null {
  const senha = process.env.DADG_SMTP_SENHA;
  if (!senha) return null;
  const usuario = process.env.DADG_SMTP_USUARIO || "nao-responda@dadg.com.br";
  return {
    host: process.env.DADG_SMTP_HOST || "127.0.0.1",
    porta: Number(process.env.DADG_SMTP_PORTA || 465),
    usuario,
    senha,
    nomeTls: process.env.DADG_SMTP_NOME_TLS || "mail.dadg.com.br",
    remetente: process.env.DADG_SMTP_REMETENTE || usuario,
    nome: process.env.DADG_SMTP_NOME || "DADG",
  };
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function casca(preheader: string, corpo: string) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DADG</title></head>
<body style="margin:0;padding:0;background:#eef2f6;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0f1b2a">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dde5ee">
<tr><td style="background:${AZUL};padding:28px 32px" align="left">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
  <td style="vertical-align:middle"><img src="cid:logo-dadg" width="40" height="52" alt="Logo do DADG" style="display:block"></td>
  <td style="vertical-align:middle;padding-left:14px;color:#fff"><div style="font-size:17px;font-weight:700;letter-spacing:.02em">DADG</div><div style="font-size:12.5px;opacity:.8">Diretório Acadêmico Diogo Guimarães · IMEPAC Araguari</div></td>
  </tr></table>
</td></tr>
<tr><td style="padding:32px">${corpo}</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid #e6ecf2;font-size:12px;line-height:1.6;color:#5b6b7d">
  Você recebeu este e-mail porque tem uma conta DADG. Dúvidas: acesse <a href="${SITE()}/ajuda" style="color:${AZUL}">dadg.com.br/ajuda</a>.<br>DADG · IMEPAC Araguari · <a href="${SITE()}/privacidade" style="color:#5b6b7d">Privacidade</a>
</td></tr></table></td></tr></table></body></html>`;
}
const botao = (t: string, href: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:${AZUL};border-radius:10px"><a href="${esc(href)}" style="display:inline-block;padding:14px 26px;color:#fff;font-weight:600;font-size:15px;text-decoration:none">${esc(t)}</a></td></tr></table>`;
const h = (t: string) => `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:700">${t}</h1>`;
const p = (t: string) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#33475b">${t}</p>`;
const peq = (t: string) => `<p style="margin:0;font-size:13px;line-height:1.6;color:#5b6b7d">${t}</p>`;
const primeiroNome = (n: string) => esc(String(n || "").trim().split(/\s+/)[0] || "");

export type Mensagem = { para: string; assunto: string; html: string; texto: string };

export function emailCertificadoLiberado(d: { nome: string; email: string; evento: string; horas?: string | null; certificadoId: string }): Mensagem {
  const pdf = `${PAINEL()}/api/public/certificates/${d.certificadoId}/pdf`;
  const pagina = `${SITE()}/certificados/meuCertificado/${d.certificadoId}`;
  const html = casca(
    "Seu certificado está pronto",
    h("Seu certificado está pronto 🎓") +
      p(`Olá, ${primeiroNome(d.nome)}. O certificado do evento <strong>${esc(d.evento)}</strong> foi liberado.`) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border:1px solid #e6ecf2;border-radius:12px"><tr><td style="padding:16px 18px;font-size:14px;line-height:1.7;color:#33475b"><strong style="color:#0f1b2a">Participante</strong> · ${esc(d.nome)}<br>${d.horas ? `<strong style="color:#0f1b2a">Carga horária</strong> · ${esc(d.horas)}<br>` : ""}<strong style="color:#0f1b2a">Código de autenticidade</strong> · ${esc(d.certificadoId)}</td></tr></table>` +
      botao("Baixar certificado (PDF)", pdf) +
      peq(`Ele também fica salvo em <a href="${pagina}" style="color:${AZUL}">dadg.com.br/certificados</a>, na sua conta. Qualquer pessoa pode conferir a autenticidade pelo código.`),
  );
  const texto = [
    `Olá, ${String(d.nome).split(/\s+/)[0]}.`,
    `O certificado do evento ${d.evento} foi liberado.`,
    d.horas ? `Carga horária: ${d.horas}` : "",
    `Código de autenticidade: ${d.certificadoId}`,
    `Baixar o PDF: ${pdf}`,
    `Ver no site: ${pagina}`,
  ]
    .filter(Boolean)
    .join("\n");
  return { para: d.email, assunto: `Seu certificado está pronto: ${d.evento}`.slice(0, 180), html, texto };
}

export function emailConvite(d: { nome: string; email: string; link: string; quem: string; recado?: string; painel?: boolean }): Mensagem {
  const html = casca(
    "Sua conta no DADG foi criada",
    h(`Bem-vindo ao DADG, ${primeiroNome(d.nome)}`) +
      p(`Uma conta foi criada para você por ${esc(d.quem)}. ${d.painel ? "Com ela você entra no painel do DADG." : "Com ela você acessa eventos, certificados e processos seletivos do DADG e do Congresso CIEPS."}`) +
      (d.recado ? p(`<em>“${esc(d.recado)}”</em>`) : "") +
      botao("Definir minha senha", d.link) +
      peq(`Seu login é <strong>${esc(d.email)}</strong>. O link vale por 72 horas e só funciona uma vez. Se não foi você, ignore este e-mail.`),
  );
  const texto = `Olá, ${String(d.nome).split(/\s+/)[0]}.\nUma conta foi criada para você no DADG por ${d.quem}.\nDefina sua senha: ${d.link}\nSeu login é ${d.email}. O link vale por 72 horas.`;
  return { para: d.email, assunto: "Sua conta no DADG está pronta", html, texto };
}

export function emailTeste(para: string): Mensagem {
  return { para, assunto: "Teste do e-mail do painel DADG", html: casca("Teste", h("Teste de envio") + p("Se você recebeu esta mensagem, o envio do painel está funcionando.")), texto: "Teste de envio do painel DADG." };
}

export function emailPedidoAcesso(d: { nome: string; email: string; area: string }): Mensagem {
  const html = casca("Pedido de acesso ao painel", h("Pedido de acesso ao painel") + p(`<strong>${esc(d.nome)}</strong> (${esc(d.email)}) pediu acesso à área <strong>${esc(d.area)}</strong>.`) + botao("Abrir Equipe e acessos", `${PAINEL()}/equipe`));
  return { para: "", assunto: `Pedido de acesso ao painel: ${d.area}`, html, texto: `${d.nome} (${d.email}) pediu acesso à área ${d.area}. Abra ${PAINEL()}/equipe` };
}

let logo: Buffer | null = null;
function logoDadg() {
  if (!logo) {
    try {
      logo = fs.readFileSync(path.join(process.cwd(), "public", "v2", "dadg-logo.png"));
    } catch {
      logo = Buffer.alloc(0);
    }
  }
  return logo;
}

export type ResultadoEnvio = { ok: true; id?: string } | { ok: false; codigo: "DADG-MAIL-101" | "DADG-MAIL-102" | "DADG-MAIL-103" | "DADG-MAIL-104" | "DADG-MAIL-105"; temporario: boolean; detalhe: string };

/** Classifica a falha do SMTP pelo código da resposta (5xx do destinatário = definitivo). */
export function classificarFalha(e: unknown): Exclude<ResultadoEnvio, { ok: true }> {
  const err = e as { code?: string; responseCode?: number; message?: string; command?: string };
  const detalhe = `${err?.code || ""} ${err?.responseCode || ""} ${String(err?.message || "").slice(0, 160)}`.trim();
  if (err?.code === "EAUTH" || err?.responseCode === 535) return { ok: false, codigo: "DADG-MAIL-101", temporario: false, detalhe };
  if (err?.responseCode && [550, 551, 552, 553, 554].includes(err.responseCode) && err.command === "RCPT TO") return { ok: false, codigo: "DADG-MAIL-105", temporario: false, detalhe };
  if (err?.responseCode && [550, 553].includes(err.responseCode) && err.command === "MAIL FROM") return { ok: false, codigo: "DADG-MAIL-102", temporario: false, detalhe };
  return { ok: false, codigo: "DADG-MAIL-103", temporario: true, detalhe };
}

type Transporte = { sendMail: (m: Record<string, unknown>) => Promise<{ messageId?: string }> };
let transporteTeste: Transporte | null = null;
/** Só para testes: troca o SMTP por um falso. */
export function usarTransporteDeTeste(t: Transporte | null) {
  transporteTeste = t;
}

async function transporte(cfg: SmtpConfig): Promise<Transporte> {
  if (transporteTeste) return transporteTeste;
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.porta,
    secure: cfg.porta === 465,
    auth: { user: cfg.usuario, pass: cfg.senha },
    tls: { servername: cfg.nomeTls },
    connectionTimeout: 8000,
    socketTimeout: 15000,
  }) as unknown as Transporte;
}

export async function enviarEmail(m: Mensagem, cfg = smtpConfig()): Promise<ResultadoEnvio> {
  if (!cfg && !transporteTeste) return { ok: false, codigo: "DADG-MAIL-104", temporario: false, detalhe: "SMTP não configurado" };
  const c = cfg || { host: "", porta: 0, usuario: "teste@dadg.com.br", senha: "", nomeTls: "", remetente: "teste@dadg.com.br", nome: "DADG" };
  try {
    const t = await transporte(c);
    const r = await t.sendMail({
      from: { name: c.nome, address: c.remetente },
      to: m.para,
      subject: m.assunto,
      text: m.texto,
      html: m.html,
      attachments: [{ filename: "dadg-logo.png", content: logoDadg(), cid: "logo-dadg", contentType: "image/png" }],
    });
    return { ok: true, id: r.messageId };
  } catch (e) {
    return classificarFalha(e);
  }
}

export const emailValido = (e: unknown): e is string => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) && e.length <= 254;
