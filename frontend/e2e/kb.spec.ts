import { test, expect } from "@playwright/test";
import { login, respostaDaCriacao } from "./helpers";

test.describe("Base de Conhecimento", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
  });

  test("lista de artigos é acessível via sidebar", async ({ page }) => {
    await page.getByRole("link", { name: "Base de Conhecimento" }).click();
    await expect(page).toHaveURL("/kb");
    await expect(
      page.getByRole("heading", { name: /base de conhecimento/i }),
    ).toBeVisible();
  });

  test("filtro de pesquisa filtra artigos", async ({ page }) => {
    await page.goto("/kb");
    await page.getByPlaceholder(/buscar/i).fill("xyz_inexistente_abc");
    await expect(page.getByText(/nenhum artigo encontrado/i)).toBeVisible({
      timeout: 5_000,
    });
  });

  test("formulário de novo artigo é acessível", async ({ page }) => {
    await page.goto("/kb");
    await page.getByRole("link", { name: /novo artigo/i }).click();
    await expect(page).toHaveURL("/kb/new");
    await expect(
      page.getByRole("heading", { name: /novo artigo/i }),
    ).toBeVisible();
  });

  test("cria e visualiza novo artigo KB", async ({ page }) => {
    await page.goto("/kb/new");

    const title = `Artigo E2E ${Date.now()}`;
    // KBFormPage uses raw <label> without htmlFor — use placeholder instead
    await page.getByPlaceholder("Título do artigo").fill(title);

    // Set status to "published" so the detail page can find the article
    // O campo de Status é o `SelectMenu`: o gatilho abre um painel nosso, e a
    // escolha é um clique no RÓTULO ("Publicado"), não no valor. Localizado
    // pelo nome acessível — o `<label>` do primitivo —, e não mais pela ordem
    // dos campos na tela.
    //
    // Escolhido ANTES do Conteúdo, de propósito. O painel fecha a qualquer
    // rolagem da página, e preencher o Conteúdo rola o <main> para baixo; o
    // clique seguinte no Status rolava de volta, e o evento de rolagem chegava
    // depois de o painel abrir, fechando-o antes do clique na opção (run
    // 48121987432; reproduzido em 8 de 10 tentativas, 0 de 20 nesta ordem).
    const status = page.getByRole("combobox", { name: "Status" });
    await status.click();
    await page.getByRole("option", { name: "Publicado" }).click();
    await expect(status).toHaveText("Publicado");

    // O Conteúdo pelo rótulo ("Conteúdo *"): o texto de exemplo do campo virou
    // um modelo em Markdown, e procurar por ele quebrava a cada ajuste.
    await page
      .getByRole("textbox", { name: "Conteúdo *", exact: true })
      .fill("Conteúdo de teste criado por E2E.");

    const criacao = respostaDaCriacao(page, "/kb/articles");
    await page.getByRole("button", { name: /criar artigo/i }).click();
    const resposta = await criacao;
    expect(resposta.status()).toBe(201);
    // O artigo foi gravado PUBLICADO, e não como rascunho
    expect((await resposta.json()).status).toBe("published");

    // Should redirect to article detail with the new article's ID — um UUID:
    // o padrão antigo (`/kb/[^/]+$`) casava com o próprio `/kb/new`.
    await expect(page).toHaveURL(/\/kb\/[0-9a-f-]{36}$/, { timeout: 10_000 });
    // Article page loaded, com o título do artigo recém-criado
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible({ timeout: 5_000 });
  });
});
