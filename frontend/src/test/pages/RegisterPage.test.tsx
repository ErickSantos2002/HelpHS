import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import RegisterPage from "../../pages/auth/RegisterPage";

/**
 * A caixa de aceite do cadastro nomeia dois documentos. Até 25/09 só a
 * política tinha página: "termos de uso" era texto solto, porque os Termos
 * não existiam. Estes casos prendem que a pessoa consegue abrir os DOIS antes
 * de declarar que leu — e sem perder o que já digitou.
 */
describe("RegisterPage — os documentos da caixa de aceite", () => {
  function monta() {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
  }

  it.each([
    ["termos de uso", "/termos"],
    ["política de privacidade", "/privacidade"],
  ])("o link \"%s\" abre %s em nova aba", (nome, destino) => {
    monta();
    const link = screen.getByRole("link", { name: nome });
    expect(link.getAttribute("href")).toBe(destino);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("clicar no link dos termos não marca a caixa de aceite", async () => {
    // O link vive dentro do <label> da caixa: sem conter o clique, abrir o
    // documento contaria como aceitá-lo.
    monta();
    const caixa = screen.getByRole("checkbox");
    const link = screen.getByRole("link", { name: "termos de uso" });
    link.addEventListener("click", (e) => e.preventDefault());

    await userEvent.click(link);

    expect(caixa).not.toBeChecked();
  });
});

/**
 * O olhinho da senha, pedido em 23/12/2026: o login e a tela de nova senha já
 * tinham, o cadastro não. Mesmo padrão da tela de nova senha: nome fixo no
 * botão e o estado no `aria-pressed`, e cada campo com o seu.
 */
describe("RegisterPage — mostrar a senha", () => {
  function monta() {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
  }

  it.each([
    ["Senha", "Mostrar senha", "Confirmar senha"],
    ["Confirmar senha", "Mostrar confirmação de senha", "Senha"],
  ])("o olhinho do campo %s mostra e esconde só ele", async (campo, botao, outro) => {
    monta();
    const senha = screen.getByLabelText(campo);
    const vizinho = screen.getByLabelText(outro);
    const olho = screen.getByRole("button", { name: botao });
    expect(senha).toHaveAttribute("type", "password");
    expect(olho).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(olho);
    expect(senha).toHaveAttribute("type", "text");
    expect(olho).toHaveAttribute("aria-pressed", "true");
    expect(vizinho).toHaveAttribute("type", "password");

    await userEvent.click(olho);
    expect(senha).toHaveAttribute("type", "password");
    expect(olho).toHaveAttribute("aria-pressed", "false");
  });

  it("o olhinho não envia o formulário", () => {
    monta();
    const olho = screen.getByRole("button", { name: "Mostrar senha" });
    expect(olho).toHaveAttribute("type", "button");
  });
});
