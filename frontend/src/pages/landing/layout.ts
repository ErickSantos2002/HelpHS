/**
 * As classes que se repetem nas seções da landing (medidas da prévia
 * aprovada em 21/12/2026).
 */

/** Seções largas: até 1120px, com gutter mínimo de 18px no celular. */
export const LARGURA = "mx-auto w-full max-w-[1120px] px-[18px] sm:px-6";

/** Coluna de texto: até 704px. */
export const COLUNA = "mx-auto w-full max-w-[704px]";

/** Espaço vertical de uma seção comum. */
export const SECAO = "py-16 lg:py-[88px]";

/**
 * A altura do topo fixo: 60px no celular e 64px a partir de `md`, abaixo de
 * um décimo da tela. O topo da página abre o mesmo espaço em cima, para o
 * título não começar embaixo da barra.
 */
export const ALTURA_DA_BARRA = "h-[60px] md:h-16";
export const ESPACO_DA_BARRA = "pt-[60px] md:pt-16";

/*
 * O `base.css` do sistema pinta `a:hover` com a cor de link do tema e
 * sublinha, e essa regra vence uma classe solta como `text-white`. Por isso o
 * botão diz `hover:no-underline` e cada variante repete a cor no `hover:`.
 *
 * O tamanho fica fora do `BOTAO`: o `cn` do projeto só junta classes (não é
 * o tailwind-merge), então um `py-2` somado a um `py-3.5` não troca um pelo
 * outro — vence o que o CSS gerar por último.
 */
const BOTAO =
  "inline-flex items-center justify-center gap-2 rounded-[10px] font-bold transition-colors hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
const TAMANHO = "px-6 py-3.5";
const AZUL =
  "bg-hs-blue text-white hover:bg-hs-blue-dark hover:text-white focus-visible:ring-white focus-visible:ring-offset-hs-navy";

/** Botão azul, sobre o fundo escuro do topo. */
export const BOTAO_PRINCIPAL = `${BOTAO} ${TAMANHO} ${AZUL}`;

/**
 * O botão azul pequeno (36px) do "Entrar" no topo fixo, que tem 60–64px.
 * Pedido em 22/12/2026.
 */
export const BOTAO_PRINCIPAL_COMPACTO = `${BOTAO} px-4 py-2 text-sm leading-5 ${AZUL}`;

/** Botão branco, sobre o fundo escuro da chamada final. */
export const BOTAO_BRANCO = `${BOTAO} ${TAMANHO} bg-white text-hs-navy hover:bg-hs-mist hover:text-hs-navy focus-visible:ring-white focus-visible:ring-offset-hs-navy`;

/**
 * O fundo escuro do topo e da chamada final: o azul-escuro em degradê, com
 * um brilho num canto.
 */
export const DEGRADE_TOPO =
  "bg-hs-navy bg-[radial-gradient(1200px_600px_at_85%_-10%,theme(colors.hs.glow)_0%,transparent_60%),linear-gradient(165deg,theme(colors.hs.navy)_0%,theme(colors.hs.navy-2)_100%)]";

/** O fundo da chamada final: o mesmo degradê, com o brilho no canto de baixo. */
export const DEGRADE_FINAL =
  "bg-hs-navy bg-[radial-gradient(900px_500px_at_15%_120%,theme(colors.hs.glow)_0%,transparent_60%),linear-gradient(165deg,theme(colors.hs.navy)_0%,theme(colors.hs.navy-2)_100%)]";

/**
 * Bordas que esmaecem nas pontas de uma faixa que passa, na cor da seção.
 * Somem para quem pede menos movimento, porque aí a faixa rola de lado e
 * elas iriam junto. As classes ficam escritas por inteiro para o Tailwind
 * achá-las.
 */
const BORDAS =
  "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:z-10 before:w-20 after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:z-10 after:w-20 before:bg-gradient-to-r before:to-transparent after:bg-gradient-to-l after:to-transparent motion-reduce:before:hidden motion-reduce:after:hidden";
export const BORDAS_NO_CINZA = `${BORDAS} before:from-hs-mist after:from-hs-mist`;
export const BORDAS_NO_BRANCO = `${BORDAS} before:from-white after:from-white`;
