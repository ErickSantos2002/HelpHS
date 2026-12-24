import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiPublica } from "../../services/api";
import {
  consultaHeloPublica,
  enviaParaAHelo,
  type RespostaDaHelo,
} from "../../services/heloPublicaService";

// Os handlers do axios ficam num array; um `eject` deixa `null` no lugar.
function handlersDe(gerenciador: unknown): unknown[] {
  const lista = (gerenciador as { handlers: unknown[] }).handlers;
  return lista.filter((h) => h !== null);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("apiPublica", () => {
  it("não tem interceptador nenhum: não renova token nem manda ao /login", () => {
    // Prova de que a conta está olhando o lugar certo: o `api` tem os dele.
    expect(handlersDe(api.interceptors.request).length).toBeGreaterThan(0);
    expect(handlersDe(api.interceptors.response).length).toBeGreaterThan(0);

    expect(handlersDe(apiPublica.interceptors.request)).toHaveLength(0);
    expect(handlersDe(apiPublica.interceptors.response)).toHaveLength(0);
  });

  it("não leva o token da sessão de quem estiver logado", () => {
    expect(apiPublica.defaults.headers.common.Authorization).toBeUndefined();
  });
});

describe("consultaHeloPublica", () => {
  it("devolve desligada quando a rede falha, e a bolinha não aparece", async () => {
    vi.spyOn(apiPublica, "get").mockRejectedValue(new Error("Network Error"));

    await expect(consultaHeloPublica()).resolves.toEqual({
      ligada: false,
      abertura: null,
      reserva: null,
    });
  });

  it("devolve o que o servidor mandou, pelo apiPublica", async () => {
    const estado = {
      ligada: true,
      abertura: { mensagens: [], botoes: [], depois_dos_botoes: null },
      reserva: { mensagens: [], botoes: [], depois_dos_botoes: null },
    };
    const publica = vi.spyOn(apiPublica, "get").mockResolvedValue({ data: estado });
    const comSessao = vi.spyOn(api, "get");

    await expect(consultaHeloPublica()).resolves.toEqual(estado);
    expect(publica).toHaveBeenCalledWith("/publico/helo");
    expect(comSessao).not.toHaveBeenCalled();
  });
});

describe("enviaParaAHelo", () => {
  it("posta em /publico/helo/mensagens pelo apiPublica, e nunca pelo api", async () => {
    const resposta: RespostaDaHelo = {
      conversa_id: "c-1",
      fala: {
        mensagens: [[{ texto: "Oi", href: null }]],
        botoes: [],
        depois_dos_botoes: null,
      },
    };
    const publica = vi.spyOn(apiPublica, "post").mockResolvedValue({ data: resposta });
    const comSessao = vi.spyOn(api, "post");

    const pedido = { conversa_id: null, acao: "certificado" };
    await expect(enviaParaAHelo(pedido)).resolves.toEqual(resposta);

    expect(publica).toHaveBeenCalledWith("/publico/helo/mensagens", pedido);
    expect(comSessao).not.toHaveBeenCalled();
  });

  it("rejeita quando o servidor falha, para a janela mostrar a reserva", async () => {
    vi.spyOn(apiPublica, "post").mockRejectedValue(new Error("429"));

    await expect(enviaParaAHelo({ conversa_id: "c-1", texto: "oi" })).rejects.toThrow("429");
  });
});
