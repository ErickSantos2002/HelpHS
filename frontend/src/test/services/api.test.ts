import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { AxiosInstance, InternalAxiosRequestConfig } from "axios";

/**
 * Testes do interceptor de autenticação (`services/api.ts`).
 *
 * O módulo guarda estado (`isRefreshing`, `failedQueue`) e registra os
 * interceptors no import — por isso cada teste importa uma cópia fresca via
 * `vi.resetModules()`. As respostas HTTP são programadas no adapter do axios,
 * então as requisições percorrem o caminho real (request interceptor →
 * adapter → response interceptor) sem tocar a rede.
 */

type Responder = (config: InternalAxiosRequestConfig) => {
  status: number;
  data?: unknown;
};

// ── Ambiente por teste ────────────────────────────────────────

const locationMock = { href: "" };

async function freshApi() {
  vi.resetModules();
  const axiosModule = await import("axios");
  const axios = axiosModule.default;
  const { AxiosError } = axiosModule;
  const mod = await import("../../services/api");

  const queue: Responder[] = [];
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    const responder = queue.shift();
    if (!responder) throw new Error("adapter sem resposta programada");
    const { status, data = {} } = responder(config);
    const response = { data, status, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw new AxiosError("request failed", "ERR_BAD_REQUEST", config, null, response);
    }
    return response;
  });
  (mod.api as AxiosInstance).defaults.adapter = adapter;

  /** Programa a resposta da próxima requisição que chegar ao adapter. */
  const respond = (status: number, data?: unknown) =>
    queue.push(() => ({ status, data }));

  return { axios, api: mod.api, tokenStorage: mod.tokenStorage, adapter, respond };
}

beforeEach(() => {
  localStorage.clear();
  locationMock.href = "";
  Object.defineProperty(window, "location", {
    value: locationMock,
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ── Request interceptor ───────────────────────────────────────

describe("request interceptor", () => {
  it("anexa o Bearer token quando há sessão", async () => {
    const { api, tokenStorage, respond, adapter } = await freshApi();
    tokenStorage.set("tok-acesso", "tok-refresh");
    respond(200, { ok: true });

    await api.get("/tickets");

    const config = adapter.mock.calls[0][0];
    expect(config.headers.Authorization).toBe("Bearer tok-acesso");
  });

  it("não anexa Authorization sem token no storage", async () => {
    const { api, respond, adapter } = await freshApi();
    respond(200, { ok: true });

    await api.get("/kb/articles");

    const config = adapter.mock.calls[0][0];
    expect(config.headers.Authorization).toBeUndefined();
  });
});

// ── Caminhos que NÃO disparam refresh ─────────────────────────

describe("response interceptor — erros que passam reto", () => {
  it("propaga status que não é 401 sem tentar refresh", async () => {
    const { axios, api, respond } = await freshApi();
    const postSpy = vi.spyOn(axios, "post");
    respond(403);

    await expect(api.get("/equipments/xyz")).rejects.toMatchObject({
      response: { status: 403 },
    });
    expect(postSpy).not.toHaveBeenCalled();
  });

  it("propaga 401 do próprio /auth/refresh sem reentrar (senão vira loop)", async () => {
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    const postSpy = vi.spyOn(axios, "post");
    respond(401);

    await expect(api.post("/auth/refresh", {})).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(postSpy).not.toHaveBeenCalled();
  });
});

// ── Credencial errada não é sessão vencida ────────────────────

/**
 * O 401 do login e do código de segundo fator quer dizer "credencial errada",
 * não "sessão vencida". Tratar como sessão recarregava a página (`/login`) e
 * levava junto a mensagem de erro, o e-mail digitado e o passo do código
 * (auditoria F1-B-01). Estas rotas devolvem o erro para a tela, intocado.
 */
describe("response interceptor — 401 de credencial passa reto", () => {
  const ROTAS = ["/auth/login", "/auth/mfa/verify"];

  it.each(ROTAS)("401 de %s sem refresh guardado: sem /login e sem refresh", async (rota) => {
    const { axios, api, tokenStorage, respond } = await freshApi();
    const postSpy = vi.spyOn(axios, "post");
    respond(401, { detail: "E-mail ou senha incorretos." });

    await expect(api.post(rota, {})).rejects.toMatchObject({
      response: { status: 401, data: { detail: "E-mail ou senha incorretos." } },
    });

    expect(postSpy).not.toHaveBeenCalled();
    expect(locationMock.href).toBe("");
    expect(tokenStorage.getAccess()).toBeNull();
  });

  it.each(ROTAS)(
    "401 de %s com sessão antiga guardada: não renova, não reenvia e não apaga",
    async (rota) => {
      // Uma sessão antiga no storage não muda o significado do 401: renovar e
      // reenviar a mesma senha errada só gastaria um refresh e uma tentativa.
      const { axios, api, tokenStorage, respond, adapter } = await freshApi();
      tokenStorage.set("acesso-antigo", "refresh-antigo");
      const postSpy = vi.spyOn(axios, "post");
      respond(401);

      await expect(api.post(rota, {})).rejects.toMatchObject({ response: { status: 401 } });

      expect(postSpy).not.toHaveBeenCalled();
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(locationMock.href).toBe("");
      expect(tokenStorage.getAccess()).toBe("acesso-antigo");
      expect(tokenStorage.getRefresh()).toBe("refresh-antigo");
    },
  );

  it("reconhece a rota com query string e com a base da API na frente", async () => {
    const { axios, api, respond } = await freshApi();
    const postSpy = vi.spyOn(axios, "post");
    respond(401);
    respond(401);

    await expect(api.post("/auth/login?origem=tela", {})).rejects.toBeTruthy();
    await expect(api.post("/api/v1/auth/mfa/verify", {})).rejects.toBeTruthy();

    expect(postSpy).not.toHaveBeenCalled();
    expect(locationMock.href).toBe("");
  });

  it.each(["/auth/mfa", "/auth/mfa/setup", "/auth/login-historico", "/tickets/auth/login"])(
    "a comparação é exata: 401 de %s continua sendo sessão e renova",
    async (rota) => {
      // `/auth/mfa` é prefixo de `/auth/mfa/verify`: casar por `includes` ou
      // `startsWith` tiraria rotas autenticadas da renovação.
      const { axios, api, tokenStorage, respond } = await freshApi();
      tokenStorage.set("expirado", "refresh-1");
      const postSpy = vi.spyOn(axios, "post").mockResolvedValue({
        data: { access_token: "novo-acesso", token_type: "bearer", expires_in: 28800 },
      });
      respond(401);
      respond(200, { ok: true });

      const { data } = await api.get(rota);

      expect(data).toEqual({ ok: true });
      expect(postSpy).toHaveBeenCalledTimes(1);
    },
  );

  it("login certo passa direto, sem tocar no refresh", async () => {
    const { axios, api, respond } = await freshApi();
    const postSpy = vi.spyOn(axios, "post");
    respond(200, { access_token: "a", refresh_token: "r", token_type: "bearer" });

    const { data } = await api.post("/auth/login", {});

    expect(data).toMatchObject({ access_token: "a" });
    expect(postSpy).not.toHaveBeenCalled();
    expect(locationMock.href).toBe("");
  });

  it("o 428 continua avisando a tela de aceite também nestas rotas", async () => {
    const { api, respond } = await freshApi();
    const { aoAceitePoliticaPendente } = await import("../../services/aceitePolitica");
    const aviso = vi.fn();
    const para = aoAceitePoliticaPendente(aviso);
    respond(428, { detail: "aceite", code: "aceite_politica_pendente" });

    await expect(api.post("/auth/mfa/verify", {})).rejects.toMatchObject({
      response: { status: 428 },
    });

    expect(aviso).toHaveBeenCalledTimes(1);
    expect(locationMock.href).toBe("");
    para();
  });
});

// ── Fluxo de refresh ──────────────────────────────────────────

describe("response interceptor — refresh e retry", () => {
  it("num 401 renova o token e reexecuta a requisição original", async () => {
    const { axios, api, tokenStorage, respond, adapter } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    const postSpy = vi.spyOn(axios, "post").mockResolvedValue({
      data: { access_token: "novo-acesso", token_type: "bearer", expires_in: 28800 },
    });
    respond(401); // primeira tentativa
    respond(200, { id: "t1" }); // retry pós-refresh

    const { data } = await api.get("/tickets/t1");

    expect(data).toEqual({ id: "t1" });
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy.mock.calls[0][1]).toEqual({ refresh_token: "refresh-1" });
    // O retry sai com o token novo e o storage é atualizado
    const retryConfig = adapter.mock.calls[1][0];
    expect(retryConfig.headers.Authorization).toBe("Bearer novo-acesso");
    expect(tokenStorage.getAccess()).toBe("novo-acesso");
    expect(tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("preserva o refresh token, que a resposta do backend não repete", async () => {
    // `/auth/refresh` devolve AccessTokenResponse — access_token, token_type e
    // expires_in, sem refresh_token (backend/app/schemas/auth.py). Gravar um
    // `data.refresh_token` que não existe escreve a string "undefined" no
    // localStorage: ela é truthy, passa pela guarda, e é o refresh seguinte que
    // morre — 401 e sessão perdida sem sintoma no momento do erro.
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { access_token: "novo-acesso", token_type: "bearer", expires_in: 28800 },
    });
    respond(401);
    respond(200, { id: "t1" });

    await api.get("/tickets/t1");

    expect(tokenStorage.getAccess()).toBe("novo-acesso");
    expect(tokenStorage.getRefresh()).toBe("refresh-1");
  });

  it("sem refresh token, limpa a sessão e manda para /login", async () => {
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    localStorage.removeItem("helphs_refresh_token");
    const postSpy = vi.spyOn(axios, "post");
    respond(401);

    await expect(api.get("/tickets")).rejects.toBeTruthy();

    expect(postSpy).not.toHaveBeenCalled();
    expect(tokenStorage.getAccess()).toBeNull();
    expect(locationMock.href).toBe("/login");
  });

  it("quando o refresh falha, limpa a sessão e manda para /login", async () => {
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-invalido");
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh recusado"));
    respond(401);

    await expect(api.get("/tickets")).rejects.toThrow("refresh recusado");

    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    expect(locationMock.href).toBe("/login");
  });

  // Ao abrir a página, o AuthContext confere a sessão salva com o pedido
  // marcado. Se ela venceu de vez, quem decide para onde ir é o AuthGuard: em
  // `/` a landing, nas outras rotas o login guardando a rota de volta. Ir ao
  // /login à força daqui piscava a landing e perdia a rota pedida (revisão
  // final da landing, 22/12/2026).
  it("pedido marcado semIrAoLogin: refresh falhando limpa a sessão e fica onde está", async () => {
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-invalido");
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh recusado"));
    respond(401);

    await expect(api.get("/users/me", { semIrAoLogin: true })).rejects.toThrow("refresh recusado");

    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    expect(locationMock.href).toBe("");
  });

  it("pedido marcado semIrAoLogin, sem refresh token: limpa a sessão e fica onde está", async () => {
    const { api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    localStorage.removeItem("helphs_refresh_token");
    respond(401);

    await expect(api.get("/users/me", { semIrAoLogin: true })).rejects.toBeTruthy();

    expect(tokenStorage.getAccess()).toBeNull();
    expect(locationMock.href).toBe("");
  });

  it("um 401 no retry propaga em vez de tentar refresh de novo", async () => {
    // `_retry` marca a requisição já reexecutada: se o token novo também for
    // recusado, o erro sobe — sem a marca, seria refresh em loop.
    const { axios, api, tokenStorage, respond } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");
    const postSpy = vi.spyOn(axios, "post").mockResolvedValue({
      data: { access_token: "novo-acesso", token_type: "bearer", expires_in: 28800 },
    });
    respond(401); // primeira tentativa
    respond(401); // o retry também falha

    await expect(api.get("/tickets")).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
  });
});

// ── Concorrência ──────────────────────────────────────────────

describe("response interceptor — fila durante o refresh", () => {
  it("dois 401 simultâneos disparam UM refresh; a segunda espera e reusa o token", async () => {
    const { axios, api, tokenStorage, respond, adapter } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");

    // Refresh controlado à mão, para manter a janela de concorrência aberta
    type RespostaRefresh = {
      data: { access_token: string; token_type: string; expires_in: number };
    };
    let liberaRefresh!: (v: RespostaRefresh) => void;
    const refreshPendente = new Promise<RespostaRefresh>((resolve) => {
      liberaRefresh = resolve;
    });
    const postSpy = vi.spyOn(axios, "post").mockReturnValue(refreshPendente as never);

    respond(401); // primeira requisição
    const p1 = api.get("/tickets");
    await vi.waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));

    respond(401); // segunda requisição, com o refresh ainda em voo
    const p2 = api.get("/notifications");
    await vi.waitFor(() => expect(adapter).toHaveBeenCalledTimes(2));

    respond(200, { id: "t1" }); // retry da primeira
    respond(200, { id: "n1" }); // retry da segunda
    liberaRefresh({
      data: { access_token: "novo-acesso", token_type: "bearer", expires_in: 28800 },
    });

    const [r1, r2] = await Promise.all([p1, p2]);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(r1.data).toEqual({ id: "t1" });
    expect(r2.data).toEqual({ id: "n1" });
    // Os dois retries saíram com o token renovado
    expect(adapter.mock.calls[2][0].headers.Authorization).toBe("Bearer novo-acesso");
    expect(adapter.mock.calls[3][0].headers.Authorization).toBe("Bearer novo-acesso");
  });

  it("quando o refresh falha, as requisições da fila falham juntas", async () => {
    const { axios, api, tokenStorage, respond, adapter } = await freshApi();
    tokenStorage.set("expirado", "refresh-1");

    let rejeitaRefresh!: (err: Error) => void;
    const refreshPendente = new Promise((_, reject) => {
      rejeitaRefresh = reject;
    });
    const postSpy = vi.spyOn(axios, "post").mockReturnValue(refreshPendente as never);

    respond(401);
    const p1 = api.get("/tickets");
    await vi.waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));

    respond(401);
    const p2 = api.get("/notifications");
    await vi.waitFor(() => expect(adapter).toHaveBeenCalledTimes(2));

    rejeitaRefresh(new Error("refresh recusado"));

    await expect(p1).rejects.toThrow("refresh recusado");
    await expect(p2).rejects.toThrow("refresh recusado");
    expect(locationMock.href).toBe("/login");
  });
});

// ── tokenStorage ──────────────────────────────────────────────

describe("tokenStorage", () => {
  it("grava, lê e limpa o par de tokens", async () => {
    const { tokenStorage } = await freshApi();

    tokenStorage.set("a1", "r1");
    expect(tokenStorage.getAccess()).toBe("a1");
    expect(tokenStorage.getRefresh()).toBe("r1");

    tokenStorage.clear();
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
  });
});

// ── Aceite da Política pendente (428) ─────────────────────────

describe("response interceptor — aceite da Política pendente (428)", () => {
  const ACEITE = {
    detail: "Para continuar, aceite a revisão vigente da Política de Privacidade.",
    code: "aceite_politica_pendente",
    revisao_politica_vigente: "01",
  };

  async function escutaOAviso() {
    const { aoAceitePoliticaPendente } = await import("../../services/aceitePolitica");
    const aviso = vi.fn();
    const para = aoAceitePoliticaPendente(aviso);
    return { aviso, para };
  }

  it("428 com o code avisa a tela de aceite, sem refresh e sem /login", async () => {
    const { axios, api, tokenStorage, respond, adapter } = await freshApi();
    tokenStorage.set("valido", "refresh-1");
    const postSpy = vi.spyOn(axios, "post");
    const { aviso, para } = await escutaOAviso();
    respond(428, ACEITE);

    await expect(api.get("/tickets")).rejects.toMatchObject({ response: { status: 428 } });

    expect(aviso).toHaveBeenCalledTimes(1);
    expect(postSpy).not.toHaveBeenCalled();
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(locationMock.href).toBe("");
    expect(tokenStorage.getAccess()).toBe("valido");
    para();
  });

  it("o contrato é o code, não o status: 428 sem o code não avisa", async () => {
    const { api, respond } = await freshApi();
    const { aviso, para } = await escutaOAviso();
    respond(428, { detail: ACEITE.detail });

    await expect(api.get("/tickets")).rejects.toMatchObject({ response: { status: 428 } });
    expect(aviso).not.toHaveBeenCalled();
    para();
  });

  it.each([403, 409, 500])("%i comum não abre a tela de aceite", async (status) => {
    const { api, respond } = await freshApi();
    const { aviso, para } = await escutaOAviso();
    respond(status, { detail: "outra coisa", code: "aceite_politica_pendente" });

    await expect(api.get("/tickets")).rejects.toMatchObject({ response: { status } });
    expect(aviso).not.toHaveBeenCalled();
    para();
  });

  it("401 continua sendo sessão: vai para /login, não para o aceite", async () => {
    const { api, respond } = await freshApi();
    const { aviso, para } = await escutaOAviso();
    respond(401);

    await expect(api.get("/tickets")).rejects.toBeDefined();
    expect(locationMock.href).toBe("/login");
    expect(aviso).not.toHaveBeenCalled();
    para();
  });
});
