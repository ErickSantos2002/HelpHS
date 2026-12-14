import { Link } from "react-router-dom";

/**
 * O texto da caixa de aceite: os Termos de Uso e a Política de Privacidade
 * vigentes, com o link para cada um.
 *
 * É o texto do cadastro público, e saiu de lá para o perfil usar O MESMO, sem
 * uma segunda redação (#2751, opção B). Os dois caminhos gravam a mesma coisa:
 * um aceite com as revisões vigentes da Política e dos Termos. Mudar estas
 * palavras é mudar o que a pessoa declara nos dois lugares.
 */
export function TextoDoAceite() {
  return (
    <span className="text-xs leading-relaxed text-conteudo-muted">
      Li e aceito os{" "}
      <Link
        to="/termos"
        target="_blank"
        rel="noopener noreferrer"
        className="text-conteudo-link hover:underline"
        onClick={(e) => e.stopPropagation()}
      >
        termos de uso
      </Link>{" "}
      e a{" "}
      <Link
        to="/privacidade"
        target="_blank"
        rel="noopener noreferrer"
        className="text-conteudo-link hover:underline"
        /* Sem isto, clicar no link marcaria a caixa: ele vive dentro
           do <label>, e o clique borbulharia até o input. */
        onClick={(e) => e.stopPropagation()}
      >
        política de privacidade
      </Link>
      , incluindo o tratamento dos meus dados conforme a LGPD.
    </span>
  );
}
