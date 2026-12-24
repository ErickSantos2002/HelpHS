/**
 * Axios instance with JWT interceptors.
 *
 * Request:  attaches Authorization: Bearer <access_token>
 * Response: on 401, tries to refresh the token once, then retries;
 *           if refresh fails, clears session and redirects to /login.
 *           A 401 from login, MFA verify or refresh is a rejected
 *           credential, not an expired session: it goes straight back.
 *           On 428 with code "aceite_politica_pendente", raises the
 *           re-accept event instead (see `aceitePolitica.ts`).
 */
import axios, { AxiosError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";
import {
  avisaAceitePoliticaPendente,
  ehAceitePoliticaPendente,
} from "./aceitePolitica";

declare module "axios" {
  interface AxiosRequestConfig {
    /**
     * Sessão vencida de vez neste pedido: limpa os tokens e devolve o erro,
     * sem mandar ao /login à força. Usado pelo AuthContext ao conferir a
     * sessão salva quando a página abre: ali quem decide é o AuthGuard (em
     * `/` a landing, nas outras rotas o login com a rota de volta).
     */
    semIrAoLogin?: boolean;
  }
}

const BASE_URL = import.meta.env.VITE_API_URL ?? "/api/v1";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

/**
 * A instância da Helô pública, na landing, para quem não tem conta.
 *
 * SEM NENHUM INTERCEPTADOR, de propósito: a chamada pública não leva token,
 * não tenta renovar sessão num 401 e nunca manda ao /login. Um visitante que
 * perguntou à Helô e recebeu erro tem que continuar na landing, com a
 * mensagem de reserva, e não ser jogado na tela de entrar.
 *
 * O tempo de espera é maior que o normal porque a resposta pode passar pelo
 * modelo de IA, que tem 30 s de limite no servidor.
 */
export const apiPublica = axios.create({
  baseURL: BASE_URL,
  timeout: 45000,
});

// ── Token helpers ─────────────────────────────────────────────

const TOKEN_KEY = "helphs_access_token";
const REFRESH_KEY = "helphs_refresh_token";

export const tokenStorage = {
  getAccess: () => localStorage.getItem(TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access: string, refresh: string) => {
    localStorage.setItem(TOKEN_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  /**
   * Só o access token. A renovação (`/auth/refresh`) não devolve refresh novo,
   * e passar `undefined` para `set` gravaria a string "undefined" no lugar do
   * refresh válido — daí os dois caminhos serem métodos separados.
   */
  setAccess: (access: string) => {
    localStorage.setItem(TOKEN_KEY, access);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

// ── Refresh queue ─────────────────────────────────────────────

type QueueItem = {
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
};

let isRefreshing = false;
let failedQueue: QueueItem[] = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach((item) => {
    if (error) item.reject(error);
    else item.resolve(token!);
  });
  failedQueue = [];
}

// ── Rotas em que 401 é credencial errada ──────────────────────

/**
 * Nestas rotas o 401 quer dizer "senha, código ou refresh recusado", não
 * "sessão vencida": renovar e mandar para `/login` recarregava a tela de login
 * e apagava a mensagem, o e-mail digitado e o passo do código (F1-B-01). O
 * erro volta intocado para quem chamou. `/auth/refresh` está aqui porque um
 * 401 dele renovado viraria loop.
 */
const ROTAS_DE_CREDENCIAL = new Set(["/auth/login", "/auth/mfa/verify", "/auth/refresh"]);

/**
 * Comparação EXATA do caminho, sem query e sem a base da API: `/auth/mfa` é
 * prefixo de `/auth/mfa/verify`, e casar por `includes` tiraria da renovação
 * rotas que exigem sessão.
 */
function ehRotaDeCredencial(url: string | undefined): boolean {
  if (!url) return false;
  let caminho = url.split("?")[0];
  if (caminho.startsWith(BASE_URL)) caminho = caminho.slice(BASE_URL.length);
  return ROTAS_DE_CREDENCIAL.has(caminho);
}

// ── Request interceptor ───────────────────────────────────────

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getAccess();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Response interceptor ──────────────────────────────────────

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    // Falta aceitar a Política vigente: a sessão é válida, então nada de
    // refresh nem de /login — o `ReaceiteGuard` troca a tela pelo aceite.
    if (ehAceitePoliticaPendente(error)) {
      avisaAceitePoliticaPendente();
      return Promise.reject(error);
    }

    const is401 = error.response?.status === 401;
    const alreadyRetried = original._retry;

    if (!is401 || ehRotaDeCredencial(original.url) || alreadyRetried) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      // Queue this request until the ongoing refresh completes
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((newToken) => {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    const refreshToken = tokenStorage.getRefresh();
    if (!refreshToken) {
      isRefreshing = false;
      tokenStorage.clear();
      if (!original.semIrAoLogin) window.location.href = "/login";
      return Promise.reject(error);
    }

    try {
      // Espelha `AccessTokenResponse` do backend (app/schemas/auth.py): a
      // renovação devolve só o access token. O refresh continua o mesmo, válido
      // até o próprio vencimento — reescrevê-lo aqui é o que destruía a sessão.
      const { data } = await axios.post<{
        access_token: string;
        token_type: string;
        expires_in: number;
      }>(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken });

      tokenStorage.setAccess(data.access_token);
      api.defaults.headers.common.Authorization = `Bearer ${data.access_token}`;

      processQueue(null, data.access_token);
      original.headers.Authorization = `Bearer ${data.access_token}`;
      return api(original);
    } catch (refreshError) {
      processQueue(refreshError, null);
      tokenStorage.clear();
      if (!original.semIrAoLogin) window.location.href = "/login";
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);
