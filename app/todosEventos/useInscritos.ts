"use client";

import { useEffect, useState } from "react";
import type { IEventParticipant } from "@/lib/models/EventParticipant";
import { api } from "@/lib/v2/api";

export type Inscrito = Pick<IEventParticipant, "ownerName" | "ownerEmail" | "status" | "checkedIn" | "checkedOut"> & {
  _id: string;
  certificateId?: string | null;
  cancelledAt?: string | null;
  createdAt?: string;
  attendance?: { stageId: string; checkedInAt?: string | null; checkedOutAt?: string | null }[];
};

export function useInscritos(eventoId: string) {
  const [lista, setLista] = useState<Inscrito[] | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLista(null);
    setErro(false);
    api<{ data: Inscrito[] }>(`/api/v1/events/${eventoId}/participants?view=registrations`, { signal })
      .then(({ data }) => {
        if (!Array.isArray(data) || data.some((p) => typeof p?._id !== "string" || typeof p.ownerName !== "string")) {
          throw new Error("Resposta de inscrições inválida.");
        }
        if (!signal.aborted) setLista(data);
      })
      .catch(() => {
        if (!signal.aborted) setErro(true);
      });
    return () => controller.abort();
  }, [eventoId, tentativa]);

  return { lista, erro, tentarNovamente: () => setTentativa((n) => n + 1) };
}
