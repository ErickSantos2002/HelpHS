import { NUMEROS } from "./conteudo";
import { LARGURA } from "./layout";

/**
 * Seção 3: os números fixos da empresa (P3) e, desde 23/12/2026, a nota do
 * formulário de avaliação dos clientes. Os números do próprio Help só entram
 * quando houver volume.
 */
export function Numeros() {
  return (
    <section aria-label="A Health & Safety em números" className="bg-white py-16">
      <ul
        className={`${LARGURA} grid gap-7 text-center sm:grid-cols-2 sm:gap-6 lg:grid-cols-4 lg:gap-4`}
      >
        {NUMEROS.map((n) => (
          <li key={n.valor}>
            <strong className="block text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] text-hs-navy md:text-[46px] lg:text-[40px]">
              {n.valor}
            </strong>{" "}
            <span className="text-hs-muted">{n.rotulo}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
