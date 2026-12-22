import { Aparelhos } from "./Aparelhos";
import { AtalhoCertificados } from "./AtalhoCertificados";
import { ChamadaFinal } from "./ChamadaFinal";
import { Clientes } from "./Clientes";
import { ComoFunciona } from "./ComoFunciona";
import { Comparativo } from "./Comparativo";
import { DEPOIMENTOS_EXEMPLO, DEPOIMENTOS_REAIS } from "./conteudo";
import { depoimentosParaExibir } from "./depoimentos";
import { NaPalavraDeQuemUsa } from "./NaPalavraDeQuemUsa";
import { Numeros } from "./Numeros";
import { Perguntas } from "./Perguntas";
import { Rodape } from "./Rodape";
import { Segmentos } from "./Segmentos";
import { Selos } from "./Selos";
import { Servicos } from "./Servicos";
import { Topo } from "./Topo";
import { VideosEmAcao } from "./VideosEmAcao";

/**
 * A landing do Help (spec de 21/12/2026). Aparece em `/` para quem chega
 * sem sessão. Quem decide isso é o `AuthGuard`.
 *
 * Isolada do tema do sistema: só a paleta `hs-*`, nenhuma variante do modo
 * escuro e `color-scheme: light` no invólucro. O `base.css` do design system
 * ainda pinta títulos e `a:hover` com as cores do tema e põe 14px no `body`,
 * então cada título e cada link declaram a própria cor, e o invólucro fixa
 * os 16px da prévia. Assim, a classe `dark` que o `index.html` põe na raiz
 * não muda nada aqui.
 *
 * A fonte é a Plus Jakarta Sans que o design system já serve para o sistema
 * inteiro (`tokens/typography.css`, pesos 300 a 800, sem Google): a landing
 * não baixa fonte nenhuma a mais.
 *
 * `host` é o endereço da página. Os testes trocam, para provar a regra dos
 * depoimentos em cada ambiente.
 *
 * `data-landing` é a marca que o `index.css` usa para a rolagem até uma
 * seção parar abaixo do topo fixo.
 *
 * O canto inferior direito fica vazio nesta etapa: o lugar é da Helô
 * (etapa 2).
 */
export default function LandingPage({ host = window.location.hostname }: { host?: string }) {
  const depoimentos = depoimentosParaExibir(host, DEPOIMENTOS_REAIS, DEPOIMENTOS_EXEMPLO);

  return (
    <div
      data-landing
      className="min-h-screen overflow-x-clip bg-white font-sans text-base leading-relaxed text-hs-ink antialiased [color-scheme:light]"
    >
      <Topo />
      <main>
        <AtalhoCertificados />
        <Numeros />
        <Clientes />
        <ComoFunciona />
        <Comparativo />
        <Aparelhos />
        <Servicos />
        <Segmentos />
        <VideosEmAcao />
        {depoimentos && <NaPalavraDeQuemUsa {...depoimentos} />}
        <Perguntas />
        <Selos />
        <ChamadaFinal />
      </main>
      <Rodape />
    </div>
  );
}
