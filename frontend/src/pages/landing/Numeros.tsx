import { NUMEROS } from "./conteudo";
import { LARGURA } from "./layout";

/**
 * Seção 3: os números fixos da empresa (P3). Os números reais do Help e o
 * CSAT só entram quando houver volume.
 */
export function Numeros() {
  return (
    <section aria-label="A Health & Safety em números" className="bg-white py-16">
      <ul className={`${LARGURA} grid gap-7 text-center sm:grid-cols-3 sm:gap-6`}>
        {NUMEROS.map((n) => (
          <li key={n.valor}>
            <strong className="block text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] text-hs-navy md:text-[46px]">
              {n.valor}
            </strong>{" "}
            <span className="text-hs-muted">{n.rotulo}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
