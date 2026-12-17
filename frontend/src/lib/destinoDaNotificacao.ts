import type { Notification } from "../services/notificationService";

/**
 * Para onde o clique numa notificação leva. `ticket_id` abre o chamado;
 * `rota` (ex.: "/grupos?solicitacoes=1") é um caminho interno do sistema.
 *
 * `rota` só vale se começar com UMA barra: "//site.com" e "https://..." são
 * endereços de fora, e a notificação não pode virar redirecionamento aberto.
 */
export function destinoDaNotificacao(notif: Notification): string | null {
  const ticket = notif.data?.ticket_id;
  if (typeof ticket === "string" && ticket) return `/tickets/${ticket}`;
  const rota = notif.data?.rota;
  if (typeof rota === "string" && rota.startsWith("/") && !rota.startsWith("//") && !rota.startsWith("/\\")) {
    return rota;
  }
  return null;
}
