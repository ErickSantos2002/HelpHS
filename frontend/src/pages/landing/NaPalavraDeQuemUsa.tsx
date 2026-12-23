import { cn } from "../../lib/utils";
import { SECOES } from "./conteudo";
import type { Depoimento } from "./depoimentos";
import { LARGURA, SECAO } from "./layout";
import { NotaEmEstrelas } from "./NotaEmEstrelas";
import { Titulo } from "./Titulo";

/**
 * Seção 11: os depoimentos (P8). Quem decide se a seção aparece, e com
 * quais, é `depoimentosParaExibir`: exemplo nunca vai para a produção.
 *
 * Os de exemplo se anunciam como exemplo: selo em cima e borda tracejada.
 */
export function NaPalavraDeQuemUsa({
  itens,
  exemplo,
}: {
  itens: readonly Depoimento[];
  exemplo: boolean;
}) {
  return (
    <section aria-labelledby="depoimentos-titulo" className={`bg-white ${SECAO}`}>
      <div className={LARGURA}>
        {exemplo && (
          <p className="mx-auto mb-4 w-fit rounded-full border border-hs-aviso-borda bg-hs-aviso px-3 py-1 text-xs font-bold text-hs-aviso-texto">
            {SECOES.depoimentos.seloExemplo}
          </p>
        )}
        <Titulo
          id="depoimentos-titulo"
          rotulo={SECOES.depoimentos.rotulo}
          titulo={SECOES.depoimentos.titulo}
          apoio={SECOES.depoimentos.apoio}
        />
        <ul className="mt-9 grid gap-5 lg:grid-cols-3">
          {itens.map((d, i) => (
            <li
              key={i}
              className={cn(
                "flex flex-col rounded-[14px] border bg-white p-[26px] text-center lg:text-left",
                exemplo ? "border-dashed border-hs-haze" : "border-hs-line"
              )}
            >
              {/* A empresa fica no pé do card: os cards da linha têm a mesma altura e os textos não. */}
              <figure className="flex flex-1 flex-col">
                <NotaEmEstrelas nota={d.nota} />
                <blockquote>
                  <p>“{d.texto}”</p>
                </blockquote>
                <figcaption className="mt-auto pt-[18px] font-bold text-hs-ink">
                  {d.empresa}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
