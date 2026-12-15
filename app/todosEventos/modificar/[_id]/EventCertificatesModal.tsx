"use client";

import ModalActionWithTextVerification from "@/components/ModalActionWithTextVerification";
import { IEventCertificate } from "@/lib/models/EventCertificateModel";
import { X } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";

type ColorField = "styleFrontTopperText" | "styleNameText" | "styleFrontBottomText";
type ColorMode = "keep" | "color" | "reset";
type TextField = "frontTopperText" | "frontBottomText";

interface EventCertificateRow {
    _id: string;
    ownerName: string;
    isReady?: boolean;
    revokedAt?: string;
    purgeAfter?: string;
    styleOverrides?: Partial<Record<ColorField, { color?: string }>>;
    frontTopperText?: string;
    frontBottomText?: string;
}

const TEXT_FIELDS: { key: TextField; label: string; hint: string }[] = [
    { key: "frontTopperText", label: "Texto de cima", hint: "Vem antes do nome do participante." },
    { key: "frontBottomText", label: "Texto de baixo", hint: "Vem depois do nome do participante." },
];

// Texto que mais aparece entre os certificados, para servir de ponto de partida.
const mostCommon = (rows: EventCertificateRow[], field: TextField) => {
    const counts = new Map<string, number>();
    rows.forEach((row) => {
        const text = row[field];
        if (text) counts.set(text, (counts.get(text) || 0) + 1);
    });
    let best = "";
    let bestCount = 0;
    counts.forEach((count, text) => {
        if (count > bestCount) {
            best = text;
            bestCount = count;
        }
    });
    return { text: best, distinct: counts.size };
};

const COLOR_FIELDS: { key: ColorField; label: string }[] = [
    { key: "styleFrontTopperText", label: "Texto superior" },
    { key: "styleNameText", label: "Nome" },
    { key: "styleFrontBottomText", label: "Texto inferior" },
];

const CHUNK_SIZE = 2000;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const normalize = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const formatDay = (value: string) => new Intl.DateTimeFormat("pt-BR").format(new Date(value));

export default function EventCertificatesModal({
    eventId,
    event,
    onClose,
}: {
    eventId: string;
    event: Pick<IEventCertificate, "eventName" | ColorField>;
    onClose: () => void;
}) {
    const endpoint = `/api/v1/admin/events/${eventId}/certificates`;
    const [certificates, setCertificates] = useState<EventCertificateRow[] | null>(null);
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [texts, setTexts] = useState<Record<TextField, { change: boolean; value: string }>>({
        frontTopperText: { change: false, value: "" },
        frontBottomText: { change: false, value: "" },
    });
    const [confirmTexts, setConfirmTexts] = useState(false);
    const [colors, setColors] = useState<Record<ColorField, { mode: ColorMode; value: string }>>(() => {
        const initial = (field: ColorField) => {
            const color = event[field]?.color;
            return { mode: "keep" as ColorMode, value: typeof color === "string" && HEX_COLOR.test(color) ? color : "#000000" };
        };
        return {
            styleFrontTopperText: initial("styleFrontTopperText"),
            styleNameText: initial("styleNameText"),
            styleFrontBottomText: initial("styleFrontBottomText"),
        };
    });

    const load = useCallback(async () => {
        try {
            const response = await fetch(endpoint, { cache: "no-store" });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setError(data.error || "Não foi possível carregar os certificados.");
                return;
            }
            const list: EventCertificateRow[] = data.certificates || [];
            setCertificates(list);
            const ids = new Set(list.map((certificate) => certificate._id));
            setSelected((current) => new Set(Array.from(current).filter((id) => ids.has(id))));
        } catch {
            setError("Não foi possível carregar os certificados.");
        }
    }, [endpoint]);

    useEffect(() => {
        load();
    }, [load]);

    const filtered = useMemo(() => {
        const term = normalize(search.trim());
        return (certificates || []).filter((certificate) => normalize(certificate.ownerName || "").includes(term));
    }, [certificates, search]);

    const selectedRows = (certificates || []).filter((certificate) => selected.has(certificate._id));
    const selectedRevoked = selectedRows.filter((certificate) => certificate.revokedAt);
    const selectedActive = selectedRows.filter((certificate) => !certificate.revokedAt);
    const allFilteredSelected = filtered.length > 0 && filtered.every((certificate) => selected.has(certificate._id));

    const colorPayload: Partial<Record<ColorField, string | null>> = {};
    COLOR_FIELDS.forEach(({ key }) => {
        if (colors[key].mode === "color") colorPayload[key] = colors[key].value;
        if (colors[key].mode === "reset") colorPayload[key] = null;
    });
    const hasColorChanges = Object.keys(colorPayload).length > 0;

    const textPayload: Partial<Record<TextField, string>> = {};
    TEXT_FIELDS.forEach(({ key }) => {
        if (texts[key].change) textPayload[key] = texts[key].value;
    });
    const hasTextChanges = Object.keys(textPayload).length > 0;
    const emptyText = TEXT_FIELDS.some(({ key }) => texts[key].change && !texts[key].value.trim());
    const textSource = selectedRows.length > 0 ? selectedRows : certificates || [];

    const toggleTextChange = (key: TextField, change: boolean) => {
        setConfirmTexts(false);
        setTexts((current) => ({
            ...current,
            [key]: { change, value: current[key].value || mostCommon(textSource, key).text },
        }));
    };

    const toggle = (id: string) => {
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleAllFiltered = () => {
        setSelected((current) => {
            const next = new Set(current);
            filtered.forEach((certificate) => {
                if (allFilteredSelected) next.delete(certificate._id);
                else next.add(certificate._id);
            });
            return next;
        });
    };

    const run = async (
        action: "revoke" | "restore" | "colors" | "texts",
        ids: string[],
        successLabel: string,
        extra?: { colors: Partial<Record<ColorField, string | null>> } | { texts: Partial<Record<TextField, string>> },
    ) => {
        setBusy(true);
        setMessage("");
        setError("");
        let affected = 0;
        let skipped = 0;
        try {
            for (let start = 0; start < ids.length; start += CHUNK_SIZE) {
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action, certificateIds: ids.slice(start, start + CHUNK_SIZE), ...extra }),
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    const partial = affected > 0 ? ` (${affected} já foram afetados antes do erro)` : "";
                    setError(`${data.error || "Erro ao aplicar a ação."}${partial}`);
                    return;
                }
                affected += Number(data.affected) || 0;
                skipped += Number(data.skipped) || 0;
            }
            const notRestored = skipped > 0 ? ` ${skipped} não ${skipped === 1 ? "restaurado" : "restaurados"}: o inscrito já tem outro certificado.` : "";
            setMessage(`${affected} ${affected === 1 ? "certificado" : "certificados"} ${successLabel}.${notRestored}`);
        } catch {
            setError("Falha de conexão ao aplicar a ação.");
        } finally {
            setBusy(false);
            await load();
        }
    };

    const deleteCount = selectedActive.length;
    const deletePhrase = `EXCLUIR ${deleteCount} CERTIFICADOS`;

    return (
        <div className="participants-overlay" onClick={busy ? undefined : onClose}>
            <div className="glass-container participants-modal" onClick={(e) => e.stopPropagation()}>
                <div className="participants-header">
                    <div>
                        <span className="event-modify-badge">Certificados do evento</span>
                        <h2>{event.eventName}</h2>
                    </div>
                    <button type="button" className="participants-close" onClick={onClose} disabled={busy}>
                        <X size={18} />
                    </button>
                </div>

                {message && <p style={{ color: "#86efac" }}>{message}</p>}
                {error && <p style={{ color: "#fca5a5" }}>{error}</p>}

                {!certificates && !error && <p className="participants-empty">Carregando certificados...</p>}
                {certificates && certificates.length === 0 && (
                    <p className="participants-empty">Nenhum certificado gerado para este evento.</p>
                )}

                {certificates && certificates.length > 0 && (
                    <>
                        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                            <input
                                type="search"
                                className="glass-input"
                                placeholder="Buscar por nome"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ flex: 1, minWidth: 220 }}
                            />
                            <label style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center", color: "#dbeafe" }}>
                                <input
                                    type="checkbox"
                                    checked={allFilteredSelected}
                                    onChange={toggleAllFiltered}
                                    disabled={filtered.length === 0}
                                />
                                Selecionar todos ({filtered.length})
                            </label>
                            <strong style={{ color: "#e0e7ff" }}>{selected.size} selecionados</strong>
                        </div>

                        <div className="participants-table-wrap" style={{ maxHeight: "40vh", flexShrink: 0 }}>
                            <table className="participants-table" style={{ minWidth: 0 }}>
                                <tbody>
                                    {filtered.map((certificate) => {
                                        const ownColor = certificate.styleOverrides?.styleNameText?.color;
                                        return (
                                            <tr key={certificate._id} style={{ opacity: certificate.revokedAt ? 0.65 : 1 }}>
                                                <td style={{ width: "2.5rem" }}>
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Selecionar ${certificate.ownerName}`}
                                                        checked={selected.has(certificate._id)}
                                                        onChange={() => toggle(certificate._id)}
                                                    />
                                                </td>
                                                <td>
                                                    <span style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                                                        {ownColor && (
                                                            <span
                                                                title={`Cor própria do nome: ${ownColor}`}
                                                                style={{
                                                                    width: 12,
                                                                    height: 12,
                                                                    borderRadius: "50%",
                                                                    background: ownColor,
                                                                    border: "1px solid rgba(255,255,255,0.5)",
                                                                }}
                                                            />
                                                        )}
                                                        {certificate.ownerName}
                                                        {certificate.revokedAt && (
                                                            <span className="event-modify-badge" style={{ background: "rgba(239,68,68,0.18)", borderColor: "rgba(248,113,113,0.4)", color: "#fecaca" }}>
                                                                Excluído
                                                                {certificate.purgeAfter ? ` · apagado em ${formatDay(certificate.purgeAfter)}` : ""}
                                                            </span>
                                                        )}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filtered.length === 0 && (
                                        <tr>
                                            <td colSpan={2}>Nenhum certificado encontrado para essa busca.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <fieldset style={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: "1rem", padding: "1rem", color: "#dbeafe", flexShrink: 0 }}>
                            <legend style={{ padding: "0 0.5rem" }}>Editar texto dos selecionados</legend>
                            <div style={{ display: "grid", gap: "1rem" }}>
                                {TEXT_FIELDS.map(({ key, label, hint }) => {
                                    const { distinct } = mostCommon(textSource, key);
                                    return (
                                        <div key={key} style={{ display: "grid", gap: "0.5rem" }}>
                                            <label style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center" }}>
                                                <input
                                                    type="checkbox"
                                                    checked={texts[key].change}
                                                    onChange={(e) => toggleTextChange(key, e.target.checked)}
                                                />
                                                <strong>Trocar o {label.toLowerCase()}</strong>
                                                <span style={{ fontSize: "0.85rem", opacity: 0.75 }}>{hint}</span>
                                            </label>
                                            {texts[key].change && (
                                                <>
                                                    <textarea
                                                        className="glass-input"
                                                        aria-label={label}
                                                        rows={4}
                                                        maxLength={3000}
                                                        value={texts[key].value}
                                                        onChange={(e) => {
                                                            setConfirmTexts(false);
                                                            setTexts((current) => ({ ...current, [key]: { change: true, value: e.target.value } }));
                                                        }}
                                                        style={{ resize: "vertical", minHeight: "6rem" }}
                                                    />
                                                    {distinct > 1 && (
                                                        <p style={{ fontSize: "0.85rem", color: "#fde68a" }}>
                                                            Os certificados escolhidos têm {distinct} textos diferentes aqui; todos vão ficar com o texto acima.
                                                        </p>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            {!confirmTexts ? (
                                <button
                                    type="button"
                                    className="glass-button glass-button-primary"
                                    style={{ marginTop: "1rem" }}
                                    disabled={busy || selected.size === 0 || !hasTextChanges || emptyText}
                                    onClick={() => setConfirmTexts(true)}
                                >
                                    Trocar texto em {selected.size} selecionados
                                </button>
                            ) : (
                                <div style={{ marginTop: "1rem", display: "grid", gap: "0.75rem" }}>
                                    <p style={{ color: "#fde68a" }}>
                                        Confirmar: o texto de {selected.size} {selected.size === 1 ? "certificado muda" : "certificados muda"} na hora no site, no PDF e no perfil do aluno. O texto antigo fica guardado no histórico.
                                    </p>
                                    <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                                        <button
                                            type="button"
                                            className="glass-button glass-button-primary"
                                            disabled={busy}
                                            onClick={() => {
                                                setConfirmTexts(false);
                                                run("texts", Array.from(selected), "com o texto trocado", { texts: textPayload });
                                            }}
                                        >
                                            Sim, trocar o texto
                                        </button>
                                        <button type="button" className="glass-button" disabled={busy} onClick={() => setConfirmTexts(false)}>
                                            Cancelar
                                        </button>
                                    </div>
                                </div>
                            )}
                            <p style={{ marginTop: "0.75rem", fontSize: "0.85rem", opacity: 0.75 }}>
                                Para trocar em todos, marque &quot;Selecionar todos&quot; lá em cima.
                            </p>
                        </fieldset>

                        <fieldset style={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: "1rem", padding: "1rem", color: "#dbeafe", flexShrink: 0 }}>
                            <legend style={{ padding: "0 0.5rem" }}>Editar cores dos selecionados</legend>
                            <div style={{ display: "grid", gap: "0.75rem" }}>
                                {COLOR_FIELDS.map(({ key, label }) => (
                                    <div key={key} style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                                        <strong style={{ minWidth: 120 }}>{label}</strong>
                                        <select
                                            className="glass-input"
                                            style={{ width: "auto" }}
                                            value={colors[key].mode}
                                            onChange={(e) =>
                                                setColors((current) => ({
                                                    ...current,
                                                    [key]: { ...current[key], mode: e.target.value as ColorMode },
                                                }))
                                            }
                                        >
                                            <option value="keep">Não alterar</option>
                                            <option value="color">Cor</option>
                                            <option value="reset">Voltar à cor do evento</option>
                                        </select>
                                        {colors[key].mode === "color" && (
                                            <input
                                                type="color"
                                                aria-label={`Cor do ${label.toLowerCase()}`}
                                                value={colors[key].value}
                                                onChange={(e) =>
                                                    setColors((current) => ({
                                                        ...current,
                                                        [key]: { ...current[key], value: e.target.value },
                                                    }))
                                                }
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>
                            <button
                                type="button"
                                className="glass-button glass-button-primary"
                                style={{ marginTop: "1rem" }}
                                disabled={busy || selected.size === 0 || !hasColorChanges}
                                onClick={() => run("colors", Array.from(selected), "com cores atualizadas", { colors: colorPayload })}
                            >
                                Aplicar cores em {selected.size} selecionados
                            </button>
                            <p style={{ marginTop: "0.75rem", fontSize: "0.85rem", opacity: 0.75 }}>
                                Para mudar a cor padrão de todos, inclusive dos certificados futuros, use o Editor visual do evento.
                            </p>
                        </fieldset>

                        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                            <button
                                type="button"
                                className="glass-button"
                                style={{ borderColor: "rgba(248,113,113,0.5)", color: "#fecaca" }}
                                disabled={busy || deleteCount === 0}
                                onClick={() => setConfirmDelete(true)}
                            >
                                Excluir selecionados ({deleteCount})
                            </button>
                            <button
                                type="button"
                                className="glass-button"
                                disabled={busy || selectedRevoked.length === 0}
                                onClick={() => run("restore", selectedRevoked.map((certificate) => certificate._id), "restaurados")}
                            >
                                Restaurar selecionados ({selectedRevoked.length})
                            </button>
                        </div>
                    </>
                )}
            </div>

            {confirmDelete && (
                <div onClick={(e) => e.stopPropagation()}>
                    <ModalActionWithTextVerification
                        title={`Excluir ${deleteCount} certificados`}
                        emoji="🗑️"
                        text="Os certificados selecionados saem do site, do PDF e do perfil do aluno na hora. Eles ficam restauráveis neste painel por 7 dias e, depois disso, são apagados de vez automaticamente, junto com os pedidos de vínculo deles. Nos de inscritos, a presença volta a poder ser editada e um novo 'Liberar certificados' pode emitir outro; para impedir, remova a presença."
                        expectedPhrase={deletePhrase}
                        onCancel={() => setConfirmDelete(false)}
                        onConfirm={() => {
                            setConfirmDelete(false);
                            run("revoke", selectedActive.map((certificate) => certificate._id), "excluídos");
                        }}
                    />
                </div>
            )}
        </div>
    );
}
