import { expect, type Page, type Response } from "@playwright/test";

// O admin vem de `app.seeds` (os mesmos seeds do boot). O cliente vem de
// `app.seeds_e2e`, que só o workflow de e2e roda — e que se recusa a rodar em
// produção. Há um teste no backend garantindo que os valores daqui e de lá
// são os mesmos.
//
// Não existe técnico: nenhum spec loga como técnico, e manter credencial de
// uma conta que nenhum seed cria é armadilha para o próximo que usar.
export const CREDENTIALS = {
  admin: {
    email: process.env.ADMIN_EMAIL ?? "admin@healthsafety.com",
    password: process.env.ADMIN_PASSWORD ?? "Admin@123456",
  },
  client: {
    email: process.env.CLIENT_EMAIL ?? "client.e2e@healthsafety.com",
    password: process.env.CLIENT_PASSWORD ?? "ClientE2E@123",
  },
};

/**
 * O que vai para o campo "Senha" no lugar da senha. Não é credencial de nada:
 * é o texto que o relatório, o trace e a fotografia da página podem guardar à
 * vontade.
 */
const NO_LUGAR_DA_SENHA = "senha-fora-do-relatorio";

/**
 * Entra pela tela de login sem que a senha passe pela página.
 *
 * Tudo o que o Playwright vê da página ele pode guardar: o valor de um `fill`
 * vira título de passo no relatório HTML, o argumento de um `evaluate` e o
 * corpo das requisições vão para o trace, e o valor dos campos sai na
 * fotografia que acompanha o teste que falha. O relatório é artefato do
 * workflow — e mascarar o log do GitHub não alcança artefato.
 *
 * Por isso a senha não é digitada. O formulário recebe um texto qualquer, e a
 * troca acontece fora da página, na interceptação da própria chamada de login:
 * o corpo que o navegador montou segue para o backend com a senha de verdade
 * no lugar. O backend autentica como sempre — nada é pulado, e senha errada
 * continua sendo recusada —, e o que fica registrado é o que a página enviou.
 *
 * A interceptação vale para UMA chamada de `/auth/login` e só troca o corpo
 * que traz o texto combinado; qualquer outro passa intacto.
 */
export async function entrarSemExporASenha(
  page: Page,
  email: string,
  senha: string,
) {
  await page.route(
    "**/auth/login",
    async (rota) => {
      const corpo = rota.request().postDataJSON() as {
        password?: unknown;
      } | null;
      if (corpo?.password !== NO_LUGAR_DA_SENHA) {
        await rota.continue();
        return;
      }
      await rota.continue({
        postData: JSON.stringify({ ...corpo, password: senha }),
      });
    },
    { times: 1 },
  );

  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  // `exact` porque a tela de login tem DOIS elementos rotulados com "senha": o
  // campo (label "Senha") e o botão do olho de revelar (aria-label "Mostrar
  // senha" / "Ocultar senha", que entrou na v1.10.0). `getByLabel` casa por
  // substring e sem diferenciar caixa, então sem isto o seletor é ambíguo e o
  // Playwright recusa com "strict mode violation" — foi o que derrubou 45 dos
  // 46 testes da suíte.
  await page.getByLabel("Senha", { exact: true }).fill(NO_LUGAR_DA_SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  // Wait for redirect away from /login
  await page.waitForURL((url) => !url.pathname.includes("/login"), {
    timeout: 10_000,
  });
}

export async function login(
  page: Page,
  role: keyof typeof CREDENTIALS = "admin",
) {
  const { email, password } = CREDENTIALS[role];
  await entrarSemExporASenha(page, email, password);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: /Menu do usuário/i }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  // Desde a v1.28.0 o "Sair" leva à landing, em `/`.
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1, name: /Aparelho parado/ })).toBeVisible();
}

/**
 * A resposta do `POST` que cria o registro. Asseverar o `201` dela é o que
 * prova que o backend gravou — o modal fechar ou a tela navegar sozinhos
 * também aconteceriam com um erro tratado em silêncio. Chamar ANTES do clique
 * que dispara o envio, e esperar a promessa depois.
 */
export function respostaDaCriacao(
  page: Page,
  caminho: string,
): Promise<Response> {
  return page.waitForResponse(
    (resposta) =>
      resposta.request().method() === "POST" &&
      new URL(resposta.url()).pathname.endsWith(caminho),
  );
}

/** Escapa um texto para entrar literal numa `RegExp`. */
export function literal(texto: string): RegExp {
  return new RegExp(texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

/**
 * `/tickets/<uuid>`. O padrão antigo (`/tickets/[^/]+$`) casava com o próprio
 * `/tickets/new`, e a espera pela navegação passava antes do envio.
 */
export const URL_DO_CHAMADO = /\/tickets\/[0-9a-f-]{36}$/;

/**
 * Abre um chamado pelo formulário de verdade e para no detalhe dele.
 *
 * Os campos são achados pelo rótulo ("Título *", "Descrição *"), e não pelo
 * texto de exemplo: o exemplo do Título mudou duas vezes desde que os specs
 * foram escritos, e foi isso que derrubou seis testes de uma vez. A
 * prioridade NÃO se escolhe aqui desde 22/09/2026 — quem classifica é a
 * triagem. A Categoria é ficha de rádio (`RadioCards`): o rádio de verdade
 * fica `sr-only`, e o clique vai no rótulo visível dentro do grupo.
 */
export async function abrirChamado(
  page: Page,
  prefixo: string,
  descricao: string,
): Promise<{ titulo: string; url: string }> {
  await page.goto("/tickets/new");
  await expect(
    page.getByRole("heading", { name: /abrir chamado/i }),
  ).toBeVisible({ timeout: 10_000 });

  const titulo = `${prefixo} ${Date.now()}`;
  await page.getByRole("textbox", { name: "Título *", exact: true }).fill(titulo);
  await page
    .getByRole("textbox", { name: "Descrição *", exact: true })
    .fill(descricao);
  await page
    .getByRole("group", { name: "Categoria" })
    .getByText("Software", { exact: true })
    .click();

  // O envio passa pela revisão antes de confirmar.
  await page.getByRole("button", { name: /revisar e enviar/i }).click();
  const criacao = respostaDaCriacao(page, "/tickets");
  await page.getByRole("button", { name: /confirmar e enviar/i }).click();
  expect((await criacao).status()).toBe(201);

  await expect(page).toHaveURL(URL_DO_CHAMADO, { timeout: 10_000 });
  return { titulo, url: page.url() };
}
