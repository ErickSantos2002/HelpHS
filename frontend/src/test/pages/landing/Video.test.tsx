import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Video } from "../../../pages/landing/Video";

const TITULO = "Phoebus na operação de frota";

describe("Video", () => {
  it("antes do clique: miniatura local, botão com nome e nada do YouTube", () => {
    const { container } = render(<Video id="abc123" titulo={TITULO} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img")).toHaveAttribute("src", "/landing/videos/abc123.jpg");
    expect(screen.getByRole("button", { name: `Assistir: ${TITULO}` })).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/youtube|ytimg|google/i);
  });

  it("depois do clique: player do domínio sem cookies, com título, e o foco vai para ele", async () => {
    const { container } = render(<Video id="abc123" titulo={TITULO} />);
    await userEvent.click(screen.getByRole("button", { name: `Assistir: ${TITULO}` }));
    const iframe = container.querySelector("iframe");
    expect(iframe).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0"
    );
    expect(iframe).toHaveAttribute("title", TITULO);
    expect(iframe).toHaveFocus();
  });

  // A moldura corta o que passa da borda (cantos arredondados). O anel de foco
  // do botão e o contorno do iframe ficavam cortados: quem usa o teclado não
  // via onde estava. Agora o anel é da moldura, por fora (revisão final).
  it("o foco do teclado aparece na moldura, por fora do recorte", async () => {
    const { container } = render(<Video id="abc123" titulo={TITULO} />);
    const botao = screen.getByRole("button", { name: `Assistir: ${TITULO}` });
    const moldura = botao.parentElement as HTMLElement;
    expect(moldura).toHaveClass("overflow-hidden");
    expect(moldura.className).toContain("has-[:focus-visible]:ring-4");
    expect(botao).toHaveClass("focus-visible:outline-none");

    await userEvent.click(botao);
    expect(container.querySelector("iframe")).toHaveClass("focus-visible:outline-none");
  });
});
