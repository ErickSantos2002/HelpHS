import { Link } from "react-router-dom";
import { IMAGENS, RODAPE, SITE_HS_URL } from "./conteudo";
import { LARGURA } from "./layout";
import { LinkExterno } from "./LinkExterno";

const LINK =
  "rounded text-white hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/**
 * Seção 15: o rodapé.
 *
 * **Sem endereço, de propósito:** a LP do Phoebus mostra o de Recife, mas a
 * regra da Helô é nunca dar endereço, para que nenhum aparelho seja enviado
 * sem passar pelo técnico. Os títulos das colunas não são `<h2>`, para não
 * entrar na lista de títulos das seções.
 */
export function Rodape() {
  return (
    <footer className="bg-hs-footer pb-8 pt-12 text-sm text-hs-line">
      <div className={LARGURA}>
        <div className="flex flex-wrap items-start justify-between gap-7 [&_p]:mb-1.5">
          <div>
            <img
              src={IMAGENS.logoBranco}
              alt="Health & Safety"
              width={359}
              height={220}
              loading="lazy"
              className="mb-3 h-[34px] w-auto"
            />
            <p>{RODAPE.assinatura}</p>
          </div>
          <div>
            <p>
              <strong className="text-white">Atendimento</strong>
            </p>
            <p>{RODAPE.whatsapp}</p>
            <p>{RODAPE.email}</p>
            <p>{RODAPE.horario}</p>
          </div>
          <div>
            <p>
              <strong className="text-white">Health &amp; Safety</strong>
            </p>
            <p>
              <LinkExterno href={SITE_HS_URL} className={LINK}>
                healthsafety.com.br
              </LinkExterno>
            </p>
            <p>{RODAPE.instagram}</p>
            <p>{RODAPE.youtube}</p>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap justify-between gap-x-5 gap-y-2 border-t border-white/10 pt-5">
          <span>© {new Date().getFullYear()} Health &amp; Safety · HelpHS</span>
          <span>
            <Link to="/privacidade" className={LINK}>
              Política de Privacidade
            </Link>
            {" · "}
            <Link to="/termos" className={LINK}>
              Termos de Uso
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
