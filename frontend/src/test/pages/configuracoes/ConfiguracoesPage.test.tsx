import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

vi.mock("../../../services/slaService", () => ({
  getSLAConfigs: vi.fn(),
  updateSLAConfig: vi.fn(),
}));
vi.mock("../../../services/configuracoesService", () => ({
  leHeloPublica: vi.fn(),
  defineHeloPublica: vi.fn(),
}));

import ConfiguracoesPage from "../../../pages/configuracoes/ConfiguracoesPage";
import { SECOES_DE_CONFIGURACAO } from "../../../pages/configuracoes/secoes";
import { getSLAConfigs } from "../../../services/slaService";
import { leHeloPublica } from "../../../services/configuracoesService";

function EspiaEndereco() {
  const { pathname, search } = useLocation();
  return <p data-testid="endereco">{pathname + search}</p>;
}

function montar(endereco: string) {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <Routes>
        <Route
          path="/configuracoes"
          element={
            <>
              <ConfiguracoesPage />
              <EspiaEndereco />
            </>
          }
        />
        {/* O mesmo desvio do App.tsx, conferido no texto dele mais abaixo. */}
        <Route path="/sla-config" element={<Navigate to="/configuracoes?secao=sla" replace />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.mocked(getSLAConfigs).mockReset().mockResolvedValue([]);
  vi.mocked(leHeloPublica).mockReset().mockResolvedValue({
    ligada: false,
    atualizado_em: null,
    atualizado_por: null,
  });
});

describe("ConfiguracoesPage", () => {
  it("as seções, nesta ordem: SLA e Helô pública", () => {
    expect(SECOES_DE_CONFIGURACAO.map((s) => [s.id, s.rotulo])).toEqual([
      ["sla", "SLA"],
      ["helo-publica", "Helô pública"],
    ]);
  });

  it("abre na seção SLA quando não há secao na URL", async () => {
    montar("/configuracoes");

    const h1 = screen.getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]).toHaveTextContent("Configurações");
    expect(
      screen.getByText("Ajustes gerais do HelpHS. Só o administrador vê esta tela.")
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "SLA" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("heading", { level: 2, name: "SLA" })).toBeInTheDocument();
    expect(leHeloPublica).not.toHaveBeenCalled();
  });

  it("tocar na aba Helô pública troca a URL para ?secao=helo-publica e mostra o interruptor", async () => {
    const usuario = userEvent.setup();
    montar("/configuracoes");

    await usuario.click(screen.getByRole("tab", { name: "Helô pública" }));

    expect(screen.getByTestId("endereco")).toHaveTextContent("/configuracoes?secao=helo-publica");
    expect(screen.getByRole("heading", { level: 2, name: "Helô pública" })).toBeInTheDocument();
    expect(
      await screen.findByRole("switch", { name: "Mostrar a Helô na página inicial" })
    ).toBeInTheDocument();
  });

  it("abrir /configuracoes?secao=helo-publica cai direto na seção", async () => {
    montar("/configuracoes?secao=helo-publica");

    expect(screen.getByRole("tab", { name: "Helô pública" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(
      await screen.findByRole("switch", { name: "Mostrar a Helô na página inicial" })
    ).toBeInTheDocument();
    expect(getSLAConfigs).not.toHaveBeenCalled();
  });

  it("secao desconhecida abre a SLA", async () => {
    montar("/configuracoes?secao=nao-existe");

    expect(screen.getByRole("tab", { name: "SLA" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("heading", { level: 2, name: "SLA" })).toBeInTheDocument();
  });

  it("a /sla-config antiga leva a Configurações, na seção SLA", async () => {
    // O desvio mora no App.tsx, que monta a árvore inteira com sessão: aqui
    // confere o texto dele, e o e2e confere na tela de verdade.
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf-8");
    expect(app).toMatch(
      /<Route\s+path="\/sla-config"\s+element=\{<Navigate to="\/configuracoes\?secao=sla" replace \/>\}\s*\/>/
    );
    expect(app).toMatch(/<Route path="\/configuracoes" element=\{<ConfiguracoesPage \/>\} \/>/);

    montar("/sla-config");

    expect(screen.getByTestId("endereco")).toHaveTextContent("/configuracoes?secao=sla");
    expect(screen.getByRole("tab", { name: "SLA" })).toHaveAttribute("aria-selected", "true");
  });
});
