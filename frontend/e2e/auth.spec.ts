import { test, expect } from "@playwright/test";
import { login, logout } from "./helpers";

test.describe("Autenticação", () => {
  test("redireciona para /login quando não autenticado", async ({ page }) => {
    await page.goto("/tickets");
    await expect(page).toHaveURL(/\/login/);
  });

  test("em / sem sessão mostra a landing, e Entrar leva ao login", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /Aparelho parado/ })).toBeVisible();
    await page.getByRole("link", { name: "Entrar" }).first().click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("exibe erro com credenciais inválidas", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill("admin@healthsafety.com");
    // `exact` pelo mesmo motivo do helpers.ts: o olho de revelar senha também
    // casa com "Senha" na busca por rótulo.
    await page.getByLabel("Senha", { exact: true }).fill("senhaerrada123");
    const tentativa = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "POST" &&
        new URL(resposta.url()).pathname.endsWith("/auth/login"),
    );
    await page.getByRole("button", { name: "Entrar" }).click();
    // O backend recusou — e não foi a tela que deixou de enviar.
    expect((await tentativa).status()).toBe(401);
    // Should stay on login page (not redirect on failure)
    await expect(page).toHaveURL(/\/login/, { timeout: 8_000 });
    // A recusa aparece para quem digitou. O título da tela é "Bem-vindo de
    // volta" (não existe mais um título "Entrar"; "Entrar" é o botão).
    await expect(page.getByRole("alert")).toContainText(
      "E-mail ou senha incorretos.",
    );
    await expect(
      page.getByRole("heading", { name: "Bem-vindo de volta" }),
    ).toBeVisible();
  });

  test("login admin com sucesso e exibe dashboard", async ({ page }) => {
    await login(page, "admin");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible(
      { timeout: 8_000 },
    );
  });

  test("logout leva à landing", async ({ page }) => {
    await login(page, "admin");
    await logout(page);
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  // Sair de `/` sempre deu certo. De outra página, o AuthGuard mandava para
  // `/login` antes de o "Sair" chegar em `/` (revisão final da landing).
  test("logout de outra página também leva à landing", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/tickets");
    await expect(page).toHaveURL((url) => url.pathname === "/tickets");
    await logout(page);
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test("após login não acessa /login novamente (redireciona para /)", async ({
    page,
  }) => {
    await login(page, "admin");
    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });
});
