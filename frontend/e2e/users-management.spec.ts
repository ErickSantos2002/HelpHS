import { test, expect } from "@playwright/test";
import { CREDENTIALS, login, respostaDaCriacao } from "./helpers";

// Telefone fictício e válido (celular de 11 dígitos, DDD 81). O de cliente é
// obrigatório desde 18/09/2026, e o formulário aplica a máscara ao digitar.
const TELEFONE_FICTICIO = "(81) 98765-4321";

test.describe("Gestão de Usuários", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
    await page.goto("/users");
  });

  // A lista de usuários não é uma `<table>`: é um cartão com uma linha por
  // cadastro. O que prova que ela carregou são os cadastros que os seeds do
  // e2e garantem — o admin e o cliente —, e não a tag que a desenha.
  test("página de usuários exibe lista e heading", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Usuários" })).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByText("Lista de usuários")).toBeVisible();
    await expect(
      page.getByText(CREDENTIALS.admin.email, { exact: true }),
    ).toBeVisible({ timeout: 8_000 });
    await expect(
      page.getByText(CREDENTIALS.client.email, { exact: true }),
    ).toBeVisible();
  });

  test("filtra usuários por perfil", async ({ page }) => {
    const admin = page.getByText(CREDENTIALS.admin.email, { exact: true });
    const cliente = page.getByText(CREDENTIALS.client.email, { exact: true });
    await expect(cliente).toBeVisible({ timeout: 8_000 });

    // O filtro de perfil, agora pelo nome acessível: o gatilho tem rótulo
    // `sr-only` ("Perfil"), que não muda quando o filtro é escolhido — a
    // ordem dos campos na barra deixou de importar. A escolha é pelo RÓTULO
    // da opção ("Administrador"), não pelo valor.
    await page.getByRole("combobox", { name: "Perfil", exact: true }).click();
    await page.getByRole("option", { name: "Administrador" }).click();

    // O filtro vale: o admin fica, o cliente sai.
    await expect(admin).toBeVisible();
    await expect(cliente).toHaveCount(0);
  });

  test("abre modal de criação de usuário", async ({ page }) => {
    await page.getByRole("button", { name: "Novo usuário" }).click();

    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).toBeVisible({ timeout: 5_000 });

    // Form fields are visible
    await expect(page.getByLabel("Nome *")).toBeVisible();
    await expect(page.getByLabel("E-mail *")).toBeVisible();
    await expect(page.getByLabel("Senha *")).toBeVisible();
  });

  test("cria novo usuário com sucesso", async ({ page }) => {
    await page.getByRole("button", { name: "Novo usuário" }).click();
    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).toBeVisible({ timeout: 5_000 });

    const ts = Date.now();
    const email = `e2e.user.${ts}@test.com`;
    await page.getByLabel("Nome *").fill("Usuário E2E");
    await page.getByLabel("E-mail *").fill(email);
    await page.getByLabel("Senha *").fill("Senha@12345");
    // "Perfil *" é o do modal; o filtro da barra atrás dele se chama só
    // "Perfil", e o asterisco separa os dois.
    await page.getByRole("combobox", { name: "Perfil *" }).click();
    await page.getByRole("option", { name: "Cliente" }).click();
    await page.getByLabel("Telefone").fill(TELEFONE_FICTICIO);

    const criacao = respostaDaCriacao(page, "/users");
    await page.getByRole("button", { name: "Criar usuário" }).click();
    expect((await criacao).status()).toBe(201);

    // Modal closes after successful creation
    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).not.toBeVisible({ timeout: 8_000 });

    // New user email (unique) appears in the table
    await expect(page.getByText(email)).toBeVisible({ timeout: 10_000 });
  });

  // A regra que derrubava o caso acima, coberta do lado da recusa: cliente
  // sem telefone não sai do modal, e nada chega ao backend.
  test("recusa criar cliente sem telefone", async ({ page }) => {
    const envios: string[] = [];
    page.on("request", (requisicao) => {
      if (
        requisicao.method() === "POST" &&
        new URL(requisicao.url()).pathname.endsWith("/users")
      ) {
        envios.push(requisicao.url());
      }
    });

    await page.getByRole("button", { name: "Novo usuário" }).click();
    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).toBeVisible({ timeout: 5_000 });

    await page.getByLabel("Nome *").fill("Cliente sem telefone E2E");
    const ts = Date.now();
    await page.getByLabel("E-mail *").fill(`e2e.semtel.${ts}@test.com`);
    // Gerada na hora e descartável: o cadastro nem chega a ser enviado. Ela só
    // precisa passar na regra (8+, maiúscula, número) para que a recusa que
    // aparece seja a do telefone, e não a da senha.
    await page.getByLabel("Senha *").fill(`E2e${ts}`);
    await page.getByRole("combobox", { name: "Perfil *" }).click();
    await page.getByRole("option", { name: "Cliente" }).click();
    await page.getByRole("button", { name: "Criar usuário" }).click();

    await expect(
      page.getByText("Telefone é obrigatório para cliente."),
    ).toBeVisible({ timeout: 5_000 });
    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).toBeVisible();
    expect(envios).toEqual([]);
  });

  test("cancela criação de usuário sem salvar", async ({ page }) => {
    await page.getByRole("button", { name: "Novo usuário" }).click();
    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).toBeVisible({ timeout: 5_000 });

    await page.getByRole("button", { name: "Cancelar" }).click();

    await expect(
      page.getByRole("heading", { name: "Novo usuário" }),
    ).not.toBeVisible();
  });
});
