import { useState, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * O fim do onboarding com o roteador e os guards DE VERDADE.
 *
 * `OnboardingPage.test.tsx` troca o `react-router-dom` por um `navigate`
 * falso, e por isso nunca viu o defeito: "Abrir primeiro chamado" levava ao
 * Dashboard. O React Router 7 põe a navegação numa transição; a marca de
 * onboarding concluído, não. A marca chegava primeiro, o `OnboardingOnlyRoute`
 * — ainda em /onboarding — via um cliente que já concluiu e mandava para "/",
 * e essa navegação vencia a de /tickets/new.
 */

const h = vi.hoisted(() => ({ contexto: null as unknown }));

vi.mock("../../contexts/AuthContext", async () => {
  const React = await import("react");
  const contexto = React.createContext<unknown>(null);
  h.contexto = contexto;
  return { useAuth: () => React.useContext(contexto) };
});
vi.mock("../../services/userService", () => ({ completeOnboarding: vi.fn() }));
vi.mock("../../services/equipmentService", () => ({
  createMyEquipment: vi.fn(),
  getMyEquipment: vi.fn(),
  lookupCnpj: vi.fn(),
  lookupCep: vi.fn(),
}));
vi.mock("../../services/api", () => ({ api: { get: vi.fn() } }));

import OnboardingPage from "../../pages/onboarding/OnboardingPage";
import { OnboardingGuard } from "../../components/layout/OnboardingGuard";
import { OnboardingOnlyRoute } from "../../components/layout/OnboardingOnlyRoute";
import * as equipmentService from "../../services/equipmentService";
import * as userService from "../../services/userService";
import { api } from "../../services/api";

const CNPJ_VALIDO = "08857492000148";

function SessaoDeCliente({ children }: { children: ReactNode }) {
  const [user, setUser] = useState({ id: "c1", role: "client", onboarding_completed: false });
  const Provedor = (h.contexto as React.Context<unknown>).Provider;
  return (
    <Provedor
      value={{
        user,
        logout: vi.fn(),
        markOnboardingComplete: () => setUser((u) => ({ ...u, onboarding_completed: true })),
      }}
    >
      {children}
    </Provedor>
  );
}

function montar() {
  render(
    <SessaoDeCliente>
      <MemoryRouter initialEntries={["/onboarding"]}>
        <Routes>
          <Route element={<OnboardingOnlyRoute />}>
            <Route path="/onboarding" element={<OnboardingPage />} />
          </Route>
          <Route element={<OnboardingGuard />}>
            <Route path="/" element={<p>tela inicial</p>} />
            <Route path="/tickets/new" element={<p>tela de novo chamado</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessaoDeCliente>,
  );
}

async function chegarAoFim() {
  await userEvent.type(screen.getByPlaceholderText("00.000.000/0000-00"), CNPJ_VALIDO);
  await userEvent.type(
    screen.getByPlaceholderText("Razão social ou nome fantasia"),
    "Construtora Alfa",
  );
  await userEvent.type(screen.getByPlaceholderText("00000-000"), "50000000");
  await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await userEvent.click(await screen.findByRole("button", { name: "Pular por agora" }));
}

describe("OnboardingPage — para onde o fim leva, com os guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userService.completeOnboarding).mockResolvedValue({} as never);
    vi.mocked(equipmentService.getMyEquipment).mockResolvedValue([]);
    vi.mocked(api.get).mockResolvedValue({ data: { items: [] } } as never);
  });

  it("'Abrir primeiro chamado' chega à tela de novo chamado, e não ao início", async () => {
    montar();
    await chegarAoFim();
    await userEvent.click(
      await screen.findByRole("button", { name: "Abrir primeiro chamado" }),
    );
    expect(await screen.findByText("tela de novo chamado")).toBeInTheDocument();
    expect(screen.queryByText("tela inicial")).not.toBeInTheDocument();
  });

  it("'Ir para o início' chega ao início", async () => {
    montar();
    await chegarAoFim();
    await userEvent.click(await screen.findByRole("button", { name: "Ir para o início" }));
    expect(await screen.findByText("tela inicial")).toBeInTheDocument();
  });
});
