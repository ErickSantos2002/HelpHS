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
  /** Classes da região (a moldura que não anda), como as bordas que esmaecem. */
  className?: string;
  /**
   * Classes do trilho, o elemento que anda. O fundo dos logos vai aqui: a
   * animação faz do trilho um grupo isolado, e o `mix-blend-multiply` só some
   * com o branco de um logo se o fundo estiver dentro desse grupo.
   */
  trilhoClassName?: string;
  /** O espaço depois de cada item, como `padding` (ver abaixo). */
  espacoClassName?: string;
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
export function Faixa<T>({
  itens,
  chave,
  renderItem,
  rotulo,
  animacao,
  className,
  trilhoClassName,
  espacoClassName = "pr-10 md:pr-14",
}: FaixaProps<T>) {
  const [pausada, setPausada] = useState(false);

  const lista = (copia: boolean) => (
    <ul
      aria-hidden={copia ? "true" : undefined}
      className={cn("flex shrink-0 items-center", copia && "motion-reduce:hidden")}
    >
      {itens.map((item) => (
        <li key={chave(item)} className={cn("shrink-0", espacoClassName)}>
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
      onKeyDown={(e) => {
        // O mesmo que o toque, pelo teclado: o foco já pausa, e assim a faixa
        // continua parada depois que o foco sai.
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setPausada((p) => !p);
        }
      }}
      className={cn(
        "group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue",
        "motion-reduce:overflow-x-auto",
        className
      )}
    >
      <div
        className={cn(
          "flex w-max",
          animacao,
          // A pausa do mouse só onde existe mouse: na tela de toque o hover
          // gruda depois do toque e seguraria a faixa parada no segundo toque.
          "[@media(hover:hover)]:group-hover:[animation-play-state:paused] group-focus-visible:[animation-play-state:paused]",
          "motion-reduce:animate-none",
          trilhoClassName
        )}
        style={pausada ? { animationPlayState: "paused" } : undefined}
      >
        {lista(false)}
        {lista(true)}
      </div>
    </div>
  );
}
