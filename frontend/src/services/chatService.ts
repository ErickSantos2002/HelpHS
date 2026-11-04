import { api } from "./api";
import { tokenStorage } from "./api";
import { resolveFileUrl } from "../lib/fileUrl";

export interface ChatMessage {
  id: string;
  ticket_id: string;
  // Nulo quando quem falou nao foi gente: a Helo (is_ai) e as mensagens
  // automaticas do sistema. Comparar com o id do usuario logado continua
  // valendo — null nunca e igual a um id, entao a bolha nao vira "minha".
  sender_id: string | null;
  sender_name: string;
  sender_role: string;
  content: string;
  is_system: boolean;
  is_ai: boolean;
  read_at: string | null;
  created_at: string;

  // ── Anexo da biblioteca (PR #6) ────────────────────────────────
  //
  // O backend já mandava os quatro desde o merge, e este tipo não os declarava.
  // Omitir campo que chega é a mesma família do `nullh` da /sla-config, no
  // sentido contrário: lá o tipo afirmava um valor que podia faltar, aqui ele
  // esconde um que existe — e o que o tipo esconde a tela não desenha.
  //
  // ⚠️ O LINK NÃO VEM AQUI, de propósito: ele tem validade e sai do
  // `GET /library/{id}/download`, que confere a visibilidade na hora de
  // emitir. Guardar um link na mensagem entregaria um item interno a quem
  // abrisse a conversa depois de o item ter sido fechado.
  library_file_id: string | null;
  library_file_name: string | null;
  library_file_mime: string | null;
  library_file_size: number | null;
  // Havia um arquivo, e quem lê não pode vê-lo (item que voltou a ser interno,
  // visto pelo cliente): os quatro campos acima vêm nulos e a bolha diz só que
  // o arquivo está indisponível. Opcional porque backend anterior ao #105 não
  // o manda.
  library_file_unavailable?: boolean;

  // ── Foto de quem falou (Fase 3B) ───────────────────────────────
  //
  // Link de vida curta, montado na resposta e nunca gravado na mensagem: é a
  // foto ATUAL da pessoa. Nulo para Helô, sistema, quem não tem foto e quem a
  // regra do backend não deixa mostrar. Opcional porque o frame do WebSocket
  // de um backend anterior não o traz.
  sender_avatar_url?: string | null;

  // ── Chave do envio (F1-B-04a, D4) ──────────────────────────────
  //
  // O eco da chave com que a mensagem foi enviada. É por ela que quem enviou
  // reconhece a própria mensagem — no `ack`, no frame da sala ou no histórico
  // relido depois de uma queda — e apaga o rascunho. Nula para mensagem
  // enviada sem chave.
  client_message_id?: string | null;
}

/**
 * A mesma normalização para o histórico e para o frame do WebSocket.
 *
 * O link vem relativo à API (`/api/v1/files/...`). Sem isto, com a API em outro
 * domínio a foto só apareceria depois de recarregar — ou nunca, se o caminho
 * do tempo real esquecesse de normalizar.
 */
export function normalizaMensagem(msg: ChatMessage): ChatMessage {
  return { ...msg, sender_avatar_url: resolveFileUrl(msg.sender_avatar_url) };
}

export interface ChatMessageListResponse {
  /** Sempre em ordem cronológica, `(created_at, id)`, nos dois modos. */
  items: ChatMessage[];
  total: number;
  limit: number;
  offset: number;
  /** Há mensagens mais ANTIGAS que a primeira de `items`. */
  has_more?: boolean;
  /** Cursor para a página anterior; nulo sem página anterior e no modo `offset`. */
  next_before?: string | null;
}

/**
 * Histórico da conversa.
 *
 * Sem `offset`, o modo por cursor do backend (F1-B-04a): sem `before`, as
 * `limit` mensagens MAIS RECENTES; com `before`, as imediatamente anteriores
 * ao cursor. Com `offset`, o contrato legado — do começo da conversa. O
 * backend recusa os dois juntos com 422.
 */
export async function getChatMessages(
  ticketId: string,
  params: { limit?: number; offset?: number; before?: string } = {}
): Promise<ChatMessageListResponse> {
  const p = new URLSearchParams();
  if (params.limit !== undefined) p.set("limit", String(params.limit));
  if (params.offset !== undefined) p.set("offset", String(params.offset));
  if (params.before !== undefined) p.set("before", params.before);
  const { data } = await api.get<ChatMessageListResponse>(`/tickets/${ticketId}/messages?${p}`);
  return { ...data, items: data.items.map(normalizaMensagem) };
}

/**
 * Envia mensagem COM anexo da biblioteca, pelo REST.
 *
 * O texto puro continua saindo pelo WebSocket, e esta função não o substitui.
 * A separação não é gosto: o manipulador do WS lê **só** `content` e descarta o
 * resto do payload (`app/routers/chat.py`), então um `library_file_id` mandado
 * por lá sumiria em silêncio — a mensagem chegaria sem o anexo e ninguém veria
 * erro. Conferido na fonte antes de escolher o caminho.
 *
 * E o REST é onde mora a guarda: `ensure_pode_anexar_no_chat` recusa item
 * INTERNO com 422 e razão escrita, antes de gravar. A recusa é da API porque
 * ela é chamada por outros clientes além desta tela.
 *
 * Não é preciso reinserir a mensagem na lista: o próprio `POST` transmite pelo
 * WebSocket (`manager.broadcast`), então ela volta pelo mesmo caminho das
 * outras — inclusive para quem a enviou.
 *
 * ⚠️ `content` é obrigatório no schema (`min_length=1`). Não existe mensagem só
 * com arquivo, e quem chamar daqui com texto vazio recebe 422 de validação.
 *
 * `clientMessageId` é a chave de idempotência (D4): repetir o pedido com a
 * mesma chave e o mesmo conteúdo devolve a mensagem já gravada (200) em vez de
 * gravar outra; a mesma chave com outro conteúdo é 409. Ausente, o corpo não a
 * leva — o contrato de antes.
 */
export async function sendMessageWithLibraryFile(
  ticketId: string,
  content: string,
  libraryFileId: string,
  clientMessageId?: string,
): Promise<ChatMessage> {
  const { data } = await api.post<ChatMessage>(`/tickets/${ticketId}/messages`, {
    content,
    library_file_id: libraryFileId,
    ...(clientMessageId !== undefined && { client_message_id: clientMessageId }),
  });
  return normalizaMensagem(data);
}

export async function suggestReply(ticketId: string): Promise<string> {
  const { data } = await api.post<{ suggestion: string }>(`/tickets/${ticketId}/suggest-reply`);
  return data.suggestion;
}

export async function summarizeConversation(ticketId: string): Promise<string> {
  const { data } = await api.post<{ summary: string }>(`/tickets/${ticketId}/summarize`);
  return data.summary;
}

export async function improveMessage(ticketId: string, draft: string): Promise<string> {
  const { data } = await api.post<{ improved: string }>(`/tickets/${ticketId}/improve-message`, {
    draft,
  });
  return data.improved;
}

export function buildWsUrl(ticketId: string): string {
  const token = tokenStorage.getAccess() ?? "";
  const apiBase = import.meta.env.VITE_API_URL ?? "/api/v1";

  let wsBase: string;
  if (apiBase.startsWith("http")) {
    wsBase = apiBase.replace(/^http/, "ws");
  } else {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    wsBase = `${proto}//${window.location.host}${apiBase}`;
  }

  return `${wsBase}/ws/tickets/${ticketId}?token=${encodeURIComponent(token)}`;
}
