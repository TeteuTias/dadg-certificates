// Baixa vários certificados em um ZIP, no navegador: cada PDF vem da mesma rota pública que o aluno usa
// (/api/public/certificates/<id>/pdf), então o arquivo é idêntico ao que ele baixa. Nome: "Pessoa - Evento.pdf".
export type ItemZip = { id: string; nome: string; evento: string };

const limpo = (s: string) =>
  String(s || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 110);

export const nomeArquivoZip = (base: string) => {
  const d = new Date();
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const b = limpo(base).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return `certificados${b ? "-" + b.slice(0, 60) : ""}-${dia}.zip`;
};

export async function baixarZip(itens: ItemZip[], nomeZip: string, aoProgresso?: (feitos: number, total: number) => void, sinal?: AbortSignal) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const usados = new Set<string>();
  const falhas: ItemZip[] = [];
  let feitos = 0;
  const fila = [...itens];

  const baixarUm = async (it: ItemZip) => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      if (sinal?.aborted) throw new DOMException("cancelado", "AbortError");
      try {
        const r = await fetch(`/api/public/certificates/${it.id}/pdf`, { cache: "no-store", signal: sinal });
        if (r.status === 429) {
          await new Promise((ok) => setTimeout(ok, 5000 * (tentativa + 1)));
          continue;
        }
        if (!r.ok) break;
        const dados = await r.arrayBuffer();
        const base = limpo(`${it.nome} - ${it.evento || "Certificado"}`) || it.id;
        let nome = base;
        for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${base} (${n})`;
        usados.add(nome.toLowerCase());
        zip.file(`${nome}.pdf`, dados, { binary: true });
        return true;
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
      }
    }
    return false;
  };

  // 3 de cada vez: rápido sem pesar no servidor.
  await Promise.all(
    Array.from({ length: Math.min(3, fila.length) }, async () => {
      for (let it = fila.shift(); it; it = fila.shift()) {
        if (!(await baixarUm(it))) falhas.push(it);
        aoProgresso?.(++feitos, itens.length);
      }
    }),
  );

  const baixados = itens.length - falhas.length;
  if (baixados > 0) {
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeZip;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return { baixados, falhas };
}
