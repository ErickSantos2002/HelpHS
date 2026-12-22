import { SECOES, VIDEOS } from "./conteudo";
import { LARGURA, SECAO } from "./layout";
import { Titulo } from "./Titulo";
import { Video } from "./Video";

/**
 * Seção 10: os 4 vídeos (P6), duas por linha no celular. Cada miniatura só
 * vira player no clique (`Video.tsx`).
 */
export function VideosEmAcao() {
  return (
    <section aria-labelledby="videos-titulo" className={`bg-hs-mist ${SECAO}`}>
      <div className={LARGURA}>
        <Titulo
          id="videos-titulo"
          rotulo={SECOES.videos.rotulo}
          titulo={SECOES.videos.titulo}
          apoio={SECOES.videos.apoio}
        />
        <ul className="mt-10 grid grid-cols-2 items-start gap-[18px] lg:grid-cols-4">
          {VIDEOS.map((v) => (
            <li key={v.id}>
              <Video id={v.id} titulo={v.titulo} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
