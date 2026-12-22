import { Fragment } from "react";
import { FAQ, SECOES } from "./conteudo";
import { COLUNA, SECAO } from "./layout";
import { LinkExterno } from "./LinkExterno";
import { Titulo } from "./Titulo";

/**
 * Seção 12: as perguntas frequentes (P9 e P11), num acordeão de `<details>`,
 * que abre e fecha sem JavaScript e já funciona pelo teclado. O "+" vira
 * "−" quando a pergunta está aberta.
 */
export function Perguntas() {
  return (
    <section aria-labelledby="perguntas-titulo" className={`bg-hs-mist ${SECAO}`}>
      <div className={`${COLUNA} px-[18px]`}>
        <Titulo
          id="perguntas-titulo"
          rotulo={SECOES.perguntas.rotulo}
          titulo={SECOES.perguntas.titulo}
        />
        <div className="mt-9 border-t border-hs-line">
          {FAQ.map((p) => (
            <details key={p.pergunta} className="group border-b border-hs-line">
              <summary className="relative cursor-pointer list-none rounded py-5 pr-10 text-[17px] font-bold after:absolute after:right-1.5 after:top-1/2 after:-translate-y-1/2 after:text-2xl after:font-medium after:text-hs-blue after:content-['+'] group-open:after:content-['−'] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue [&::-webkit-details-marker]:hidden">
                {p.pergunta}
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
