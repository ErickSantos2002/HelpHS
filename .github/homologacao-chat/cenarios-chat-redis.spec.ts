// Cenários do laboratório do chat com Redis 7 REAL (CHAT-01, TaskHS #2746,
// critério 6). Roda no contêiner do Playwright fixado por digest, dentro da
// rede `--internal` do laboratório. Só dados sintéticos (semear.py).
//
// Topologias (variável TOPOLOGIA):
//   T1  um processo da API (api-a). Cliente, técnica e admin falam com ele.
//       É a topologia da produção (`uvicorn --workers 1`).
//   T2  dois processos (api-a e api-b, contêineres distintos) no mesmo Redis e
//       no mesmo banco. O cliente usa o front-a, que só conhece a api-a; a
//       técnica e o admin usam o front-b, que só conhece a api-b. Só o
//       backplane (Pub/Sub do Redis) leva a mensagem de um processo ao outro.
//
// O que a arquitetura promete, e portanto o que é ASSERTADO:
//   - entrega em tempo real no mesmo processo (T1) e entre processos (T2) com o
//     Redis no ar;
//   - persistência de toda mensagem aceita, com ou sem Redis (o banco não
//     depende dele);
//   - ordem por autor (um socket, um processo, um canal) e ordem final igual à
//     do histórico depois de recarregar;
//   - nenhuma duplicata (o front deduplica por id; o backplane suprime o eco);
//   - recuperação da entrega ao vivo depois que o Redis volta e o assinante
//     reassina (o laço espera 5 s entre tentativas).
// O que é só REGISTRADO (não reprova), porque o Pub/Sub é best-effort:
//   - entrega entre processos de mensagem enviada com o Redis fora;
//   - entrega ao vivo de mensagem enviada enquanto o socket do leitor estava
//     caído (o front não recarrega o histórico ao reconectar);
//   - o que acontece com login e conexões novas durante a queda (a blacklist
//     de tokens mora no Redis).
//
// Nada aqui imprime token, senha ou corpo autenticado: o resultado vai para
// /saida/cenarios-<T>.json só com textos sintéticos, lados, hosts e tempos.
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const env = (k: string): string => {
  const v = process.env[k];
  if (!v) throw new Error(`variável ausente: ${k}`);
  return v;
};
const TOPOLOGIA = env("TOPOLOGIA");
const OBJETO = env("OBJETO");
const FRONT_CLIENTE = env("FRONT_CLIENTE");
const FRONT_EQUIPE = env("FRONT_EQUIPE");
const API_CLIENTE = env("API_CLIENTE");
const API_EQUIPE = env("API_EQUIPE");
const SAIDA = env("SAIDA");
const SINAIS = env("SINAIS");
const DADOS = JSON.parse(fs.readFileSync(env("DADOS"), "utf-8"));
if (!["T1", "T2"].includes(TOPOLOGIA)) throw new Error("TOPOLOGIA precisa ser T1 ou T2");
if (TOPOLOGIA === "T1" && (API_CLIENTE !== API_EQUIPE || FRONT_CLIENTE !== FRONT_EQUIPE)) {
  throw new Error("T1 é um processo só: cliente e equipe precisam da mesma API e do mesmo front");
}
if (TOPOLOGIA === "T2" && new URL(API_CLIENTE).host === new URL(API_EQUIPE).host) {
  throw new Error("T2 exige duas APIs distintas");
}
for (const u of [FRONT_CLIENTE, FRONT_EQUIPE, API_CLIENTE, API_EQUIPE]) {
  if (!/^http:\/\/[a-z0-9-]+(:\d+)?$/.test(u)) throw new Error(`endereço fora da rede do laboratório: ${u}`);
}

const CHAMADO_A: string = DADOS.chamados.cli_a;
const CHAMADO_B: string = DADOS.chamados.cli_b;
const U = DADOS.usuarios;
const SENHAS: Record<string, string> = {
  cli_a: env("SENHA_CLI_A"),
  cli_b: env("SENHA_CLI_B"),
  tec_a: env("SENHA_TEC_A"),
  tec_b: env("SENHA_TEC_B"),
  admin: env("ADMIN_SENHA"),
};
const EMAIL = (k: string): string => (k === "admin" ? env("ADMIN_EMAIL") : U[k].email);
const RODADA: string = DADOS.rodada;
const ESPERA_ENTREGA = 10_000;

// ── Resultado ────────────────────────────────────────────────────────────
const ARQ = path.join(SAIDA, `cenarios-${TOPOLOGIA}.json`);
if (fs.existsSync(ARQ)) throw new Error(`resultado já existe, não sobrescrevo: ${ARQ}`);
const R: Record<string, unknown> = { topologia: TOPOLOGIA, objeto: OBJETO, rodada: RODADA, inicio: new Date().toISOString(), cenarios: {} };
const registra = (k: string, v: unknown) => {
  (R.cenarios as Record<string, unknown>)[k] = v;
  fs.writeFileSync(ARQ, JSON.stringify(R, null, 2));
};

// ── Sinais com o runner (parar e retomar o Redis) ───────────────────────
async function sinaliza(nome: string, espera: string, limite = 120_000) {
  fs.writeFileSync(path.join(SINAIS, nome), new Date().toISOString());
  const t0 = Date.now();
  while (!fs.existsSync(path.join(SINAIS, espera))) {
    if (Date.now() - t0 > limite) throw new Error(`o runner não respondeu ao sinal ${nome}`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ── Lado esperado (a regra do CHAT-01) ───────────────────────────────────
type Grupo = "cliente" | "equipe";
const GRUPO: Record<string, Grupo> = { cli_a: "cliente", cli_b: "cliente", tec_a: "equipe", tec_b: "equipe", admin: "equipe" };
const ladoEsperado = (autor: string, leitor: string): string =>
  autor === leitor || GRUPO[autor] === GRUPO[leitor] ? "direita" : "esquerda";

// ── Uma pessoa no navegador ──────────────────────────────────────────────
type Obs = {
  ws: { host: string; abertura: number; fechamento: number | null }[];
  reqApi: { t: number; host: string; metodo: string; mensagens: boolean; caminho: string }[];
  erros5xx: number[];
  consoleErros: number[];
};
// Janela em que o Redis esteve fora (R8): 5xx dentro dela são esperados.
const janelaRedis = { inicio: 0, fim: 0 };
const foraDaJanela = (t: number) => !(janelaRedis.inicio && t >= janelaRedis.inicio && t <= (janelaRedis.fim || Infinity));
// Caminho sem ids, para registrar QUAIS rotas o app chamou sem guardar ids.
const semIds = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ":id");
type Pessoa = { chave: string; ctx: BrowserContext; page: Page; front: string; api: string; obs: Obs };

async function abre(browser: Browser, chave: string, front: string, api: string): Promise<Pessoa> {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "pt-BR", timezoneId: "America/Recife" });
  // Guarda as instâncias de WebSocket que a página cria, para o cenário de
  // reconexão poder derrubar a conexão pelo lado do navegador.
  await ctx.addInitScript(() => {
    const Original = window.WebSocket;
    const lista: WebSocket[] = [];
    (window as unknown as { __wsLab: WebSocket[] }).__wsLab = lista;
    class Rastreado extends Original {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        lista.push(this);
      }
    }
    window.WebSocket = Rastreado as unknown as typeof WebSocket;
  });
  const page = await ctx.newPage();
  const obs: Obs = { ws: [], reqApi: [], erros5xx: [], consoleErros: [] };
  const hostCliente = new URL(API_CLIENTE).host;
  const hostEquipe = new URL(API_EQUIPE).host;
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.host === hostCliente || u.host === hostEquipe) {
      obs.reqApi.push({ t: Date.now(), host: u.host, metodo: r.method(), mensagens: /\/messages$/.test(u.pathname), caminho: semIds(u.pathname) });
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 500) obs.erros5xx.push(Date.now());
  });
  page.on("console", (m) => {
    if (m.type() === "error") obs.consoleErros.push(Date.now());
  });
  page.on("websocket", (w) => {
    const reg = { host: new URL(w.url()).host, abertura: Date.now(), fechamento: null as number | null };
    obs.ws.push(reg);
    w.on("close", () => (reg.fechamento = Date.now()));
  });
  await page.goto(`${front}/login`);
  await page.locator('input[type="email"]').fill(EMAIL(chave));
  await page.locator('input[type="password"]').first().fill(SENHAS[chave]);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  return { chave, ctx, page, front, api, obs };
}

async function abreChamado(p: Pessoa, chamado = CHAMADO_A) {
  await p.page.goto(`${p.front}/tickets/${chamado}`);
  // No ChatPanel, "Conectado" é o `title` do ponto de status do socket; o texto
  // visível do estado conectado é "ao vivo".
  await expect(p.page.getByTitle("Conectado", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(p.page.getByText("ao vivo", { exact: true })).toBeVisible();
  await p.page.waitForSelector("[data-lado]", { timeout: 30_000 });
}

const linhas = (p: Pessoa) =>
  p.page.$$eval("[data-lado]", (els) => els.map((el) => ({ lado: el.getAttribute("data-lado"), texto: (el as HTMLElement).innerText.replace(/\s+/g, " ").trim() })));

async function ocorrencias(p: Pessoa, texto: string): Promise<string[]> {
  return (await linhas(p)).filter((l) => l.texto.includes(texto)).map((l) => String(l.lado));
}

async function envia(p: Pessoa, texto: string) {
  await p.page.getByPlaceholder(/Escreva uma mensagem/).fill(texto);
  await p.page.getByRole("button", { name: "Enviar mensagem" }).click();
}

// Espera a mensagem aparecer no leitor; devolve a latência em ms ou null.
async function chegou(p: Pessoa, texto: string, t0: number, limite = ESPERA_ENTREGA): Promise<number | null> {
  try {
    await p.page.locator("[data-lado]", { hasText: texto }).first().waitFor({ timeout: limite });
    return Date.now() - t0;
  } catch {
    return null;
  }
}

async function token(api: string, chave: string, request: import("@playwright/test").APIRequestContext): Promise<string> {
  const r = await request.post(`${api}/api/v1/auth/login`, { data: { email: EMAIL(chave), password: SENHAS[chave] } });
  expect(r.status(), `login de ${chave} pela API`).toBe(200);
  return (await r.json()).access_token as string;
}

// Abre um WebSocket a partir de uma página do front (mesma origem do app) e
// devolve o código de fechamento ou "aberto", mais os quadros recebidos.
async function sondaWs(page: Page, api: string, chamado: string, tk: string, ms: number) {
  const wsBase = api.replace(/^http/, "ws");
  return page.evaluate(
    ({ url, ms }) =>
      new Promise<{ estado: string; codigo: number | null; quadros: number }>((res) => {
        const ws = new WebSocket(url);
        let quadros = 0;
        ws.onmessage = () => quadros++;
        ws.onclose = (e) => res({ estado: "fechado", codigo: e.code, quadros });
        setTimeout(() => {
          const aberto = ws.readyState === WebSocket.OPEN;
          ws.close(1000);
          res({ estado: aberto ? "aberto" : "outro", codigo: null, quadros });
        }, ms);
      }),
    { url: `${wsBase}/api/v1/ws/tickets/${chamado}?token=${encodeURIComponent(tk)}`, ms },
  );
}

async function saude(request: import("@playwright/test").APIRequestContext, api: string) {
  const r = await request.get(`${api}/api/v1/health`);
  const b = await r.json().catch(() => ({}));
  return { status: r.status(), redis: b?.checks?.redis ?? null, banco: b?.checks?.database ?? null, assinado: b?.chat_backplane?.assinado ?? null };
}

// ── Cenários ─────────────────────────────────────────────────────────────
test.describe.configure({ mode: "serial" });

let cliente: Pessoa;
let tecnica: Pessoa;
let admin: Pessoa;
let marcoPolling = 0;

test.afterAll(async () => {
  R.fim = new Date().toISOString();
  R.observacao_navegador = [cliente, tecnica, admin].filter(Boolean).map((p) => ({
    pessoa: p.chave,
    front: p.front,
    api: p.api,
    ws_hosts: [...new Set(p.obs.ws.map((w) => w.host))],
    ws_aberturas: p.obs.ws.length,
    respostas_5xx: p.obs.erros5xx.length,
    erros_de_console: p.obs.consoleErros.length,
  }));
  fs.writeFileSync(ARQ, JSON.stringify(R, null, 2));
  for (const p of [cliente, tecnica, admin]) await p?.ctx.close();
});

test("R1 prontidão: banco, Redis real e backplane assinado em cada processo", async ({ request }) => {
  const apis = [...new Set([API_CLIENTE, API_EQUIPE])];
  const res: Record<string, unknown> = {};
  for (const a of apis) {
    const s = await saude(request, a);
    res[new URL(a).host] = s;
    expect(s.status, `${a}: readiness`).toBe(200);
    expect(s.redis).toBe("ok");
    expect(s.banco).toBe("ok");
    expect(s.assinado, `${a}: backplane assinado`).toBe(true);
  }
  registra("R1_prontidao", { processos: apis.length, saude: res });
});

test("R1b origem e destino: cada pessoa fala só com o processo dela", async ({ browser }) => {
  cliente = await abre(browser, "cli_a", FRONT_CLIENTE, API_CLIENTE);
  tecnica = await abre(browser, "tec_a", FRONT_EQUIPE, API_EQUIPE);
  admin = await abre(browser, "admin", FRONT_EQUIPE, API_EQUIPE);
  for (const p of [cliente, tecnica, admin]) await abreChamado(p);
  const hosts = (p: Pessoa) => [...new Set(p.obs.ws.map((w) => w.host))];
  const reqHosts = (p: Pessoa) => [...new Set(p.obs.reqApi.map((r) => r.host))];
  for (const p of [cliente, tecnica, admin]) {
    expect(hosts(p), `${p.chave}: WebSocket só com ${p.api}`).toEqual([new URL(p.api).host]);
    expect(reqHosts(p), `${p.chave}: HTTP só com ${p.api}`).toEqual([new URL(p.api).host]);
  }
  if (TOPOLOGIA === "T2") expect(hosts(cliente)[0]).not.toBe(hosts(tecnica)[0]);
  registra("R1b_origem_destino", {
    cliente: { front: FRONT_CLIENTE, ws: hosts(cliente), http: reqHosts(cliente) },
    tecnica: { front: FRONT_EQUIPE, ws: hosts(tecnica), http: reqHosts(tecnica) },
    admin: { front: FRONT_EQUIPE, ws: hosts(admin), http: reqHosts(admin) },
    processos_distintos: hosts(cliente)[0] !== hosts(tecnica)[0],
  });
  marcoPolling = Date.now();
});

test("R3 histórico: cada perfil vê cada grupo no lado da regra", async () => {
  const det: unknown[] = [];
  for (const leitor of [cliente, tecnica, admin]) {
    for (const h of DADOS.historico as { autor: string; texto: string }[]) {
      const lados = await ocorrencias(leitor, h.texto);
      const esperado = ladoEsperado(h.autor, leitor.chave);
      det.push({ leitor: leitor.chave, autor: h.autor, esperado, obtido: lados });
      expect(lados, `${leitor.chave} lê ${h.autor}`).toEqual([esperado]);
    }
  }
  registra("R3_historico_lados", det);
});

test("R2 tempo real nos dois sentidos, com o lado certo em cada leitor", async () => {
  const det: Record<string, unknown> = {};
  for (const [autor, leitores] of [
    [cliente, [tecnica, admin]],
    [tecnica, [cliente, admin]],
    [admin, [cliente, tecnica]],
  ] as [Pessoa, Pessoa[]][]) {
    const texto = `R2 ${TOPOLOGIA} ${autor.chave} ${RODADA} ${Date.now()}`;
    const t0 = Date.now();
    await envia(autor, texto);
    expect(await chegou(autor, texto, t0), `${autor.chave} vê a própria mensagem`).not.toBeNull();
    for (const l of leitores) {
      const lat = await chegou(l, texto, t0);
      expect(lat, `${autor.chave} → ${l.chave} ao vivo`).not.toBeNull();
      const lados = await ocorrencias(l, texto);
      expect(lados).toEqual([ladoEsperado(autor.chave, l.chave)]);
      det[`${autor.chave}->${l.chave}`] = {
        latencia_ms: lat,
        lado: lados[0],
        entre_processos: new URL(autor.api).host !== new URL(l.api).host,
      };
    }
    expect(await ocorrencias(autor, texto)).toEqual(["direita"]);
  }
  registra("R2_tempo_real", det);
});

// O histórico pela API (a verdade da ordem é o `seq` do banco).
async function historico(request: import("@playwright/test").APIRequestContext) {
  const tk = await token(API_EQUIPE, "admin", request);
  const r = await request.get(`${API_EQUIPE}/api/v1/tickets/${CHAMADO_A}/messages?limit=100`, { headers: { Authorization: `Bearer ${tk}` } });
  expect(r.status(), "histórico pela API").toBe(200);
  return ((await r.json()).items ?? []) as { content: string; seq: number | null; is_system: boolean }[];
}

test("R4 persistência e recarga: mesmos lados depois do reload; seq contínuo no banco", async ({ request }) => {
  const itens = await historico(request);
  const seqs = itens.map((m) => m.seq).filter((s): s is number => typeof s === "number");
  expect(seqs.length, "toda mensagem com seq").toBe(itens.length);
  expect(seqs, "seq crescente e sem buraco").toEqual(seqs.map((_, i) => seqs[0] + i));
  const r2 = itens.map((m) => m.content).filter((c) => c.startsWith(`R2 ${TOPOLOGIA} `));
  expect(r2.length, "as 3 mensagens do R2 persistidas").toBe(3);
  const det: Record<string, unknown> = {};
  for (const p of [cliente, tecnica, admin]) {
    const antes = await linhas(p);
    await p.page.reload();
    await abreChamado(p);
    const depois = await linhas(p);
    const conteudo = (ls: { lado: string | null; texto: string }[]) =>
      ls.filter((l) => itens.some((m) => !m.is_system && l.texto.includes(m.content))).map((l) => `${l.lado}|${itens.find((m) => l.texto.includes(m.content))?.content}`);
    expect(conteudo(depois), `${p.chave}: mesma ordem e mesmos lados depois de recarregar`).toEqual(conteudo(antes));
    det[p.chave] = { linhas_antes: antes.length, linhas_depois: depois.length };
  }
  registra("R4_persistencia_recarga", { mensagens_no_banco: itens.length, seq_primeiro: seqs[0], seq_ultimo: seqs[seqs.length - 1], por_leitor: det });
});

test("R5 e R6: rajada de 20 (2 autores, 2 processos em T2) — ordem, sem duplicata, tela = banco", async ({ request }) => {
  const N = 10;
  const rotulo = (quem: string, i: number) => `R5 ${TOPOLOGIA} ${quem} ${String(i + 1).padStart(2, "0")}/${N} ${RODADA}`;
  const doCliente = Array.from({ length: N }, (_, i) => rotulo("cliente", i));
  const daTecnica = Array.from({ length: N }, (_, i) => rotulo("tecnica", i));
  await Promise.all([
    (async () => { for (const t of doCliente) await envia(cliente, t); })(),
    (async () => { for (const t of daTecnica) await envia(tecnica, t); })(),
  ]);
  const todos = [...doCliente, ...daTecnica];
  const ordemBanco = (await historico(request)).map((m) => m.content).filter((c) => todos.includes(c));
  const ao_vivo: Record<string, unknown> = {};
  for (const p of [cliente, tecnica, admin]) {
    for (const t of todos) expect(await chegou(p, t, Date.now()), `${p.chave} recebe "${t}"`).not.toBeNull();
    const ls = (await linhas(p)).map((l) => l.texto);
    const pos = (t: string) => ls.findIndex((x) => x.includes(t));
    const contagens = todos.map((t) => ls.filter((x) => x.includes(t)).length);
    expect(contagens.every((c) => c === 1), `${p.chave}: cada mensagem uma vez só (R6)`).toBe(true);
    for (const seq of [doCliente, daTecnica]) {
      const idx = seq.map(pos);
      expect(idx, `${p.chave}: ordem por autor preservada ao vivo`).toEqual([...idx].sort((a, b) => a - b));
    }
    const ordemAoVivo = [...todos].sort((a, b) => pos(a) - pos(b));
    // A ordem intercalada AO VIVO entre autores de processos diferentes não é
    // garantida pela arquitetura (cada processo entrega na ordem em que recebe);
    // só se registra se ela já coincidiu com a do banco.
    ao_vivo[p.chave] = { mensagens_na_tela: contagens.reduce((a, b) => a + b, 0), intercalacao_ao_vivo_igual_ao_banco: JSON.stringify(ordemAoVivo) === JSON.stringify(ordemBanco) };
  }
  expect(ordemBanco.length, "banco com as 20 mensagens, sem duplicata (R6: tela = banco)").toBe(todos.length);
  const depoisDoReload: Record<string, unknown> = {};
  for (const p of [cliente, tecnica, admin]) {
    await p.page.reload();
    await abreChamado(p);
    const ls = (await linhas(p)).map((l) => l.texto);
    const ordemTela = ls.filter((x) => todos.some((t) => x.includes(t))).map((x) => todos.find((t) => x.includes(t)) as string);
    expect(ordemTela, `${p.chave}: ordem na tela depois de recarregar = seq do banco (R5)`).toEqual(ordemBanco);
    depoisDoReload[p.chave] = "igual ao banco";
  }
  registra("R5_R6_ordem_e_duplicacao", { ao_vivo, ordem_do_banco: ordemBanco, depois_do_reload: depoisDoReload });
  marcoPolling = Date.now();
});

// R11, sem polling: com o chamado aberto e ninguém digitando, a única
// requisição HTTP legítima é a do sino (Topbar: GET /notifications a cada
// 30 s, na v1.23.3 e na 959e274). A regra é uma LISTA DE PERMISSÃO: qualquer
// outra requisição no ócio reprova — mensagens, histórico, detalhe do chamado,
// anexos ou uma rota de polling nova que ninguém previu. A janela de 35 s cobre
// um ciclo inteiro do sino, para ele aparecer e ser contado.
const PERMITIDAS_NO_OCIO = [/^GET \/api\/v1\/notifications$/];
const ROTA_DE_MENSAGENS = /^GET \/api\/v1\/tickets\/:id(\/(messages|history|attachments|notes|calls))?$/;
test("R11 sem polling: no ócio, só o GET do sino; nenhuma rota de mensagens ou do chamado", async () => {
  const t0 = Date.now();
  await new Promise((r) => setTimeout(r, 35_000));
  const det: Record<string, unknown> = {};
  for (const p of [cliente, tecnica, admin]) {
    const no_ocio = p.obs.reqApi.filter((r) => r.t >= t0).map((r) => `${r.metodo} ${r.caminho}`);
    const fora_da_lista = no_ocio.filter((r) => !PERMITIDAS_NO_OCIO.some((rx) => rx.test(r)));
    const de_mensagens_desde_carga = p.obs.reqApi
      .filter((r) => r.t >= marcoPolling)
      .map((r) => `${r.metodo} ${r.caminho}`)
      .filter((r) => ROTA_DE_MENSAGENS.test(r)).length;
    det[p.chave] = {
      requisicoes_no_ocio_total: no_ocio.length,
      permitidas_no_ocio: no_ocio.length - fora_da_lista.length,
      fora_da_lista_no_ocio: [...new Set(fora_da_lista)].sort(),
      rotas_de_mensagens_ou_do_chamado_desde_a_ultima_carga: de_mensagens_desde_carga,
    };
    expect(fora_da_lista, `${p.chave}: requisições fora da lista de permissão no ócio`).toEqual([]);
  }
  registra("R11_sem_polling", { janela_ms: 35_000, permitidas: PERMITIDAS_NO_OCIO.map(String), por_pessoa: det });
});

test("R7 reconexão do WebSocket: volta sozinho; o que chegou na queda só aparece ao recarregar", async () => {
  const antes = cliente.obs.ws.length;
  // Derruba pelo navegador com um código que o front trata como queda (≠1000/4001/4003).
  await cliente.page.evaluate(() => (window as unknown as { __wsLab: WebSocket[] }).__wsLab.forEach((w) => w.close(3001, "laboratorio")));
  const naQueda = `R7 ${TOPOLOGIA} enviada na queda ${RODADA}`;
  await envia(tecnica, naQueda);
  await expect(cliente.page.getByTitle("Conectado", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => cliente.obs.ws.length, { timeout: 20_000 }).toBeGreaterThan(antes);
  const recebidaAoVivo = (await ocorrencias(cliente, naQueda)).length > 0;
  const depois1 = `R7 ${TOPOLOGIA} tecnica apos reconectar ${RODADA}`;
  const depois2 = `R7 ${TOPOLOGIA} cliente apos reconectar ${RODADA}`;
  let t0 = Date.now();
  await envia(tecnica, depois1);
  const lat1 = await chegou(cliente, depois1, t0);
  t0 = Date.now();
  await envia(cliente, depois2);
  const lat2 = await chegou(tecnica, depois2, t0);
  expect(lat1, "técnica → cliente depois de reconectar").not.toBeNull();
  expect(lat2, "cliente → técnica depois de reconectar").not.toBeNull();
  await cliente.page.reload();
  await abreChamado(cliente);
  expect(await ocorrencias(cliente, naQueda), "a mensagem da queda está no histórico").toEqual(["esquerda"]);
  registra("R7_reconexao", {
    reconectou: true,
    novas_conexoes: cliente.obs.ws.length - antes,
    enviada_na_queda_chegou_ao_vivo: recebidaAoVivo,
    enviada_na_queda_visivel_depois_de_recarregar: true,
    latencias_apos_reconectar_ms: [lat1, lat2],
  });
});

test("R9 isolamento entre empresas: chamado alheio não existe, e nada vaza pelo socket", async ({ request }) => {
  const tkB = await token(API_CLIENTE, "cli_b", request);
  const rest = await request.get(`${API_CLIENTE}/api/v1/tickets/${CHAMADO_A}`, { headers: { Authorization: `Bearer ${tkB}` } });
  expect(rest.status(), "REST do chamado alheio").toBe(404);
  const msgs = await request.get(`${API_CLIENTE}/api/v1/tickets/${CHAMADO_A}/messages`, { headers: { Authorization: `Bearer ${tkB}` } });
  expect(msgs.status(), "histórico do chamado alheio").toBe(404);
  // Socket no chamado alheio, pelo OUTRO processo em T2.
  const alheio = await sondaWs(cliente.page, API_EQUIPE, CHAMADO_A, tkB, 4_000);
  expect(alheio.codigo, "WebSocket do chamado alheio fecha com 4004").toBe(4004);
  expect(alheio.quadros).toBe(0);
  // Socket legítimo da cliente B no chamado B, no processo da equipe; uma
  // mensagem no chamado A não pode chegar nele.
  const vigia = sondaWs(cliente.page, API_EQUIPE, CHAMADO_B, tkB, 6_000);
  await new Promise((r) => setTimeout(r, 1_000));
  const texto = `R9 ${TOPOLOGIA} nao pode vazar ${RODADA}`;
  await envia(cliente, texto);
  expect(await chegou(tecnica, texto, Date.now())).not.toBeNull();
  const v = await vigia;
  expect(v.estado, "socket da cliente B no próprio chamado ficou aberto").toBe("aberto");
  expect(v.quadros, "nenhum quadro do chamado A no socket do chamado B").toBe(0);
  registra("R9_isolamento", { rest_chamado_alheio: 404, historico_alheio: 404, ws_alheio_codigo: alheio.codigo, quadros_vazados: v.quadros });
});

test("R10 permissões: cliente sem IA nem biblioteca; token revogado recusado no outro processo", async ({ request }) => {
  for (const nome of [/Sugerir resposta/, /Melhorar texto/, /^Resumir$/, /Anexar arquivo da biblioteca/]) {
    await expect(cliente.page.getByRole("button", { name: nome })).toHaveCount(0);
  }
  // Controle positivo: a técnica vê a biblioteca, então o seletor é o certo.
  await expect(tecnica.page.getByRole("button", { name: /Anexar arquivo da biblioteca/ })).toHaveCount(1);
  const tk = await token(API_CLIENTE, "cli_a", request);
  const sai = await request.post(`${API_CLIENTE}/api/v1/auth/logout`, { headers: { Authorization: `Bearer ${tk}` } });
  expect(sai.status(), "logout").toBe(204);
  const me = await request.get(`${API_EQUIPE}/api/v1/users/me`, { headers: { Authorization: `Bearer ${tk}` } });
  expect(me.status(), "token revogado no HTTP do processo da equipe").toBe(401);
  const ws = await sondaWs(cliente.page, API_EQUIPE, CHAMADO_A, tk, 4_000);
  expect(ws.codigo, "token revogado no WebSocket do processo da equipe").toBe(4001);
  registra("R10_permissoes", {
    cliente_sem_acoes_de_ia_nem_biblioteca: true,
    blacklist_compartilhada: { revogado_em: new URL(API_CLIENTE).host, recusado_em: new URL(API_EQUIPE).host, http: me.status(), ws: ws.codigo },
  });
});

test("R8 Redis interrompido e de volta: persistência sempre; ao vivo entre processos só com o Redis no ar", async ({ request }) => {
  janelaRedis.inicio = Date.now();
  await sinaliza("parar-redis", "redis-parado");
  const fora = { cliente: await saude(request, API_CLIENTE), equipe: await saude(request, API_EQUIPE) };
  expect(fora.cliente.redis, "readiness percebe o Redis fora").toBe("down");
  const naQueda = `R8 ${TOPOLOGIA} enviada com o Redis fora ${RODADA}`;
  const t0 = Date.now();
  await envia(cliente, naQueda);
  // Entrega LOCAL: o processo entrega aos sockets dele antes de publicar no
  // Redis, então quem enviou recebe o eco do próprio processo nas duas
  // topologias. Em T1 a técnica está no mesmo processo; em T2 não.
  const latEco = await chegou(cliente, naQueda, t0, 6_000);
  expect(latEco, "entrega local: quem enviou recebe a própria mensagem com o Redis fora").not.toBeNull();
  const latQueda = await chegou(tecnica, naQueda, t0, 6_000);
  if (TOPOLOGIA === "T1") expect(latQueda, "T1: entrega no mesmo processo não depende do Redis").not.toBeNull();
  const wsCaidosNaQueda = { cliente: cliente.obs.ws.filter((w) => w.fechamento).length, tecnica: tecnica.obs.ws.filter((w) => w.fechamento).length };
  const login = await request.post(`${API_CLIENTE}/api/v1/auth/login`, { data: { email: EMAIL("cli_b"), password: SENHAS.cli_b } });
  await sinaliza("retomar-redis", "redis-retomado", 180_000);
  janelaRedis.fim = Date.now();
  const volta = { cliente: await saude(request, API_CLIENTE), equipe: await saude(request, API_EQUIPE) };
  expect(volta.cliente.assinado && volta.equipe.assinado, "backplane reassinado nos processos").toBe(true);
  const conexoes = { cliente: cliente.obs.ws.length, tecnica: tecnica.obs.ws.length };
  for (const p of [cliente, tecnica]) await expect(p.page.getByTitle("Conectado", { exact: true })).toBeVisible({ timeout: 30_000 });
  const d1 = `R8 ${TOPOLOGIA} cliente depois do Redis ${RODADA}`;
  const d2 = `R8 ${TOPOLOGIA} tecnica depois do Redis ${RODADA}`;
  let t = Date.now();
  await envia(cliente, d1);
  const l1 = await chegou(tecnica, d1, t);
  t = Date.now();
  await envia(tecnica, d2);
  const l2 = await chegou(cliente, d2, t);
  expect(l1, "cliente → técnica ao vivo depois da volta").not.toBeNull();
  expect(l2, "técnica → cliente ao vivo depois da volta").not.toBeNull();
  const persist: Record<string, string[]> = {};
  for (const p of [cliente, tecnica, admin]) {
    await p.page.reload();
    await abreChamado(p);
    persist[p.chave] = await ocorrencias(p, naQueda);
    expect(persist[p.chave], `${p.chave}: mensagem da queda persistida, uma vez, no lado certo`).toEqual([ladoEsperado("cli_a", p.chave)]);
    for (const x of [d1, d2]) expect((await ocorrencias(p, x)).length).toBe(1);
  }
  // As cinco dimensões ficam separadas no resultado; só a entrega
  // distribuída durante a queda NÃO é exigida (Pub/Sub best-effort).
  registra("R8_redis_interrompido", {
    janela: { readiness_com_redis_fora: fora, duracao_ms: janelaRedis.fim - janelaRedis.inicio },
    persistencia: { exigida: true, mensagem_da_queda_por_leitor: persist },
    entrega_local: { exigida: true, eco_para_quem_enviou_ms: latEco, mesmo_processo_ate_a_tecnica_ms: TOPOLOGIA === "T1" ? latQueda : null },
    entrega_distribuida: { exigida_na_queda: false, entre_processos_na_queda_ms: TOPOLOGIA === "T2" ? latQueda : null, exigida_depois_da_volta: true, depois_da_volta_ms: [l1, l2] },
    reconexao: { ws_fechados_ate_a_volta: wsCaidosNaQueda, conexoes_ws_antes_da_volta: conexoes, conexoes_ws_depois: { cliente: cliente.obs.ws.length, tecnica: tecnica.obs.ws.length } },
    recuperacao: { readiness_depois: volta, backplane_reassinado: true, tempos_no_runner: "redis-controle.txt" },
    limitacao_registrada: { login_com_redis_fora_status: login.status(), nota: "blacklist e login dependem do Redis; _authenticate_ws não trata a exceção (comportamento preexistente, não alterado)" },
  });
});

// Do lado do navegador: nenhum 5xx fora da janela em que o Redis esteve fora.
// Erro de console só se registra (o app pode logar coisas alheias ao chat). Os
// tracebacks das APIs, por fase, o runner confere nos logs (confere_logs_api).
test("R12 sem 5xx fora da janela do Redis", async () => {
  const det = [cliente, tecnica, admin].map((p) => ({
    pessoa: p.chave,
    respostas_5xx_fora_da_janela: p.obs.erros5xx.filter(foraDaJanela).length,
    respostas_5xx_na_janela: p.obs.erros5xx.filter((t) => !foraDaJanela(t)).length,
    erros_de_console_fora_da_janela: p.obs.consoleErros.filter(foraDaJanela).length,
    rotas_chamadas: [...new Set(p.obs.reqApi.map((r) => `${r.metodo} ${r.caminho}`))].sort(),
  }));
  registra("R12_navegador", { janela_redis_ms: janelaRedis.fim - janelaRedis.inicio, por_pessoa: det });
  for (const d of det) expect(d.respostas_5xx_fora_da_janela, `${d.pessoa}: 5xx fora da janela do Redis`).toBe(0);
});
