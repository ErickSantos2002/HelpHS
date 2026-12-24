import { Fragment } from "react";
import { FAQ, PERGUNTA_DA_HELO, SECOES } from "./conteudo";
import { COLUNA, SECAO } from "./layout";
import { LinkExterno } from "./LinkExterno";
import { Titulo } from "./Titulo";

/**
 * Seção 12: as perguntas frequentes (P9 e P11), num acordeão de `<details>`,
 * que abre e fecha sem JavaScript e já funciona pelo teclado. O "+" vira
 * "−" quando a pergunta está aberta.
 *
 * `comHelo`: a Helô pública está ligada. A pergunta dela entra por último,
 * sem mexer na ordem aprovada das outras.
 */
export function Perguntas({ comHelo = false }: { comHelo?: boolean }) {
  const perguntas = comHelo ? [...FAQ, PERGUNTA_DA_HELO] : FAQ;
  return (
    <section id="duvidas" aria-labelledby="perguntas-titulo" className={`bg-hs-mist ${SECAO}`}>
      <div className={`${COLUNA} px-[18px]`}>
        <Titulo
          id="perguntas-titulo"
          rotulo={SECOES.perguntas.rotulo}
          titulo={SECOES.perguntas.titulo}
        />
        <div className="mt-9 border-t border-hs-line">
          {perguntas.map((p) => (
            <details key={p.pergunta} className="group border-b border-hs-line">
              <summary className="relative cursor-pointer list-none rounded py-5 pr-10 text-[17px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue [&::-webkit-details-marker]:hidden">
                {p.pergunta}
                {/* Enfeite, fora do que o leitor de tela lê: o <details> já
                    diz se está aberto. Como `content` de um ::after, o sinal
                    podia ser lido ("mais, recolhido"). */}
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-2xl font-medium text-hs-blue"
                >
                  <span className="group-open:hidden">+</span>
                  <span className="hidden group-open:inline">−</span>
                </span>
              </summary>
              <p className="pb-5 text-hs-muted">
                {p.resposta.map((trecho, i) => (
                  <Fragment key={i}>
                    {typeof trecho === "string" ? (
                      trecho
                    ) : (
                      <LinkExterno
                        href={trecho.href}
                        className="rounded font-semibold text-hs-blue underline underline-offset-2 hover:text-hs-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue"
                      >
                        {trecho.texto}
                      </LinkExterno>
                    )}
                  </Fragment>
                ))}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
