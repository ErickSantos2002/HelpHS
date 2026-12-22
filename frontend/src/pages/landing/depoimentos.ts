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
export interface Depoimento {
  texto: string;
  nome: string;
  cargo: string;
  empresa: string;
}

export function ehAmbienteDeTeste(host: string): boolean {
  const h = host.toLowerCase();
  return h.startsWith("homo-") || h === "localhost" || h === "127.0.0.1";
}

export function depoimentosParaExibir(
  host: string,
  reais: readonly Depoimento[],
  exemplos: readonly Depoimento[],
): { itens: readonly Depoimento[]; exemplo: boolean } | null {
  if (reais.length > 0) return { itens: reais, exemplo: false };
  if (ehAmbienteDeTeste(host)) return { itens: exemplos, exemplo: true };
  return null;
}
