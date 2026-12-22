import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { IMAGENS, TOPO } from "./conteudo";
import { BOTAO_PRINCIPAL, DEGRADE_TOPO, LARGURA } from "./layout";

/**
 * Seção 1: o topo, com os dois caminhos para o login.
 *
 * "Abrir um chamado" passa pelo login com `from = /tickets/new`: o
 * `LoginPage` já devolve a pessoa para o `from` depois de entrar.
 */
export function Topo() {
  return (
    <header className={cn(DEGRADE_TOPO, "pb-16 text-white lg:pb-24")}>
      <div className={LARGURA}>
        <div className="flex items-center justify-between gap-4 py-[22px]">
          {/* 359×220 é o tamanho do arquivo; a altura na tela vem da classe. */}
          <img
            src={IMAGENS.logoBranco}
            alt="Health & Safety"
            width={359}
            height={220}
            className="h-8 w-auto sm:h-[38px]"
          />
          <Link to="/login" className={cn(BOTAO_PRINCIPAL, "px-5 py-2.5 text-[15px]")}>
            Entrar
          </Link>
        </div>

        <div className="grid items-center gap-9 pt-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pt-14">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-hs-sky">
              {TOPO.selo}
            </p>
            <h1 className="mt-3 text-balance text-[34px] text-white font-extrabold leading-[1.1] tracking-[-0.015em] md:text-[46px] lg:text-[54px]">
              {TOPO.titulo} <span className="mt-1.5 block text-hs-sky">{TOPO.tituloDestaque}</span>
            </h1>
            <p className="mt-5 max-w-[34em] text-[17px] leading-relaxed text-hs-haze sm:text-[19px]">
              {TOPO.apoio}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/login" state={{ from: "/tickets/new" }} className={BOTAO_PRINCIPAL}>
                Abrir um chamado
              </Link>
              <a
                href="#como-funciona"
                className="rounded-[10px] px-2 py-3.5 font-bold text-white underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Ver como funciona <span aria-hidden="true">↓</span>
              </a>
            </div>
          </div>

          {/* 1280×720 é o tamanho do arquivo (Tarefa 2): declarado para a página não pular. */}
          <img
            src={IMAGENS.topo}
            alt={TOPO.fotoAlt}
            width={1280}
            height={720}
            fetchPriority="high"
            className="aspect-[4/3.4] w-full rounded-[18px] object-cover shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
          />
        </div>
      </div>
    </header>
  );
}
