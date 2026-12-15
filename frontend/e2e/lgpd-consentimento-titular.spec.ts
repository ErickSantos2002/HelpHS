import { randomBytes } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { entrarSemExporASenha, login, respostaDaCriacao } from "./helpers";

// Fictício e válido (celular de 11 dígitos, DDD 81). Diferente do de
// `users-management.spec.ts` só para os dois cadastros não se confundirem.
const TELEFONE_FICTICIO = "(81) 98765-4320";

/**
 * O que vai para o campo "Senha *" do cadastro no lugar da senha. Passa na
 * regra do formulário (8+, maiúscula, número), e não é credencial de nada: a
 * senha de verdade é sorteada a cada execução e só existe na memória do
 * teste — mesma receita de `entrarSemExporASenha`, aplicada ao cadastro.
 */
const NO_LUGAR_DA_SENHA = "SenhaForaDoRelatorio1";

/** CNPJ sintético e válido: 12 dígitos sorteados e os dois verificadores. */
function cnpjSintetico(): string {
  const base = Array.from(randomBytes(12), (b) => b % 10);
  const digito = (numeros: number[]) => {
    const pesos = numeros.length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const resto = numeros.reduce((s, n, i) => s + n * pesos[i], 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(base);
  const d2 = digito([...base, d1]);
  return [...base, d1, d2].join("");
}

/**
 * Cria o cliente pela tela de Usuários, trocando a senha fora da página: o
 * formulário recebe `NO_LUGAR_DA_SENHA`, e a interceptação do `POST /users`
 * põe a sorteada no corpo. Devolve o JSON do `201`.
 */
async function criarClientePeloAdmin(
  page: Page,
  dados: { nome: string; email: string; senha: string },
) {
  await page.route("**/users", async (rota) => {
    const pedido = rota.request();
    const corpo = pedido.method() === "POST"
      ? (pedido.postDataJSON() as { password?: unknown } | null)
      : null;
    if (corpo?.password !== NO_LUGAR_DA_SENHA) {
      await rota.continue();
      return;
    }
    await rota.continue({
      postData: JSON.stringify({ ...corpo, password: dados.senha }),
    });
  });

  await page.goto("/users");
  await page.getByRole("button", { name: "Novo usuário" }).click();
  await expect(
    page.getByRole("heading", { name: "Novo usuário" }),
  ).toBeVisible({ timeout: 5_000 });

  await page.getByLabel("Nome *").fill(dados.nome);
  await page.getByLabel("E-mail *").fill(dados.email);
  await page.getByLabel("Senha *").fill(NO_LUGAR_DA_SENHA);
  await page.getByRole("combobox", { name: "Perfil *" }).click();
  await page.getByRole("option", { name: "Cliente" }).click();
  await page.getByLabel("Telefone").fill(TELEFONE_FICTICIO);

  const criacao = respostaDaCriacao(page, "/users");
  await page.getByRole("button", { name: "Criar usuário" }).click();
  const resposta = await criacao;
  expect(resposta.status()).toBe(201);
  await page.unroute("**/users");
  return (await resposta.json()) as {
    id: string;
    email: string;
    lgpd_consent: boolean;
    lgpd_consent_at: string | null;
  };
}

// #2751, opção B: a conta criada pela equipe nasce SEM consentimento, e só o
// próprio titular o concede — pela ação do perfil, com `LGPD_EXIGE_REACEITE`
// desligado (o padrão, e o do workflow de e2e, que não define a variável).
test.describe("Consentimento LGPD pelo titular", () => {
  test("cliente criado pela equipe concede o consentimento pelo próprio perfil", async ({
    page,
    browser,
    baseURL,
  }) => {
    const ts = Date.now();
    const cliente = {
      nome: "Cliente LGPD E2E",
      email: `e2e.lgpd.${ts}@test.com`,
      senha: `E2e-${randomBytes(12).toString("hex")}-aA1`,
    };

    // 1–2. O admin cria o cliente com telefone válido: 201, e sem
    // consentimento automático.
    await login(page, "admin");
    const criado = await criarClientePeloAdmin(page, cliente);
    expect(criado.email).toBe(cliente.email);
    expect(criado.lgpd_consent).toBe(false);
    expect(criado.lgpd_consent_at).toBeNull();

    // 3. O cliente entra na própria conta, num contexto separado (nada da
    // sessão do admin passa para cá), e conclui o onboarding.
    const contexto = await browser.newContext({ baseURL });
    const titular = await contexto.newPage();
    try {
      // As consultas de CNPJ e CEP sairiam do backend para a brasilapi e a
      // viacep. O teste não depende delas, e um dado sintético não tem por
      // que ir a terceiros: respondem "não encontrado", e o formulário segue
      // pelo preenchimento manual, que é o caminho dele para esse caso.
      for (const consulta of ["**/auth/cnpj/**", "**/auth/cep/**"]) {
        await titular.route(consulta, (rota) =>
          rota.fulfill({ status: 404, json: { detail: "não encontrado" } }),
        );
      }

      await entrarSemExporASenha(titular, cliente.email, cliente.senha);
      await expect(titular).toHaveURL(/\/onboarding$/, { timeout: 10_000 });

      await titular.getByLabel("CNPJ *").fill(cnpjSintetico());
      await titular.getByLabel("Nome da empresa").fill("Empresa Sintética E2E");
      await titular.getByLabel("CEP *").fill("50000-000");
      await titular.getByLabel("Endereço").fill("Rua Fictícia, 1");
      const onboarding = titular.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" &&
          new URL(r.url()).pathname.endsWith("/users/me/onboarding"),
      );
      await titular.getByRole("button", { name: "Continuar" }).click();
      expect((await onboarding).status()).toBe(200);
      await titular.getByRole("button", { name: "Pular por agora" }).click();
      await expect(
        titular.getByRole("heading", { name: "Tudo pronto!" }),
      ).toBeVisible();
      await titular.getByRole("button", { name: "Ir para o início" }).click();

      // 4. O perfil diz "Não concedido". A consulta do `ReaceiteGuard` é a
      // prova, na execução, de que o re-aceite global está desligado: sem
      // aceite nenhum, nada fica pendente — ligado, a Política estaria.
      const situacao = titular.waitForResponse(
        (r) =>
          r.request().method() === "GET" &&
          new URL(r.url()).pathname.endsWith("/users/me/lgpd-consent"),
      );
      await titular.goto("/profile");
      const lida = await situacao;
      expect(lida.status()).toBe(200);
      expect(await lida.json()).toMatchObject({
        revisao_politica_aceita: null,
        politica_pendente: false,
        termos_pendentes: false,
        precisa_reaceitar: false,
      });
      await expect(
        titular.getByText("Não concedido", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });

      // 5–7. O diálogo abre com a caixa vazia e o Confirmar travado.
      await titular.getByRole("button", { name: "Dar consentimento" }).click();
      const dialogo = titular.getByRole("dialog", { name: "Consentimento LGPD" });
      await expect(dialogo).toBeVisible();
      const caixa = dialogo.getByRole("checkbox", {
        name: /Li e aceito os termos de uso/,
      });
      const confirmar = dialogo.getByRole("button", { name: "Confirmar" });
      await expect(caixa).not.toBeChecked();
      await expect(confirmar).toBeDisabled();

      // 8–10. O titular marca e confirma: um PATCH dele mesmo, com `true`.
      await caixa.check();
      await expect(confirmar).toBeEnabled();
      const manifestacao = titular.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" &&
          new URL(r.url()).pathname.endsWith("/users/me/lgpd-consent"),
      );
      await confirmar.click();
      const resposta = await manifestacao;
      expect(resposta.request().postDataJSON()).toEqual({ lgpd_consent: true });
      expect(resposta.status()).toBe(200);
      const concedido = await resposta.json();
      expect(concedido.id).toBe(criado.id);
      expect(concedido.lgpd_consent).toBe(true);
      expect(concedido.lgpd_consent_at).not.toBeNull();
      await expect(dialogo).toBeHidden();
      await expect(
        titular.getByRole("status").filter({ hasText: "Consentimento registrado." }),
      ).toBeVisible();

      // 11. O perfil mostra o que o servidor devolveu.
      const estadoConcedido = titular.getByText(
        /^Concedido em \d{2}\/\d{2}\/\d{4}$/,
      );
      await expect(estadoConcedido).toBeVisible();
      await expect(
        titular.getByRole("button", { name: "Dar consentimento" }),
      ).toHaveCount(0);

      // 12. E continua assim depois de recarregar: veio do banco, não da tela.
      await titular.reload();
      await expect(estadoConcedido).toBeVisible({ timeout: 10_000 });
      await expect(titular.getByText("Não concedido", { exact: true })).toHaveCount(0);
      await expect(
        titular.getByRole("button", { name: "Dar consentimento" }),
      ).toHaveCount(0);
    } finally {
      await contexto.close();
    }
  });
});
