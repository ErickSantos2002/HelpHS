import { SECOES, SELOS } from "./conteudo";
import { LARGURA, SECAO } from "./layout";
import { Titulo } from "./Titulo";

/**
 * Seção 13: as certificações da empresa (ISO 9001 e ISO/IEC 27001 pela TÜV
 * NORD) e a aprovação dos bafômetros pelo DOT/NHTSA, perto do fim da página,
 * como na LP do Phoebus.
 */
export function Selos() {
  return (
    <section aria-labelledby="selos-titulo" className={`bg-white ${SECAO}`}>
      <div className={LARGURA}>
        <Titulo
          id="selos-titulo"
          rotulo={SECOES.selos.rotulo}
          titulo={SECOES.selos.titulo}
          apoio={SECOES.selos.apoio}
        />
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-12 gap-y-7">
          {SELOS.map((selo) => (
            <figure key={selo.nome} className="text-center">
              <img
                src={selo.arquivo}
                alt={selo.alt}
                width={320}
                height={320}
                loading="lazy"
                className="mx-auto h-24 w-auto"
              />
              <figcaption className="mt-2.5 text-sm font-semibold text-hs-muted">
                {selo.nome}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
