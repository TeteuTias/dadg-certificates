"use client";
// Estados padrão de toda tela: carregando, vazio, erro, salvando, sem internet, rascunho recuperado.
import { useState, type ReactNode } from "react";
import { Botao, Icone } from "./ui";
import type { NomeIcone } from "./sprite";

/** Código de erro DADG-ÁREA-NNN com o botão Copiar (o TI acha a causa em Códigos de erro). */
export function CodigoErro({ codigo }: { codigo?: string | null }) {
  const [copiado, setCopiado] = useState(false);
  if (!codigo) return null;
  return (
    <span className="codigo-erro" title="Informe este código ao TI">
      <Icone nome="codigo-erro" tam={12} />
      {codigo}
      <button
        type="button"
        className="codigo-erro__copiar"
        aria-label={`Copiar código ${codigo}`}
        onClick={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            await navigator.clipboard.writeText(codigo);
          } catch {
            /* navegador sem permissão: o código continua visível */
          }
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1800);
        }}
      >
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </span>
  );
}

export function Esqueleto({ texto = "Carregando…", linhas = 6, numeros = 0 }: { texto?: string; linhas?: number; numeros?: number }) {
  return (
    <div className="pilha pilha--6" aria-busy="true" aria-label="Carregando">
      {numeros ? (
        <div className="numeros" style={{ ["--colunas" as string]: numeros }}>
          {Array.from({ length: numeros }, (_, k) => (
            <div className="numero" key={k}>
              <span className="esqueleto" style={{ width: "40%" }} />
              <span className="esqueleto" style={{ width: "30%", height: 22, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : null}
      <div className="tabela-caixa" style={{ padding: 16 }}>
        {Array.from({ length: linhas }, (_, k) => (
          <div className="linha" key={k} style={{ gap: 16, padding: "12px 0", borderBottom: "1px solid var(--borda)" }}>
            <span className="esqueleto" style={{ width: "28%" }} />
            <span className="esqueleto" style={{ width: "18%" }} />
            <span className="esqueleto" style={{ width: "14%" }} />
            <span className="esqueleto" style={{ width: "10%", marginLeft: "auto" }} />
          </div>
        ))}
      </div>
      <span className="pequeno fraco">{texto}</span>
    </div>
  );
}

export function Vazio({ icone = "buscar", titulo, texto, acoes, semCartao }: { icone?: NomeIcone; titulo: ReactNode; texto?: ReactNode; acoes?: ReactNode; semCartao?: boolean }) {
  const corpo = (
    <div className="vazio">
      <span className="vazio__icone">
        <Icone nome={icone} />
      </span>
      <h3>{titulo}</h3>
      {texto ? <p>{texto}</p> : null}
      {acoes ? <div className="linha quebra" style={{ justifyContent: "center" }}>{acoes}</div> : null}
    </div>
  );
  return semCartao ? corpo : <div className="cartao">{corpo}</div>;
}

export function ErroCarregar({ titulo = "Não foi possível carregar", texto = "A conexão com o servidor falhou. Nada foi perdido.", codigo, aoTentar, voltar }: { titulo?: string; texto?: ReactNode; codigo?: string | null; aoTentar?: () => void; voltar?: () => void }) {
  return (
    <Vazio
      icone="alerta"
      titulo={titulo}
      texto={
        <>
          {texto}
          {codigo ? (
            <>
              <br />
              <CodigoErro codigo={codigo} />
            </>
          ) : null}
        </>
      }
      acoes={
        <>
          <Botao onClick={voltar || (() => history.back())}>Voltar</Botao>
          {aoTentar ? (
            <Botao tipo="primario" icone="atualizar" onClick={aoTentar}>
              Tentar novamente
            </Botao>
          ) : null}
        </>
      }
    />
  );
}

export function NaoEncontrado({ titulo, texto, voltar, codigo }: { titulo: string; texto?: ReactNode; voltar: [string, string]; codigo?: string }) {
  return (
    <Vazio
      icone="buscar"
      titulo={titulo}
      texto={
        <>
          {texto || "O link pode estar errado ou o item foi apagado de vez. O que foi apagado há menos de 7 dias está na Lixeira."}
          {codigo ? (
            <>
              <br />
              <CodigoErro codigo={codigo} />
            </>
          ) : null}
        </>
      }
      acoes={
        <>
          <a className="botao" href={voltar[1]}>
            {voltar[0]}
          </a>
          <a className="botao" href="/lixeira">
            <Icone nome="lixeira" />
            Abrir a Lixeira
          </a>
        </>
      }
    />
  );
}

export function FaixaEstado({ tipo, icone, children }: { tipo: "info" | "atencao"; icone: NomeIcone; children: ReactNode }) {
  return (
    <div className={`faixa-estado faixa-estado--${tipo}`} role="status">
      <Icone nome={icone} tam={16} />
      <span>{children}</span>
    </div>
  );
}

/** Aviso de rascunho recuperado com "Continuar de onde parou" e "Descartar rascunho". */
export function RascunhoRecuperado({ quando, sobre, aoContinuar, aoDescartar }: { quando: string; sobre?: string; aoContinuar: () => void; aoDescartar: () => void }) {
  return (
    <div className="rascunho" role="status">
      <Icone nome="salvo-auto" />
      <div className="cresce" style={{ minWidth: 0 }}>
        <strong>Você tem um rascunho de {quando}</strong>
        {sobre ? <span>{sobre}</span> : null}
      </div>
      <div className="rascunho__acoes">
        <Botao pequeno tipo="fantasma" onClick={aoDescartar}>
          Descartar rascunho
        </Botao>
        <Botao pequeno tipo="primario" onClick={aoContinuar}>
          Continuar de onde parou
        </Botao>
      </div>
    </div>
  );
}

/** "Salvo automaticamente às 14:32" ou "Sem internet: guardado neste aparelho, envia quando voltar". */
export type EstadoSalvo = "ocioso" | "salvando" | "salvo" | "offline" | "erro";
export function SalvoAuto({ estado, hora }: { estado: EstadoSalvo; hora?: string | null }) {
  if (estado === "ocioso" && !hora) return null;
  if (estado === "offline")
    return (
      <span className="salvo-auto salvo-auto--offline" role="status">
        <Icone nome="sem-internet" tam={16} />
        Sem internet: guardado neste aparelho, envia quando voltar
      </span>
    );
  if (estado === "salvando")
    return (
      <span className="salvo-auto" role="status">
        <Icone nome="atualizar" tam={16} className="gira" />
        Salvando rascunho…
      </span>
    );
  if (estado === "erro")
    return (
      <span className="salvo-auto salvo-auto--offline" role="status">
        <Icone nome="alerta" tam={16} />
        Rascunho guardado só neste aparelho
      </span>
    );
  return (
    <span className="salvo-auto" role="status">
      <Icone nome="salvo-auto" tam={16} />
      Salvo automaticamente{hora ? ` às ${hora}` : ""}
    </span>
  );
}
