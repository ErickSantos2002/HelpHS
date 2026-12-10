import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

/**
 * Baixa o relatório pelo menu "Exportar" e devolve o arquivo que o navegador
 * recebeu. CSV e PDF deixaram de ser links soltos na página: ficam dentro do
 * menu, e o download sai por `baixarRelatorio` (blob + `<a download>`), que
 * só entrega o arquivo depois de conferir o tipo e o começo dele.
 */
async function baixarPeloMenu(page: Page, item: "Exportar CSV" | "Exportar PDF") {
  await page.getByRole("button", { name: "Exportar", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: item }).click();
  const arquivo = await download;
  const caminho = await arquivo.path();
  return { nome: arquivo.suggestedFilename(), conteudo: await readFile(caminho) };
}

test.describe("Dashboard e Relatórios", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
  });

  test("dashboard principal exibe cards de métricas", async ({ page }) => {
    await page.goto("/");
    // Admin dashboard should render stat cards
    await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible(
      { timeout: 8_000 },
    );
  });

  test("página de relatórios é acessível via sidebar", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Relatórios" }).click();
    await expect(page).toHaveURL("/reports");
    await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible(
      { timeout: 8_000 },
    );
  });

  test("relatórios carregam com período padrão de 30 dias", async ({
    page,
  }) => {
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible(
      { timeout: 8_000 },
    );

    // Period selector defaults to 30 days
    //
    // O filtro tem rótulo `sr-only` ("Período"), que é o nome acessível do
    // gatilho e não muda quando o período muda. O que está escolhido se lê
    // pelo TEXTO do gatilho: o `toHaveValue` do Playwright só serve a
    // `<input>`, `<textarea>` e `<select>` e recusa qualquer outro elemento.
    const periodSelect = page.getByRole("combobox", { name: "Período" });
    await expect(periodSelect).toContainText("Últimos 30 dias", {
      timeout: 5_000,
    });
  });

  test("filtro de período atualiza os relatórios", async ({ page }) => {
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible(
      { timeout: 8_000 },
    );

    const periodSelect = page.getByRole("combobox", { name: "Período" });
    await periodSelect.click();
    await page.getByRole("option", { name: "Últimos 7 dias" }).click();

    // O gatilho passa a mostrar o rótulo do novo período — é o texto dele que
    // diz o que está escolhido, não um `value`.
    await expect(periodSelect).toContainText("Últimos 7 dias");
    // Loading spinner disappears (API call completes)
    await expect(page.getByText("Carregando…")).not.toBeVisible({
      timeout: 8_000,
    });
  });

  // O caso só conferia que "CSV" e "PDF" estavam na tela. Hoje eles moram no
  // menu "Exportar", e o nome passou a dizer o que se prova: que cada um
  // baixa um arquivo daquele formato, não vazio.
  test("exportação baixa os relatórios em CSV e PDF", async ({ page }) => {
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible(
      { timeout: 8_000 },
    );

    const csv = await baixarPeloMenu(page, "Exportar CSV");
    expect(csv.nome).toMatch(/\.csv$/);
    expect(csv.conteudo.length).toBeGreaterThan(0);
    // Um CSV, e não uma página HTML de erro com a extensão trocada.
    expect(csv.conteudo.toString("utf8")).not.toMatch(/^\s*</);

    const pdf = await baixarPeloMenu(page, "Exportar PDF");
    expect(pdf.nome).toMatch(/\.pdf$/);
    expect(pdf.conteudo.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });

  test("página de logs de auditoria exibe registros", async ({ page }) => {
    await page.goto("/audit-logs");
    await expect(page.getByRole("heading", { name: /auditoria/i })).toBeVisible(
      { timeout: 8_000 },
    );
  });
});

test.describe("Dashboard e Relatórios — controle de acesso", () => {
  test("cliente não acessa relatórios (redireciona /403)", async ({ page }) => {
    await login(page, "client");
    await page.goto("/reports");
    await expect(page).toHaveURL(/\/403/, { timeout: 5_000 });
  });
});
