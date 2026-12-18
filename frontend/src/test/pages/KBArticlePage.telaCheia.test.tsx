// @vitest-environment jsdom
// Em jsdom, e não no happy-dom padrão do projeto: sob o happy-dom o DOMPurify
// descarta o `<h2>` que o `marked` gera, e o título do artigo some — o mesmo
// motivo de `lib/markdown.test.ts` rodar aqui. No navegador real o título fica.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", role: "client", name: "Cliente" } }),
}));
vi.mock("../../services/kbService", () => ({
  getKBArticle: vi.fn(),
  getKBComments: vi.fn(),
  createKBComment: vi.fn(),
  deleteKBComment: vi.fn(),
  submitKBFeedback: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../../services/libraryService", () => ({ getLibraryFileUrl: vi.fn() }));

import { MemoryRouter, Route, Routes } from "react-router-dom";
import KBArticlePage from "../../pages/kb/KBArticlePage";
import * as kbService from "../../services/kbService";

/**
 * O corpo do artigo formatado e a leitura em tela cheia.
 *
 * O defeito que isto prende: o `@tailwindcss/typography` nunca tinha sido
 * instalado, e o corpo do artigo saía sem títulos nem listas visíveis. O plugin
 * só alcança o que estiver dentro de um bloco `.prose` — por isso os casos
 * conferem a classe, e não só que o HTML virou `<h2>`.
 */
const ARTIGO = {
  id: "a1",
  title: "Titan — Manual de uso",
  content: "## Trocar o bocal\n\n- Desligue o aparelho.\n- Puxe o bocal usado.",
  slug: "titan-manual",
  category: "hardware",
  tags: [],
  status: "published",
  author_id: "u9",
  author_name: "Equipe",
  view_count: 1,
  helpful: 0,
  not_helpful: 0,
  created_at: "2026-12-18T12:00:00Z",
  updated_at: "2026-12-18T12:00:00Z",
  products: [],
} as unknown as Awaited<ReturnType<typeof kbService.getKBArticle>>;

async function montar() {
  vi.mocked(kbService.getKBArticle).mockResolvedValue(ARTIGO as never);
  vi.mocked(kbService.getKBComments).mockResolvedValue([] as never);
  render(
    <MemoryRouter initialEntries={["/kb/a1"]}>
      <Routes>
        <Route path="/kb/:id" element={<KBArticlePage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1, name: "Titan — Manual de uso" });
}

describe("KBArticlePage — corpo formatado e tela cheia", () => {
  beforeEach(() => vi.clearAllMocks());

  it("o markdown vira título e lista de verdade, dentro de um bloco `prose`", async () => {
    await montar();

    const titulo = screen.getByRole("heading", { level: 2, name: "Trocar o bocal" });
    expect(titulo.closest(".prose")).not.toBeNull();
    expect(within(titulo.closest(".prose") as HTMLElement).getAllByRole("listitem")).toHaveLength(2);
  });

  it("o botão do canto abre o mesmo artigo em tela cheia, e o X fecha", async () => {
    const user = userEvent.setup();
    await montar();
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Ler o artigo em tela cheia" }));

    const janela = screen.getByRole("dialog", { name: "Titan — Manual de uso" });
    const titulo = within(janela).getByRole("heading", { level: 2, name: "Trocar o bocal" });
    // Na tela cheia a letra é a de leitura, maior que a da página.
    expect(titulo.closest(".prose-base")).not.toBeNull();

    await user.click(within(janela).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("o cliente também vê o botão — a tela cheia não é coisa de equipe", async () => {
    await montar();
    expect(
      screen.getByRole("button", { name: "Ler o artigo em tela cheia" }),
    ).toBeInTheDocument();
  });
});
