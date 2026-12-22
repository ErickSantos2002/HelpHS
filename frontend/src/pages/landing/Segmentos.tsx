import type { ReactNode } from "react";
import { SECOES, SEGMENTOS, type IconeSegmento } from "./conteudo";
import { LARGURA } from "./layout";

/** Os traços de cada ícone, os mesmos da prévia aprovada. */
const ICONES: Record<IconeSegmento, ReactNode> = {
  industria: (
    <>
      <path d="M2 21V10l6 4v-4l6 4V6h8v15z" />
      <path d="M6 17h2M11 17h2M16 17h2" />
    </>
  ),
  mineracao: (
    <>
      <path d="M3 20h18L14 8l-3 5-2-3z" />
      <path d="M14 8l1.5-3" />
    </>
  ),
  frotas: (
    <>
      <path d="M2 6h11v10H2z" />
      <path d="M13 9h4l4 4v3h-8" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  ferrovias: (
    <>
      <rect x="5" y="3" width="14" height="13" rx="3" />
      <path d="M5 10h14" />
      <circle cx="9" cy="13" r=".5" />
      <circle cx="15" cy="13" r=".5" />
      <path d="m8 21 2-5M16 21l-2-5" />
    </>
  ),
  portos: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v14" />
      <path d="M5 13a7 7 0 0 0 14 0" />
      <path d="M8 10h8" />
    </>
  ),
  construcao: (
    <>
      <path d="M4 17a8 8 0 0 1 16 0" />
      <path d="M2 17h20v3H2z" />
      <path d="M10 9V6h4v3" />
    </>
  ),
  agro: (
    <>
      <path d="M12 21V9" />
      <path d="M12 13c-4 0-6-2-6-6 4 0 6 2 6 6z" />
      <path d="M12 11c0-4 2-6 6-6 0 4-2 6-6 6z" />
    </>
  ),
  rodovia: (
    <>
      <path d="M10 3h4l5 18H5z" />
      <path d="M8 13h8M9.5 8h5" />
    </>
  ),
};

/** Seção 9: a faixa compacta dos segmentos, só com ícone e nome (P5). */
export function Segmentos() {
  return (
    <section aria-labelledby="segmentos-rotulo" className="bg-white py-14">
      <div className={LARGURA}>
        <p
          id="segmentos-rotulo"
          className="text-center text-[13px] font-bold uppercase tracking-[0.12em] text-hs-muted"
        >
          {SECOES.segmentos.rotulo}
        </p>
        <ul className="mt-6 flex flex-wrap justify-center gap-x-3.5 gap-y-3">
          {SEGMENTOS.map((s) => (
            <li
              key={s.icone}
              className="inline-flex items-center gap-2.5 rounded-full border border-hs-line px-4 py-2.5 text-[15px] font-semibold"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 text-hs-blue"
              >
                {ICONES[s.icone]}
              </svg>
              {s.nome}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
