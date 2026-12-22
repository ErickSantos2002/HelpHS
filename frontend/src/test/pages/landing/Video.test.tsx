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
      "https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0",
    );
    expect(iframe).toHaveAttribute("title", TITULO);
    expect(iframe).toHaveFocus();
  });
});
