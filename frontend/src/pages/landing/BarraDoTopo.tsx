import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { IMAGENS, MENU_DA_LANDING } from "./conteudo";
import { ALTURA_DA_BARRA, BOTAO_PRINCIPAL_COMPACTO, LARGURA } from "./layout";

const IDS_DO_MENU = MENU_DA_LANDING.map(({ id }) => id);

/**
 * A seção do menu que atravessa a linha a 30% da altura da tela, ou `null`
 * quando a pessoa está entre duas delas (no comparativo, por exemplo): aí
 * nenhuma fica marcada, em vez de marcar uma que já saiu da tela.
 */
function secaoNaLinha(ids: readonly string[]): string | null {
  const linha = window.innerHeight * 0.3;
  for (const id of ids) {
    const caixa = document.getElementById(id)?.getBoundingClientRect();
    if (caixa && caixa.top <= linha && caixa.bottom > linha) return id;
  }
  return null;
}

/**
 * Diz se a página saiu do alto e qual seção do menu está na tela. Mede já na
 * montagem: quem recarrega no meio da página (o navegador devolve a rolagem)
 * não vê a barra transparente piscar sobre uma seção branca, nem o menu sem
 * a seção marcada.
 */
function useRolagem(ids: readonly string[]) {
  const [rolou, setRolou] = useState(() => window.scrollY > 0);
  const [secaoAtual, setSecaoAtual] = useState<string | null>(null);

  useEffect(() => {
    const medir = () => {
      setRolou(window.scrollY > 0);
      setSecaoAtual(secaoNaLinha(ids));
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, [ids]);

  return { rolou, secaoAtual };
}

/**
 * O topo fixo da landing (spec de 22/12/2026): logo, as quatro seções e o
 * "Entrar", sempre no alto da tela.
 *
 * É `fixed`, e não `sticky`, para morar dentro do `<header>` do topo sem
 * depender do tamanho dele: assim os marcos da página não mudam. No alto da
 * página a barra é transparente e se confunde com o degradê do topo; depois
 * de rolar fica azul-escuro sólido com sombra, para não sumir sobre as
 * seções brancas.
 *
 * Abaixo de `md` (768px) as seções vão para o menu ☰, que abre logo abaixo
 * da barra e fecha ao tocar numa seção, no ✕, com Esc ou ao tocar fora da
 * barra. O "Entrar" continua à vista. Decidido em 22/12/2026.
 */
export function BarraDoTopo() {
  const { rolou, secaoAtual } = useRolagem(IDS_DO_MENU);
  const [menuAberto, setMenuAberto] = useState(false);
  const barra = useRef<HTMLDivElement>(null);
  const botaoDoMenu = useRef<HTMLButtonElement>(null);
  const idDoPainel = useId();

  useEffect(() => {
    if (!menuAberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuAberto(false);
      botaoDoMenu.current?.focus();
    };
    // Tocar fora da barra (o painel mora dentro dela) fecha o menu, sem
    // mexer no foco: o toque segue para o que estiver embaixo.
    const aoTocar = (e: PointerEvent) => {
      if (!barra.current?.contains(e.target as Node)) setMenuAberto(false);
    };
    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("pointerdown", aoTocar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("pointerdown", aoTocar);
    };
  }, [menuAberto]);

  return (
    <div
      ref={barra}
      data-testid="barra-do-topo"
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] motion-reduce:transition-none",
        rolou || menuAberto ? "bg-hs-navy shadow-[0_2px_12px_rgba(0,0,0,0.25)]" : "bg-transparent"
      )}
    >
      <div className={cn(LARGURA, ALTURA_DA_BARRA, "flex items-center justify-between gap-4")}>
        {/* 359×220 é o tamanho do arquivo; a altura na tela vem da classe. */}
        <img
          src={IMAGENS.logoBranco}
          alt="Health & Safety"
          width={359}
          height={220}
          className="h-8 w-auto sm:h-[38px]"
        />

        <nav aria-label="Seções da página" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {MENU_DA_LANDING.map(({ id, rotulo }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={secaoAtual === id ? "location" : undefined}
                  className={cn(
                    "relative rounded-md px-3 py-2 text-[15px] font-semibold hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    secaoAtual === id
                      ? "text-white after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:rounded-full after:bg-hs-sky"
                      : "text-hs-haze"
                  )}
                >
                  {rotulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link to="/login" className={BOTAO_PRINCIPAL_COMPACTO}>
            Entrar
          </Link>
          <button
            ref={botaoDoMenu}
            type="button"
            aria-label="Menu"
            aria-expanded={menuAberto}
            aria-controls={idDoPainel}
            onClick={() => setMenuAberto((aberto) => !aberto)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:hidden"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              {menuAberto ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Só existe com o menu aberto, e sem classe de display além de
          `md:hidden`: se a janela alargar com ele aberto, ele some. Numa tela
          baixa (zoom alto) rola por dentro, para nenhuma seção ficar fora. */}
      {menuAberto && (
        <nav
          id={idDoPainel}
          aria-label="Seções da página"
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-60px)] overflow-y-auto overscroll-contain border-t border-white/10 bg-hs-navy shadow-[0_8px_16px_rgba(0,0,0,0.25)] md:hidden"
        >
          <ul>
            {MENU_DA_LANDING.map(({ id, rotulo }) => (
              <li key={id} className="border-b border-white/10 last:border-b-0">
                <a
                  href={`#${id}`}
                  aria-current={secaoAtual === id ? "location" : undefined}
                  onClick={() => setMenuAberto(false)}
                  className={cn(
                    "relative block px-[18px] py-4 text-[17px] font-semibold hover:bg-white/10 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white",
                    // A seção marcada ganha um traço do lado, e não só a cor.
                    secaoAtual === id
                      ? "text-hs-sky before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-hs-sky"
                      : "text-white"
                  )}
                >
                  {rotulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
