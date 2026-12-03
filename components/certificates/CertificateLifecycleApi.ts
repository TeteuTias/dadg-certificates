import { ICertificateWithEventPopulate } from "@/lib/models/CertificateModel";

export type CertificateColorKey = "styleFrontTopperText" | "styleNameText" | "styleFrontBottomText";

// Campos novos do ciclo de exclusão/cores; declarados aqui para não depender do ritmo do backend.
export type CertificateWithLifecycle = ICertificateWithEventPopulate & {
    revokedAt?: string | Date;
    purgeAfter?: string | Date;
    readyBeforeRevoke?: boolean;
    styleOverrides?: Partial<Record<CertificateColorKey, { color?: string }>>;
};

export type CertificateActionBody =
    | { action: "revoke" | "restore"; certificateIds: string[] }
    | { action: "colors"; certificateIds: string[]; colors: Partial<Record<CertificateColorKey, string | null>> };

export async function postCertificateAction(eventId: string, body: CertificateActionBody): Promise<number> {
    const response = await fetch(`/api/v1/admin/events/${eventId}/certificates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(result.error || "Não foi possível concluir a ação.");
    }
    return result.affected;
}

export const formatDateBR = (value?: string | Date) => (value ? new Date(value).toLocaleDateString("pt-BR") : "");

export const revokeConfirmText = (ownerName: string) =>
    `O certificado de ${ownerName} sai do site, do PDF e do perfil do aluno. Dá para restaurar por 7 dias; depois disso ele é apagado de vez. Se for de um inscrito, a presença volta a poder ser editada e um novo "Liberar certificados" pode emitir outro; para impedir, remova a presença.`;
