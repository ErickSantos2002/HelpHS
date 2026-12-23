import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { BarraDoTopo } from "./BarraDoTopo";
import { IMAGENS, TOPO } from "./conteudo";
import { BOTAO_PRINCIPAL, DEGRADE_TOPO, ESPACO_DA_BARRA, LARGURA } from "./layout";

/**
 * Seção 1: o topo, com os dois caminhos para o login.
 *
 * O logo e o "Entrar" ficam na `BarraDoTopo`, fixa no alto da tela; o topo
 * abre em cima o espaço da altura dela.
 *
 * "Abrir um chamado" passa pelo login com `from = /tickets/new`: o
 * `LoginPage` já devolve a pessoa para o `from` depois de entrar.
 */
export function Topo() {
  return (
    <header className={cn(DEGRADE_TOPO, ESPACO_DA_BARRA, "pb-16 text-white lg:pb-24")}>
      <BarraDoTopo />
      <div className={LARGURA}>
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

          {/*
            LEQUE DE FOTOS: GUARDADO E DESLIGADO. Protótipo de 23/12/2026; no mesmo
            dia ficou decidido manter a foto parada. Está pronto em `Baralho.tsx`, com
            as cartas em `BARALHO` (conteudo.ts) e as fotos em public/landing/baralho/.
            Para religar: pôr `lg:hidden` nesta <img> e, logo abaixo dela,
            `<Baralho className="hidden lg:block" />`. No celular a foto continua esta.
            Ao religar, fechar a versão final com testes (fotos com width/height e
            cartas pelo teclado).
          */}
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
