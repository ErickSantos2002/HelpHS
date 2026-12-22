import { APARELHOS, SECOES, SITE_HS_URL } from "./conteudo";
import { BORDAS_NO_BRANCO, LARGURA, SECAO } from "./layout";
import { Faixa } from "./Faixa";
import { LinkExterno } from "./LinkExterno";
import { Titulo } from "./Titulo";

/**
 * Seção 7: os 8 aparelhos passando (P4), no sentido contrário ao dos logos e
 * mais devagar. Os cards não têm link: quem quer conhecer a linha vai ao
 * site da empresa, pelo link embaixo da faixa.
 */
export function Aparelhos() {
  return (
    <section id="aparelhos" aria-labelledby="aparelhos-titulo" className={`bg-white ${SECAO}`}>
      <div className={LARGURA}>
        <Titulo
          id="aparelhos-titulo"
          rotulo={SECOES.aparelhos.rotulo}
          titulo={SECOES.aparelhos.titulo}
          apoio={SECOES.aparelhos.apoio}
        />
      </div>
      <Faixa
        itens={APARELHOS}
        chave={(a) => a.nome}
        rotulo="Aparelhos atendidos. Passe o mouse, toque ou foque para pausar."
        animacao="animate-faixa-aparelhos"
        className={`mt-10 ${BORDAS_NO_BRANCO}`}
        espacoClassName="pr-6"
        renderItem={(aparelho, copia) => (
          <div className="w-[230px] overflow-hidden rounded-[14px] border border-hs-line bg-white">
            <div className="h-[170px] bg-hs-mist p-3.5">
              <img
                src={aparelho.arquivo}
                alt={copia ? "" : aparelho.nome}
                width={202}
                height={142}
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="px-4 pb-4 pt-3.5">
              <strong className="block text-[17px]">{aparelho.nome}</strong>{" "}
              <span className="text-[13px] text-hs-muted">{aparelho.tipo}</span>
            </p>
          </div>
        )}
      />
      <p className="mt-8 px-[18px] text-center">
        <LinkExterno
          href={SITE_HS_URL}
          className="rounded font-bold text-hs-blue hover:text-hs-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue"
        >
          {SECOES.aparelhos.maisLink} <span aria-hidden="true">→</span>
        </LinkExterno>
      </p>
    </section>
  );
}
