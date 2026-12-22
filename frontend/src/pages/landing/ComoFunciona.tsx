import { PASSOS, SECOES } from "./conteudo";
import { LARGURA, SECAO } from "./layout";
import { Titulo } from "./Titulo";

/**
 * Seção 5: os quatro passos do chamado. O `id` é o destino do "Ver como
 * funciona" do topo.
 */
export function ComoFunciona() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="como-funciona-titulo"
      className={`bg-white ${SECAO}`}
    >
      <div className={LARGURA}>
        <Titulo
          id="como-funciona-titulo"
          rotulo={SECOES.comoFunciona.rotulo}
          titulo={SECOES.comoFunciona.titulo}
          apoio={SECOES.comoFunciona.apoio}
        />
        <ol className="mt-12 grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
          {PASSOS.map((passo, i) => (
            <li key={passo.titulo} className="text-center sm:text-left">
              <span
                aria-hidden="true"
                className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-full sm:mx-0 bg-hs-navy font-extrabold text-white"
              >
                {i + 1}
              </span>
              <h3 className="text-lg font-bold text-hs-ink">{passo.titulo}</h3>
              <p className="mt-1.5 text-[15px] text-hs-muted">{passo.texto}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
