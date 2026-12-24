import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/configuracoesService", () => ({
  leHeloPublica: vi.fn(),
  defineHeloPublica: vi.fn(),
}));

import { SecaoHeloPublica } from "../../../pages/configuracoes/SecaoHeloPublica";
import {
  defineHeloPublica,
  leHeloPublica,
  type InterruptorDaHeloPublica,
} from "../../../services/configuracoesService";

const mockLe = vi.mocked(leHeloPublica);
const mockDefine = vi.mocked(defineHeloPublica);

const NOME = "Mostrar a Helô na página inicial";

beforeEach(() => {
  mockLe.mockReset();
  mockDefine.mockReset();
});

describe("SecaoHeloPublica", () => {
  it("mostra o estado do banco e quem mudou por último", async () => {
    // 15:30 em São Paulo.
    mockLe.mockResolvedValue({
      ligada: true,
      atualizado_em: "2026-12-23T18:30:00Z",
      atualizado_por: "Ana Admin",
    });
    render(<SecaoHeloPublica />);

    expect(screen.getByRole("heading", { level: 2, name: "Helô pública" })).toBeInTheDocument();
    expect(await screen.findByRole("switch", { name: NOME })).toBeChecked();
    expect(
      screen.getByText(
        "Com a Helô ligada, a bolinha dela aparece no canto da página inicial para quem ainda não entrou no sistema. A Helô dentro dos chamados não muda."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Última mudança: 23/12/2026 15:30, por Ana Admin")).toBeInTheDocument();
  });

  it("sem mudança nenhuma ainda, diz que nunca foi ligada", async () => {
    mockLe.mockResolvedValue({ ligada: false, atualizado_em: null, atualizado_por: null });
    render(<SecaoHeloPublica />);

    expect(await screen.findByRole("switch", { name: NOME })).not.toBeChecked();
    expect(screen.getByText("Ainda não foi ligada.")).toBeInTheDocument();
  });

  it("ligar chama defineHeloPublica(true) e atualiza a linha da última mudança", async () => {
    mockLe.mockResolvedValue({ ligada: false, atualizado_em: null, atualizado_por: null });
    let solta: (e: InterruptorDaHeloPublica) => void = () => {};
    mockDefine.mockImplementation(
      () =>
        new Promise((resolver) => {
          solta = resolver;
        })
    );
    const usuario = userEvent.setup();
    render(<SecaoHeloPublica />);
    const interruptor = await screen.findByRole("switch", { name: NOME });

    await usuario.click(interruptor);

    expect(mockDefine).toHaveBeenCalledWith(true);
    // Grava na hora; enquanto salva, não aceita outro toque.
    expect(interruptor).toBeChecked();
    expect(interruptor).toBeDisabled();

    await act(async () => {
      solta({ ligada: true, atualizado_em: "2026-12-24T12:05:00Z", atualizado_por: "Ana Admin" });
    });

    expect(interruptor).toBeEnabled();
    expect(interruptor).toBeChecked();
    expect(screen.getByText("Última mudança: 24/12/2026 09:05, por Ana Admin")).toBeInTheDocument();
  });

  it("erro ao salvar volta o interruptor e mostra o motivo", async () => {
    mockLe.mockResolvedValue({ ligada: false, atualizado_em: null, atualizado_por: null });
    mockDefine.mockRejectedValue({
      isAxiosError: true,
      response: { status: 403, data: { detail: "Sem permissão para esta ação." } },
    });
    const usuario = userEvent.setup();
    render(<SecaoHeloPublica />);
    const interruptor = await screen.findByRole("switch", { name: NOME });

    await usuario.click(interruptor);

    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão para esta ação.");
    expect(interruptor).not.toBeChecked();
    expect(interruptor).toBeEnabled();
  });

  it("erro ao ler mostra o motivo e não desenha um interruptor que mente", async () => {
    mockLe.mockRejectedValue(new Error("Network Error"));
    render(<SecaoHeloPublica />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
