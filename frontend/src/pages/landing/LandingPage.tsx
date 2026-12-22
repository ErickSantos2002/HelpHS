import "@fontsource-variable/plus-jakarta-sans";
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
 * escuro e `color-scheme: light` no invólucro. Assim, a classe `dark` que o
 * `index.html` põe na raiz não muda nada aqui. A fonte é importada neste
 * chunk, e quem está logado não a baixa.
 *
 * `host` é o endereço da página. Os testes trocam, para provar a regra dos
 * depoimentos em cada ambiente.
 *
 * O canto inferior direito fica vazio nesta etapa: o lugar é da Helô
 * (etapa 2).
 */
export default function LandingPage({ host = window.location.hostname }: { host?: string }) {
  const depoimentos = depoimentosParaExibir(host, DEPOIMENTOS_REAIS, DEPOIMENTOS_EXEMPLO);

  return (
    <div className="min-h-screen overflow-x-clip bg-white font-hs leading-relaxed text-hs-ink antialiased [color-scheme:light]">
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
