import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { IMAGENS, MENU_DA_LANDING } from "./conteudo";
import { ALTURA_DA_BARRA, BOTAO_PRINCIPAL, LARGURA } from "./layout";

/**
 * Diz se a página saiu do alto. Lê a posição já na primeira renderização:
 * quem recarrega no meio da página (o navegador devolve a rolagem) não vê a
 * barra transparente piscar sobre uma seção branca.
 */
function useRolagem() {
  const [rolou, setRolou] = useState(() => window.scrollY > 0);

  useEffect(() => {
    const medir = () => setRolou(window.scrollY > 0);
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, []);

  return { rolou };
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
 * da barra e fecha ao tocar numa seção, no ✕ ou com Esc. O "Entrar" continua
 * à vista. Decidido em 22/12/2026.
 */
export function BarraDoTopo() {
  const { rolou } = useRolagem();
  const [menuAberto, setMenuAberto] = useState(false);
  const botaoDoMenu = useRef<HTMLButtonElement>(null);
  const idDoPainel = useId();

  useEffect(() => {
    if (!menuAberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuAberto(false);
      botaoDoMenu.current?.focus();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [menuAberto]);

  return (
    <div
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

        <nav aria-label="Seções da página">
          <ul className="hidden items-center gap-1 md:flex">
            {MENU_DA_LANDING.map(({ id, rotulo }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="rounded-md px-3 py-2 text-[15px] font-semibold text-hs-haze hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {rotulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link to="/login" className={cn(BOTAO_PRINCIPAL, "px-5 py-2.5 text-[15px]")}>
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
          `md:hidden`: se a janela alargar com ele aberto, ele some. */}
      {menuAberto && (
        <nav
          id={idDoPainel}
          aria-label="Seções da página"
          className="absolute inset-x-0 top-full border-t border-white/10 bg-hs-navy shadow-[0_8px_16px_rgba(0,0,0,0.25)] md:hidden"
        >
          <ul>
            {MENU_DA_LANDING.map(({ id, rotulo }) => (
              <li key={id} className="border-b border-white/10 last:border-b-0">
                <a
                  href={`#${id}`}
                  onClick={() => setMenuAberto(false)}
                  className="block px-[18px] py-4 text-[17px] font-semibold text-white hover:bg-white/10 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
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
