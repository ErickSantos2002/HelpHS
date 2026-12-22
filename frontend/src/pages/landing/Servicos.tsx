import type { ReactNode } from "react";
import { IMAGENS, SERVICOS, SECOES } from "./conteudo";
import { LARGURA, SECAO } from "./layout";
import { LinkExterno } from "./LinkExterno";
import { Titulo } from "./Titulo";

/** O quadrado azul-claro com o ícone de cada serviço. Os traços são os da prévia. */
function Icone({ children }: { children: ReactNode }) {
  return (
    <span className="mx-auto mb-3.5 grid h-11 w-11 place-items-center rounded-[10px] bg-hs-ice text-hs-blue md:mx-0">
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
      >
        {children}
      </svg>
    </span>
  );
}

const ICONES_DOS_CARDS: ReactNode[] = [
  // Cursos de Utilização: o capelo.
  <>
    <path d="M22 10 12 5 2 10l10 5 10-5z" />
    <path d="M6 12v5c3 2 9 2 12 0v-5" />
  </>,
  // App de Gestão: o celular.
  <>
    <rect x="6" y="2" width="12" height="20" rx="2" />
    <path d="M10 18h4" />
  </>,
  // Integração: os elos.
  <>
    <path d="M9 7H6a4 4 0 0 0 0 8h3" />
    <path d="M15 7h3a4 4 0 0 1 0 8h-3" />
    <path d="M8 11h8" />
  </>,
];

const CARD = "rounded-[14px] border border-hs-line bg-white p-7 text-center md:text-left";

/**
 * Seção 8: "Além do chamado" (P5). Calibração & Reparos ocupa a largura toda,
 * com a foto do módulo e o link da consulta de certificados. Embaixo, três
 * cards, um embaixo do outro no celular.
 */
export function Servicos() {
  const { destaque, cards } = SERVICOS;
  return (
    <section id="servicos" aria-labelledby="servicos-titulo" className={`bg-hs-mist ${SECAO}`}>
      <div className={LARGURA}>
        <Titulo
          id="servicos-titulo"
          rotulo={SECOES.servicos.rotulo}
          titulo={SECOES.servicos.titulo}
          apoio={SECOES.servicos.apoio}
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <div className={`${CARD} grid items-center gap-7 md:col-span-3 lg:grid-cols-[1.3fr_1fr]`}>
            <div>
              <Icone>
                <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
              </Icone>
              <h3 className="text-[19px] font-bold text-hs-ink">{destaque.titulo}</h3>
              <p className="mt-2 text-[15px] text-hs-muted">{destaque.texto}</p>
              <p className="mt-2.5">
                <LinkExterno
                  href={destaque.href}
                  className="rounded font-bold text-hs-blue hover:text-hs-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue"
                >
                  {destaque.link} <span aria-hidden="true">→</span>
                </LinkExterno>
              </p>
            </div>
            <img
              src={IMAGENS.moduloCalibracao}
              alt={destaque.fotoAlt}
              width={1600}
              height={901}
              loading="lazy"
              className="h-auto w-full rounded-xl bg-hs-mist object-cover"
            />
          </div>
          {cards.map((card, i) => (
            <div key={card.titulo} className={CARD}>
              <Icone>{ICONES_DOS_CARDS[i]}</Icone>
              <h3 className="text-[19px] font-bold text-hs-ink">{card.titulo}</h3>
              <p className="mt-2 text-[15px] text-hs-muted">{card.texto}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
