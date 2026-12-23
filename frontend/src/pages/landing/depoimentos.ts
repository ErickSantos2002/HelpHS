/**
 * Quais depoimentos a landing mostra, e se mostra (spec de 21/12/2026,
 * "Depoimentos: exemplo nunca vai para a produção").
 *
 * - Com depoimento real cadastrado, aparecem os reais, em qualquer lugar.
 * - Sem depoimento real, os de EXEMPLO só aparecem na homologação e na
 *   máquina local.
 * - Em qualquer outro host, a seção não existe.
 *
 * A pergunta é "é ambiente de teste?", e nunca "é produção?". Assim, um
 * domínio novo da produção cai do lado seguro.
 */

/**
 * Cada depoimento junta o que as pessoas de uma empresa escreveram nas
 * avaliações. Por isso leva só a empresa: sem nome de quem respondeu e sem
 * cargo (decidido em 23/12/2026).
 */
export interface Depoimento {
  texto: string;
  empresa: string;
  /** De 0 a 10, como no formulário de avaliação. O card mostra em estrelas. */
  nota: number;
}

export function ehAmbienteDeTeste(host: string): boolean {
  const h = host.toLowerCase();
  return h.startsWith("homo-") || h === "localhost" || h === "127.0.0.1";
}

export function depoimentosParaExibir(
  host: string,
  reais: readonly Depoimento[],
  exemplos: readonly Depoimento[]
): { itens: readonly Depoimento[]; exemplo: boolean } | null {
  if (reais.length > 0) return { itens: reais, exemplo: false };
  if (ehAmbienteDeTeste(host)) return { itens: exemplos, exemplo: true };
  return null;
}
