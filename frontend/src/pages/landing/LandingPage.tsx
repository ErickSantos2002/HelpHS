import { useEffect } from "react";
import { Aparelhos } from "./Aparelhos";
import { AtalhoCertificados } from "./AtalhoCertificados";
import { ChamadaFinal } from "./ChamadaFinal";
import { Clientes } from "./Clientes";
import { ComoFunciona } from "./ComoFunciona";
import { DEPOIMENTOS_EXEMPLO, DEPOIMENTOS_REAIS } from "./conteudo";
import { depoimentosParaExibir } from "./depoimentos";
import { NaPalavraDeQuemUsa } from "./NaPalavraDeQuemUsa";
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
 * Quem abre um endereço com a seção (`/#duvidas`) cai nela: o navegador
 * procura a âncora antes de a landing carregar (ela vem em partes) e abria
 * a página no alto, então a landing leva até lá quando monta, sem animação.
 * A barra fixa não cobre o título, por causa do `scroll-padding-top`.
 *
 * O canto inferior direito fica vazio nesta etapa: o lugar é da Helô
 * (etapa 2).
 *
 * Em 23/12/2026 saiu a faixa de números que ficava logo abaixo do atalho, e o
 * "Como funciona" subiu para o lugar dela. A nota dos clientes foi para os
 * depoimentos. No mesmo dia saiu o comparativo "WhatsApp / e-mail × Help":
 * a gestão não quis a página comparando A com B, e o "Como funciona" já conta
 * o que o chamado traz.
 */
export default function LandingPage({ host = window.location.hostname }: { host?: string }) {
  const depoimentos = depoimentosParaExibir(host, DEPOIMENTOS_REAIS, DEPOIMENTOS_EXEMPLO);

  useEffect(() => {
    let id: string;
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return; // `#%` e afins: endereço malformado, a página abre no alto.
    }
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: "instant" });
  }, []);

  return (
    <div
      data-landing
      className="min-h-screen overflow-x-clip bg-white font-sans text-base leading-relaxed text-hs-ink antialiased [color-scheme:light]"
    >
      <Topo />
      <main>
        <AtalhoCertificados />
        <ComoFunciona />
        <Clientes />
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
