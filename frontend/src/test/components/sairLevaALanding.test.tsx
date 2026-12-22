import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGuard } from "../../components/layout/AuthGuard";
import { AuthProvider, useAuth } from "../../contexts/AuthContext";

/**
 * "Sair" leva à landing de QUALQUER página, e não só de `/`.
 *
 * Os testes do Topbar e do onboarding provam a ordem das chamadas (encerra a
 * sessão e só então navega para `/`), mas com `logout` e `navigate` falsos.
 * Aqui o contexto de login, o AuthGuard e o roteador são os de verdade, e só a
 * rede é falsa.
 *
 * O que estes casos prendem: o roteador põe toda navegação num
 * `startTransition`. Se o fim da sessão fosse uma atualização comum, o React
 * desenharia a sessão encerrada ainda na página antiga (`/tickets`), o
 * AuthGuard mandaria para `/login`, e esse redirecionamento passaria por cima
 * do `/` pedido pelo "Sair". De `/` funcionava, e de todo o resto não
 * (achado da revisão final da landing, 22/12/2026).
 */

const armazenado = vi.hoisted(() => ({ token: null as string | null }));

vi.mock("../../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  tokenStorage: {
    getAccess: () => armazenado.token,
    getRefresh: () => armazenado.token,
    set: (acesso: string) => {
      armazenado.token = acesso;
    },
    clear: () => {
      armazenado.token = null;
    },
  },
}));

vi.mock("../../services/authService", () => ({
  loginApi: vi.fn(),
  verifyMfaApi: vi.fn(),
  isMfaChallenge: () => false,
  logoutApi: vi.fn().mockResolvedValue(undefined),
  getMeApi: vi.fn().mockResolvedValue({
    id: "u1",
    name: "Cliente",
    email: "cliente@exemplo.com",
    role: "client",
    avatar_url: null,
    onboarding_completed: true,
  }),
}));

vi.mock("../../pages/landing/LandingPage", () => ({
  default: () => <p>landing de teste</p>,
}));

/** O mesmo caminho do "Sair" do Topbar e do "Deslogar" do onboarding. */
function Sair() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  async function sair() {
    try {
      await logout();
    } finally {
      navigate("/", { replace: true });
    }
  }
  return (
    <button type="button" onClick={sair}>
      Sair
    </button>
  );
}

function montar(rota: string) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <AuthProvider>
        <Routes>
          <Route element={<AuthGuard />}>
            <Route path="/" element={<Sair />} />
            <Route path="/tickets" element={<Sair />} />
            <Route path="/onboarding" element={<Sair />} />
          </Route>
          <Route path="/login" element={<p>tela de login</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("Sair leva à landing de qualquer página", () => {
  beforeEach(() => {
    armazenado.token = "token-de-teste";
  });

  it.each(["/tickets", "/onboarding", "/"])("saindo de %s", async (rota) => {
    montar(rota);
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));

    await waitFor(() => expect(screen.getByText("landing de teste")).toBeInTheDocument());
    expect(screen.queryByText("tela de login")).not.toBeInTheDocument();
    expect(armazenado.token).toBeNull();
  });
});
