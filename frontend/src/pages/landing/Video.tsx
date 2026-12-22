import { useEffect, useRef, useState } from "react";
import { miniaturaDoVideo } from "./conteudo";

interface VideoProps {
  id: string;
  titulo: string;
}

/**
 * Miniatura que vira player no clique (spec, "Vídeos: nada sai para o
 * Google antes do clique").
 *
 * Antes do clique, a miniatura é uma cópia local, e a página não faz pedido
 * nenhum ao YouTube nem ao Google. O iframe é do `youtube-nocookie.com` e
 * só nasce no clique. O foco vai para ele, para não ficar perdido no `body`
 * quando o botão some.
 */
export function Video({ id, titulo }: VideoProps) {
  const [tocando, setTocando] = useState(false);
  const player = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (tocando) player.current?.focus();
  }, [tocando]);

  return (
    <figure>
      {/* O anel de foco fica na moldura: o overflow-hidden dos cantos cortava o
          anel do botão e o contorno do iframe. */}
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-hs-blue">
        {tocando ? (
          <iframe
            ref={player}
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={titulo}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 h-full w-full focus-visible:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setTocando(true)}
            aria-label={`Assistir: ${titulo}`}
            className="group absolute inset-0 focus-visible:outline-none"
          >
            <img
              src={miniaturaDoVideo(id)}
              alt=""
              width={480}
              height={360}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-hs-navy/85 text-white transition-transform group-hover:scale-110">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-3 text-sm font-semibold text-hs-ink">{titulo}</figcaption>
    </figure>
  );
}
