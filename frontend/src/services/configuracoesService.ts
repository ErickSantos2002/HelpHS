/**
 * Configurações gerais do sistema, guardadas no banco. Só o admin lê e muda.
 */
import { api } from "./api";

export type InterruptorDaHeloPublica = {
  ligada: boolean;
  atualizado_em: string | null;
  /** Nome de quem mudou por último; nulo se ninguém mudou ainda. */
  atualizado_por: string | null;
};

export async function leHeloPublica(): Promise<InterruptorDaHeloPublica> {
  const { data } = await api.get<InterruptorDaHeloPublica>("/configuracoes/helo-publica");
  return data;
}

export async function defineHeloPublica(ligada: boolean): Promise<InterruptorDaHeloPublica> {
  const { data } = await api.put<InterruptorDaHeloPublica>("/configuracoes/helo-publica", {
    ligada,
  });
  return data;
}
