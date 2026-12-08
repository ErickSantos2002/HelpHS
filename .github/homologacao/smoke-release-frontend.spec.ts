/**
 * Smoke da homologação da v1.23.3 (SEC-DEP-01, TaskHS #2765).
 *
 * Só roda dentro do workflow `homologacao-release-frontend.yml`, no contêiner
 * do Playwright, ligado à rede `--internal` do laboratório. Não usa o
 * `playwright.config.ts` do frontend (aquele sobe um servidor de
 * desenvolvimento). Tudo o que o spec precisa vem por variável de ambiente; sem
 * uma delas, o spec falha antes de abrir o navegador.
 *
 * O mesmo arquivo roda duas vezes, sobre a mesma API e o mesmo banco:
 *   FASE=candidata    front v1.23.3: abre um chamado sintético pela tela,
 *                     manda uma mensagem no chat e consulta as duas coisas.
 *   FASE=recuperacao  front v1.23.2, depois da troca: encontra o chamado e a
 *                     mensagem da fase anterior e manda uma segunda mensagem.
 *
 * Três perfis, todos sintéticos e só do banco descartável:
 *   cliente  `app.seeds_e2e` (abre o chamado e conversa);
 *   técnico  criado pelo admin via `POST /users` antes do smoke; só consulta
 *            o chamado e lê as mensagens, e é barrado na área do admin;
 *   admin    a conta de `app.seeds`, com senha efêmera; entra nas duas áreas
 *            que só o admin vê.
 * Os testes rodam em série e na ordem do arquivo: o técnico lê o que o
 * cliente acabou de escrever.
 *
 * O roteiro distingue dois "não encontrado" diferentes:
 *   - HTTP (nginx): rota desconhecida recebe 200 com o index.html (fallback da
 *     SPA, `try_files $uri /index.html`), enquanto arquivo ausente em
 *     /assets/ recebe 404 de verdade, porque essa location não tem fallback.
 *   - Tela (React Router): a rota `*` mostra a página 404 do frontend sobre
 *     aquele mesmo HTTP 200.
 *
 * Nada de screenshot, trace ou vídeo: o workflow não passa configuração, e os
 * padrões do Playwright sem configuração são "off".
 */
import { expect, test, type Page } from "@playwright/test";

function exige(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`variável de ambiente ausente: ${nome}`);
  return valor;
}

const FRONT = exige("FRONT_URL").replace(/\/+$/, "");
const FASE = exige("FASE");
const VERSAO = exige("VERSAO_ESPERADA");
const EMAIL = exige("E2E_EMAIL");
const SENHA = exige("E2E_SENHA");
const ADMIN_EMAIL = exige("ADMIN_EMAIL");
const ADMIN_SENHA = exige("ADMIN_SENHA");
const TECNICO_EMAIL = exige("TECNICO_EMAIL");
const TECNICO_SENHA = exige("TECNICO_SENHA");
const TITULO = exige("TITULO_CHAMADO");
const MSG_CANDIDATA = exige("MSG_CANDIDATA");
const MSG_RECUPERACAO = exige("MSG_RECUPERACAO");

if (FASE !== "candidata" && FASE !== "recuperacao") {
  throw new Error(`FASE inválida: ${FASE}`);
}

const ROTA_INEXISTENTE = "/rota-inexistente-homologacao-v1233";
const URL_CHAMADO = /\/tickets\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test.describe.configure({ mode: "serial" });

test("nginx: fallback da SPA, 404 real em /assets e cabeçalhos", async ({ request }) => {
  const raiz = await request.get(`${FRONT}/`);
  expect(raiz.status()).toBe(200);
  expect(raiz.headers()["content-type"]).toContain("text/html");
  const indice = await raiz.text();
  expect(indice).toContain('<div id="root">');

  const indexHtml = await request.get(`${FRONT}/index.html`);
  expect(indexHtml.status()).toBe(200);
  expect(indexHtml.headers()["cache-control"]).toBe("no-cache");
  expect(indexHtml.headers()["x-content-type-options"]).toBe("nosniff");

  // Rota que não existe em lugar nenhum: o nginx não sabe disso e devolve o
  // index.html com 200. Quem diz "não encontrado" é a tela, mais abaixo.
  for (const caminho of [ROTA_INEXISTENTE, "/tickets/00000000-0000-0000-0000-000000000000", "/login"]) {
    const r = await request.get(`${FRONT}${caminho}`);
    expect(r.status(), `HTTP de ${caminho}`).toBe(200);
    expect(await r.text(), `corpo de ${caminho} é o index.html`).toBe(indice);
  }

  // Asset de verdade: 200 e imutável.
  const script = indice.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  expect(script, "index.html referencia um script em /assets").toBeTruthy();
  const asset = await request.get(`${FRONT}${script}`);
  expect(asset.status()).toBe(200);
  expect(asset.headers()["cache-control"]).toContain("immutable");

  // Asset ausente: 404 do nginx, não o index.html.
  const ausente = await request.get(`${FRONT}/assets/nao-existe-homologacao-v1233.js`);
  expect(ausente.status()).toBe(404);
});

async function entra(page: Page, email: string, senha: string) {
  await page.goto(`${FRONT}/login`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function sai(page: Page) {
  await page.getByRole("button", { name: /Menu do usuário/i }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await page.waitForURL("**/login", { timeout: 20_000 });
}

async function paginaNaoEncontrada(page: Page) {
  const resposta = await page.goto(`${FRONT}${ROTA_INEXISTENTE}`);
  // O HTTP é o fallback da SPA; a página 404 é do frontend.
  expect(resposta?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ir para o início" })).toBeVisible();
}

function menuPrincipal(page: Page) {
  return page.getByRole("navigation", { name: "Navegação principal" });
}

async function versaoExibida(page: Page) {
  await expect(page.getByRole("button", { name: `HelpHS ${VERSAO}`, exact: true })).toBeVisible();
}

async function navega(page: Page) {
  const menu = menuPrincipal(page);
  await menu.getByRole("link", { name: /^Tickets/ }).click();
  await expect(page).toHaveURL(`${FRONT}/tickets`);
  await expect(page.getByRole("heading", { name: "Tickets", level: 1 })).toBeVisible();

  await menu.getByRole("link", { name: /^Base de Conhecimento/ }).click();
  await expect(page).toHaveURL(`${FRONT}/kb`);

  await menu.getByRole("link", { name: /^Dashboard/ }).click();
  await expect(page).toHaveURL(`${FRONT}/`);
}

async function abreChamadoPelaLista(page: Page) {
  await page.goto(`${FRONT}/tickets`);
  await page.getByRole("link", { name: TITULO }).first().click();
  await expect(page).toHaveURL(URL_CHAMADO);
  await expect(page.getByRole("heading", { name: TITULO, level: 1 })).toBeVisible();
}

async function chatConectado(page: Page) {
  // No ChatPanel, "Conectado" é o `title` do ponto de status do socket; o texto
  // visível ao lado dele é "ao vivo". Os dois só aparecem com o estado
  // `connected` e são únicos na tela.
  await expect(page.getByTitle("Conectado", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("ao vivo", { exact: true })).toBeVisible();
}

async function enviaMensagem(page: Page, texto: string) {
  await chatConectado(page);
  await page.getByPlaceholder(/Escreva uma mensagem/).fill(texto);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText(texto, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
}

async function linkProfundoComRecarga(page: Page) {
  const endereco = page.url();
  expect(endereco).toMatch(URL_CHAMADO);
  // Endereço aberto direto (o nginx entrega o index.html) e depois recarregado.
  await page.goto("about:blank");
  await page.goto(endereco);
  await expect(page.getByRole("heading", { name: TITULO, level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: TITULO, level: 1 })).toBeVisible();
  await page.goto(`${FRONT}/tickets`);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tickets", level: 1 })).toBeVisible();
}

test(`tela (${FASE}): login, navegação, chamado, chat, 404 e logout`, async ({ page }) => {
  test.setTimeout(180_000);

  await test.step("404 do frontend sem sessão", () => paginaNaoEncontrada(page));

  await test.step("login do cliente sintético", () => entra(page, EMAIL, SENHA));

  await test.step(`versão exibida é ${VERSAO}`, () => versaoExibida(page));

  await test.step("navegação pelo menu", () => navega(page));

  if (FASE === "candidata") {
    await test.step("abre o chamado sintético pela tela", async () => {
      await page.goto(`${FRONT}/tickets/new`);
      await expect(page.getByRole("heading", { name: "Abrir chamado" })).toBeVisible();
      await page.getByPlaceholder(/^Ex: Sem acesso/).fill(TITULO);
      await page.getByRole("group", { name: "Categoria" }).getByText("Software", { exact: true }).click();
      await page
        .getByPlaceholder(/Descreva o problema com detalhes/)
        .fill("Chamado sintético da homologação da v1.23.3. Nenhum dado real.");
      await page.getByRole("button", { name: "Revisar e enviar" }).click();
      await page.getByRole("button", { name: "Confirmar e enviar" }).click();
      await page.waitForURL(URL_CHAMADO, { timeout: 20_000 });
      await expect(page.getByRole("heading", { name: TITULO, level: 1 })).toBeVisible();
    });

    await test.step("envia e consulta a mensagem no chat", async () => {
      await enviaMensagem(page, MSG_CANDIDATA);
      await page.reload();
      await expect(page.getByText(MSG_CANDIDATA, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    });

    await test.step("consulta o chamado pela lista", () => abreChamadoPelaLista(page));
  } else {
    await test.step("encontra o chamado da fase anterior pela lista", () => abreChamadoPelaLista(page));

    await test.step("a mensagem da fase anterior continua no chat", async () => {
      await expect(page.getByText(MSG_CANDIDATA, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    });

    await test.step("o chat da v1.23.2 envia sobre os mesmos dados", () => enviaMensagem(page, MSG_RECUPERACAO));
  }

  await test.step("link profundo com recarga", () => linkProfundoComRecarga(page));

  await test.step("404 do frontend com sessão", () => paginaNaoEncontrada(page));

  await test.step("logout", async () => {
    await page.goto(`${FRONT}/`);
    await sai(page);
  });
});

test(`técnico (${FASE}): login, chamado do cliente, leitura do chat e logout`, async ({ page }) => {
  test.setTimeout(120_000);

  await test.step("login do técnico sintético", () => entra(page, TECNICO_EMAIL, TECNICO_SENHA));

  await test.step(`versão exibida é ${VERSAO}`, () => versaoExibida(page));

  await test.step("menu do técnico sem as áreas só do admin", async () => {
    const menu = menuPrincipal(page);
    await expect(menu.getByRole("link", { name: /^Tickets/ })).toBeVisible();
    await expect(menu.getByRole("link", { name: /^Audit Logs/ })).toHaveCount(0);
    await expect(menu.getByRole("link", { name: /^Configuração SLA/ })).toHaveCount(0);
  });

  await test.step("consulta o chamado do cliente pela lista", () => abreChamadoPelaLista(page));

  await test.step("lê as mensagens do cliente", async () => {
    await expect(page.getByText(MSG_CANDIDATA, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    if (FASE === "recuperacao") {
      await expect(page.getByText(MSG_RECUPERACAO, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    }
  });

  await test.step("área só do admin recusa o técnico", async () => {
    await page.goto(`${FRONT}/audit-logs`);
    await expect(page).toHaveURL(`${FRONT}/403`);
    await expect(page.getByRole("heading", { name: "Acesso negado" })).toBeVisible();
  });

  await test.step("logout", async () => {
    await page.goto(`${FRONT}/`);
    await sai(page);
  });
});

test(`admin (${FASE}): login, áreas só do admin e logout`, async ({ page }) => {
  test.setTimeout(120_000);

  await test.step("login do admin sintético", () => entra(page, ADMIN_EMAIL, ADMIN_SENHA));

  await test.step(`versão exibida é ${VERSAO}`, () => versaoExibida(page));

  await test.step("Audit Logs pelo menu", async () => {
    await menuPrincipal(page).getByRole("link", { name: /^Audit Logs/ }).click();
    await expect(page).toHaveURL(`${FRONT}/audit-logs`);
    await expect(page.getByRole("heading", { name: "Logs de Auditoria", level: 1 })).toBeVisible();
  });

  await test.step("Configuração SLA pelo menu", async () => {
    await menuPrincipal(page).getByRole("link", { name: /^Configuração SLA/ }).click();
    await expect(page).toHaveURL(`${FRONT}/sla-config`);
    await expect(page.getByRole("heading", { name: "Configurações de SLA", level: 1 })).toBeVisible();
  });

  await test.step("logout", async () => {
    await page.goto(`${FRONT}/`);
    await sai(page);
  });
});
