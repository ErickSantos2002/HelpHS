/**
 * Nome de pessoa encurtado para caber onde o espaço é pouco — o cabeçalho da
 * mensagem no chat, o aviso de anexo, o cartão do quadro de chamados.
 *
 * O nome completo continua existindo: quem chama põe ele no `title`, para
 * aparecer ao passar o mouse.
 */

/**
 * As partículas que ligam sobrenomes. Ficam de fora do nome curto: "Maria da
 * Silva" vira "Maria Silva", e não "Maria da".
 */
const PARTICULAS = new Set(["da", "das", "de", "di", "do", "dos", "du", "e", "d'"]);

function palavras(nome: string | null | undefined): string[] {
  return (nome ?? "").trim().split(/\s+/).filter(Boolean);
}

/**
 * A conta anonimizada (LGPD) vira "Usuário Anonimizado 1a2b3c4d" no backend
 * (`routers/users.py`). O código do fim é o que separa uma conta anonimizada da
 * outra numa conversa antiga, e por isso esse nome nunca é encurtado.
 */
const ANONIMIZADO = /^Usuário Anonimizado\s/;

/** O primeiro nome e o segundo, pulando as partículas: "Emanuele Stefane". */
export function nomeCurto(nome: string | null | undefined): string {
  if (nome && ANONIMIZADO.test(nome.trim())) return nome.trim();
  const [primeiro, ...resto] = palavras(nome);
  if (!primeiro) return "";
  const segundo = resto.find((p) => !PARTICULAS.has(p.toLowerCase()));
  return segundo ? `${primeiro} ${segundo}` : primeiro;
}

/** Só o primeiro nome: "Emanuele". */
export function primeiroNome(nome: string | null | undefined): string {
  return palavras(nome)[0] ?? "";
}
