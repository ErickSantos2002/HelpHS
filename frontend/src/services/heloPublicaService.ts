/**
 * A Helô pública: a bolinha da landing, para quem ainda não tem conta.
 *
 * Tudo aqui passa pelo `apiPublica`, que não tem sessão nem interceptador —
 * ver o comentário dele em `api.ts`.
 */
import { apiPublica } from "./api";

/** Um pedaço de uma fala; com `href`, vira link. */
export type ParteDaFala = { texto: string; href: string | null };

/**
 * `secundario`: atalho, e não resposta à pergunta da Helô (o "Trocar de
 * aparelho"). A janelinha desenha discreto e não põe o foco nele.
 */
export type BotaoDaHelo = { acao: string; rotulo: string; secundario?: boolean };

export type FalaDaHelo = {
  /** Cada item é um balão, feito de pedaços de texto e links. */
  mensagens: ParteDaFala[][];
  botoes: BotaoDaHelo[];
  /** O texto que aparece abaixo dos botões, quando há. */
  depois_dos_botoes: string | null;
};

export type EstadoDaHeloPublica = {
  ligada: boolean;
  abertura: FalaDaHelo | null;
  reserva: FalaDaHelo | null;
};

/** `conversa_id` nulo: a conversa terminou, e a próxima mensagem abre outra. */
export type RespostaDaHelo = { conversa_id: string | null; fala: FalaDaHelo };

const DESLIGADA: EstadoDaHeloPublica = {
  ligada: false,
  abertura: null,
  reserva: null,
};

/**
 * Se a Helô pública está ligada, com a abertura e a reserva.
 *
 * Qualquer erro vira "desligada": a bolinha simplesmente não aparece, e a
 * landing segue inteira para quem chegou.
 */
export async function consultaHeloPublica(): Promise<EstadoDaHeloPublica> {
  try {
    const { data } = await apiPublica.get<EstadoDaHeloPublica>("/publico/helo");
    return data;
  } catch {
    return DESLIGADA;
  }
}

/** Um toque num botão (`acao`) ou um texto escrito. Rejeita em erro. */
export async function enviaParaAHelo(pedido: {
  conversa_id: string | null;
  acao?: string;
  texto?: string;
}): Promise<RespostaDaHelo> {
  const { data } = await apiPublica.post<RespostaDaHelo>("/publico/helo/mensagens", pedido);
  return data;
}
