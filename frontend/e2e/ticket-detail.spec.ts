import { test, expect } from "@playwright/test";
import { abrirChamado, login } from "./helpers";

test.describe("Ticket Detail — Interações", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
  });

  // Cria o chamado pelo formulário de verdade e para no detalhe dele. O passo
  // a passo mora em `helpers.ts`, junto do de `tickets.spec.ts`.
  async function createAndOpenTicket(page: Parameters<typeof login>[0]) {
    return abrirChamado(
      page,
      "Detail E2E",
      "Descrição para teste de detalhe do chamado.",
    );
  }

  test("exibe seções principais do detalhe (protocolo, descrição, chat)", async ({
    page,
  }) => {
    await createAndOpenTicket(page);

    await expect(page.getByText(/HS-/).first()).toBeVisible({ timeout: 5_000 });
    // O detalhe abre na aba Conversa, que é onde fica o chat.
    await expect(page.getByPlaceholder(/escreva uma mensagem/i)).toBeVisible({
      timeout: 5_000,
    });
    // A descrição fica na aba Detalhes — o título da seção é "Descrição
    // completa", e ela não existe no DOM enquanto outra aba está aberta.
    await page.getByRole("button", { name: "Detalhes", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Descrição completa" }),
    ).toBeVisible();
    await expect(
      page.getByText("Descrição para teste de detalhe do chamado."),
    ).toBeVisible();
  });

  test("abre modal de alteração de status e confirma novo status", async ({
    page,
  }) => {
    await createAndOpenTicket(page);

    // Staff sidebar should show "Alterar status"
    await page.getByRole("button", { name: "Alterar status" }).click();

    // Modal opens
    await expect(
      page.getByRole("heading", { name: "Alterar status" }),
    ).toBeVisible({ timeout: 5_000 });

    // Select first available transition (in_progress for an open ticket)
    //
    // O campo virou `SelectMenu`: abrir o painel e clicar na linha. Continua
    // pela POSIÇÃO, como antes — o caso não quer um status específico, quer a
    // primeira transição que o chamado oferece, e cravar o rótulo o amarraria
    // à ordem de `TICKET_TRANSITIONS`. A linha 0 é o "Selecione" do
    // `placeholder`, igual à primeira `<option>` do campo nativo.
    const statusSelect = page.getByRole("combobox", { name: "Novo status" });
    await statusSelect.click();
    await page.getByRole("listbox").getByRole("option").nth(1).click();

    await page.getByRole("button", { name: "Confirmar" }).click();

    // Modal closes after successful status change
    await expect(
      page.getByRole("heading", { name: "Alterar status" }),
    ).not.toBeVisible({ timeout: 8_000 });
  });

  test("abre modal de atribuição de técnico", async ({ page }) => {
    await createAndOpenTicket(page);

    await page.getByRole("button", { name: /atribuir técnico/i }).click();

    await expect(
      page.getByRole("heading", { name: /atribuir técnico/i }),
    ).toBeVisible({ timeout: 5_000 });

    // Cancel without assigning
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(
      page.getByRole("heading", { name: /atribuir técnico/i }),
    ).not.toBeVisible();
  });

  test("exibe painel de chat com textarea de mensagem", async ({ page }) => {
    await createAndOpenTicket(page);

    const chatInput = page.getByPlaceholder(/escreva uma mensagem/i);
    await expect(chatInput).toBeVisible({ timeout: 5_000 });

    await chatInput.fill("Mensagem de teste E2E");
    await expect(chatInput).toHaveValue("Mensagem de teste E2E");
  });

  // "Editar ticket" é LINK desde que navegação deixou de ser `onClick` (regra
  // do `DECISOES.md`: navegação é link, ação é botão). O nome do caso dizia
  // "botão" e passou a dizer o que a tela tem.
  test("link editar ticket navega para /tickets/:id/edit", async ({ page }) => {
    const { url } = await createAndOpenTicket(page);

    await page.getByRole("link", { name: "Editar ticket" }).click();
    // A edição é a DESTE chamado, e não de um `/tickets/<qualquer>/edit`.
    await expect(page).toHaveURL(`${url}/edit`, { timeout: 5_000 });
  });
});
