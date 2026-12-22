import { cn } from "../../lib/utils";
import { COLUNA } from "./layout";

/** Rótulo, `<h2>` e linha de apoio de uma seção, centralizados na coluna de texto. */
export function Titulo({
  id,
  rotulo,
  titulo,
  apoio,
  className,
}: {
  /** Vai no `<h2>`, para a seção apontar para ele com `aria-labelledby`. */
  id: string;
  rotulo: string;
  titulo: string;
  apoio?: string;
  className?: string;
}) {
  return (
    <div className={cn(COLUNA, "text-center", className)}>
      <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-hs-blue">{rotulo}</p>
      <h2
        id={id}
        className="mt-3 text-[26px] font-extrabold text-hs-ink leading-[1.2] tracking-[-0.01em] md:text-[32px] lg:text-[36px]"
      >
        {titulo}
      </h2>
      {apoio && <p className="mt-3.5 text-lg text-hs-muted">{apoio}</p>}
    </div>
  );
}
