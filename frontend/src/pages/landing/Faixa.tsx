import { useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";

interface FaixaProps<T> {
  itens: readonly T[];
  chave: (item: T) => string;
  /** `copia` é `true` na segunda volta da lista: imagem ali leva `alt=""`. */
  renderItem: (item: T, copia: boolean) => ReactNode;
  /** Nome da região para o leitor de tela. */
  rotulo: string;
  animacao: "animate-faixa-logos" | "animate-faixa-aparelhos";
  /** Fundo da faixa. Os logos precisam do fundo da seção: o `mix-blend-multiply` só some com o branco deles se a faixa tiver esse fundo, porque a animação cria um grupo isolado. */
  className?: string;
}

/**
 * A faixa que passa sozinha (logos e aparelhos). Usa só CSS: a lista entra
 * duas vezes, e o keyframe `faixa` anda até -50%, que é uma cópia exata.
 *
 * Pausa ao passar o mouse, ao focar a faixa pelo teclado e num toque (outro
 * toque retoma). Para quem pede menos movimento, a faixa fica parada, a
 * cópia some e a lista rola de lado com o dedo ou a barra.
 *
 * O espaço entre os itens vai como `padding` de cada item, e não como `gap`
 * entre as listas. Assim as duas cópias medem exatamente o mesmo e o -50%
 * cai na emenda.
 */
export function Faixa<T>({ itens, chave, renderItem, rotulo, animacao, className }: FaixaProps<T>) {
  const [pausada, setPausada] = useState(false);

  const lista = (copia: boolean) => (
    <ul
      aria-hidden={copia ? "true" : undefined}
      className={cn("flex shrink-0 items-center", copia && "motion-reduce:hidden")}
    >
      {itens.map((item) => (
        <li key={chave(item)} className="shrink-0 pr-10 md:pr-14">
          {renderItem(item, copia)}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      role="region"
      aria-label={rotulo}
      tabIndex={0}
      onClick={() => setPausada((p) => !p)}
      className={cn(
        "group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue",
        "motion-reduce:overflow-x-auto",
        className,
      )}
    >
      <div
        className={cn(
          "flex w-max",
          animacao,
          "group-hover:[animation-play-state:paused] group-focus-visible:[animation-play-state:paused]",
          "motion-reduce:animate-none",
        )}
        style={pausada ? { animationPlayState: "paused" } : undefined}
      >
        {lista(false)}
        {lista(true)}
      </div>
    </div>
  );
}
