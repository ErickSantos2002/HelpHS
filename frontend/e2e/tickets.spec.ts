import { test, expect } from "@playwright/test";
import { abrirChamado, literal, login, URL_DO_CHAMADO } from "./helpers";

test.describe("Tickets", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
  });

  test("lista de tickets é acessível via sidebar", async ({ page }) => {
    await page.getByRole("link", { name: "Tickets" }).click();
    await expect(page).toHaveURL("/tickets");
    await expect(page.getByRole("heading", { name: /tickets/i })).toBeVisible();
  });

  test("filtro por prioridade atualiza a lista", async ({ page }) => {
    await page.goto("/tickets");
    // O nome do caso dizia "status", e a barra de /tickets NUNCA teve filtro
    // de status: o primeiro campo sempre foi o de prioridade, e "open" jamais
    // esteve entre os valores dele. O gesto novo vai no filtro que existe —
    // gatilho pelo nome acessível (o rótulo `sr-only` "Prioridade") e escolha
    // pelo RÓTULO da opção —, e o nome do caso passou a dizer isso.
    const prioridade = page.getByRole("combobox", { name: "Prioridade" });
    await prioridade.click();
    await page.getByRole("option", { name: "Alta" }).click();
    await expect(prioridade).toContainText("Alta");
    // The count subtitle updates with the result — a tela diz "N ticket(s)
    // encontrado(s)", e não "chamados".
    await expect(page.getByText(/tickets? encontrados?/i)).toBeVisible({
      timeout: 5_000,
    });
  });

  test("abre formulário de novo ticket", async ({ page }) => {
    await page.goto("/tickets");
    // "Abrir chamado" leva a outra página: é link, e não botão.
    await page.getByRole("link", { name: "Abrir chamado" }).click();
    await expect(page).toHaveURL("/tickets/new");
    // Heading is "Abrir chamado" on the form page
    await expect(
      page.getByRole("heading", { name: /abrir chamado/i }),
    ).toBeVisible({ timeout: 5_000 });
  });

  test("cria novo ticket com sucesso", async ({ page }) => {
    // O `POST /tickets` com 201 e a navegação para `/tickets/<uuid>` são
    // asseverados dentro de `abrirChamado`.
    const { titulo } = await abrirChamado(
      page,
      "Teste E2E",
      "Descrição criada por teste automatizado.",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: titulo }),
    ).toBeVisible();
  });

  // A lista de /tickets é um quadro por situação (uma `section` por coluna),
  // e não mais uma tabela: cada chamado é um cartão-link. O caso também não
  // depende mais de "algum chamado que outro teste tenha deixado" — o seed do
  // e2e não cria chamado, e o banco começa vazio. Ele cria o seu e o procura
  // na coluna em que um chamado novo tem de estar.
  test("detalhe do ticket exibe informações do chamado", async ({ page }) => {
    const { titulo, url } = await abrirChamado(
      page,
      "Lista E2E",
      "Chamado criado para ser aberto pela lista.",
    );

    await page.goto("/tickets");
    await page
      .getByRole("region", { name: "Aberto" })
      .getByRole("link", { name: literal(titulo) })
      .click();
    await expect(page).toHaveURL(url);
    // Should show protocol, status, description section
    await expect(page.getByText(/HS-/).first()).toBeVisible({ timeout: 5_000 });
    // A descrição fica na aba Detalhes (o detalhe abre na Conversa).
    await page.getByRole("button", { name: "Detalhes", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Descrição completa" }),
    ).toBeVisible();
  });

  // O detalhe não tem botão "Voltar": a volta para a lista é o link "Tickets"
  // da trilha no topo da página. O nome do caso passou a dizer isso.
  test("trilha do detalhe retorna para lista de tickets", async ({ page }) => {
    const { titulo } = await abrirChamado(
      page,
      "Trilha E2E",
      "Chamado criado para testar a volta pela trilha.",
    );

    await page.goto("/tickets");
    await page
      .getByRole("region", { name: "Aberto" })
      .getByRole("link", { name: literal(titulo) })
      .click();
    await expect(page).toHaveURL(URL_DO_CHAMADO);

    await page
      .getByRole("navigation", { name: "Trilha" })
      .getByRole("link", { name: "Tickets" })
      .click();
    await expect(page).toHaveURL("/tickets");
  });
});
