import { useEffect, useState } from "react";
import { BARALHO } from "./conteudo";

/**
 * GUARDADO E DESLIGADO: protótipo de 23/12/2026. No mesmo dia ficou decidido
 * manter a foto parada na capa, e o leque ficou guardado para usar depois. O
 * Topo.tsx não usa este componente; como religar está no comentário de lá.
 *
 * As fotos da capa num leque, como cartas
 * de baralho. Uma na frente e duas de cada lado, aparecendo por trás. Passa
 * sozinho; para com o mouse em cima, com o foco dentro ou no botão de pausar.
 * Quem pede menos movimento no sistema vê o leque parado.
 */
const INTERVALO_MS = 4000;

/** Posição de cada carta em relação à da frente: 0, 1 e 2 à direita, -1 e -2 à esquerda. */
const DESLOCAMENTO = [0, 1, 2, -2, -1];

const ESTILO_POR_DISTANCIA = [
  { dx: 0, giro: 0, escala: 1, brilho: 1, z: 30 },
  { dx: 24, giro: 5, escala: 0.9, brilho: 0.7, z: 20 },
  { dx: 42, giro: 9, escala: 0.8, brilho: 0.5, z: 10 },
];

function useMenosMovimento() {
  const [menos, setMenos] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const mudou = () => setMenos(mq.matches);
    mq.addEventListener("change", mudou);
    return () => mq.removeEventListener("change", mudou);
  }, []);
  return menos;
}

export function Baralho({ className }: { className?: string }) {
  const [frente, setFrente] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [emCima, setEmCima] = useState(false);
  const menosMovimento = useMenosMovimento();
  const total = BARALHO.length;
  const passando = !pausado && !emCima && !menosMovimento;

  useEffect(() => {
    if (!passando) return;
    const id = window.setInterval(() => setFrente((f) => (f + 1) % total), INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [passando, total]);

  return (
    <div
      className={className}
      onMouseEnter={() => setEmCima(true)}
      onMouseLeave={() => setEmCima(false)}
      onFocus={() => setEmCima(true)}
      onBlur={() => setEmCima(false)}
    >
      <div className="relative aspect-[4/3.4] w-full">
        {BARALHO.map((foto, i) => {
          const desloc = DESLOCAMENTO[(i - frente + total) % total];
          const lado = Math.sign(desloc);
          const e = ESTILO_POR_DISTANCIA[Math.abs(desloc)];
          const naFrente = desloc === 0;
          return (
            <div
              key={foto.arquivo}
              aria-hidden={naFrente ? undefined : true}
              onClick={naFrente ? undefined : () => setFrente(i)}
              className={
                "absolute left-1/2 top-[7%] h-[86%] aspect-[3/4] overflow-hidden rounded-[18px] " +
                "shadow-[0_30px_60px_rgba(0,0,0,0.45)] ring-1 ring-white/10 " +
                (menosMovimento ? "" : "transition-[transform,filter] duration-700 ease-out ") +
                (naFrente ? "" : "cursor-pointer")
              }
              style={{
                zIndex: e.z,
                transformOrigin: "50% 100%",
                transform: `translateX(calc(-50% + ${lado * e.dx}%)) rotate(${lado * e.giro}deg) scale(${e.escala})`,
                filter: `brightness(${e.brilho})`,
              }}
            >
              {/* "inteira": a foto deitada aparece toda, sobre ela mesma desfocada. */}
              {foto.inteira && (
                <img
                  src={foto.arquivo}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="absolute inset-0 h-full w-full scale-125 object-cover blur-xl brightness-75"
                  draggable={false}
                />
              )}
              <img
                src={foto.arquivo}
                alt={naFrente ? foto.alt : ""}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "low"}
                className={
                  foto.inteira
                    ? "absolute top-1/2 h-auto max-w-none -translate-y-1/2"
                    : "h-full w-full object-cover"
                }
                style={
                  foto.inteira
                    ? { width: `${foto.largura}%`, left: `-${foto.esquerda}%` }
                    : {
                        objectPosition: foto.posicao,
                        transform: `scale(${foto.zoom})`,
                        transformOrigin: foto.origem,
                      }
                }
                draggable={false}
              />
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setPausado((p) => !p)}
          aria-label={pausado ? "Voltar a passar as fotos" : "Pausar as fotos"}
          className="absolute bottom-1 right-1 z-40 inline-flex h-9 w-9 items-center justify-center rounded-full bg-hs-navy/80 text-white ring-1 ring-white/30 hover:bg-hs-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {pausado ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
