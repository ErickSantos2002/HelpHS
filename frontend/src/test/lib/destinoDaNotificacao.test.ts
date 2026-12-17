import { describe, expect, it } from "vitest";
import { destinoDaNotificacao } from "../../lib/destinoDaNotificacao";
import type { Notification } from "../../services/notificationService";

describe("destinoDaNotificacao", () => {
  const base: Notification = {
    id: "n1",
    user_id: "u1",
    type: "system",
    title: "t",
    message: "m",
    data: null,
    read: false,
    read_at: null,
    email_sent: false,
    created_at: "2026-12-17T00:00:00Z",
  };
  const com = (data: Record<string, unknown> | null) => destinoDaNotificacao({ ...base, data });

  it("chamado abre o chamado", () => {
    expect(com({ ticket_id: "abc" })).toBe("/tickets/abc");
  });

  it("rota interna é seguida — é o caminho da solicitação de vínculo", () => {
    expect(com({ rota: "/grupos?solicitacoes=1" })).toBe("/grupos?solicitacoes=1");
  });

  it("endereço de fora não vira redirecionamento", () => {
    for (const rota of ["//evil.com", "https://evil.com", "/\\evil.com", "grupos", 42]) {
      expect(com({ rota })).toBeNull();
    }
  });

  it("sem dado nenhum, o clique só marca como lida", () => {
    expect(com(null)).toBeNull();
    expect(com({})).toBeNull();
  });
});
