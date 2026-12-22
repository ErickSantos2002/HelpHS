import { Faixa } from "./Faixa";
import { LOGOS, SECOES } from "./conteudo";

/**
 * Bordas que esmaecem nas pontas da faixa, na cor da seção. Somem para quem
 * pede menos movimento, porque aí a faixa rola de lado e elas iriam junto.
 */
const BORDAS_NO_CINZA =
  "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:z-10 before:w-20 before:bg-gradient-to-r before:from-hs-mist before:to-transparent after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:z-10 after:w-20 after:bg-gradient-to-l after:from-hs-mist after:to-transparent motion-reduce:before:hidden motion-reduce:after:hidden";

/** Seção 4: os logos dos 14 clientes passando (P7). */
export function Clientes() {
  return (
    <section aria-labelledby="clientes-rotulo" className="bg-hs-mist py-16">
      <p
        id="clientes-rotulo"
        className="px-[18px] text-center text-[13px] font-bold uppercase tracking-[0.12em] text-hs-muted"
      >
        {SECOES.clientes.rotulo}
      </p>
      <Faixa
        itens={LOGOS}
        chave={(l) => l.nome}
        rotulo="Logos de clientes. Passe o mouse, toque ou foque para pausar."
        animacao="animate-faixa-logos"
        className={`mt-7 ${BORDAS_NO_CINZA}`}
        trilhoClassName="bg-hs-mist"
        renderItem={(logo, copia) => (
          <span className="flex h-[72px] w-[170px] items-center justify-center">
            <img
              src={logo.arquivo}
              alt={copia ? "" : logo.nome}
              width={150}
              height={56}
              loading="lazy"
              className="h-14 w-[150px] object-contain opacity-65 mix-blend-multiply grayscale transition hover:opacity-100 hover:grayscale-0"
            />
          </span>
        )}
      />
    </section>
  );
}
