"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ICertificateWithEventPopulate } from "@/lib/models/CertificateModel";
import { PoppinsFontLib } from "@/public/fonts/lib/Poppins";
import LoadingPage from "@/components/LoadingPage";
import ModalAction, { IModalProps } from "@/components/ModalAction";
import {
    CertificateWithLifecycle,
    formatDateBR,
    postCertificateAction,
    revokeConfirmText,
} from "@/components/certificates/CertificateLifecycleApi";
import "./page.css";

const PAGE_SIZE = 60;

type CertificatesResponse = {
    data: ICertificateWithEventPopulate[];
    total: number;
    page: number;
    limit: number;
    hasMore: boolean;
};

export default function Page({ params }: { params: Promise<{ search: string }> }) {
    const [isLoading, setLoading] = useState<boolean>(true);
    const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
    const [data, setData] = useState<ICertificateWithEventPopulate[]>([]);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [activeQuery, setActiveQuery] = useState<string>("");
    const [page, setPage] = useState<number>(1);
    const [total, setTotal] = useState<number>(0);
    const [hasMore, setHasMore] = useState<boolean>(false);
    const [isReady, setIsReady] = useState<boolean>(false);

    useEffect(() => {
        const resolveInitialQuery = async () => {
            const slug = (await params).search;
            const initialQuery = slug !== "allCertificates" ? slug : "";

            setSearchQuery(initialQuery);
            setActiveQuery(initialQuery);
            setPage(1);
            setIsReady(true);
        };

        resolveInitialQuery();
    }, [params]);

    useEffect(() => {
        if (!isReady) {
            return;
        }

        const fetchData = async () => {
            if (page === 1) {
                setLoading(true);
            } else {
                setIsLoadingMore(true);
            }

            const searchParams = new URLSearchParams({
                page: String(page),
                limit: String(PAGE_SIZE),
            });

            if (activeQuery) {
                searchParams.set("search", activeQuery);
            }

            const res = await fetch(`/api/get/allCertificates/?${searchParams.toString()}`);
            if (!res.ok) {
                setLoading(false);
                setIsLoadingMore(false);
                return;
            }

            const dataJson: CertificatesResponse = await res.json();

            setData((prev) => (page === 1 ? dataJson.data : [...prev, ...dataJson.data]));
            setTotal(dataJson.total);
            setHasMore(dataJson.hasMore);
            setLoading(false);
            setIsLoadingMore(false);
        };

        fetchData();
    }, [page, activeQuery, isReady]);

    const resultsLabel = useMemo(() => {
        if (total === 0) {
            return "Nenhum certificado encontrado";
        }

        if (!activeQuery) {
            return `Mostrando ${data.length} de ${total} certificados`;
        }

        return `${total} resultado${total === 1 ? "" : "s"} encontrado${total === 1 ? "" : "s"}`;
    }, [activeQuery, data.length, total]);

    if (isLoading) {
        return <LoadingPage message="Carregando certificados..." />;
    }

    return (
        <main className="certificates-container" style={PoppinsFontLib.style}>
            <h1 className="certificates-title">Todos os Certificados</h1>
            <div className="search-section">
                {/* A busca só roda ao confirmar com Enter, não a cada pausa na digitação. */}
                <form
                    role="search"
                    className="search-input-wrapper"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setPage(1);
                        setActiveQuery(searchQuery.trim());
                    }}
                >
                    <input
                        type="text"
                        placeholder="Pesquisar e tecle Enter..."
                        enterKeyHint="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="glass-input"
                        style={{ width: "100%" }}
                    />
                </form>
                <h2 className="search-results-count">
                    <span>{resultsLabel}</span>
                </h2>
            </div>

            <div className="glass-container certificates-list">
                {data.length === 0 ? (
                    <div className="empty-state">Nenhum certificado encontrado</div>
                ) : (
                    data.map((certificate) => (
                        <CertificateComponent key={String(certificate._id)} certificate={certificate} />
                    ))
                )}
            </div>

            {hasMore && (
                <div className="certificates-load-more">
                    <button
                        type="button"
                        className="glass-button certificates-load-more-button"
                        onClick={() => setPage((prev) => prev + 1)}
                        disabled={isLoadingMore}
                    >
                        {isLoadingMore ? "Carregando mais..." : "Carregar mais certificados"}
                    </button>
                </div>
            )}
        </main>
    );
}

const dangerButtonStyle: React.CSSProperties = {
    background: "rgba(239, 68, 68, 0.18)",
    border: "1px solid rgba(248, 113, 113, 0.5)",
    color: "#fecaca",
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
};

const CertificateComponent: React.FC<{ certificate: ICertificateWithEventPopulate }> = ({ certificate: initial }) => {
    const [certificate, setCertificate] = useState<CertificateWithLifecycle>(initial);
    const [modal, setModal] = useState<IModalProps | null>(null);
    const [busy, setBusy] = useState(false);
    const id = String(certificate._id);
    const eventId = String(certificate?.eventId?._id);
    const closeModal = () => setModal(null);

    const runAction = async (action: "revoke" | "restore") => {
        setModal(null);
        setBusy(true);
        try {
            await postCertificateAction(eventId, { action, certificateIds: [id] });
            const res = await fetch(`/api/get/CertificateWithPopulateByEvent/${id}`);
            if (!res.ok) {
                throw new Error("Ação concluída, mas não foi possível recarregar o certificado. Atualize a página.");
            }
            setCertificate((await res.json()).data);
        } catch (error) {
            setModal({
                title: "Erro na ação",
                emoji: "",
                text: error instanceof Error ? error.message : "Ocorreu um erro inesperado.",
                buttons: [{ label: "Fechar", action: closeModal }],
            });
        } finally {
            setBusy(false);
        }
    };

    const confirmRevoke = () =>
        setModal({
            title: "Excluir certificado?",
            emoji: "",
            text: revokeConfirmText(certificate.ownerName),
            buttons: [
                { label: "Excluir", action: () => runAction("revoke"), styleButton: dangerButtonStyle },
                { label: "Cancelar", action: closeModal },
            ],
        });

    return (
        <div className="glass-card certificate-item">
            {/* portal: o backdrop-filter do card prenderia o overlay fixo dentro dele */}
            {modal && createPortal(<ModalAction {...modal} />, document.body)}
            {certificate.revokedAt && (
                <span className="certificate-field-label" style={{ color: "#fca5a5" }}>
                    Excluído{certificate.purgeAfter ? ` · apagado em ${formatDateBR(certificate.purgeAfter)}` : ""}
                </span>
            )}
            <div className="certificate-field">
                <span className="certificate-field-label">Usuario</span>
                <span className="certificate-field-value">{certificate.ownerName}</span>
            </div>

            <div className="certificate-field">
                <span className="certificate-field-label">Identificacao de Evento</span>
                <span className="certificate-field-value">{eventId}</span>
            </div>

            <div className="certificate-field">
                <span className="certificate-field-label">Identificacao do Certificado</span>
                <span className="certificate-field-value">{id}</span>
            </div>

            <div className="certificate-field">
                <span className="certificate-field-label">Nome do Evento</span>
                <span className="certificate-field-value">{certificate.eventName}</span>
            </div>

            <div className="certificate-actions">
                <Link
                    prefetch={false}
                    href={`https://www.dadg.com.br/certificados/meuCertificado/${certificate._id}`}
                    target="_blank"
                    className="certificate-button certificate-button-primary"
                >
                    Ver Certificado
                </Link>
                <Link
                    prefetch={false}
                    href={`/todosCertificados/modificar/${certificate._id}`}
                    target="_blank"
                    className="certificate-button certificate-button-primary"
                >
                    Editar Certificado
                </Link>
                {certificate.revokedAt ? (
                    <button
                        type="button"
                        className="certificate-button certificate-button-primary"
                        style={{ font: "inherit", fontWeight: 600, cursor: "pointer" }}
                        onClick={() => runAction("restore")}
                        disabled={busy}
                    >
                        {busy ? "Restaurando..." : "Restaurar"}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="certificate-button"
                        style={dangerButtonStyle}
                        onClick={confirmRevoke}
                        disabled={busy}
                    >
                        {busy ? "Excluindo..." : "Excluir"}
                    </button>
                )}
            </div>
        </div>
    );
};
