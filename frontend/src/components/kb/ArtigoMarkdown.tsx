import { renderMarkdown } from "../../lib/markdown";
import { cn } from "../../lib/utils";

/**
 * O corpo de um artigo da Base de Conhecimento, em markdown, já formatado.
 *
 * É o mesmo componente na página do artigo, na leitura em tela cheia e na
 * pré-visualização do editor. Antes, cada tela tinha o seu bloco de classes
 * `prose-*`, e nenhuma delas gerava CSS: o `@tailwindcss/typography` não estava
 * instalado, e o artigo saía sem títulos, listas nem negrito visíveis. Com um
 * componente só, o autor vê na prévia exatamente o que o cliente vai ver.
 *
 * As cores e os detalhes (link sem sublinhado, código com fundo) moram no
 * `typography` do `tailwind.config.js`, apontados para os tokens, e por isso
 * acertam os dois temas sem `prose-invert`.
 *
 * A sanitização é do `renderMarkdown`, o ponto único dela no sistema.
 */
export interface ArtigoMarkdownProps {
  content: string;
  /** `compacto` na página e na prévia; `leitura` na tela cheia, com letra maior. */
  tamanho?: "compacto" | "leitura";
  className?: string;
}

export function ArtigoMarkdown({
  content,
  tamanho = "compacto",
  className,
}: ArtigoMarkdownProps) {
  return (
    <div
      className={cn(
        "prose max-w-none [overflow-wrap:anywhere] [word-break:break-word]",
        tamanho === "leitura" ? "prose-base" : "prose-sm",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
    />
  );
}
