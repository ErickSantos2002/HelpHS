import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { Check } from "./Check";
import { CHAMADA_FINAL } from "./conteudo";
import { BOTAO_BRANCO, COLUNA, DEGRADE_FINAL, SECAO } from "./layout";

/** Seção 14: a chamada final, no azul-escuro do topo, com o segundo "Entrar". */
export function ChamadaFinal() {
  return (
    <section
      aria-labelledby="chamada-final-titulo"
      className={cn(DEGRADE_FINAL, SECAO, "text-center text-white")}
    >
      <div className={`${COLUNA} px-[18px]`}>
        <h2
          id="chamada-final-titulo"
          className="text-[26px] font-extrabold text-white leading-[1.2] tracking-[-0.01em] md:text-[32px] lg:text-[36px]"
        >
          {CHAMADA_FINAL.titulo}
        </h2>
        <p className="mt-3.5 text-lg text-hs-haze">{CHAMADA_FINAL.texto}</p>
        <ul className="mt-6 flex flex-wrap justify-center gap-x-7 gap-y-2.5">
          {CHAMADA_FINAL.checks.map((item) => (
            <li key={item} className="inline-flex items-center gap-2 text-hs-haze">
              <Check className="h-[18px] w-[18px]" />
              {item}
            </li>
          ))}
        </ul>
        <Link to="/login" className={`${BOTAO_BRANCO} mt-8`}>
          Entrar
        </Link>
      </div>
    </section>
  );
}
