// "Testar conexão" das integrações (Configurações > Integrações). Só leitura: nenhum teste grava nada.
import mongoose from "mongoose";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/certificates/storage";
import { smtpConfig } from "./email";
import { configZitadel, listarEquipe } from "./zitadel";
import { configCrm, configEmail, listarCaixas, listarCrm } from "./produtos";

export type Integracao = "banco" | "armazenamento" | "smtp" | "login" | "crm" | "email";
export type Resultado = { ok: boolean; ms: number; detalhe: string; codigo?: string };

export function estadoIntegracoes() {
  return {
    banco: { configurado: Boolean(process.env.MONGODB_URI) },
    armazenamento: { configurado: Boolean(process.env.R2_BUCKET_NAME && (process.env.R2_ENDPOINT_URL || process.env.R2_ENDPOINT)) },
    smtp: { configurado: Boolean(smtpConfig()) },
    login: { configurado: Boolean(configZitadel()) },
    crm: { configurado: Boolean(configCrm()) },
    email: { configurado: Boolean(configEmail()) },
  };
}

async function medir(fn: () => Promise<string>, codigo: string): Promise<Resultado> {
  const t = Date.now();
  try {
    return { ok: true, ms: Date.now() - t, detalhe: await fn() };
  } catch (e) {
    const c = (e as { codigo?: string }).codigo;
    return { ok: false, ms: Date.now() - t, detalhe: c ? String((e as Error).message) : "Não respondeu ou recusou a credencial.", codigo: c || codigo };
  }
}

export async function testar(qual: Integracao): Promise<Resultado> {
  switch (qual) {
    case "banco":
      return medir(async () => {
        await mongoose.connection.db!.admin().command({ ping: 1 });
        return "Banco respondeu.";
      }, "DADG-BD-101");
    case "armazenamento":
      return medir(async () => {
        await r2().send(new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET_NAME, MaxKeys: 1 }));
        return "Armazenamento de arquivos respondeu.";
      }, "DADG-CFG-104");
    case "smtp":
      return medir(async () => {
        const c = smtpConfig();
        if (!c) throw Object.assign(new Error("Envio de e-mail não configurado."), { codigo: "DADG-MAIL-104" });
        const nodemailer = await import("nodemailer");
        const t = nodemailer.createTransport({ host: c.host, port: c.porta, secure: c.porta === 465, auth: { user: c.usuario, pass: c.senha }, tls: { servername: c.nomeTls }, connectionTimeout: 8000 });
        await t.verify();
        return `Servidor de e-mail aceitou o login de ${c.usuario}.`;
      }, "DADG-MAIL-106");
    case "login":
      return medir(async () => `${(await listarEquipe()).length} pessoa(s) com acesso ao painel.`, "DADG-CFG-104");
    case "crm":
      return medir(async () => `${(await listarCrm()).length} pessoa(s) no CRM.`, "DADG-CFG-104");
    case "email":
      return medir(async () => `${(await listarCaixas()).length} caixa(s) de e-mail.`, "DADG-CFG-104");
  }
}
