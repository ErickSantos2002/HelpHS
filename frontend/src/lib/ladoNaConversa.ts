/**
 * De que lado da conversa cada mensagem fica (TaskHS #2746).
 *
 * ── O defeito que isto conserta ───────────────────────────────────────
 *
 * O lado era `sender_id === currentUserId`: só a fala de quem está logado ia
 * para a direita. O administrador abria um chamado atendido por um técnico e
 * via a fala do técnico do MESMO lado que a do cliente — duas pessoas da casa
 * misturadas com quem a casa atende.
 *
 * ── A regra ───────────────────────────────────────────────────────────
 *
 * O lado é decidido pelo GRUPO, não pela pessoa. São dois grupos: a equipe da
 * Health & Safety (administrador, técnico e a Helô, que atende em nome dela) e
 * o cliente. Quem lê vê o próprio grupo à direita e o outro à esquerda:
 *
 * | remetente       | leitor da equipe | leitor cliente |
 * |-----------------|------------------|----------------|
 * | administrador   | direita          | esquerda       |
 * | técnico         | direita          | esquerda       |
 * | Helô            | direita          | esquerda       |
 * | cliente         | esquerda         | direita        |
 * | sistema         | centro           | centro         |
 *
 * O evento "Anexo adicionado" não passa por aqui: não é mensagem, e já se
 * desenha centrado (`EventoAnexo`).
 *
 * ── O que isto NÃO decide ─────────────────────────────────────────────
 *
 * **Autoria.** Mesmo grupo não é mesma pessoa. "A mensagem é minha" continua
 * sendo `ehDoLeitor`, comparação de id, e é ela que tira o autor escrito da
 * bolha. Ficar do mesmo lado não dá direito nenhum sobre a fala do colega.
 *
 * **Permissão.** O grupo sai do `sender_role` que a API já manda, e serve só
 * para desenhar. Quem pode ler o chamado continua decidido no backend.
 *
 * ── Os casos de borda ─────────────────────────────────────────────────
 *
 * - Helô e sistema são reconhecidos pelos campos PRÓPRIOS (`is_ai`,
 *   `is_system`) antes do papel: a Helô chega com `sender_role` vazio, e sem
 *   isso cairia no "desconhecido".
 * - Papel vazio ou que o front não conhece vai para a ESQUERDA. Na dúvida, a
 *   fala não é apresentada como da equipe.
 * - O papel é o ATUAL do remetente (D3), como o nome e a foto: a API lê o
 *   cadastro na hora. Conta anonimizada mantém o papel, e portanto o lado.
 * - A mensagem do próprio leitor fica à direita sempre, como sempre ficou —
 *   mesmo que o papel dele chegue vazio.
 *
 * O grupo nunca é deduzido de nome, e-mail ou domínio: só do papel.
 */

import type { ChatMessage } from "../services/chatService";
import type { PapelUsuario } from "./papel";

export type LadoNaConversa = "direita" | "esquerda" | "centro";

/** `equipe` é a Health & Safety; `desconhecido` nunca vira equipe. */
export type GrupoNaConversa = "equipe" | "cliente" | "desconhecido";

/** Quem está lendo a conversa. */
export interface LeitorDaConversa {
  id: string;
  papel: string | null | undefined;
}

type MensagemParaLado = Pick<ChatMessage, "sender_id" | "sender_role" | "is_ai" | "is_system">;

const GRUPO_DO_PAPEL: Record<PapelUsuario, Exclude<GrupoNaConversa, "desconhecido">> = {
  admin: "equipe",
  technician: "equipe",
  client: "cliente",
};

/**
 * O grupo de um papel. Papel vazio ou novo é `desconhecido`, nunca `equipe`.
 *
 * A chave é conferida como PRÓPRIA da tabela: indexar direto devolveria
 * `Object.prototype.toString` para um papel "toString", e dois papéis assim
 * seriam o "mesmo grupo".
 */
export function grupoDoPapel(papel: string | null | undefined): GrupoNaConversa {
  if (!papel || !Object.prototype.hasOwnProperty.call(GRUPO_DO_PAPEL, papel)) {
    return "desconhecido";
  }
  return GRUPO_DO_PAPEL[papel as PapelUsuario];
}

/** O grupo de quem escreveu. A Helô é da equipe pelo `is_ai`, não pelo papel. */
export function grupoDoRemetente(msg: MensagemParaLado): GrupoNaConversa {
  if (msg.is_ai) return "equipe";
  return grupoDoPapel(msg.sender_role);
}

/**
 * A mensagem é de quem está lendo? Autoria, e não lado.
 *
 * `sender_id` nulo (Helô, sistema) nunca é do leitor, e um leitor sem id não é
 * dono de nada — sem essa guarda, `"" === ""` faria de uma mensagem sem
 * remetente a "minha".
 */
export function ehDoLeitor(msg: MensagemParaLado, leitor: LeitorDaConversa): boolean {
  return !!leitor.id && msg.sender_id === leitor.id;
}

/** De que lado a mensagem é desenhada para quem lê. */
export function ladoDaMensagem(msg: MensagemParaLado, leitor: LeitorDaConversa): LadoNaConversa {
  if (msg.is_system) return "centro";
  if (!msg.is_ai && ehDoLeitor(msg, leitor)) return "direita";

  const remetente = grupoDoRemetente(msg);
  const deQuemLe = grupoDoPapel(leitor.papel);
  if (remetente === "desconhecido" || deQuemLe === "desconhecido") return "esquerda";
  return remetente === deQuemLe ? "direita" : "esquerda";
}
