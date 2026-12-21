# Landing page do Help — plano de implementação

> **Para quem executa:** seguir as tarefas na ordem, marcando os passos
> (`- [ ]`). Cada tarefa escreve o teste antes do código e só passa para a
> próxima com o teste verde.

**Objetivo:** a landing do spec aprovado em 21/12/2026. Ela aparece em `/`
para quem chega sem sessão. O "Sair" passa a levar a ela, e a tela de abrir
chamado ganha o atalho da consulta de certificados.

**Arquitetura:**
- Só o frontend: sem migration, sem variável de ambiente e sem rota nova na
  API.
- A landing é um chunk `lazy()`, renderizado pelo `AuthGuard` quando a rota é
  exatamente `/` e não há sessão.
- Ela usa uma paleta própria (`hs-*`), isolada do tema claro/escuro do
  sistema, e uma fonte servida pelo próprio Help.
- O texto fica todo em `conteudo.ts`. As imagens são cópias locais em
  `public/landing/`.

**Tecnologia:** React 19, Vite 6, TypeScript, Tailwind 3, Vitest 4 com
happy-dom e Testing Library, e Playwright no e2e.

**Spec:** `docs/superpowers/specs/2026-12-21-landing-page-design.md`

**Referência visual:** a prévia em HTML aprovada em 21/12/2026. Ela fica fora
do repositório, na máquina de casa do Welton. As medidas, os espaçamentos e as
cores de apoio deste plano vêm dela.

**Fluxo:**
- Direto na `main`, sem PR, como é o fluxo do projeto.
- Pedir o OK do Welton antes de **cada** commit. Quem dá o push é ele.
- Homologação antes da produção.

---

## Convenções desta execução

- **Testes do front:** rodar de dentro de `frontend/`, com a letra do drive em
  **maiúsculo** (`C:\…`).
  - Com `c:` minúsculo, o Vitest quebra com "Cannot read properties of
    undefined (reading 'config')". Não é intermitente.
  - Um arquivo: `npx vitest run <caminho>`. A suíte: `npx vitest run`.
- **Tipos:** validar com `npm run build`. O `tsc --noEmit` passa vazio e dá
  falso verde, porque o `tsconfig.json` é só um arquivo de solução.
- **Repositório público:** nenhuma senha, variável de ambiente, dado de cliente
  ou texto de manual. As imagens são as que a empresa já publica.
- **Fim de linha:** os arquivos do front ficam em CRLF no Windows
  (`core.autocrlf=true`). O git normaliza; não converter à mão.
- **Testes novos:** ficam em `frontend/src/test/pages/landing/`, salvo quando
  o teste já tem arquivo próprio (guards, Topbar, onboarding, formulário de
  chamado).

---

## Tarefa 0: linha de base

**Arquivos:** nenhum.

- [ ] **Passo 1: build**

  Rodar em `frontend/`: `npm run build`

  Esperado: termina sem erro.

- [ ] **Passo 2: suíte do front**

  Rodar em `frontend/`: `npx vitest run`

  Esperado: tudo verde. Em 21/12/2026, na máquina de casa, eram **141
  arquivos e 2717 testes**. Anotar o número do dia: é a régua das próximas
  tarefas.

---

## Tarefa 1: paleta, fonte e animação das faixas

**Arquivos:**
- Modificar: `frontend/tailwind.config.js`
- Modificar: `frontend/src/test/helpers/contraste.ts`
- Modificar: `frontend/package.json` e `frontend/package-lock.json` (pelo
  `npm install`)
- Criar o teste: `frontend/src/test/pages/landing/paleta.test.ts`

**Por que tem teste de contraste próprio:** a varredura de contraste do
repositório (`scripts/varredura-contraste.mjs`) só conhece os tokens do
design system. Uma classe `hs-*` devolve `null` no `alvoDe()`, então a landing
não entra na catraca: não quebra nada, mas também não é medida.

**A paleta:**
- Os 10 tokens do spec.
- Mais as 7 cores de apoio que a prévia aprovada usa e a tabela do spec não
  listou:
  - o verde do check (`green`);
  - o texto de apoio no escuro (`haze`);
  - o fundo dos ícones (`ice`);
  - o brilho do degradê (`glow`);
  - as três do selo "Exemplos" (`aviso`, `aviso-texto` e `aviso-borda`).
- **Regra da landing:** texto sem opacidade (`text-white/70` e afins). Cada
  combinação de texto e fundo usada tem de estar na lista do teste.

- [ ] **Passo 1: escrever o teste**

  Criar `frontend/src/test/pages/landing/paleta.test.ts`:

  ```ts
  import { readFileSync } from "node:fs";
  import { resolve } from "node:path";
  import { describe, expect, it } from "vitest";
  import { AA, contrasteEntreCores } from "../../helpers/contraste";

  /**
   * A paleta fixa da landing (`hs-*`) medida contra o piso AA.
   *
   * A varredura de contraste do repositório não vê estas classes: ela só
   * resolve os tokens do design system. Sem este arquivo, a landing não teria
   * medida nenhuma. A regra é: cada par de texto e fundo que a landing usa
   * está aqui.
   */
  const CONFIG = readFileSync(resolve(process.cwd(), "tailwind.config.js"), "utf-8");

  /** O hex de um token `hs-*`, lido do bloco `hs: { … }` do tailwind.config.js. */
  function hs(nome: string): string {
    const bloco = CONFIG.match(/\bhs:\s*\{([^}]*)\}/);
    if (!bloco) throw new Error("bloco `hs: {…}` não achado no tailwind.config.js");
    const chave = nome.includes("-") ? `"${nome}"` : nome;
    const achado = bloco[1].match(new RegExp(`${chave}:\\s*"(#[0-9A-Fa-f]{6})"`));
    if (!achado) throw new Error(`hs-${nome} não achado`);
    return achado[1];
  }

  const BRANCO = "#FFFFFF";

  const PARES: [string, string, string][] = [
    ["texto sobre branco", BRANCO, hs("ink")],
    ["texto sobre a seção cinza", hs("mist"), hs("ink")],
    ["texto secundário sobre branco", BRANCO, hs("muted")],
    ["texto secundário sobre a seção cinza", hs("mist"), hs("muted")],
    ["branco no topo", hs("navy"), BRANCO],
    ["branco no fim do degradê", hs("navy-2"), BRANCO],
    ["branco sobre o brilho do degradê", hs("glow"), BRANCO],
    ["segunda frase do título", hs("navy"), hs("sky")],
    ["segunda frase do título no fim do degradê", hs("navy-2"), hs("sky")],
    ["segunda frase do título sobre o brilho", hs("glow"), hs("sky")],
    ["apoio no topo e na chamada final", hs("navy"), hs("haze")],
    ["apoio no fim do degradê", hs("navy-2"), hs("haze")],
    ["botão principal", hs("blue"), BRANCO],
    ["botão principal no hover", hs("blue-dark"), BRANCO],
    ["link sobre branco", BRANCO, hs("blue")],
    ["link e rótulo sobre a seção cinza", hs("mist"), hs("blue")],
    ["rodapé", hs("footer"), BRANCO],
    ["texto secundário do rodapé", hs("footer"), hs("line")],
    ["botão branco da chamada final", BRANCO, hs("navy")],
    ["selo de exemplo dos depoimentos", hs("aviso"), hs("aviso-texto")],
  ];

  describe("paleta da landing", () => {
    it.each(PARES)("%s passa do AA", (_onde, fundo, texto) => {
      expect(contrasteEntreCores(fundo, texto)).toBeGreaterThanOrEqual(AA);
    });

    it("o check verde na coluna do Help passa dos 3:1 de elemento gráfico", () => {
      expect(contrasteEntreCores(hs("navy"), hs("green"))).toBeGreaterThanOrEqual(3);
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Rodar: `npx vitest run src/test/pages/landing/paleta.test.ts`

  Esperado: FAIL, porque `contrasteEntreCores` não é exportado.

- [ ] **Passo 3: a função de contraste entre cores literais**

  Acrescentar em `frontend/src/test/helpers/contraste.ts`, depois de
  `contraste()`. Ela usa o `paraRGBA` e a `luminancia` que já existem no
  arquivo:

  ```ts
  /**
   * Razão de contraste entre duas cores literais e opacas (`#RRGGBB`).
   *
   * Para a paleta fixa da landing (`hs-*`), que não passa pelos tokens do
   * design system e por isso não tem tema.
   */
  export function contrasteEntreCores(fundo: string, texto: string): number {
    const [maior, menor] = [luminancia(paraRGBA(fundo)), luminancia(paraRGBA(texto))].sort(
      (a, b) => b - a,
    );
    return (maior + 0.05) / (menor + 0.05);
  }
  ```

- [ ] **Passo 4: a paleta, a fonte e a animação no Tailwind**

  Em `frontend/tailwind.config.js`, dentro de `theme.extend.colors`, depois
  do último grupo:

  ```js
  // Paleta da landing (spec de 21/12/2026). São cores FIXAS, fora dos tokens
  // de tema: a landing é sempre clara e não muda com o modo escuro do
  // sistema. O prefixo `hs-` não colide com os tokens semânticos. Os pares
  // usados são medidos em src/test/pages/landing/paleta.test.ts, porque a
  // varredura de contraste não vê estas classes.
  hs: {
    ink: "#0F1E2E",
    muted: "#4A5B6D",
    navy: "#081E33",
    "navy-2": "#0D2E4D",
    glow: "#12406A",
    mist: "#EDF2F7",
    ice: "#E3EEF7",
    blue: "#1A71A8",
    "blue-dark": "#155C89",
    sky: "#7CC0EC",
    haze: "#C9D6E3",
    line: "#D8E1EA",
    footer: "#06172A",
    green: "#5FD08A",
    aviso: "#FFF4D6",
    "aviso-texto": "#5C4300",
    "aviso-borda": "#F0DDA6",
  },
  ```

  Em `theme.extend.fontFamily`, ao lado de `sans` e `mono`:

  ```js
  // Só a landing usa. A fonte é importada no chunk dela, então o sistema
  // não a baixa.
  hs: ['"Plus Jakarta Sans Variable"', "system-ui", "sans-serif"],
  ```

  Em `theme.extend.keyframes`, ao lado de `logo-pulse`:

  ```js
  // As faixas que passam na landing. A lista é renderizada duas vezes: ir
  // até -50% é andar exatamente uma cópia, e o loop não tem emenda.
  faixa: {
    from: { transform: "translateX(0)" },
    to: { transform: "translateX(-50%)" },
  },
  ```

  Em `theme.extend.animation`:

  ```js
  "faixa-logos": "faixa 45s linear infinite",
  "faixa-aparelhos": "faixa 60s linear infinite reverse",
  ```

- [ ] **Passo 5: instalar a fonte**

  Rodar em `frontend/`: `npm install @fontsource-variable/plus-jakarta-sans`

  Esperado: o pacote entra em `dependencies` (não em `devDependencies`,
  porque vai para o build). A licença é OFL.

- [ ] **Passo 6: rodar e ver passar**

  Rodar: `npx vitest run src/test/pages/landing/paleta.test.ts`

  Esperado: PASS, com 21 casos.

  Os números medidos em 21/12/2026:
  - o menor par de texto é o link azul sobre a seção cinza, com **4,69:1**;
  - o check verde sobre o azul-escuro dá **8,74:1**.

---

## Tarefa 2: as imagens

**Arquivos:** criar `frontend/public/landing/**`. São 32 arquivos.

**Antes de baixar, pedir o OK do Welton**, com a lista dos arquivos, a origem e
o tamanho de cada um. Para pegar o tamanho, fazer um `HEAD` em cada endereço.

- [ ] **Passo 1: a lista, com o tamanho**

  | Destino em `public/landing/` | Origem |
  |---|---|
  | `logo-hs-branco.png` | `https://healthsafety.com.br/assets/health-safety-logo-white-IBfIw1fB.png` |
  | `topo-phoebus.webp` | `https://healthsafety.com.br/assets/hero-phoebus-acesso-DbbOKgdQ.webp` |
  | `aparelhos/phoebus.webp` | `…/assets/phoebus-DTKVKQ2B.webp` |
  | `aparelhos/ebs-010.webp` | `…/assets/ebs010-C9Y_Z6IB.webp` |
  | `aparelhos/iblow10-pro.webp` | `…/assets/iblow10pro-BPUzsQZ6.webp` |
  | `aparelhos/alcotorch-v11.webp` | `…/assets/produto-COkfqCJ2.webp` |
  | `aparelhos/titan.webp` | `…/assets/alcovisor-titan-CqCmDVNj.webp` |
  | `aparelhos/deimos.webp` | `…/assets/deimos-BYet9a8g.webp` |
  | `aparelhos/mark-x.webp` | `…/assets/mark-x-D-qeJMWa.webp` |
  | `aparelhos/mercury.webp` | `…/assets/mercury-CZnosWOJ.webp` |
  | `selos/iso-9001.webp` | `…/assets/iso-9001-BgZzgNYC.webp` |
  | `selos/iso-27001.webp` | `…/assets/iso-27001-PvqvKjZ2.webp` |
  | `selos/dot-nhtsa.webp` | `…/assets/dot-nhtsa-CBw_xKaE.webp` |
  | `modulo-calibracao.<ext>` | `https://marketinghs.healthsafetytech.com/api/publico/imagem/06680de2-9e84-50e7-9443-78bf238dd773` |
  | `clientes/<nome>.<ext>` (14) | `https://marketinghs.healthsafetytech.com/api/publico/imagem/<id>`, com os ids da tabela abaixo |
  | `videos/<id>.jpg` (4) | `https://i.ytimg.com/vi/<id>/hqdefault.jpg` |

  Os ids dos logos, na ordem aprovada:

  | Arquivo | Id |
  |---|---|
  | `ccr` | `ce1f00e4-3185-521a-b062-1bb5acd44fd7` |
  | `vale` | `6eccb68d-597b-50fb-b480-f81d97b5d231` |
  | `gerdau` | `e23ed7ee-bb34-52b6-a890-2c59182eac00` |
  | `csn` | `d2ced1f7-c886-5734-8c91-0d90d5447874` |
  | `rumo` | `e75ff001-5e98-59b7-b03f-42a5e5697b3d` |
  | `arcelormittal` | `e8029261-7927-5548-8664-55acc445f052` |
  | `intercement` | `4b2d81d2-6b1f-57b3-b0f0-ca61227e31dc` |
  | `mineracao-caraiba` | `542f8e82-a872-5d28-b58c-29b9a384f188` |
  | `votorantim-cimentos` | `e2e691ca-db54-5937-86d4-8ef5e0d64343` |
  | `eurochem` | `6c957569-1f11-5c8c-bd62-2a14c281bf45` |
  | `guanabara` | `776a4f09-9c8a-55c7-9b39-0126692498d1` |
  | `vix` | `ace794ae-bbf6-5a07-a51b-9229bef08394` |
  | `cofco-international` | `49bda224-e0ca-5bf1-a30f-e4b0793dfcb3` |
  | `cmoc` | `3d18864d-d9ec-55b0-b08a-9fcd526adcc6` |

  Os ids dos vídeos: `sByexR1w9vw`, `1QjnA6nqNFI`, `Uao4sdoxWLU` e
  `UtxC1yaNgPg`.

- [ ] **Passo 2: baixar numa pasta de espera, fora do repositório**
  - Baixar tudo numa pasta nova e vazia do scratchpad da sessão, e só depois
    copiar para `public/landing/`.
  - Conferir a assinatura de cada arquivo:
    - WebP começa com `RIFF` e tem `WEBP` no byte 8;
    - PNG começa com `\x89PNG`;
    - JPEG começa com `\xFF\xD8`.
  - Um arquivo que não bate com nenhum dos três (uma página de erro em HTML,
    por exemplo) não entra.
  - **A extensão dos logos e do módulo vem da assinatura.** A API de
    marketing não diz o formato no endereço. Anotar as extensões: a Tarefa 4
    usa.

- [ ] **Passo 3: medir a foto do topo**

  Ler a largura e a altura reais de `topo-phoebus.webp`, pelo cabeçalho
  `VP8`, `VP8L` ou `VP8X` do arquivo, ou abrindo no navegador e lendo o
  `naturalWidth`. A Tarefa 7 declara esses números no `<img>`, para a página
  não pular enquanto carrega.

- [ ] **Passo 4: copiar para `frontend/public/landing/`**

  Usar a estrutura da tabela. Nenhum manual, PDF ou texto de manual entra.

---

## Tarefa 3: a regra dos depoimentos

**Arquivos:**
- Criar: `frontend/src/pages/landing/depoimentos.ts`
- Criar o teste: `frontend/src/test/pages/landing/depoimentos.test.ts`

- [ ] **Passo 1: escrever o teste**

  ```ts
  import { describe, expect, it } from "vitest";
  import {
    depoimentosParaExibir,
    ehAmbienteDeTeste,
    type Depoimento,
  } from "../../../pages/landing/depoimentos";

  /**
   * Depoimento inventado na produção seria propaganda enganosa (CDC, CONAR),
   * e ainda ficaria colado nos logos reais. A regra testa "é homologação ou
   * máquina local", e nunca "é produção". Se a produção mudar de domínio, os
   * exemplos continuam fora: a regra falha para o lado seguro.
   */
  const REAL: Depoimento = {
    texto: "Resolveram no mesmo dia.",
    nome: "Fulana",
    cargo: "Coordenadora",
    empresa: "Empresa X",
  };
  const EXEMPLO: Depoimento = {
    texto: "Texto de exemplo.",
    nome: "Nome do cliente",
    cargo: "Cargo",
    empresa: "Empresa",
  };

  describe("ehAmbienteDeTeste", () => {
    it.each([
      ["homo-helphs.healthsafetytech.com", true],
      ["HOMO-HELPHS.healthsafetytech.com", true],
      ["localhost", true],
      ["127.0.0.1", true],
      ["helphs.healthsafetytech.com", false],
      ["helphs-homo.healthsafetytech.com", false],
      ["localhost.exemplo.com", false],
      ["help.outrodominio.com.br", false],
      ["", false],
    ])("%s → %s", (host, esperado) => {
      expect(ehAmbienteDeTeste(host)).toBe(esperado);
    });
  });

  describe("depoimentosParaExibir", () => {
    it.each([
      ["homo-helphs.healthsafetytech.com", [], { itens: [EXEMPLO], exemplo: true }],
      ["homo-helphs.healthsafetytech.com", [REAL], { itens: [REAL], exemplo: false }],
      ["localhost", [], { itens: [EXEMPLO], exemplo: true }],
      ["localhost", [REAL], { itens: [REAL], exemplo: false }],
      ["helphs.healthsafetytech.com", [], null],
      ["helphs.healthsafetytech.com", [REAL], { itens: [REAL], exemplo: false }],
      ["help.outrodominio.com.br", [], null],
      ["help.outrodominio.com.br", [REAL], { itens: [REAL], exemplo: false }],
    ] as [string, Depoimento[], ReturnType<typeof depoimentosParaExibir>][])(
      "%s com %j → %j",
      (host, reais, esperado) => {
        expect(depoimentosParaExibir(host, reais, [EXEMPLO])).toEqual(esperado);
      },
    );
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Rodar: `npx vitest run src/test/pages/landing/depoimentos.test.ts`

  Esperado: FAIL, porque o módulo não existe.

- [ ] **Passo 3: implementar**

  Criar `frontend/src/pages/landing/depoimentos.ts`:

  ```ts
  /**
   * Quais depoimentos a landing mostra, e se mostra (spec de 21/12/2026,
   * "Depoimentos: exemplo nunca vai para a produção").
   *
   * - Com depoimento real cadastrado, aparecem os reais, em qualquer lugar.
   * - Sem depoimento real, os de EXEMPLO só aparecem na homologação e na
   *   máquina local.
   * - Em qualquer outro host, a seção não existe.
   *
   * A pergunta é "é ambiente de teste?", e nunca "é produção?". Assim, um
   * domínio novo da produção cai do lado seguro.
   */
  export interface Depoimento {
    texto: string;
    nome: string;
    cargo: string;
    empresa: string;
  }

  export function ehAmbienteDeTeste(host: string): boolean {
    const h = host.toLowerCase();
    return h.startsWith("homo-") || h === "localhost" || h === "127.0.0.1";
  }

  export function depoimentosParaExibir(
    host: string,
    reais: readonly Depoimento[],
    exemplos: readonly Depoimento[],
  ): { itens: readonly Depoimento[]; exemplo: boolean } | null {
    if (reais.length > 0) return { itens: reais, exemplo: false };
    if (ehAmbienteDeTeste(host)) return { itens: exemplos, exemplo: true };
    return null;
  }
  ```

- [ ] **Passo 4: rodar e ver passar**

  Esperado: PASS, com 17 casos.

---

## Tarefa 4: o conteúdo e o link dos certificados

**Arquivos:**
- Criar: `frontend/src/lib/linksExternos.ts`
- Criar: `frontend/src/pages/landing/conteudo.ts`
- Criar o teste: `frontend/src/test/pages/landing/conteudo.test.ts`

O endereço da consulta de certificados fica em `lib/`, e não em
`conteudo.ts`, porque a tela de abrir chamado também usa. Se ficasse no
conteúdo da landing, o formulário puxaria esse módulo inteiro para o chunk
dele.

- [ ] **Passo 1: escrever o teste**

  ```ts
  import { existsSync } from "node:fs";
  import { resolve } from "node:path";
  import { describe, expect, it } from "vitest";
  import {
    APARELHOS,
    COMPARATIVO,
    DEPOIMENTOS_EXEMPLO,
    DEPOIMENTOS_REAIS,
    FAQ,
    IMAGENS,
    LOGOS,
    NUMEROS,
    SEGMENTOS,
    SELOS,
    VIDEOS,
    miniaturaDoVideo,
  } from "../../../pages/landing/conteudo";
  import { CONSULTA_CERTIFICADOS_URL } from "../../../lib/linksExternos";

  describe("conteúdo da landing", () => {
    it("o endereço da consulta de certificados é o aprovado (P11)", () => {
      expect(CONSULTA_CERTIFICADOS_URL).toBe("https://gestorhs.healthsafetytech.com/consulta");
    });

    it("os 14 logos, na ordem aprovada (P7)", () => {
      expect(LOGOS.map((l) => l.nome)).toEqual([
        "CCR", "Vale", "Gerdau", "CSN", "Rumo", "ArcelorMittal", "InterCement",
        "Mineração Caraíba", "Votorantim Cimentos", "EuroChem", "Guanabara", "VIX",
        "COFCO International", "CMOC",
      ]);
    });

    it("os 8 aparelhos, com o tipo de cada um (P4)", () => {
      expect(APARELHOS.map((a) => [a.nome, a.tipo])).toEqual([
        ["Phoebus", "Bafômetro de acesso"],
        ["EBS-010", "Bafômetro de acesso"],
        ["iBlow10 PRO", "Bafômetro passivo"],
        ["AlcoTorch V11", "Bafômetro passivo"],
        ["Titan", "Bafômetro profissional"],
        ["Deimos", "Bafômetro profissional"],
        ["Mark X", "Bafômetro profissional"],
        ["Mercury", "Bafômetro profissional"],
      ]);
    });

    it("os 4 vídeos, na ordem aprovada (P6)", () => {
      expect(VIDEOS.map((v) => v.id)).toEqual([
        "sByexR1w9vw", "1QjnA6nqNFI", "Uao4sdoxWLU", "UtxC1yaNgPg",
      ]);
    });

    it("as 8 perguntas, na ordem aprovada (P9 e P11)", () => {
      expect(FAQ.map((p) => p.pergunta)).toEqual([
        "Quem pode usar o Help?",
        "Como abro um chamado?",
        "Qual o horário de atendimento?",
        "Como acompanho meu chamado?",
        "Meu aparelho precisa de calibração ou está com defeito. O que faço?",
        "Como pego o certificado de calibração do meu aparelho?",
        "Onde encontro o manual do meu aparelho?",
        "Minha empresa já usa o Help. Preciso de uma conta própria?",
      ]);
    });

    it("a pergunta do certificado leva à consulta", () => {
      expect(FAQ[5].resposta).toContainEqual({
        texto: "consulta de certificados",
        href: CONSULTA_CERTIFICADOS_URL,
      });
    });

    it("6 critérios no comparativo, 8 segmentos e 3 números", () => {
      expect(COMPARATIVO).toHaveLength(6);
      expect(SEGMENTOS).toHaveLength(8);
      expect(NUMEROS.map((n) => n.valor)).toEqual(["23 milhões+", "200 mil+", "12 meses"]);
    });

    it("exemplo se anuncia como exemplo, e nenhum exemplo vira real", () => {
      expect(DEPOIMENTOS_EXEMPLO).toHaveLength(3);
      for (const d of DEPOIMENTOS_EXEMPLO) expect(d.texto).toMatch(/^Texto de exemplo/);
      for (const d of DEPOIMENTOS_REAIS) expect(d.texto).not.toMatch(/Texto de exemplo/);
    });

    it("toda imagem citada existe em public/", () => {
      // O nginx devolve o index.html para arquivo que falta (`try_files`), e
      // a imagem quebraria calada, com status 200.
      const caminhos = [
        ...Object.values(IMAGENS),
        ...LOGOS.map((l) => l.arquivo),
        ...APARELHOS.map((a) => a.arquivo),
        ...SELOS.map((s) => s.arquivo),
        ...VIDEOS.map((v) => miniaturaDoVideo(v.id)),
      ];
      const publico = resolve(process.cwd(), "public");
      expect(caminhos.filter((c) => !existsSync(resolve(publico, `.${c}`)))).toEqual([]);
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Esperado: FAIL, porque os módulos não existem.

- [ ] **Passo 3: `lib/linksExternos.ts`**

  ```ts
  /**
   * Endereços de fora do Help usados em mais de uma tela. Abrem sempre em
   * outra aba (`target="_blank" rel="noopener"`).
   */

  /** Consulta pública de certificados de calibração, por CNPJ ou número de série. */
  export const CONSULTA_CERTIFICADOS_URL = "https://gestorhs.healthsafetytech.com/consulta";
  ```

- [ ] **Passo 4: `pages/landing/conteudo.ts`**

  As extensões de `clientes/*` e de `modulo-calibracao` são as que a Tarefa 2
  confirmou. Abaixo está `.png` e `.webp` como exemplo.

  ```ts
  /**
   * Tudo o que a landing diz, num lugar só (spec de 21/12/2026). Trocar um
   * vídeo, um logo ou um número é mexer aqui, sem tocar no layout. Os textos
   * são os aprovados pelo Welton em 21/12/2026, nas perguntas P1 a P11 e na
   * prévia.
   *
   * As imagens são caminhos dentro de `public/`, copiados dos sites da
   * empresa. O `conteudo.test.ts` confere que cada arquivo existe.
   */
  import { CONSULTA_CERTIFICADOS_URL } from "../../lib/linksExternos";
  import type { Depoimento } from "./depoimentos";

  export const SITE_HS_URL = "https://healthsafety.com.br/";

  export const IMAGENS = {
    logoBranco: "/landing/logo-hs-branco.png",
    topo: "/landing/topo-phoebus.webp",
    moduloCalibracao: "/landing/modulo-calibracao.webp",
  } as const;

  export const miniaturaDoVideo = (id: string) => `/landing/videos/${id}.jpg`;

  export const TOPO = {
    selo: "Suporte técnico Health & Safety",
    titulo: "Aparelho parado é operação parada.",
    tituloDestaque: "O suporte começa aqui.",
    apoio:
      "Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final.",
    fotoAlt: "Pessoa usando um terminal Phoebus em um pátio de caminhões",
  } as const;

  export const ATALHO_CERTIFICADOS = {
    texto: "Procurando o certificado de calibração?",
    link: "Consulte pelo CNPJ ou pelo número de série",
    href: CONSULTA_CERTIFICADOS_URL,
  } as const;

  export const NUMEROS = [
    { valor: "23 milhões+", rotulo: "testes registrados" },
    { valor: "200 mil+", rotulo: "colaboradores cadastrados" },
    { valor: "12 meses", rotulo: "de garantia nos aparelhos" },
  ] as const;

  export interface Logo {
    nome: string;
    arquivo: string;
  }

  export const LOGOS: readonly Logo[] = [
    { nome: "CCR", arquivo: "/landing/clientes/ccr.png" },
    { nome: "Vale", arquivo: "/landing/clientes/vale.png" },
    { nome: "Gerdau", arquivo: "/landing/clientes/gerdau.png" },
    { nome: "CSN", arquivo: "/landing/clientes/csn.png" },
    { nome: "Rumo", arquivo: "/landing/clientes/rumo.png" },
    { nome: "ArcelorMittal", arquivo: "/landing/clientes/arcelormittal.png" },
    { nome: "InterCement", arquivo: "/landing/clientes/intercement.png" },
    { nome: "Mineração Caraíba", arquivo: "/landing/clientes/mineracao-caraiba.png" },
    { nome: "Votorantim Cimentos", arquivo: "/landing/clientes/votorantim-cimentos.png" },
    { nome: "EuroChem", arquivo: "/landing/clientes/eurochem.png" },
    { nome: "Guanabara", arquivo: "/landing/clientes/guanabara.png" },
    { nome: "VIX", arquivo: "/landing/clientes/vix.png" },
    { nome: "COFCO International", arquivo: "/landing/clientes/cofco-international.png" },
    { nome: "CMOC", arquivo: "/landing/clientes/cmoc.png" },
  ];

  export const PASSOS = [
    {
      titulo: "Abra o chamado",
      texto: "Escolha o aparelho, conte o que está acontecendo e anexe fotos ou vídeos.",
    },
    {
      titulo: "Um técnico assume",
      texto: "Você vê quem está cuidando do seu caso e o prazo de atendimento.",
    },
    {
      titulo: "Acompanhe pelo chat",
      texto: "Converse direto com o técnico e receba um aviso a cada novidade.",
    },
    {
      titulo: "Avalie o atendimento",
      texto: "No fim, você dá uma nota. É assim que o suporte melhora.",
    },
  ] as const;

  export const COMPARATIVO = [
    { criterio: "Protocolo", whatsapp: "Não tem", help: "Todo chamado tem número" },
    { criterio: "Prazo", whatsapp: "Sem prazo combinado", help: "Prazo visível na tela" },
    {
      criterio: "Quem está cuidando",
      whatsapp: "Depende de quem responde",
      help: "Técnico responsável, com nome",
    },
    { criterio: "Histórico", whatsapp: "Espalhado em conversas", help: "Tudo registrado no chamado" },
    {
      criterio: "Fotos e vídeos",
      whatsapp: "Perdidos no meio das mensagens",
      help: "Guardados junto do chamado",
    },
    { criterio: "Avaliação", whatsapp: "Não tem", help: "Nota ao fim de cada atendimento" },
  ] as const;

  export type TipoAparelho = "Bafômetro de acesso" | "Bafômetro passivo" | "Bafômetro profissional";

  export interface Aparelho {
    nome: string;
    tipo: TipoAparelho;
    arquivo: string;
  }

  export const APARELHOS: readonly Aparelho[] = [
    { nome: "Phoebus", tipo: "Bafômetro de acesso", arquivo: "/landing/aparelhos/phoebus.webp" },
    { nome: "EBS-010", tipo: "Bafômetro de acesso", arquivo: "/landing/aparelhos/ebs-010.webp" },
    { nome: "iBlow10 PRO", tipo: "Bafômetro passivo", arquivo: "/landing/aparelhos/iblow10-pro.webp" },
    { nome: "AlcoTorch V11", tipo: "Bafômetro passivo", arquivo: "/landing/aparelhos/alcotorch-v11.webp" },
    { nome: "Titan", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/titan.webp" },
    { nome: "Deimos", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/deimos.webp" },
    { nome: "Mark X", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/mark-x.webp" },
    { nome: "Mercury", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/mercury.webp" },
  ];

  export const SERVICOS = {
    destaque: {
      titulo: "Calibração & Reparos",
      texto:
        "Calibração com certificado e reparo dos aparelhos. No Phoebus, o sensor fica num módulo calibrado em padrão RBC, válido por 12 meses: na hora de calibrar, é como trocar uma bateria, e a operação não para.",
      link: "Consultar certificado",
      href: CONSULTA_CERTIFICADOS_URL,
      fotoAlt: "Módulo de medição trocável do Phoebus",
    },
    cards: [
      {
        titulo: "Cursos de Utilização",
        texto: "Treinamento para a sua equipe usar e cuidar do aparelho do jeito certo.",
      },
      {
        titulo: "App de Gestão",
        texto: "Os testes, os alertas e os relatórios da sua operação, no celular.",
      },
      {
        titulo: "Integração",
        texto: "O Phoebus conversa com a catraca e com os sistemas da sua empresa.",
      },
    ],
  } as const;

  export type IconeSegmento =
    | "industria"
    | "mineracao"
    | "frotas"
    | "ferrovias"
    | "portos"
    | "construcao"
    | "agro"
    | "rodovia";

  export const SEGMENTOS: readonly { nome: string; icone: IconeSegmento }[] = [
    { nome: "Indústria", icone: "industria" },
    { nome: "Mineração", icone: "mineracao" },
    { nome: "Transporte & Frotas", icone: "frotas" },
    { nome: "Ferrovias", icone: "ferrovias" },
    { nome: "Logística & Portos", icone: "portos" },
    { nome: "Construção", icone: "construcao" },
    { nome: "Agronegócio", icone: "agro" },
    { nome: "Segurança Rodoviária", icone: "rodovia" },
  ];

  export const VIDEOS = [
    { id: "sByexR1w9vw", titulo: "Phoebus: bafômetro automatizado configurável com WhatsApp" },
    { id: "1QjnA6nqNFI", titulo: "Phoebus na operação de frota" },
    { id: "Uao4sdoxWLU", titulo: "Phoebus: rapidez e resultados em tempo real" },
    { id: "UtxC1yaNgPg", titulo: "iBlow10 PRO: controle de alcoolemia completo" },
  ] as const;

  /** Um pedaço de resposta: texto corrido ou um link de fora. */
  export type Trecho = string | { texto: string; href: string };

  export interface Pergunta {
    pergunta: string;
    resposta: readonly Trecho[];
  }

  export const FAQ: readonly Pergunta[] = [
    {
      pergunta: "Quem pode usar o Help?",
      resposta: [
        "Clientes da Health & Safety. A conta é gratuita: você se cadastra na tela de entrada, confirma o e-mail e já pode abrir chamados.",
      ],
    },
    {
      pergunta: "Como abro um chamado?",
      resposta: [
        "Entre no Help e abra um chamado novo. Escolha o aparelho, descreva o que está acontecendo e, se ajudar, anexe fotos ou vídeos.",
      ],
    },
    {
      pergunta: "Qual o horário de atendimento?",
      resposta: [
        "Segunda a sexta, das 8h às 17h (horário de Recife). Você pode abrir o chamado a qualquer hora, e o prazo conta dentro do expediente.",
      ],
    },
    {
      pergunta: "Como acompanho meu chamado?",
      resposta: [
        "Na tela do chamado você vê a situação, o técnico responsável e o prazo. A conversa com o técnico é pelo chat, e cada novidade chega como aviso no sininho.",
      ],
    },
    {
      pergunta: "Meu aparelho precisa de calibração ou está com defeito. O que faço?",
      resposta: [
        "Abra um chamado. O técnico avalia o caso e orienta o próximo passo, inclusive o envio do aparelho quando for preciso.",
      ],
    },
    {
      pergunta: "Como pego o certificado de calibração do meu aparelho?",
      resposta: [
        "Pela ",
        { texto: "consulta de certificados", href: CONSULTA_CERTIFICADOS_URL },
        ": busque pelo CNPJ da empresa ou pelo número de série do aparelho. Se não encontrar, abra um chamado.",
      ],
    },
    {
      pergunta: "Onde encontro o manual do meu aparelho?",
      resposta: [
        "Na Base de Conhecimento, depois de entrar no Help. Lá estão os manuais em PDF e as respostas para as dúvidas mais comuns.",
      ],
    },
    {
      pergunta: "Minha empresa já usa o Help. Preciso de uma conta própria?",
      resposta: [
        "Sim, cada pessoa tem a sua. No cadastro você informa a empresa, e a nossa equipe confirma o vínculo.",
      ],
    },
  ];

  /** Preenchida com os depoimentos que o Welton mandar. Vazia, a produção não mostra a seção. */
  export const DEPOIMENTOS_REAIS: readonly Depoimento[] = [];

  /** Só aparecem na homologação e na máquina local (`depoimentos.ts`). */
  export const DEPOIMENTOS_EXEMPLO: readonly Depoimento[] = [
    {
      texto:
        "Texto de exemplo. Aqui entra o depoimento real de um cliente sobre o atendimento pelo Help.",
      nome: "Nome do cliente",
      cargo: "Cargo",
      empresa: "Empresa",
    },
    {
      texto:
        "Texto de exemplo. Um segundo depoimento real, de preferência falando de prazo ou de acompanhamento.",
      nome: "Nome do cliente",
      cargo: "Cargo",
      empresa: "Empresa",
    },
    {
      texto: "Texto de exemplo. Um terceiro depoimento real, de outra empresa ou de outro aparelho.",
      nome: "Nome do cliente",
      cargo: "Cargo",
      empresa: "Empresa",
    },
  ];

  export interface Selo {
    nome: string;
    alt: string;
    arquivo: string;
  }

  export const SELOS: readonly Selo[] = [
    { nome: "ISO 9001", alt: "TÜV NORD ISO 9001", arquivo: "/landing/selos/iso-9001.webp" },
    { nome: "ISO/IEC 27001", alt: "TÜV NORD ISO/IEC 27001", arquivo: "/landing/selos/iso-27001.webp" },
    { nome: "DOT/NHTSA", alt: "DOT / NHTSA", arquivo: "/landing/selos/dot-nhtsa.webp" },
  ];

  /** Rótulo, título e linha de apoio de cada seção, como na prévia aprovada. */
  export const SECOES = {
    clientes: { rotulo: "Empresas que confiam na Health & Safety" },
    comoFunciona: {
      rotulo: "Como funciona",
      titulo: "Do chamado aberto ao aparelho funcionando",
      apoio: "Tudo acontece num lugar só, com registro de cada passo.",
    },
    comparativo: {
      rotulo: "Por que pelo Help",
      titulo: "Suporte com começo, meio e fim",
      apoio: "O que muda quando o atendimento sai da conversa solta e vira um chamado.",
    },
    aparelhos: {
      rotulo: "Aparelhos que atendemos",
      titulo: "Suporte para toda a linha",
      apoio: "Bafômetros de acesso, passivos e profissionais.",
      maisLink: "Conheça a linha completa no site da Health & Safety",
    },
    servicos: {
      rotulo: "Serviços",
      titulo: "Além do chamado",
      apoio: "O que a Health & Safety faz para o seu aparelho continuar trabalhando.",
    },
    segmentos: { rotulo: "Segmentos atendidos" },
    videos: {
      rotulo: "Vídeos",
      titulo: "Veja os aparelhos em ação",
      apoio: "O vídeo só carrega quando você clica.",
    },
    depoimentos: {
      rotulo: "Depoimentos",
      titulo: "Na palavra de quem usa",
      seloExemplo: "Exemplos: aparecem só na homologação",
    },
    perguntas: { rotulo: "Dúvidas", titulo: "Perguntas frequentes" },
    selos: {
      rotulo: "Qualidade certificada",
      titulo: "Certificações da Health & Safety",
      apoio:
        "A empresa é certificada ISO 9001 e ISO/IEC 27001 pela TÜV NORD, e os bafômetros são aprovados pelo DOT/NHTSA.",
    },
  } as const;

  export const CHAMADA_FINAL = {
    titulo: "Precisa de suporte?",
    texto: "Entre no Help e abra um chamado. Um técnico da Health & Safety assume o seu caso.",
    checks: [
      "Protocolo e prazo em todo chamado",
      "Conversa direta com o técnico",
      "Conta gratuita para clientes",
    ],
  } as const;

  /** Sem endereço, de propósito: nenhum aparelho é enviado sem passar pelo técnico. */
  export const RODAPE = {
    assinatura: "Suporte técnico dos aparelhos Health & Safety.",
    whatsapp: "WhatsApp (81) 9 9118-9612",
    email: "cs@healthsafety.com.br",
    horario: "Segunda a sexta, das 8h às 17h",
    instagram: "Instagram @healthsafety.oficial",
    youtube: "YouTube @healthsafety.oficial",
  } as const;
  ```

- [ ] **Passo 5: rodar e ver passar**

  Esperado: PASS. Se o caso das imagens falhar, a mensagem lista os caminhos
  que faltam. Corrigir a extensão em `conteudo.ts` ou o nome do arquivo em
  `public/landing/`.

---

## Tarefa 5: a faixa que passa

**Arquivos:**
- Criar: `frontend/src/pages/landing/Faixa.tsx`
- Criar o teste: `frontend/src/test/pages/landing/Faixa.test.tsx`

- [ ] **Passo 1: escrever o teste**

  ```tsx
  import { render, screen } from "@testing-library/react";
  import userEvent from "@testing-library/user-event";
  import { describe, expect, it, vi } from "vitest";
  import { Faixa } from "../../../pages/landing/Faixa";

  const ITENS = [{ nome: "Alfa" }, { nome: "Beta" }, { nome: "Gama" }];

  function montar(
    renderItem = (i: { nome: string }, copia: boolean) => (
      <span data-copia={copia}>{i.nome}</span>
    ),
  ) {
    return render(
      <Faixa
        itens={ITENS}
        chave={(i) => i.nome}
        rotulo="Faixa de teste"
        animacao="animate-faixa-logos"
        renderItem={renderItem}
      />,
    );
  }

  const trilho = () =>
    screen.getByRole("region", { name: "Faixa de teste" }).firstElementChild as HTMLElement;

  describe("Faixa", () => {
    it("cada item aparece duas vezes: é a segunda cópia que tira a emenda do loop", () => {
      montar();
      for (const { nome } of ITENS) expect(screen.getAllByText(nome)).toHaveLength(2);
    });

    it("a segunda cópia inteira fica escondida do leitor de tela", () => {
      const { container } = montar();
      const [primeira, segunda] = container.querySelectorAll("ul");
      expect(primeira).not.toHaveAttribute("aria-hidden");
      expect(segunda).toHaveAttribute("aria-hidden", "true");
      expect(segunda.querySelectorAll("li")).toHaveLength(ITENS.length);
      // O leitor de tela enxerga uma cópia só.
      expect(screen.getAllByRole("listitem")).toHaveLength(ITENS.length);
    });

    it("avisa a cada item se ele é a cópia, para a cópia tirar o alt", () => {
      const renderItem = vi.fn((i: { nome: string }, copia: boolean) => (
        <span data-copia={copia}>{i.nome}</span>
      ));
      montar(renderItem);
      expect(renderItem.mock.calls.map(([i, copia]) => [i.nome, copia])).toEqual([
        ["Alfa", false], ["Beta", false], ["Gama", false],
        ["Alfa", true], ["Beta", true], ["Gama", true],
      ]);
    });

    it("um toque pausa e outro retoma", async () => {
      montar();
      const regiao = screen.getByRole("region", { name: "Faixa de teste" });
      expect(trilho().style.animationPlayState).toBe("");
      await userEvent.click(regiao);
      expect(trilho().style.animationPlayState).toBe("paused");
      await userEvent.click(regiao);
      expect(trilho().style.animationPlayState).toBe("");
    });

    it("quem pede menos movimento vê a faixa parada, sem a cópia", () => {
      const { container } = montar();
      expect(trilho().className).toContain("motion-reduce:animate-none");
      expect(container.querySelectorAll("ul")[1].className).toContain("motion-reduce:hidden");
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

- [ ] **Passo 3: implementar**

  ```tsx
  import { useState, type ReactNode } from "react";
  import { cn } from "../../lib/utils";

  interface FaixaProps<T> {
    itens: readonly T[];
    chave: (item: T) => string;
    /** `copia` é `true` na segunda volta da lista: imagem ali leva `alt=""`. */
    renderItem: (item: T, copia: boolean) => ReactNode;
    /** Nome da região para o leitor de tela. */
    rotulo: string;
    animacao: "animate-faixa-logos" | "animate-faixa-aparelhos";
    /** Fundo da faixa. Os logos precisam do fundo da seção: o `mix-blend-multiply` só some com o branco deles se a faixa tiver esse fundo, porque a animação cria um grupo isolado. */
    className?: string;
  }

  /**
   * A faixa que passa sozinha (logos e aparelhos). Usa só CSS: a lista entra
   * duas vezes, e o keyframe `faixa` anda até -50%, que é uma cópia exata.
   *
   * Pausa ao passar o mouse, ao focar a faixa pelo teclado e num toque (outro
   * toque retoma). Para quem pede menos movimento, a faixa fica parada, a
   * cópia some e a lista rola de lado com o dedo ou a barra.
   *
   * O espaço entre os itens vai como `padding` de cada item, e não como `gap`
   * entre as listas. Assim as duas cópias medem exatamente o mesmo e o -50%
   * cai na emenda.
   */
  export function Faixa<T>({ itens, chave, renderItem, rotulo, animacao, className }: FaixaProps<T>) {
    const [pausada, setPausada] = useState(false);

    const lista = (copia: boolean) => (
      <ul
        aria-hidden={copia ? "true" : undefined}
        className={cn("flex shrink-0 items-center", copia && "motion-reduce:hidden")}
      >
        {itens.map((item) => (
          <li key={chave(item)} className="shrink-0 pr-10 md:pr-14">
            {renderItem(item, copia)}
          </li>
        ))}
      </ul>
    );

    return (
      <div
        role="region"
        aria-label={rotulo}
        tabIndex={0}
        onClick={() => setPausada((p) => !p)}
        className={cn(
          "group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue",
          "motion-reduce:overflow-x-auto",
          className,
        )}
      >
        <div
          className={cn(
            "flex w-max",
            animacao,
            "group-hover:[animation-play-state:paused] group-focus-visible:[animation-play-state:paused]",
            "motion-reduce:animate-none",
          )}
          style={pausada ? { animationPlayState: "paused" } : undefined}
        >
          {lista(false)}
          {lista(true)}
        </div>
      </div>
    );
  }
  ```

- [ ] **Passo 4: rodar e ver passar**

  Esperado: PASS, com 5 casos.

---

## Tarefa 6: o vídeo que só carrega no clique

**Arquivos:**
- Modificar: `frontend/vite.config.ts` (`test.environmentOptions`)
- Criar: `frontend/src/pages/landing/Video.tsx`
- Criar o teste: `frontend/src/test/pages/landing/Video.test.tsx`

**Atenção:** o happy-dom 21 **carrega a página de um iframe** quando ele entra
no DOM (`disableIframePageLoading` é `false` por padrão). Sem desligar isso, o
teste do clique faria um pedido de verdade ao YouTube.

- [ ] **Passo 1: desligar o carregamento de iframe nos testes**

  Em `frontend/vite.config.ts`, dentro de `test`, logo abaixo de
  `environment: "happy-dom"`:

  ```ts
  // O player da landing cria um iframe do YouTube no clique. Sem isto o
  // happy-dom BUSCA a página do iframe de verdade, e o teste passa a
  // depender de rede.
  environmentOptions: {
    happyDOM: { settings: { disableIframePageLoading: true } },
  },
  ```

  Rodar o teste do `AttachmentPreviewModal`, o único outro que monta iframe:
  `npx vitest run src/test/components/AttachmentPreviewModal.test.tsx`.

  Esperado: continua verde.

- [ ] **Passo 2: escrever o teste**

  ```tsx
  import { render, screen } from "@testing-library/react";
  import userEvent from "@testing-library/user-event";
  import { describe, expect, it } from "vitest";
  import { Video } from "../../../pages/landing/Video";

  const TITULO = "Phoebus na operação de frota";

  describe("Video", () => {
    it("antes do clique: miniatura local, botão com nome e nada do YouTube", () => {
      const { container } = render(<Video id="abc123" titulo={TITULO} />);
      expect(container.querySelector("iframe")).toBeNull();
      expect(container.querySelector("img")).toHaveAttribute("src", "/landing/videos/abc123.jpg");
      expect(screen.getByRole("button", { name: `Assistir: ${TITULO}` })).toBeInTheDocument();
      expect(container.innerHTML).not.toMatch(/youtube|ytimg|google/i);
    });

    it("depois do clique: player do domínio sem cookies, com título, e o foco vai para ele", async () => {
      const { container } = render(<Video id="abc123" titulo={TITULO} />);
      await userEvent.click(screen.getByRole("button", { name: `Assistir: ${TITULO}` }));
      const iframe = container.querySelector("iframe");
      expect(iframe).toHaveAttribute(
        "src",
        "https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0",
      );
      expect(iframe).toHaveAttribute("title", TITULO);
      expect(iframe).toHaveFocus();
    });
  });
  ```

  Se o happy-dom não der foco a iframe, trocar o `toHaveFocus` por um espião
  em `HTMLIFrameElement.prototype.focus`. O que se prova é que o foco não
  fica perdido no `body` quando o botão some.

- [ ] **Passo 3: rodar e ver falhar**

- [ ] **Passo 4: implementar**

  ```tsx
  import { useEffect, useRef, useState } from "react";
  import { miniaturaDoVideo } from "./conteudo";

  interface VideoProps {
    id: string;
    titulo: string;
  }

  /**
   * Miniatura que vira player no clique (spec, "Vídeos: nada sai para o
   * Google antes do clique").
   *
   * Antes do clique, a miniatura é uma cópia local, e a página não faz pedido
   * nenhum ao YouTube nem ao Google. O iframe é do `youtube-nocookie.com` e
   * só nasce no clique. O foco vai para ele, para não ficar perdido no `body`
   * quando o botão some.
   */
  export function Video({ id, titulo }: VideoProps) {
    const [tocando, setTocando] = useState(false);
    const player = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
      if (tocando) player.current?.focus();
    }, [tocando]);

    return (
      <figure>
        <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
          {tocando ? (
            <iframe
              ref={player}
              src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
              title={titulo}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => setTocando(true)}
              aria-label={`Assistir: ${titulo}`}
              className="group absolute inset-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-hs-sky"
            >
              <img
                src={miniaturaDoVideo(id)}
                alt=""
                width={480}
                height={360}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 grid place-items-center"
              >
                <span className="grid h-14 w-14 place-items-center rounded-full bg-hs-navy/85 text-white transition-transform group-hover:scale-110">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            </button>
          )}
        </div>
        <figcaption className="mt-3 text-sm font-semibold text-hs-ink">{titulo}</figcaption>
      </figure>
    );
  }
  ```

- [ ] **Passo 5: rodar e ver passar**

  Esperado: PASS, com 2 casos.

---

## Tarefa 7: a página

**Arquivos (todos em `frontend/src/pages/landing/`):**

| Arquivo | O quê |
|---|---|
| `LandingPage.tsx` | Monta as seções na ordem do spec. Recebe `host` (padrão: `window.location.hostname`), para o teste escolher o ambiente |
| `layout.ts` | As classes repetidas: largura (`max-w-[1120px]`, gutter de 18px), coluna de texto (`max-w-[704px]`), botão principal e botão branco |
| `Titulo.tsx` | Rótulo, `<h2>` e linha de apoio de uma seção |
| `LinkExterno.tsx` | `<a target="_blank" rel="noopener">` com o aviso "(abre em outra aba)" em `sr-only` |
| `Topo.tsx` | Seção 1 |
| `AtalhoCertificados.tsx` | Seção 2 |
| `Numeros.tsx` | Seção 3 |
| `Clientes.tsx` | Seção 4, com a `Faixa` |
| `ComoFunciona.tsx` | Seção 5 (`id="como-funciona"`) |
| `Comparativo.tsx` | Seção 6 |
| `Aparelhos.tsx` | Seção 7, com a `Faixa` |
| `Servicos.tsx` | Seção 8 |
| `Segmentos.tsx` | Seção 9, com os 8 ícones em SVG da prévia |
| `VideosEmAcao.tsx` | Seção 10, com o `Video`. O nome não é `Videos.tsx` para não confundir com `Video.tsx` |
| `NaPalavraDeQuemUsa.tsx` | Seção 11. O nome não é `Depoimentos.tsx` porque, no Windows, o import `./depoimentos` poderia cair nele |
| `Perguntas.tsx` | Seção 12 |
| `Selos.tsx` | Seção 13 |
| `ChamadaFinal.tsx` | Seção 14 |
| `Rodape.tsx` | Seção 15 |

O teste fica em `frontend/src/test/pages/landing/LandingPage.test.tsx`.

**Regras que valem para todas as seções:**
- Só classes `hs-*`, `white`, `black` e utilitários de layout. Nada de
  `dark:`, e nada de token semântico do sistema (`surface-*`, `conteudo-*`,
  `borda`, `primary`, `action`). O teste do Passo 1 lê os arquivos e cobra.
- O `Icon` de `components/ui` pode ser usado: ele pinta com `currentColor`.
- Texto sem opacidade. Cada par novo de texto e fundo entra no
  `paleta.test.ts`.
- Seta de link (`→`, `↓`) dentro de `<span aria-hidden="true">`.
- Seções alternando branco e `bg-hs-mist`, como na prévia. Cada uma tem
  `aria-labelledby` apontando para o título (ou para o rótulo, quando não há
  `<h2>`, como em clientes e segmentos).
- Imagens: `width` e `height` sempre. `loading="lazy"` em todas, menos o logo
  do topo e a foto do topo (que leva `fetchPriority="high"`).
- Celular: gutter mínimo de 18px e nenhuma rolagem horizontal da página. O
  invólucro leva `overflow-x-clip`.

- [ ] **Passo 1: escrever o teste da página**

  ```tsx
  import { readdirSync, readFileSync } from "node:fs";
  import { resolve } from "node:path";
  import { render, screen, within } from "@testing-library/react";
  import userEvent from "@testing-library/user-event";
  import { afterEach, describe, expect, it, vi } from "vitest";
  import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

  // A página lê DEPOIMENTOS_REAIS. O teste fixa a lista vazia para continuar
  // valendo depois que os depoimentos reais entrarem. A regra com lista
  // preenchida é provada em depoimentos.test.ts.
  vi.mock("../../../pages/landing/conteudo", async (original) => ({
    ...(await original<typeof import("../../../pages/landing/conteudo")>()),
    DEPOIMENTOS_REAIS: [],
  }));

  import LandingPage from "../../../pages/landing/LandingPage";
  import { FAQ } from "../../../pages/landing/conteudo";
  import { CONSULTA_CERTIFICADOS_URL } from "../../../lib/linksExternos";

  const PRODUCAO = "helphs.healthsafetytech.com";
  const HOMOLOGACAO = "homo-helphs.healthsafetytech.com";

  function EspiaLogin() {
    const { state } = useLocation();
    return (
      <p>tela de login, volta para: {(state as { from?: string } | null)?.from ?? "(nenhuma)"}</p>
    );
  }

  function montar(host = PRODUCAO) {
    return render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<LandingPage host={host} />} />
          <Route path="/login" element={<EspiaLogin />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("LandingPage — títulos", () => {
    it("tem um h1 só, com o título aprovado (P1)", () => {
      montar();
      const h1 = screen.getAllByRole("heading", { level: 1 });
      expect(h1).toHaveLength(1);
      expect(h1[0]).toHaveTextContent("Aparelho parado é operação parada. O suporte começa aqui.");
    });

    it("as seções com título usam h2, na ordem do spec", () => {
      montar(HOMOLOGACAO);
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
        "Do chamado aberto ao aparelho funcionando",
        "Suporte com começo, meio e fim",
        "Suporte para toda a linha",
        "Além do chamado",
        "Veja os aparelhos em ação",
        "Na palavra de quem usa",
        "Perguntas frequentes",
        "Certificações da Health & Safety",
        "Precisa de suporte?",
      ]);
    });
  });

  describe("LandingPage — caminhos para o login", () => {
    it("os dois Entrar levam ao login", () => {
      montar();
      const entrar = screen.getAllByRole("link", { name: "Entrar" });
      expect(entrar).toHaveLength(2);
      for (const link of entrar) expect(link).toHaveAttribute("href", "/login");
    });

    it("Abrir um chamado passa pelo login e volta para o chamado novo", async () => {
      montar();
      await userEvent.click(screen.getByRole("link", { name: "Abrir um chamado" }));
      expect(
        await screen.findByText("tela de login, volta para: /tickets/new"),
      ).toBeInTheDocument();
    });

    it("não oferece criar conta (P2)", () => {
      montar();
      expect(screen.queryByRole("link", { name: /criar conta|cadastr/i })).not.toBeInTheDocument();
    });

    it("Ver como funciona aponta para uma seção que existe", () => {
      const { container } = montar();
      expect(screen.getByRole("link", { name: /Ver como funciona/ })).toHaveAttribute(
        "href",
        "#como-funciona",
      );
      expect(container.querySelector("#como-funciona")).not.toBeNull();
    });
  });

  describe("LandingPage — links de fora", () => {
    it("a consulta de certificados aparece 3 vezes (P11)", () => {
      const { container } = montar();
      expect(container.querySelectorAll(`a[href="${CONSULTA_CERTIFICADOS_URL}"]`)).toHaveLength(3);
    });

    it("todo link de fora abre em outra aba, com noopener, e avisa o leitor de tela", () => {
      const { container } = montar();
      const externos = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')];
      expect(externos.length).toBeGreaterThanOrEqual(5);
      for (const a of externos) {
        expect(a).toHaveAttribute("target", "_blank");
        expect(a.getAttribute("rel")).toContain("noopener");
        expect(a).toHaveTextContent("(abre em outra aba)");
      }
    });
  });

  describe("LandingPage — nada sai para o Google antes do clique", () => {
    it("sem iframe e sem endereço do YouTube ou do Google em nenhum src", () => {
      const { container } = montar();
      expect(container.querySelector("iframe")).toBeNull();
      const fontes = [...container.querySelectorAll("[src]")].map((e) => e.getAttribute("src") ?? "");
      expect(fontes.filter((s) => /youtube|ytimg|google|gstatic/i.test(s))).toEqual([]);
    });

    it("toda imagem é local e declara o tamanho, e só as do topo carregam sem lazy", () => {
      const { container } = montar();
      const imagens = [...container.querySelectorAll("img")];
      for (const img of imagens) {
        expect(img.getAttribute("src")).toMatch(/^\/landing\//);
        expect(img).toHaveAttribute("width");
        expect(img).toHaveAttribute("height");
      }
      expect(
        imagens.filter((i) => i.getAttribute("loading") !== "lazy").map((i) => i.getAttribute("src")),
      ).toEqual(["/landing/logo-hs-branco.png", "/landing/topo-phoebus.webp"]);
    });
  });

  describe("LandingPage — faixas", () => {
    it("cada logo e cada aparelho é lido uma vez só, mesmo aparecendo duas vezes", () => {
      montar();
      expect(screen.getAllByRole("img", { name: "Vale" })).toHaveLength(1);
      expect(screen.getAllByRole("img", { name: "Phoebus" })).toHaveLength(1);
    });
  });

  describe("LandingPage — perguntas", () => {
    it("as 8 perguntas, na ordem do conteúdo, em <details>", () => {
      const { container } = montar();
      const resumos = [...container.querySelectorAll("details > summary")].map((s) =>
        s.textContent?.trim(),
      );
      expect(resumos).toEqual(FAQ.map((p) => p.pergunta));
    });
  });

  describe("LandingPage — depoimentos", () => {
    it("na produção, sem depoimento real, a seção não existe", () => {
      montar(PRODUCAO);
      expect(
        screen.queryByRole("heading", { name: "Na palavra de quem usa" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Texto de exemplo/)).not.toBeInTheDocument();
    });

    it("na homologação, os exemplos aparecem com o selo de exemplo", () => {
      montar(HOMOLOGACAO);
      expect(screen.getByRole("heading", { name: "Na palavra de quem usa" })).toBeInTheDocument();
      expect(screen.getByText("Exemplos: aparecem só na homologação")).toBeInTheDocument();
    });
  });

  describe("LandingPage — rodapé", () => {
    it("o ano do copyright sai do relógio", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-03-01T12:00:00-03:00"));
      montar();
      expect(screen.getByText(/© 2027 Health & Safety · HelpHS/)).toBeInTheDocument();
    });

    it("leva à política e aos termos, e não mostra endereço", () => {
      montar();
      const rodape = screen.getByRole("contentinfo");
      expect(within(rodape).getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute(
        "href",
        "/privacidade",
      );
      expect(within(rodape).getByRole("link", { name: "Termos de Uso" })).toHaveAttribute(
        "href",
        "/termos",
      );
      expect(rodape.textContent).not.toMatch(/\bCEP\b|\bRua\b|\bAv\.|Recife/);
    });
  });

  describe("LandingPage — isolada do tema do sistema", () => {
    const DIR = resolve(process.cwd(), "src/pages/landing");
    const fontes = readdirSync(DIR)
      .filter((n) => /\.tsx?$/.test(n))
      .map((n) => [n, readFileSync(resolve(DIR, n), "utf-8")] as const);

    it.each(fontes)("%s não usa dark: nem token semântico do tema", (_nome, texto) => {
      expect(texto).not.toMatch(/\bdark:/);
      expect(texto).not.toMatch(/\b(?:bg|text|border|ring)-(?:surface|conteudo|borda|primary|action)\b/);
    });

    it("o invólucro fixa o esquema claro", () => {
      const { container } = montar();
      expect(container.firstElementChild?.className).toContain("[color-scheme:light]");
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Rodar: `npx vitest run src/test/pages/landing/LandingPage.test.tsx`

  Esperado: FAIL, porque a página não existe.

- [ ] **Passo 3: `layout.ts`, `Titulo.tsx` e `LinkExterno.tsx`**

  ```ts
  // layout.ts
  /** Seções largas: até 1120px, com gutter mínimo de 18px no celular. */
  export const LARGURA = "mx-auto w-full max-w-[1120px] px-[18px] sm:px-6";
  /** Coluna de texto: até 704px. */
  export const COLUNA = "mx-auto w-full max-w-[704px]";

  const BOTAO =
    "inline-flex items-center justify-center rounded-[10px] px-5 py-3 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  export const BOTAO_PRINCIPAL = `${BOTAO} bg-hs-blue text-white hover:bg-hs-blue-dark focus-visible:ring-white focus-visible:ring-offset-hs-navy`;
  export const BOTAO_BRANCO = `${BOTAO} bg-white text-hs-navy hover:bg-hs-mist focus-visible:ring-white focus-visible:ring-offset-hs-navy`;
  ```

  ```tsx
  // LinkExterno.tsx
  import type { ReactNode } from "react";

  /** Link de fora do Help: outra aba, sem `window.opener`, e o leitor de tela sabe disso. */
  export function LinkExterno({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) {
    return (
      <a href={href} target="_blank" rel="noopener" className={className}>
        {children}
        <span className="sr-only"> (abre em outra aba)</span>
      </a>
    );
  }
  ```

  ```tsx
  // Titulo.tsx
  import { cn } from "../../lib/utils";
  import { COLUNA } from "./layout";

  export function Titulo({
    id,
    rotulo,
    titulo,
    apoio,
    escuro = false,
  }: {
    id: string;
    rotulo: string;
    titulo: string;
    apoio?: string;
    escuro?: boolean;
  }) {
    return (
      <div className={cn(COLUNA, "text-center")}>
        <p
          className={cn(
            "text-sm font-semibold uppercase tracking-wider",
            escuro ? "text-hs-sky" : "text-hs-blue",
          )}
        >
          {rotulo}
        </p>
        <h2 id={id} className="mt-3 text-3xl font-extrabold leading-tight md:text-4xl">
          {titulo}
        </h2>
        {apoio && (
          <p className={cn("mt-4 text-lg", escuro ? "text-hs-haze" : "text-hs-muted")}>{apoio}</p>
        )}
      </div>
    );
  }
  ```

- [ ] **Passo 4: `Topo.tsx`, com os dois caminhos para o login**

  ```tsx
  import { Link } from "react-router-dom";
  import { IMAGENS, TOPO } from "./conteudo";
  import { BOTAO_PRINCIPAL, LARGURA } from "./layout";

  // A largura e a altura são as medidas na Tarefa 2, Passo 3.
  const TOPO_LARGURA = 0; // ← preencher
  const TOPO_ALTURA = 0; // ← preencher

  export function Topo() {
    return (
      <header className="bg-hs-navy bg-[radial-gradient(1200px_600px_at_85%_-10%,theme(colors.hs.glow)_0%,transparent_60%),linear-gradient(160deg,theme(colors.hs.navy),theme(colors.hs.navy-2))] text-white">
        <div className={LARGURA}>
          <div className="flex items-center justify-between py-5">
            <img
              src={IMAGENS.logoBranco}
              alt="Health & Safety"
              width={160}
              height={40}
              className="h-9 w-auto"
            />
            <Link to="/login" className={BOTAO_PRINCIPAL}>
              Entrar
            </Link>
          </div>

          <div className="grid items-center gap-10 pb-16 pt-6 md:grid-cols-2 md:pb-24">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-hs-sky">{TOPO.selo}</p>
              <h1 className="mt-4 text-4xl font-extrabold leading-tight md:text-5xl">
                {TOPO.titulo} <span className="block text-hs-sky">{TOPO.tituloDestaque}</span>
              </h1>
              <p className="mt-5 max-w-[34em] text-lg text-hs-haze">{TOPO.apoio}</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                {/* O LoginPage já devolve a pessoa para o `from` depois de entrar. */}
                <Link to="/login" state={{ from: "/tickets/new" }} className={BOTAO_PRINCIPAL}>
                  Abrir um chamado
                </Link>
                <a href="#como-funciona" className="font-semibold text-white underline-offset-4 hover:underline">
                  Ver como funciona <span aria-hidden="true">↓</span>
                </a>
              </div>
            </div>
            <img
              src={IMAGENS.topo}
              alt={TOPO.fotoAlt}
              width={TOPO_LARGURA}
              height={TOPO_ALTURA}
              fetchPriority="high"
              className="h-auto w-full rounded-2xl object-cover"
            />
          </div>
        </div>
      </header>
    );
  }
  ```

  A largura e a altura do logo (`160×40`) também precisam bater com a
  proporção do arquivo. Ajustar com a medida da Tarefa 2.

- [ ] **Passo 5: as seções que usam a faixa (`Clientes.tsx` e `Aparelhos.tsx`)**

  O ponto delicado é o `alt`. A primeira volta da lista leva o nome, e a
  cópia leva `alt=""`. O resto (tamanhos, bordas) segue a prévia.

  ```tsx
  // Clientes.tsx
  import { Faixa } from "./Faixa";
  import { LOGOS, SECOES } from "./conteudo";

  export function Clientes() {
    return (
      <section aria-labelledby="clientes-rotulo" className="bg-hs-mist py-12">
        <p
          id="clientes-rotulo"
          className="text-center text-sm font-semibold uppercase tracking-wider text-hs-muted"
        >
          {SECOES.clientes.rotulo}
        </p>
        <Faixa
          itens={LOGOS}
          chave={(l) => l.nome}
          rotulo="Logos de clientes. Passe o mouse, toque ou foque para pausar."
          animacao="animate-faixa-logos"
          className="mt-8 bg-hs-mist"
          renderItem={(logo, copia) => (
            <img
              src={logo.arquivo}
              alt={copia ? "" : logo.nome}
              width={160}
              height={64}
              loading="lazy"
              className="h-16 w-40 object-contain opacity-60 mix-blend-multiply grayscale transition hover:opacity-100 hover:grayscale-0"
            />
          )}
        />
      </section>
    );
  }
  ```

  Em `Aparelhos.tsx`, a mesma ideia: `animacao="animate-faixa-aparelhos"`, um
  card com foto (`alt={copia ? "" : a.nome}`, `object-contain`), nome e
  tipo, e sem link. Embaixo da faixa vem o
  `LinkExterno href={SITE_HS_URL}` com
  `SECOES.aparelhos.maisLink` e a seta escondida.

- [ ] **Passo 6: `Perguntas.tsx` (o link dentro da resposta)**

  ```tsx
  import { Fragment } from "react";
  import { Icon } from "../../components/ui";
  import { FAQ, SECOES } from "./conteudo";
  import { COLUNA } from "./layout";
  import { LinkExterno } from "./LinkExterno";
  import { Titulo } from "./Titulo";

  export function Perguntas() {
    return (
      <section aria-labelledby="perguntas-titulo" className="bg-hs-mist py-20">
        <div className={`${COLUNA} px-[18px]`}>
          <Titulo id="perguntas-titulo" rotulo={SECOES.perguntas.rotulo} titulo={SECOES.perguntas.titulo} />
          <div className="mt-10 divide-y divide-hs-line overflow-hidden rounded-xl border border-hs-line bg-white">
            {FAQ.map((p) => (
              <details key={p.pergunta} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {p.pergunta}
                  <Icon
                    name="chevronDown"
                    size={18}
                    strokeWidth={2.5}
                    className="shrink-0 text-hs-blue transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="mt-3 text-hs-muted">
                  {p.resposta.map((t, i) => (
                    <Fragment key={i}>
                      {typeof t === "string" ? (
                        t
                      ) : (
                        <LinkExterno href={t.href} className="font-semibold text-hs-blue underline underline-offset-2">
                          {t.texto}
                        </LinkExterno>
                      )}
                    </Fragment>
                  ))}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  }
  ```

  O `Icon` aceita `className`? Conferir a assinatura em
  `components/ui/Icon.tsx` antes. Se não aceitar, envolver num `<span>` com
  as classes.

- [ ] **Passo 7: `NaPalavraDeQuemUsa.tsx` e `Rodape.tsx`**

  ```tsx
  // NaPalavraDeQuemUsa.tsx
  import { cn } from "../../lib/utils";
  import { SECOES } from "./conteudo";
  import type { Depoimento } from "./depoimentos";
  import { LARGURA } from "./layout";
  import { Titulo } from "./Titulo";

  export function NaPalavraDeQuemUsa({
    itens,
    exemplo,
  }: {
    itens: readonly Depoimento[];
    exemplo: boolean;
  }) {
    return (
      <section aria-labelledby="depoimentos-titulo" className="py-20">
        <div className={LARGURA}>
          {exemplo && (
            <p className="mx-auto mb-4 w-fit rounded-full border border-hs-aviso-borda bg-hs-aviso px-3 py-1 text-xs font-bold text-hs-aviso-texto">
              {SECOES.depoimentos.seloExemplo}
            </p>
          )}
          <Titulo id="depoimentos-titulo" rotulo={SECOES.depoimentos.rotulo} titulo={SECOES.depoimentos.titulo} />
          <ul className="mt-10 grid gap-6 md:grid-cols-3">
            {itens.map((d, i) => (
              <li
                key={i}
                className={cn(
                  "rounded-2xl border bg-white p-6",
                  exemplo ? "border-dashed border-hs-muted" : "border-hs-line",
                )}
              >
                <blockquote>
                  <p>“{d.texto}”</p>
                </blockquote>
                <p className="mt-4 font-bold">{d.nome}</p>
                <p className="text-sm text-hs-muted">
                  {d.cargo} · {d.empresa}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }
  ```

  No `Rodape.tsx`:
  - `<footer className="bg-hs-footer text-hs-line">`;
  - o ano é `new Date().getFullYear()`, lido na renderização;
  - "Política de Privacidade" e "Termos de Uso" são `<Link>` do roteador para
    `/privacidade` e `/termos`;
  - o site da empresa é `LinkExterno`;
  - WhatsApp, e-mail, Instagram e YouTube ficam como texto, como na prévia;
  - os títulos das colunas são `<p><strong className="text-white">`, e não
    `<h2>`, para não entrar na lista de títulos das seções.

- [ ] **Passo 8: as demais seções**

  `AtalhoCertificados`, `Numeros`, `ComoFunciona`, `Comparativo`,
  `Servicos`, `Segmentos`, `VideosEmAcao`, `Selos` e `ChamadaFinal` seguem a
  prévia, com o texto de `conteudo.ts`. Pontos que não podem escapar:
  - **`AtalhoCertificados`:** faixa fina. O texto é seguido de um
    `LinkExterno` para `ATALHO_CERTIFICADOS.href`.
  - **`ComoFunciona`:** `<section id="como-funciona">`, com os 4 passos numa
    `<ol>`, numerados.
  - **`Comparativo`:**
    - um `<table>` de verdade, com `<caption className="sr-only">`,
      `<th scope="col">` no cabeçalho e `<th scope="row">` no critério;
    - a coluna do Help em `bg-hs-navy text-white`, com o check em
      `text-hs-green`;
    - no celular, `table-fixed` com letra menor (`text-[13px]`) e padding
      curto. **Não pode rolar de lado**, porque a coluna do Help sumiria.
  - **`Servicos`:** o card largo tem a foto do módulo e um `LinkExterno`
    "Consultar certificado". Os três cards ficam em `md:grid-cols-3` e um
    embaixo do outro no celular. O fundo dos ícones é `bg-hs-ice`, com o
    ícone em `text-hs-blue`.
  - **`Segmentos`:** só ícone e nome, numa faixa compacta. Os 8 SVG são os da
    prévia (`ICON` no script dela). O SVG decorativo leva `aria-hidden`.
  - **`VideosEmAcao`:** a grade tem 2 colunas no celular e 4 no
    computador, com um `Video` por item de `VIDEOS`.
  - **`Selos`:** `<figure>` com `<img alt={selo.alt}>` e
    `<figcaption>{selo.nome}</figcaption>`.
  - **`ChamadaFinal`:**
    - fundo escuro com o mesmo degradê do topo;
    - título e texto em `text-hs-haze`;
    - os 3 checks com o `Icon name="check"` em `text-hs-green`;
    - o botão `Link to="/login"` com `BOTAO_BRANCO` e o texto "Entrar".

- [ ] **Passo 9: `LandingPage.tsx`**

  ```tsx
  import "@fontsource-variable/plus-jakarta-sans";
  import { AtalhoCertificados } from "./AtalhoCertificados";
  import { Aparelhos } from "./Aparelhos";
  import { ChamadaFinal } from "./ChamadaFinal";
  import { Clientes } from "./Clientes";
  import { ComoFunciona } from "./ComoFunciona";
  import { Comparativo } from "./Comparativo";
  import { DEPOIMENTOS_EXEMPLO, DEPOIMENTOS_REAIS } from "./conteudo";
  import { depoimentosParaExibir } from "./depoimentos";
  import { NaPalavraDeQuemUsa } from "./NaPalavraDeQuemUsa";
  import { Numeros } from "./Numeros";
  import { Perguntas } from "./Perguntas";
  import { Rodape } from "./Rodape";
  import { Segmentos } from "./Segmentos";
  import { Selos } from "./Selos";
  import { Servicos } from "./Servicos";
  import { Topo } from "./Topo";
  import { VideosEmAcao } from "./VideosEmAcao";

  /**
   * A landing do Help (spec de 21/12/2026). Aparece em `/` para quem chega
   * sem sessão. Quem decide isso é o `AuthGuard`.
   *
   * Isolada do tema do sistema: só a paleta `hs-*`, nenhum `dark:` e
   * `color-scheme: light` no invólucro. Assim, a classe `dark` que o
   * `index.html` põe na raiz não muda nada aqui. A fonte é importada neste
   * chunk, e quem está logado não a baixa.
   *
   * O canto inferior direito fica vazio nesta etapa: o lugar é da Helô
   * (etapa 2).
   */
  export default function LandingPage({ host = window.location.hostname }: { host?: string }) {
    const depoimentos = depoimentosParaExibir(host, DEPOIMENTOS_REAIS, DEPOIMENTOS_EXEMPLO);

    return (
      <div className="min-h-screen overflow-x-clip bg-white font-hs text-hs-ink antialiased [color-scheme:light]">
        <Topo />
        <main>
          <AtalhoCertificados />
          <Numeros />
          <Clientes />
          <ComoFunciona />
          <Comparativo />
          <Aparelhos />
          <Servicos />
          <Segmentos />
          <VideosEmAcao />
          {depoimentos && <NaPalavraDeQuemUsa {...depoimentos} />}
          <Perguntas />
          <Selos />
          <ChamadaFinal />
        </main>
        <Rodape />
      </div>
    );
  }
  ```

- [ ] **Passo 10: rodar e ver passar**

  Rodar: `npx vitest run src/test/pages/landing/`

  Esperado: todos os arquivos da pasta verdes.

---

## Tarefa 8: `/` sem sessão mostra a landing

**Arquivos:**
- Modificar: `frontend/src/components/layout/AuthGuard.tsx`
- Modificar o teste: `frontend/src/test/components/guards.test.tsx`

- [ ] **Passo 1: escrever o teste**

  No topo de `guards.test.tsx`, junto dos outros `vi.mock`:

  ```tsx
  // A decisão de rota é o que está sob teste. O conteúdo da landing é provado
  // em src/test/pages/landing/.
  vi.mock("../../pages/landing/LandingPage", () => ({
    default: () => <p>landing de teste</p>,
  }));
  ```

  Em `renderAuthGuard`, acrescentar a rota `/` dentro do `AuthGuard`:

  ```tsx
  <Route element={<AuthGuard />}>
    <Route path="/" element={<div>home do sistema</div>} />
    <Route path="/tickets" element={<div>lista de chamados</div>} />
  </Route>
  ```

  E um bloco novo, depois do `describe("AuthGuard", …)`:

  ```tsx
  describe("AuthGuard: a landing em /", () => {
    it("sem sessão, / mostra a landing e não vai ao login", async () => {
      mockUseAuth.mockReturnValue(autenticado(null));
      renderAuthGuard("/");
      expect(await screen.findByText("landing de teste")).toBeInTheDocument();
      expect(screen.queryByText("tela de login")).not.toBeInTheDocument();
    });

    it("com sessão, / mostra a home do sistema", () => {
      mockUseAuth.mockReturnValue(autenticado(usuario()));
      renderAuthGuard("/");
      expect(screen.getByText("home do sistema")).toBeInTheDocument();
      expect(screen.queryByText("landing de teste")).not.toBeInTheDocument();
    });

    it("restaurando a sessão, / não mostra a landing: quem está logado nunca a vê", async () => {
      mockUseAuth.mockReturnValue(autenticado(null, true));
      renderAuthGuard("/");
      // Prova negativa com prazo. O primeiro caso mostra que a landing
      // aparece em poucos milissegundos quando deve.
      await expect(
        screen.findByText("landing de teste", {}, { timeout: 300 }),
      ).rejects.toThrow();
      expect(screen.queryByText("home do sistema")).not.toBeInTheDocument();
    });

    it("sem sessão, as outras rotas continuam indo ao login", () => {
      mockUseAuth.mockReturnValue(autenticado(null));
      renderAuthGuard("/tickets");
      expect(screen.getByText("tela de login")).toBeInTheDocument();
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Rodar: `npx vitest run src/test/components/guards.test.tsx`

  Esperado: só o primeiro caso novo falha, porque `/` vai ao login.

- [ ] **Passo 3: implementar**

  ```tsx
  import { lazy, Suspense } from "react";
  import { Navigate, Outlet, useLocation } from "react-router-dom";
  import { Spinner } from "../ui";
  import { useAuth } from "../../contexts/AuthContext";

  /**
   * A landing é um chunk à parte: quem está logado nunca baixa o código dela
   * nem a fonte que ela usa.
   */
  const LandingPage = lazy(() => import("../../pages/landing/LandingPage"));

  /**
   * Protects all child routes. While the session is being restored
   * (isLoading), shows a full-screen spinner.
   *
   * Sem sessão:
   * - em `/` exatamente, mostra a landing (spec de 21/12/2026);
   * - nas outras rotas, manda para `/login`, guardando a rota pedida em
   *   `state.from`.
   *
   * Os guardas de dentro (`ReaceiteGuard`, `OnboardingGuard`) ficam no
   * `Outlet` e não mudam.
   */
  export function AuthGuard() {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
      return (
        <div className="flex h-screen items-center justify-center bg-surface-base">
          <Spinner size="lg" />
        </div>
      );
    }

    if (!isAuthenticated) {
      if (location.pathname === "/") {
        return (
          <Suspense fallback={<div className="min-h-screen bg-white" />}>
            <LandingPage />
          </Suspense>
        );
      }
      return <Navigate to="/login" state={{ from: location.pathname }} replace />;
    }

    return <Outlet />;
  }
  ```

- [ ] **Passo 4: rodar e ver passar**

  Rodar: `npx vitest run src/test/components/guards.test.tsx`

  Esperado: PASS, inclusive os casos antigos do `from` (`//` e afins).

---

## Tarefa 9: os dois "Sair" levam à landing

**Arquivos:**
- Modificar: `frontend/src/components/layout/Topbar.tsx` (`handleLogout`,
  perto da linha 299)
- Modificar: `frontend/src/pages/onboarding/OnboardingPage.tsx` (o botão
  "Deslogar", perto da linha 589)
- Modificar os testes: `frontend/src/test/components/Topbar.test.tsx` e
  `frontend/src/test/pages/OnboardingPage.test.tsx`
- Modificar o e2e: `frontend/e2e/helpers.ts` e `frontend/e2e/auth.spec.ts`

**O `ReaceiteGuard` não muda.** Ele já faz `await logout()` e depois
`navigate("/login")`, explicitamente, como o spec manda para a recusa. O
`api.ts` também não muda: a sessão expirada continua em `/login`.

**A ordem importa.** Primeiro `await logout()`, depois
`navigate("/", { replace: true })`, no mesmo padrão `try/finally` do
`ReaceiteGuard`. Assim, `/` já encontra a sessão limpa e mostra a landing, e
não um instante da home.

- [ ] **Passo 1: o teste do `Topbar`**

  Trocar o caso "sair encerra a sessão e leva ao login" por:

  ```tsx
  it("sair encerra a sessão e só então leva à landing", async () => {
    let terminarSaida!: () => void;
    sair.mockReturnValueOnce(new Promise<void>((r) => (terminarSaida = r)));
    montar();
    await userEvent.click(await screen.findByRole("button", { name: /^Menu do usuário/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
    await waitFor(() => expect(sair).toHaveBeenCalledTimes(1));
    // Ainda saindo: navegar agora mostraria um instante da home em `/`.
    expect(navegar).not.toHaveBeenCalled();
    terminarSaida();
    await waitFor(() => expect(navegar).toHaveBeenCalledWith("/", { replace: true }));
    expect(navegar).not.toHaveBeenCalledWith("/login");
  });
  ```

  Conferir se `navegar` é chamado em outro ponto antes do clique (a
  notificação, por exemplo). Se for, trocar o `not.toHaveBeenCalled()` por
  `not.toHaveBeenCalledWith("/", { replace: true })`.

- [ ] **Passo 2: o teste do onboarding**

  Em `OnboardingPage.test.tsx`, um caso novo. Montar como os outros casos do
  arquivo, com o mesmo `beforeEach`:

  ```tsx
  it("deslogar encerra a sessão e leva à landing", async () => {
    render(<OnboardingPage />);
    await userEvent.click(screen.getByRole("button", { name: "Deslogar" }));
    await waitFor(() => expect(sair).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(navegar).toHaveBeenCalledWith("/", { replace: true }));
  });
  ```

- [ ] **Passo 3: rodar e ver falhar**

  Rodar: `npx vitest run src/test/components/Topbar.test.tsx src/test/pages/OnboardingPage.test.tsx`

  Esperado: os dois casos novos falham.

- [ ] **Passo 4: implementar no `Topbar`**

  ```tsx
  async function handleLogout() {
    try {
      await logout();
    } finally {
      // A landing, e não o login: é o caminho pelo qual quem já é cliente
      // volta a vê-la (spec de 21/12/2026). O `await` vem antes para `/` já
      // encontrar a sessão limpa.
      navigate("/", { replace: true });
    }
  }
  ```

- [ ] **Passo 5: implementar no `OnboardingPage`**

  No componente `OnboardingPage` (o `export default`). O `useNavigate` já
  está importado no arquivo:

  ```tsx
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function sair() {
    try {
      await logout();
    } finally {
      navigate("/", { replace: true });
    }
  }
  ```

  E no botão:

  ```tsx
  <button
    type="button"
    onClick={sair}
    className="text-conteudo-link hover:text-conteudo-link-hover transition-colors underline underline-offset-2"
  >
    Deslogar
  </button>
  ```

- [ ] **Passo 6: rodar e ver passar**

  Rodar os dois arquivos do Passo 3 e também
  `src/test/pages/OnboardingPage.rotas.test.tsx`.

  Esperado: PASS.

- [ ] **Passo 7: o e2e**

  O e2e roda à mão (`.github/workflows/e2e.yml`, `workflow_dispatch`). Não
  dá para rodar aqui sem subir a API com os seeds. Ele é atualizado para não
  ficar dizendo o contrário do sistema.

  Em `frontend/e2e/helpers.ts`, a função `logout`:

  ```ts
  export async function logout(page: Page) {
    await page.getByRole("button", { name: /Menu do usuário/i }).click();
    await page.getByRole("button", { name: "Sair" }).click();
    // Desde a v1.28.0 o "Sair" leva à landing, em `/`.
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByRole("heading", { level: 1, name: /Aparelho parado/ })).toBeVisible();
  }
  ```

  Importar `expect` de `@playwright/test` no `helpers.ts`, se ainda não
  estiver importado.

  Em `frontend/e2e/auth.spec.ts`:
  - **"redireciona para /login quando não autenticado":** trocar
    `page.goto("/")` por `page.goto("/tickets")`;
  - **caso novo "em / sem sessão mostra a landing, e Entrar leva ao
    login":** `goto("/")`, conferir o `h1`, clicar em "Entrar" (o
    primeiro) e esperar `/login`;
  - **"logout redireciona para /login":** passa a se chamar "logout leva à
    landing" e espera `pathname === "/"`.

---

## Tarefa 10: o aviso do certificado na tela de abrir chamado

**Arquivos:**
- Modificar: `frontend/src/pages/tickets/TicketFormPage.tsx`
- Modificar os testes: `frontend/src/test/pages/TicketFormPage.test.tsx` e
  `frontend/src/test/pages/TicketFormPage.edicao.test.tsx`

- [ ] **Passo 1: escrever os testes**

  Em `TicketFormPage.test.tsx`, dentro de `describe("TicketFormPage", …)`:

  ```tsx
  it("ao abrir, mostra o atalho da consulta de certificados, em outra aba", async () => {
    await montar();
    const link = screen.getByRole("link", { name: /Consulte pelo CNPJ ou pelo número de série/ });
    expect(link).toHaveAttribute("href", "https://gestorhs.healthsafetytech.com/consulta");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });
  ```

  Em `TicketFormPage.edicao.test.tsx`, um bloco novo:

  ```tsx
  describe("TicketFormPage — a edição não mostra o atalho do certificado", () => {
    it("editar um chamado não oferece a consulta de certificados", async () => {
      await abrirEdicao();
      expect(screen.queryByRole("link", { name: /Consulte pelo CNPJ/ })).not.toBeInTheDocument();
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

  Esperado: o caso da criação falha. O da edição já passa, e continua
  servindo de trava para o aviso não vazar para a edição.

- [ ] **Passo 3: implementar**

  Importar `CONSULTA_CERTIFICADOS_URL` de `../../lib/linksExternos`. Logo
  depois do bloco do cabeçalho (o `div` com a trilha e o `h1`) e antes do
  `{submitError && …}`:

  ```tsx
  {/* Atalho para o pedido mais repetido do suporte (spec de 21/12/2026,
      P11). Só ao abrir, e não ao editar. O formulário não tem categoria de
      calibração para mostrá-lo só nesse caso. `live={false}`: o aviso já
      está na tela quando a página carrega, e região viva anuncia MUDANÇA
      (emenda E12). */}
  {!isEdit && (
    <Alert variant="info" live={false}>
      Precisa só do certificado de calibração?{" "}
      <a
        href={CONSULTA_CERTIFICADOS_URL}
        target="_blank"
        rel="noopener"
        className="font-semibold underline underline-offset-2"
      >
        Consulte pelo CNPJ ou pelo número de série
        <span aria-hidden="true"> →</span>
        <span className="sr-only"> (abre em outra aba)</span>
      </a>
    </Alert>
  )}
  ```

  O link herda a cor do `Alert`, que é `text-on-tint-info`, um par já
  validado nos dois temas. Por isso ele não leva classe de cor: uma classe
  de cor aqui entraria na varredura de contraste sem o fundo, que mora no
  `Alert`.

- [ ] **Passo 4: rodar e ver passar**

  Rodar os dois arquivos.

  Esperado: PASS.

---

## Tarefa 11: título e descrição do `index.html`

**Arquivos:**
- Modificar: `frontend/index.html`
- Criar o teste: `frontend/src/test/pages/landing/indexHtml.test.ts`

- [ ] **Passo 1: escrever o teste**

  ```ts
  import { readFileSync } from "node:fs";
  import { resolve } from "node:path";
  import { describe, expect, it } from "vitest";

  describe("index.html", () => {
    const doc = new DOMParser().parseFromString(
      readFileSync(resolve(process.cwd(), "index.html"), "utf-8"),
      "text/html",
    );

    it("o título fala do suporte da Health & Safety (vale para a landing e para o sistema)", () => {
      expect(doc.title).toBe("HelpHS — Suporte técnico Health & Safety");
    });

    it("a descrição é a linha de apoio do topo da landing", () => {
      expect(doc.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
        "Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final.",
      );
    });
  });
  ```

- [ ] **Passo 2: rodar e ver falhar**

- [ ] **Passo 3: implementar**

  ```html
  <title>HelpHS — Suporte técnico Health &amp; Safety</title>
  <meta
    name="description"
    content="Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final."
  />
  ```

  Procurar o título antigo ("Help Desk Health & Safety") em `src/test`,
  `e2e` e `scripts`. Se algum teste o citar, atualizar junto.

- [ ] **Passo 4: rodar e ver passar**

---

## Tarefa 12: conferência na tela, na máquina local

**Arquivos:** nenhum.

A landing não chama a API. Sem token salvo, o `AuthContext` não pede o
`/me`, então dá para conferir sem subir o backend.

- [ ] **Passo 1: subir o front**

  Rodar em `frontend/`: `npm run dev`. Ele sobe na porta 5190, com
  `strictPort`.

- [ ] **Passo 2: conferir no Chrome, numa aba própria**

  Em `http://localhost:5190/`, sem sessão:
  - **No computador (largura de 1366px):**
    - topo com a foto à direita;
    - as faixas andando e pausando com o mouse e com um clique;
    - a tabela inteira;
    - um vídeo tocando depois do clique;
    - as perguntas abrindo;
    - os três links do certificado abrindo a consulta em outra aba;
    - os depoimentos de exemplo com o selo, porque `localhost` conta como
      teste.
  - **No celular (largura de 390px):**
    - foto embaixo do texto;
    - a tabela sem rolagem de lado;
    - os cards de serviço um embaixo do outro;
    - os vídeos em duas colunas.
  - **Sem rolagem horizontal:**
    `document.documentElement.scrollWidth <= window.innerWidth` nas duas
    larguras.
  - **Rede antes do clique no vídeo:** nenhum pedido para `youtube`,
    `ytimg`, `google` ou `gstatic`. A fonte vem do próprio servidor.
  - **"Abrir um chamado":** cai em `/login`.
  - **"Ver como funciona":** rola até a seção 5.

- [ ] **Passo 3: parar o servidor de desenvolvimento**

---

## Tarefa 13: build, suíte inteira e commit

- [ ] **Passo 1: suíte do front**

  Rodar: `npx vitest run`

  Esperado: tudo verde. O número de testes deve ser a linha de base mais os
  novos. Nenhum teste antigo some, fora o caso trocado do `Topbar`.

- [ ] **Passo 2: build**

  Rodar: `npm run build`

  Esperado: sem erro. Conferir em `dist/`:
  - existe um chunk `LandingPage-*.js`;
  - a fonte Plus Jakarta Sans só aparece no CSS do chunk da landing, e não
    no `index-*.css`:
    `grep -l "Plus Jakarta" dist/assets/*.css`;
  - o `dist/index.html` não cita `youtube` nem `google`.

- [ ] **Passo 3: lint**

  Rodar: `npm run lint`

  Esperado: nada novo.

- [ ] **Passo 4: revisão antes do commit**

  Rodar a skill `help-commit-review` sobre o diff. Corrigir o que ela
  apontar.

- [ ] **Passo 5: commit, com o OK do Welton**

  Mostrar ao Welton a lista de arquivos e a mensagem, e só commitar com o
  OK dele. A mensagem sugerida:

  ```
  feat: landing page em / para quem chega sem sessão

  - landing com as 15 seções aprovadas, paleta e fonte próprias, isolada
    do tema do sistema e carregada à parte (quem está logado não baixa)
  - faixas de logos e aparelhos só em CSS, com pausa e sem animação para
    quem pede menos movimento
  - vídeos sem nenhum pedido ao YouTube antes do clique
  - depoimentos de exemplo só na homologação e na máquina local
  - "Sair" do menu e do primeiro acesso levam à landing
  - atalho da consulta de certificados na landing e ao abrir chamado
  ```

  Terminar a mensagem com a linha `Co-Authored-By` do agente, se for o caso.
  Depois do commit, avisar o Welton que está pronto para o push dele.

---

## Tarefa 14: versão 1.28.0

- [ ] **Passo 1: changelog do app**

  Seguir a skill `help-changelog-update`. Ela cuida de três coisas:
  - a entrada nova em `frontend/src/data/changelog.ts`, com `APP_VERSION =
    "v1.28.0"`;
  - o congelamento da v1.27.1 em `src/test/data/changelog.test.ts`;
  - o `__version__` em `backend/app/__init__.py`.

  O `__version__` só alimenta o OpenAPI. Mudar o número não pede deploy da
  API: ele aparece na próxima vez que a API subir.

  Rascunho das entradas, para o Welton ajustar:
  - **novidade:** "Página de apresentação do Help no endereço principal,
    para quem ainda não entrou: o que é o suporte, os aparelhos atendidos,
    como funciona um chamado, vídeos e perguntas frequentes, com botões para
    entrar e abrir um chamado."
  - **novidade:** "Atalho para a consulta de certificados de calibração,
    pelo CNPJ ou pelo número de série, na página de apresentação e na tela
    de abrir chamado."
  - **melhoria:** "Ao sair do sistema, você volta à página de apresentação."

- [ ] **Passo 2: suíte e build de novo**

- [ ] **Passo 3: commit, com o OK do Welton**

  Mensagem: `chore: prepara versão 1.28.0`. Depois, o Welton dá o push.

---

## Tarefa 15: homologação

- [ ] **Passo 1: implantar o front na homologação**
  - O projeto é `erick-homo` no EasyPanel, e o deploy é a partir da `main`.
  - Só o front sobe.
  - Quem aperta é o Welton, ou o agente pelo MCP do EasyPanel, com o OK dele
    na hora.

- [ ] **Passo 2: conferência na tela, no computador e no celular**

  Repetir a lista da Tarefa 12 em `homo-helphs…`.

  Os depoimentos de exemplo **aparecem**, com o selo, porque o host começa
  com `homo-`.

  E mais, com sessão. O Welton entra, ou autoriza na hora o uso de uma conta
  de teste:
  - "Abrir um chamado" na landing → login → cai em `/tickets/new`;
  - com sessão, `/` cai na home;
  - "Sair" no menu → landing;
  - o aviso do certificado aparece em "Abrir chamado" e não aparece em
    "Editar chamado".

  O "Deslogar" do primeiro acesso só dá para ver com um cliente que ainda
  não concluiu o onboarding. Se não houver um à mão, ele fica coberto pelos
  testes.

- [ ] **Passo 3: o OK do Welton para a produção**

---

## Tarefa 16: produção

Só com o OK do Welton. No projeto `erick`, tocar só no serviço do front.

- [ ] **Passo 1: pendências do spec**
  - O marketing confirma que a autorização dos 14 logos vale também para a
    página do Help.
  - Conferir na LP do Phoebus se "23 milhões+" e "200 mil+" continuam os
    mesmos.
  - **Depoimentos:** sem os reais, a seção não aparece na produção, e a
    página fica completa assim mesmo. Não é pendência que trava.

- [ ] **Passo 2: checklist de deploy**

  Rodar a skill `help-deploy-check`.

- [ ] **Passo 3: publicar**

  Seguir a ordem da seção 9 do plano de continuidade, sem a etapa da API:
  1. backup manual;
  2. deploy do front;
  3. conferência na tela. Na produção, a seção de depoimentos **não**
     aparece.

  **Volta:** reimplantar o SHA anterior do front. Como não há migration, não
  há downgrade.

- [ ] **Passo 4: registro**
  - Entrada da v1.28.0 no `Changelog.md` da raiz, como foi feito na v1.27.1.
  - Status da etapa 1 em `docs/plano-continuidade-landing-e-helo.md`.
  - Commit `docs: changelog técnico e registro da implantação da v1.28.0`,
    com o OK do Welton.

---

## Cobertura do spec

| Item do spec | Onde |
|---|---|
| `/` sem sessão mostra a landing; as outras rotas vão ao login com `from` | Tarefa 8 |
| Com sessão, `/` mostra a home; restaurando a sessão, spinner e nunca a landing | Tarefa 8 |
| Landing em `lazy()` | Tarefa 8 (e Tarefa 13 confere o chunk) |
| "Entrar" leva a `/login`; "Abrir um chamado" leva a `/login` com `from = /tickets/new` | Tarefas 7 e 15 |
| Sem "Criar conta" | Tarefa 7 |
| Os dois "Sair" levam a `/`, com `await logout()` antes; sessão expirada e reaceite continuam em `/login` | Tarefa 9 |
| As 15 seções, na ordem e com os textos aprovados | Tarefas 4 e 7 |
| Canto inferior direito vazio | Tarefa 7 (nada é posto lá) |
| Fonte servida pelo Help, só no chunk da landing | Tarefas 1, 7 e 13 |
| Paleta `hs-*`, isolada do tema, com `color-scheme: light` | Tarefas 1 e 7 |
| Medidas: 704px, 1120px, cantos de 10px, gutter de 18px, sem rolagem lateral | Tarefas 7 e 12 |
| Faixas só em CSS, cópia com `aria-hidden` e `alt=""`, velocidades, pausa, movimento reduzido | Tarefas 1, 5 e 7 |
| Vídeos: miniatura local, iframe `youtube-nocookie` só no clique | Tarefas 2, 6 e 7 |
| Depoimentos: reais em qualquer lugar; exemplos só em `homo-` e na máquina local, com selo | Tarefas 3, 4 e 7 |
| Certificado: 3 links na landing e o aviso na criação do chamado, todos em outra aba | Tarefas 4, 7 e 10 |
| Imagens locais, `lazy` menos no topo, largura e altura declaradas | Tarefas 2 e 7 |
| Conteúdo num arquivo só | Tarefa 4 |
| SEO: título, descrição, um `<h1>` e `<h2>` nas seções | Tarefas 7 e 11 |
| Rodapé sem endereço, com o ano tirado do relógio | Tarefa 7 |
| Publicação só do front, v1.28.0, homologação antes | Tarefas 14 a 16 |
| Pendências antes da produção | Tarefa 16 |

**Além do spec, por decisão de implementação:**
- **Teste de contraste da paleta `hs-*`:** a varredura do repositório não vê
  essas classes.
- **As 7 cores de apoio da prévia na paleta:** o spec não as listou, mas o
  desenho aprovado usa.
- **`disableIframePageLoading` nos testes:** sem ele, o teste do player faria
  um pedido de rede.
- **`lib/linksExternos.ts`:** evita que o formulário de chamado carregue o
  conteúdo inteiro da landing.
- **O e2e atualizado:** ele roda à mão e ainda esperava `/` → `/login`.
