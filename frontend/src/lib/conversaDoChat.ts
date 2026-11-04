/**
 * A conversa do chat como dado: ordem, mescla e continuidade (F1-B-04b).
 *
 * Tudo aqui é função pura, de propósito. A parte difícil do chat não é desenhar
 * a bolha: é saber, depois de uma queda, se a lista na tela ainda é a conversa
 * inteira ou se tem um buraco no meio. Isso se prova com dado, sem DOM e sem
 * socket — e é por isso que mora fora do componente.
 *
 * ── A ordem é a do backend, e não "a de chegada" ──────────────────────
 *
 * O histórico vem ordenado por `(created_at, id)` (`list_messages`), e o cursor
 * `before` corta nessa mesma ordem. Se a tela ordenasse diferente — só por
 * milissegundo, por exemplo —, duas mensagens do mesmo milissegundo poderiam
 * trocar de lugar entre a página e o frame do socket, e o teste de continuidade
 * abaixo compararia coisas que não estão na mesma régua.
 *
 * Por isso o instante é lido em MICROSSEGUNDOS: o Postgres guarda µs e o
 * `Date` do JavaScript só guarda ms. E o `id` desempata como o Postgres
 * desempata `uuid`: byte a byte, que no texto em minúsculas com hífens nas
 * mesmas posições é a ordem lexicográfica da string.
 */
import type { ChatMessage, ChatMessageListResponse } from "../services/chatService";

/** O instante ISO em microssegundos desde a época; NaN se não for data. */
export function instanteEmMicros(iso: string): number {
  const fracao = /\.(\d+)/.exec(iso);
  const semFracao = fracao ? iso.replace(fracao[0], "") : iso;
  const segundos = Date.parse(semFracao);
  const micros = fracao ? Number(fracao[1].padEnd(6, "0").slice(0, 6)) : 0;
  return segundos * 1000 + micros;
}

/** A ordem da conversa: `(created_at, id)`, a mesma do backend. */
export function comparaMensagens(a: ChatMessage, b: ChatMessage): number {
  const diferenca = instanteEmMicros(a.created_at) - instanteEmMicros(b.created_at);
  if (diferenca !== 0) return diferenca;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * Junta duas listas sem repetir mensagem, na ordem da conversa.
 *
 * A versão de `novas` vence a de `atual` para o mesmo id: ela é a mais recente
 * que o servidor mandou — o link da foto é renovado, e um arquivo que virou
 * interno passa a chegar como indisponível.
 */
export function mesclaMensagens(
  atual: readonly ChatMessage[],
  novas: readonly ChatMessage[],
): ChatMessage[] {
  if (novas.length === 0) return atual as ChatMessage[];
  const porId = new Map<string, ChatMessage>();
  for (const m of atual) porId.set(m.id, m);
  for (const m of novas) porId.set(m.id, m);
  return [...porId.values()].sort(comparaMensagens);
}

/** A mais recente de uma lista já ordenada, ou nula. */
export function maisRecente(mensagens: readonly ChatMessage[]): ChatMessage | null {
  return mensagens.length > 0 ? mensagens[mensagens.length - 1] : null;
}

export interface EstadoDaConversa {
  /** Ordenadas por `(created_at, id)`, sem id repetido. */
  mensagens: ChatMessage[];
  /** Cursor para pedir a página anterior à mais antiga carregada. */
  cursor: string | null;
  temAnteriores: boolean;
  /** Já chegou ao menos uma página do histórico. */
  carregado: boolean;
}

export const CONVERSA_VAZIA: EstadoDaConversa = {
  mensagens: [],
  cursor: null,
  temAnteriores: false,
  carregado: false,
};

/**
 * Integra a página MAIS RECENTE do histórico ao que a tela já tem.
 *
 * `ancora` é a mensagem mais nova até onde a lista é sabidamente contínua — o
 * fim do trecho que a tela tinha certeza de ter inteiro antes da queda. Quem a
 * calcula é o hook, e a regra de quando ela vale mora lá.
 *
 * Três casos:
 *
 * 1. **Primeira página.** O que houver na lista são frames do socket que
 *    chegaram antes do histórico; a página entra mesclada, e não por cima. O
 *    `setMessages(res.items)` de antes apagava esses frames.
 *
 * 2. **A página alcança a âncora** (ou não há nada mais antigo). A lista
 *    continua contínua: mescla, e o cursor das páginas antigas fica como
 *    estava — quem já carregou mensagens antigas não as perde.
 *
 * 3. **A página NÃO alcança a âncora: lacuna maior que uma página.** Mesclar
 *    deixaria um buraco invisível no meio da conversa — a lista pareceria
 *    inteira e não estaria. Em vez disso, o trecho anterior à página é
 *    DESCARTADO da tela e o cursor passa a ser o da página: o que saiu volta
 *    pelo "carregar anteriores", na ordem, sem buraco.
 */
export function integraPaginaRecente(
  estado: EstadoDaConversa,
  pagina: ChatMessageListResponse,
  ancora: ChatMessage | null,
): { estado: EstadoDaConversa; lacuna: boolean } {
  const temMais = pagina.has_more ?? false;
  const cursor = pagina.next_before ?? null;

  if (!estado.carregado) {
    return {
      estado: {
        mensagens: mesclaMensagens(estado.mensagens, pagina.items),
        cursor,
        temAnteriores: temMais,
        carregado: true,
      },
      lacuna: false,
    };
  }

  const primeira = pagina.items[0];
  const continua =
    !temMais || ancora === null || primeira === undefined || comparaMensagens(primeira, ancora) <= 0;

  if (continua) {
    return {
      estado: { ...estado, mensagens: mesclaMensagens(estado.mensagens, pagina.items) },
      lacuna: false,
    };
  }

  // O que é mais novo que o começo da página fica (são frames do socket já
  // reaberto); o resto sai da tela e volta pelo cursor.
  const recentes = estado.mensagens.filter((m) => comparaMensagens(m, primeira) >= 0);
  return {
    estado: {
      mensagens: mesclaMensagens(recentes, pagina.items),
      cursor,
      temAnteriores: true,
      carregado: true,
    },
    lacuna: true,
  };
}

/**
 * Integra uma página ANTERIOR, pedida com `cursorPedido`.
 *
 * Se o cursor da tela mudou enquanto a página vinha — uma lacuna trocou a
 * janela, ou o chamado mudou —, a página é de uma janela que não existe mais e
 * é descartada: aplicá-la colaria mensagens antigas acima de um buraco.
 */
export function integraPaginaAnterior(
  estado: EstadoDaConversa,
  pagina: ChatMessageListResponse,
  cursorPedido: string,
): EstadoDaConversa | null {
  if (estado.cursor !== cursorPedido) return null;
  return {
    ...estado,
    mensagens: mesclaMensagens(estado.mensagens, pagina.items),
    cursor: pagina.next_before ?? null,
    temAnteriores: pagina.has_more ?? false,
  };
}

/**
 * A página recente cobre a janela de gravação tardia antes da âncora?
 *
 * O `created_at` é carimbado ANTES do commit — e, quando o cliente escreve,
 * antes da Helô responder (embedding até 10 s + LLM até 30 s). Uma mensagem
 * pode, então, ficar visível segundos depois de outra mais "nova", com o
 * carimbo atrás dela. Se ela comitou durante a queda, o frame se perdeu e ela
 * está ATRÁS da âncora. Reler só "a partir da âncora" não a traz.
 *
 * Por isso a recuperação desce além da âncora até cobrir `margemMs` antes
 * dela. Com a margem maior que o carimbo→commit mais longo que o backend
 * produz, a mensagem tardia cai dentro da releitura. Sem teto no backend para
 * esse intervalo, isto REDUZ a lacuna; não a elimina.
 */
export function precisaDescerMais(
  pagina: ChatMessageListResponse,
  ancora: ChatMessage | null,
  margemMs: number,
): boolean {
  if (ancora === null || !(pagina.has_more ?? false) || !pagina.next_before) return false;
  const primeira = pagina.items[0];
  if (primeira === undefined) return false;
  return (
    instanteEmMicros(primeira.created_at) > instanteEmMicros(ancora.created_at) - margemMs * 1000
  );
}

/**
 * Integra uma página da descida de margem (ver `precisaDescerMais`).
 *
 * Ela é contígua à página recente — veio do `next_before` dela —, então a
 * lista continua sem buraco. Se ela passou da mais antiga que a tela tinha, o
 * cursor desce junto; senão, o cursor da tela continua sendo o mais antigo.
 */
export function integraPaginaDeMargem(
  estado: EstadoDaConversa,
  pagina: ChatMessageListResponse,
): EstadoDaConversa {
  const maisAntigaDaTela = estado.mensagens[0];
  const primeira = pagina.items[0];
  const passou =
    primeira !== undefined &&
    (maisAntigaDaTela === undefined || comparaMensagens(primeira, maisAntigaDaTela) < 0);
  return {
    ...estado,
    mensagens: mesclaMensagens(estado.mensagens, pagina.items),
    ...(passou && {
      cursor: pagina.next_before ?? null,
      temAnteriores: pagina.has_more ?? false,
    }),
  };
}

/**
 * Uma chave de envio nova (UUID v4).
 *
 * Não usa `crypto.randomUUID`: ele só existe em contexto seguro (https ou
 * localhost), e o chat em http na rede interna ficaria sem enviar nada.
 * `getRandomValues` existe nos dois.
 */
export function novaChaveDeEnvio(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
