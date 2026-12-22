import { COMPARATIVO, SECOES } from "./conteudo";
import { LARGURA, SECAO } from "./layout";
import { Titulo } from "./Titulo";

/** O check verde da coluna do Help. Decorativo: o texto ao lado diz tudo. */
function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0 text-hs-green sm:h-[18px] sm:w-[18px]"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

const CELULA =
  "border-b px-2.5 py-3 text-left align-middle text-[13.5px] sm:px-5 sm:py-4 sm:text-[15px]";
const CABECALHO =
  "border-b border-hs-line px-2.5 py-3 text-left align-middle text-[11.5px] font-bold uppercase tracking-[0.03em] sm:px-5 sm:py-4 sm:text-sm sm:tracking-[0.06em]";

/**
 * Seção 6: "WhatsApp / e-mail × Help". A coluna do Help vai em azul-escuro,
 * com o check verde.
 *
 * No celular a tabela tem largura fixa e letra menor, e NÃO rola de lado:
 * rolando, a coluna do Help sumiria da tela.
 */
export function Comparativo() {
  return (
    <section aria-labelledby="comparativo-titulo" className={`bg-hs-mist ${SECAO}`}>
      <div className={LARGURA}>
        <Titulo
          id="comparativo-titulo"
          rotulo={SECOES.comparativo.rotulo}
          titulo={SECOES.comparativo.titulo}
          apoio={SECOES.comparativo.apoio}
        />
        <div className="mx-auto mt-10 max-w-[860px]">
          <table className="w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-[14px] bg-white shadow-[0_1px_0_theme(colors.hs.line)]">
            <caption className="sr-only">
              Comparativo entre o atendimento por WhatsApp ou e-mail e o atendimento pelo Help
            </caption>
            <thead>
              <tr>
                <th scope="col" className={`${CABECALHO} w-[28%] bg-white text-hs-muted`}>
                  <span className="sr-only">Critério</span>
                </th>
                <th scope="col" className={`${CABECALHO} w-[36%] bg-white text-hs-muted`}>
                  WhatsApp / e-mail
                </th>
                <th scope="col" className={`${CABECALHO} w-[36%] border-b-white/10 bg-hs-navy text-hs-sky`}>
                  Help
                </th>
              </tr>
            </thead>
            <tbody className="[&>tr:last-child>*]:border-b-0">
              {COMPARATIVO.map((linha) => (
                <tr key={linha.criterio}>
                  <th scope="row" className={`${CELULA} border-hs-line font-bold`}>
                    {linha.criterio}
                  </th>
                  <td className={`${CELULA} border-hs-line text-hs-muted`}>{linha.whatsapp}</td>
                  <td className={`${CELULA} border-white/10 bg-hs-navy text-white`}>
                    <span className="inline-flex items-center gap-1.5 sm:gap-2.5">
                      <Check />
                      {linha.help}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
