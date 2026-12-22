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

const BOTAO =
  "inline-flex items-center justify-center gap-2 rounded-[10px] px-6 py-3.5 font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

/** Botão azul, sobre o fundo escuro do topo. */
export const BOTAO_PRINCIPAL = `${BOTAO} bg-hs-blue text-white hover:bg-hs-blue-dark focus-visible:ring-white focus-visible:ring-offset-hs-navy`;

/** Botão branco, sobre o fundo escuro da chamada final. */
export const BOTAO_BRANCO = `${BOTAO} bg-white text-hs-navy hover:bg-hs-mist focus-visible:ring-white focus-visible:ring-offset-hs-navy`;

/**
 * O fundo escuro do topo e da chamada final: o azul-escuro em degradê, com
 * um brilho num canto.
 */
export const DEGRADE_TOPO =
  "bg-hs-navy bg-[radial-gradient(1200px_600px_at_85%_-10%,theme(colors.hs.glow)_0%,transparent_60%),linear-gradient(165deg,theme(colors.hs.navy)_0%,theme(colors.hs.navy-2)_100%)]";
