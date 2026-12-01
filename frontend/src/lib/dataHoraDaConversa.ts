/**
 * Data e hora na conversa do chamado (TaskHS #2747).
 *
 * ── O que mudou ───────────────────────────────────────────────────────
 *
 * A bolha mostrava só "14:03". Numa conversa que atravessa dias, "14:03" não
 * diz de QUAL dia — e um chamado reaberto semanas depois ficava com duas falas
 * "14:03" sem nada que as separasse. Agora cada item diz o dia e a hora
 * ("30/11/2026 às 14:03"), e a lista ganha um separador por extenso
 * ("30 de novembro de 2026") quando o dia muda.
 *
 * ── O fuso ────────────────────────────────────────────────────────────
 *
 * O dia e a hora são os da JORNADA do chamado: `ticket.expediente.fuso`, que o
 * backend manda no contrato — o mesmo fuso em que o vencimento do SLA é
 * escrito (`textoDoVencimento`). Sem ele, ou com um nome que o navegador não
 * conhece, vale o fuso de quem olha (`fusoDoNavegador`). Nenhum literal de
 * fuso nasce aqui.
 *
 * Um fuso só, resolvido uma vez, para tudo: a hora da bolha, o dia do
 * separador, o evento de anexo, a Helô e o sistema. Se a hora usasse um fuso e
 * o separador outro, a fala das 23h30 de Recife cairia sob o separador do dia
 * seguinte (já é dia seguinte em UTC).
 *
 * ── O que isto NÃO faz ────────────────────────────────────────────────
 *
 * - Não muda o `created_at`: só o lê. A conversão de UTC é uma só, a do `Intl`.
 * - Não inventa data. Instante ausente ou inválido devolve `null`, e quem
 *   desenha não escreve data nenhuma — nem "Invalid Date", nem a hora de agora.
 * - O primeiro separador marca o começo do que foi CARREGADO, não do chamado:
 *   a conversa traz as últimas mensagens, e o histórico completo é o CHAT-03.
 */

import { fusoDoNavegador } from "./agenda";

const fusosValidos = new Map<string, boolean>();

function fusoValido(fuso: string): boolean {
  let valido = fusosValidos.get(fuso);
  if (valido === undefined) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: fuso });
      valido = true;
    } catch {
      valido = false;
    }
    fusosValidos.set(fuso, valido);
  }
  return valido;
}

/** O fuso da conversa: o da jornada do chamado, ou o de quem olha. */
export function fusoDaConversa(fusoDoChamado: string | null | undefined): string {
  const fuso = fusoDoChamado?.trim();
  return fuso && fusoValido(fuso) ? fuso : fusoDoNavegador();
}

/** O instante, ou `null` se o texto não é uma data de verdade. */
function instante(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Os dois formatadores de um fuso, construídos uma vez só.
 *
 * Construir um `Intl.DateTimeFormat` custa caro, e o painel refaz a lista a
 * cada tecla digitada: com 100 itens, ~92 ms por render sem isto, ~5 ms com
 * (medido no Node 24). A chave é o fuso — há um por conversa.
 */
const formatos = new Map<string, { partes: Intl.DateTimeFormat; dia: Intl.DateTimeFormat }>();

function formatosDo(fuso: string) {
  let f = formatos.get(fuso);
  if (!f) {
    f = {
      partes: new Intl.DateTimeFormat("pt-BR", {
        timeZone: fuso,
        // `h23` e não o padrão: alguns motores devolvem "24" para meia-noite.
        hourCycle: "h23",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      dia: new Intl.DateTimeFormat("pt-BR", {
        timeZone: fuso,
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    };
    formatos.set(fuso, f);
  }
  return f;
}

function partes(d: Date, fuso: string): Record<string, string> {
  const valor: Record<string, string> = {};
  for (const p of formatosDo(fuso).partes.formatToParts(d)) valor[p.type] = p.value;
  return valor;
}

/**
 * O instante para ORDENAR a conversa: sem data válida, vai para o fim.
 *
 * `NaN` num comparador de `sort` não é transitivo — a ordem dos itens VÁLIDOS
 * ao redor sairia embaralhada, e o mesmo dia ganharia dois separadores. No fim,
 * o item sem data continua visível e não abre nem fecha dia de ninguém.
 */
export function instanteParaOrdenar(iso: string | null | undefined): number {
  return instante(iso)?.getTime() ?? Number.POSITIVE_INFINITY;
}

/** "30/11/2026 às 14:03", no fuso pedido — ou `null` sem data válida. */
export function dataHoraDaMensagem(iso: string | null | undefined, fuso: string): string | null {
  const d = instante(iso);
  if (!d) return null;
  const v = partes(d, fuso);
  return `${v.day}/${v.month}/${v.year} às ${v.hour}:${v.minute}`;
}

/** O dia civil no fuso pedido, `AAAA-MM-DD` — compara como texto. */
export function chaveDoDiaNaConversa(iso: string | null | undefined, fuso: string): string | null {
  const d = instante(iso);
  if (!d) return null;
  const v = partes(d, fuso);
  return `${v.year}-${v.month}-${v.day}`;
}

/** "30 de novembro de 2026", sempre por extenso — sem "Hoje" nem "Ontem". */
export function rotuloDoDia(iso: string | null | undefined, fuso: string): string | null {
  const d = instante(iso);
  if (!d) return null;
  return formatosDo(fuso).dia.format(d);
}

export interface SeparadorDeDia {
  tipo: "dia";
  /** `AAAA-MM-DD` no fuso da conversa. */
  chave: string;
  rotulo: string;
}

/**
 * Intercala um separador antes do primeiro item de cada dia.
 *
 * Os itens já chegam na ordem do tempo — aqui só se lê essa ordem. Item sem
 * data válida não abre dia nem fecha: fica onde está, sob o separador anterior.
 */
export function comSeparadoresDeDia<T>(
  itens: readonly T[],
  quando: (item: T) => string | null | undefined,
  fuso: string
): Array<T | SeparadorDeDia> {
  const saida: Array<T | SeparadorDeDia> = [];
  let diaAtual: string | null = null;
  for (const item of itens) {
    const iso = quando(item);
    const chave = chaveDoDiaNaConversa(iso, fuso);
    if (chave !== null && chave !== diaAtual) {
      saida.push({ tipo: "dia", chave, rotulo: rotuloDoDia(iso, fuso) as string });
      diaAtual = chave;
    }
    saida.push(item);
  }
  return saida;
}
