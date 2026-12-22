import { ATALHO_CERTIFICADOS } from "./conteudo";
import { LARGURA } from "./layout";
import { LinkExterno } from "./LinkExterno";

/**
 * Seção 2: a faixa fina com o atalho da consulta de certificados (P11), o
 * pedido mais repetitivo que chega ao suporte.
 */
export function AtalhoCertificados() {
  return (
    <div className="border-b border-hs-line bg-white">
      <div
        className={`${LARGURA} flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 py-[18px] text-center`}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 text-hs-blue"
        >
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
          <circle cx="12" cy="14" r="2.5" />
          <path d="M10.5 16.2 10 20l2-1 2 1-.5-3.8" />
        </svg>
        <span>{ATALHO_CERTIFICADOS.texto}</span>
        <LinkExterno
          href={ATALHO_CERTIFICADOS.href}
          className="rounded font-bold text-hs-blue hover:text-hs-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue"
        >
          {ATALHO_CERTIFICADOS.link} <span aria-hidden="true">→</span>
        </LinkExterno>
      </div>
    </div>
  );
}
