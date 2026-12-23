const FORMATO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** Quanto da estrela `i` (de 0 a 4) a nota pinta, em %. Cada estrela vale 2 pontos. */
function pintado(nota: number, i: number) {
  return Math.round(Math.min(Math.max(nota / 2 - i, 0), 1) * 100);
}

function Estrela({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  );
}

/**
 * A nota do depoimento, de 0 a 10, em cinco estrelas e com o número ao lado
 * (decidido em 23/12/2026). Com notas acima de 9, as estrelas ficam quase
 * iguais, e é o número que mostra a diferença. O leitor de tela ouve só
 * "Nota 9,6 de 10".
 */
export function NotaEmEstrelas({ nota }: { nota: number }) {
  const texto = FORMATO.format(nota);
  return (
    <p data-nota className="mb-4 flex items-center justify-center gap-2 lg:justify-start">
      <span className="sr-only">Nota {texto} de 10</span>
      <span aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} data-estrela className="relative block h-5 w-5">
            <Estrela className="absolute inset-0 h-full w-full text-hs-line" />
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: `${pintado(nota, i)}%` }}
            >
              <Estrela className="h-5 w-5 max-w-none text-hs-estrela" />
            </span>
          </span>
        ))}
      </span>
      <span aria-hidden="true" className="font-bold text-hs-ink">
        {texto}
      </span>
    </p>
  );
}
