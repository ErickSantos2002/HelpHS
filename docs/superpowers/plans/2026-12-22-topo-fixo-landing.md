# Topo fixo da landing — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Passos com checkbox (`- [ ]`).

**Objetivo:** a barra do topo da landing (logo, 4 seções, "Entrar") fica fixa no alto da tela, com menu ☰ no celular e a seção atual marcada.

**Arquitetura:** a barra vira o componente `BarraDoTopo`, `fixed` no alto da tela. Ela continua dentro do `<header>` do `Topo`, porque `fixed` não depende do pai e assim os marcos da página não mudam. O topo ganha um espaço em cima com a altura da barra. Um único ouvinte de rolagem diz se a página saiu do alto (para a barra ficar sólida) e qual seção está na tela. O deslocamento das âncoras e a rolagem suave ficam no CSS, por `html:has([data-landing])`.

**Tecnologia:** React 19, Tailwind 3.4, Vitest 4 + happy-dom + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-topo-fixo-landing-design.md`

## Restrições gerais

- Menu, na ordem: **Como funciona · Aparelhos · Serviços · Dúvidas** → `#como-funciona`, `#aparelhos`, `#servicos`, `#duvidas`.
- Seções em linha a partir de `md` (768px); abaixo disso, menu ☰ com "Entrar" sempre visível.
- Altura da barra: 60px no celular e 64px a partir de `md` (`h-[60px] md:h-16`).
- No alto da página a barra é transparente sobre o degradê do topo. Depois de rolar, ou com o menu aberto, fica `bg-hs-navy` com sombra leve.
- Só a paleta `hs-*` e `white`, nenhum `dark:` e nenhum token do tema. Todo link declara a cor do hover e se tem sublinhado no hover (testes de `LandingPage.test.tsx`).
- Nada da Helô na barra. Nada de submenu, nem de barra que some ao rolar.
- Comentários sem nome de pessoa (repositório público): "Decidido em 22/12/2026".
- Testes rodam do caminho com C maiúsculo: `cd "C:/Users/Welton/Documents/GitHub/HelpHS/frontend" && npx vitest run <arquivos> --testTimeout=20000`. O tipo é conferido com `npm run build`, nunca com `tsc --noEmit`.

## Pontos de atenção na revisão

1. **Página recarregada no meio da rolagem** (o navegador devolve a posição): a barra já nasce sólida e a seção já nasce marcada, sem esperar a pessoa rolar. Os testes ficam nas Tarefas 1 e 3.
2. **Links do menu do celular pegando a cor do tema:** o teste de cor que já existe não abre o menu. A Tarefa 2 repete a conferência com o menu aberto.
3. **Celular virado para paisagem ou janela alargada com o menu aberto:** o painel tem `md:hidden` e some no computador. Teste na Tarefa 2.
4. **Esc com o menu fechado:** não faz nada e não puxa o foco. Teste na Tarefa 2.
5. **Foco do teclado escondido atrás da barra ao voltar com Shift+Tab:** o `scroll-padding-top` cobre esse caso, mas só o navegador mostra. Fica na conferência da Tarefa 4.

---

### Tarefa 1: barra fixa com as 4 seções

**Arquivos:**
- Criar: `frontend/src/pages/landing/BarraDoTopo.tsx`
- Alterar:
  - `frontend/src/pages/landing/Topo.tsx`: tirar a linha do logo e do Entrar, pôr `<BarraDoTopo />` como primeiro filho do `<header>` e `ESPACO_DA_BARRA` no `<header>`;
  - `frontend/src/pages/landing/layout.ts`;
  - `frontend/src/pages/landing/conteudo.ts`;
  - `Aparelhos.tsx`, `Servicos.tsx` e `Perguntas.tsx`: o `id` no `<section>`.
- Teste: `frontend/src/test/pages/landing/BarraDoTopo.test.tsx` (novo).

**Interfaces:**
- Produz:
  - `MENU_DA_LANDING: readonly { id: string; rotulo: string }[]` em `conteudo.ts`;
  - `ALTURA_DA_BARRA = "h-[60px] md:h-16"` e `ESPACO_DA_BARRA = "pt-[60px] md:pt-16"` em `layout.ts`;
  - `export function BarraDoTopo()`, com o contêiner fixo marcado por `data-testid="barra-do-topo"`;
  - `<nav aria-label="Seções da página">` com a lista `hidden md:flex`.
- O hook local `useRolagem(ids: readonly string[]): { rolou: boolean }` lê `window.scrollY > 0`. Ele roda na montagem e a cada `scroll` (passivo) e `resize` da janela. A Tarefa 3 acrescenta `secaoAtual` a esse mesmo hook.

- [ ] **Passo 1: escrever os testes que falham.** O arquivo novo monta a `LandingPage` com `host` de produção, dentro do `MemoryRouter` (o mesmo `montar` de `LandingPage.test.tsx`). No `afterEach`, volta `document.documentElement.scrollTop = 0`: o `window.scrollY` do happy-dom lê esse valor.

```tsx
it("a barra fica fixa no alto da tela, acima do resto", () => {
  montar();
  expect(screen.getByTestId("barra-do-topo").className.split(/\s+/)).toEqual(
    expect.arrayContaining(["fixed", "inset-x-0", "top-0", "z-50"])
  );
});
it("as 4 seções, na ordem, cada uma levando à sua âncora", () => {
  montar();
  const links = within(screen.getByRole("navigation", { name: "Seções da página" })).getAllByRole("link");
  expect(links.map((l) => l.textContent)).toEqual(["Como funciona", "Aparelhos", "Serviços", "Dúvidas"]);
  expect(links.map((l) => l.getAttribute("href"))).toEqual(["#como-funciona", "#aparelhos", "#servicos", "#duvidas"]);
});
it("cada âncora do menu é uma seção da página", () => {
  const { container } = montar();
  for (const { id } of MENU_DA_LANDING) expect(container.querySelector(`#${id}`)?.tagName).toBe("SECTION");
});
it("no celular as seções em linha somem (o ☰ entra no lugar)", () => {
  montar();
  const lista = within(screen.getByRole("navigation", { name: "Seções da página" })).getByRole("list");
  expect(lista.className.split(/\s+/)).toEqual(expect.arrayContaining(["hidden", "md:flex"]));
});
it("o topo abre espaço para a barra, para o título não ficar embaixo dela", () => {
  montar();
  expect(screen.getByRole("banner").className.split(/\s+/)).toEqual(expect.arrayContaining(["pt-[60px]", "md:pt-16"]));
});
it("no alto da página a barra é transparente; depois de rolar fica azul-escuro com sombra", () => {
  montar();
  const barra = screen.getByTestId("barra-do-topo");
  expect(barra.className).not.toMatch(/(^|\s)bg-hs-navy(\s|$)/);
  act(() => { document.documentElement.scrollTop = 200; fireEvent.scroll(window); });
  expect(barra.className).toMatch(/(^|\s)bg-hs-navy(\s|$)/);
  expect(barra.className).toMatch(/(^|\s)shadow-/);
});
it("quem recarrega no meio da página já vê a barra sólida", () => {
  document.documentElement.scrollTop = 300;
  montar();
  expect(screen.getByTestId("barra-do-topo").className).toMatch(/(^|\s)bg-hs-navy(\s|$)/);
});
```

- [ ] **Passo 2: rodar e ver falhar.** `npx vitest run src/test/pages/landing/BarraDoTopo.test.tsx --testTimeout=20000`. Esperado: FAIL por falta do `barra-do-topo`, da navegação e de `MENU_DA_LANDING` (que chega `undefined`), e não por erro de sintaxe.

- [ ] **Passo 3: implementar.**
  - Os `id`: `aparelhos`, `servicos` e `duvidas`, cada um no `<section>` da sua seção.
  - A barra: o contêiner `fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] motion-reduce:transition-none`. Com `rolou`, ganha `bg-hs-navy shadow-[0_2px_12px_rgba(0,0,0,0.25)]`; sem `rolou`, `bg-transparent`.
  - Dentro do contêiner, `cn(LARGURA, ALTURA_DA_BARRA, "flex items-center justify-between gap-4")` com três partes:
    1. o logo (o mesmo `<img>` de hoje);
    2. a `nav`;
    3. o "Entrar", com as mesmas classes de hoje.
  - Os links da nav: `rounded-md px-3 py-2 text-[15px] font-semibold text-hs-haze hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`.

- [ ] **Passo 4: rodar e ver passar.** Rodar `BarraDoTopo.test.tsx` e `LandingPage.test.tsx` juntos. Esperado: PASS em tudo. Os testes que já existiam continuam valendo sem mudança: os dois "Entrar", a ordem das imagens sem lazy, o "Ver como funciona" e a cor de todo link.

- [ ] **Passo 5: commit.** `feat: topo da landing fixo, com as quatro seções`.

### Tarefa 2: menu ☰ no celular

**Arquivos:**
- Alterar: `frontend/src/pages/landing/BarraDoTopo.tsx`
- Teste: `frontend/src/test/pages/landing/BarraDoTopo.test.tsx`

**Interfaces:**
- Consome: `MENU_DA_LANDING` e o `useRolagem` da Tarefa 1.
- Produz:
  - um botão nativo `<button type="button" aria-label="Menu" aria-expanded aria-controls={idDoPainel}>` com `md:hidden`, depois do "Entrar". Os ícones ☰ e ✕ são SVG em linha com `aria-hidden`;
  - o painel `<nav id={idDoPainel} aria-label="Seções da página">`, último filho do contêiner fixo, renderizado só com o menu aberto. Ele não leva classe de `display` além de `md:hidden`.
- A barra fica sólida com `rolou || menuAberto`.

- [ ] **Passo 1: escrever os testes que falham.** O painel é encontrado por `document.getElementById(botao.getAttribute("aria-controls")!)`.
  - "o botão do menu só existe no celular e começa fechado": `aria-expanded="false"`, a classe `md:hidden` e nenhum painel.
  - "o ☰ abre as 4 seções abaixo da barra": `aria-expanded="true"`, e os textos e `href` dos links do painel iguais aos da Tarefa 1. O painel tem `md:hidden` (ponto de atenção 3).
  - "tocar numa seção fecha o menu", com `userEvent.click` no link do painel.
  - "o ✕ fecha o menu": segundo clique no mesmo botão.
  - "Esc fecha o menu e devolve o foco ao botão": `userEvent.keyboard("{Escape}")`, depois `expect(botao).toHaveFocus()`.
  - "Esc com o menu fechado não puxa o foco": focar o link "Abrir um chamado", apertar Esc e conferir que o foco continua nele.
  - "com o menu aberto a barra fica sólida, mesmo no alto da página".
  - "os links do menu aberto declaram a cor e o sublinhado do hover": o mesmo regex do teste de `LandingPage.test.tsx`, aplicado aos links do painel.

- [ ] **Passo 2: rodar e ver falhar.** `npx vitest run src/test/pages/landing/BarraDoTopo.test.tsx --testTimeout=20000`. Esperado: os testes novos falham porque não existe botão "Menu".

- [ ] **Passo 3: implementar.**
  - O estado é `menuAberto`, e a ref vai no botão.
  - O Esc é um ouvinte de `keydown` no `document`, só enquanto o menu está aberto. Ele fecha o menu e foca o botão.
  - O painel fica `absolute inset-x-0 top-full border-t border-white/10 bg-hs-navy md:hidden`, numa `ul` simples.
  - Cada linha do painel: `block px-[18px] py-4 text-[17px] font-semibold text-white hover:bg-white/10 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white`, com `onClick` que fecha o menu.
  - O botão: `inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:hidden`.

- [ ] **Passo 4: rodar e ver passar** os dois arquivos de teste da landing. Esperado: PASS.

- [ ] **Passo 5: commit.** `feat: menu das seções no celular, no topo da landing`.

### Tarefa 3: seção atual marcada e rolagem que não esconde o título

**Arquivos:**
- Alterar:
  - `frontend/src/pages/landing/BarraDoTopo.tsx`;
  - `frontend/src/pages/landing/LandingPage.tsx`: `data-landing` no invólucro;
  - `frontend/src/index.css`.
- Testes:
  - `frontend/src/test/pages/landing/BarraDoTopo.test.tsx`;
  - `frontend/src/test/indexCss.test.ts`.

**Interfaces:**
- Consome: o `useRolagem` da Tarefa 1, que passa a devolver `{ rolou: boolean; secaoAtual: string | null }`.
- A seção atual é a primeira de `MENU_DA_LANDING` cujo retângulo contém a linha `window.innerHeight * 0.3`, com `top <= linha && bottom > linha`. Se nenhuma contém, o valor é `null`: entre duas seções do menu, nada fica marcado.
- O link da seção atual leva `aria-current="location"`, nos dois menus.
- O link marcado no computador: `aria-[current=location]:text-white aria-[current=location]:underline decoration-hs-sky decoration-2 underline-offset-8`.
- A linha marcada no painel: `aria-[current=location]:text-hs-sky`.

- [ ] **Passo 1: escrever os testes que falham.** Em cada seção, `vi.spyOn(el, "getBoundingClientRect")` devolve `{ top, bottom }` e o resto zerado, com `window.innerHeight` de 800, o que põe a linha em 240.
  - "a seção na tela fica marcada no menu": `#aparelhos` de 50 a 900, as outras fora; depois do `scroll`, só "Aparelhos" tem `aria-current="location"`.
  - "entre duas seções do menu, nenhuma fica marcada": todas fora da linha, e nenhum link com `aria-current`.
  - "quem recarrega com a seção na tela já a vê marcada": os retângulos são preparados antes de `montar()`, e nenhum `scroll` é disparado.
  - "o menu do celular marca a mesma seção": com o menu aberto, o link do painel também tem `aria-current`.
  - "o invólucro da landing tem a marca que o CSS usa": `data-landing` no primeiro filho do `container`.
  - Em `indexCss.test.ts`, um `describe` novo, "index.css — rolagem da landing":
    - existe `html:has([data-landing])` com `scroll-padding-top: 76px`;
    - dentro de `@media (min-width: 768px)`, o mesmo seletor com `scroll-padding-top: 80px`;
    - `scroll-behavior: smooth` aparece só dentro de `@media (prefers-reduced-motion: no-preference)`.

- [ ] **Passo 2: rodar e ver falhar** os três arquivos. Esperado: FAIL por falta de `aria-current`, de `data-landing` e das regras de CSS.

- [ ] **Passo 3: implementar.**
  - O hook calcula `secaoAtual` junto com `rolou`, na montagem, no `scroll` e no `resize`.
  - O `index.css` ganha, no fim e fora das camadas, as três regras acima, com um comentário de por quê: a barra tem 60px e 64px, mais 16px de folga.

- [ ] **Passo 4: rodar e ver passar.** Primeiro os três arquivos. Depois a suíte inteira, com `npx vitest run --testTimeout=20000 > <workspace>/suite.txt 2>&1` e a leitura do fim do arquivo. Depois `npm run build` e `npx eslint` nos arquivos mexidos. Esperado: tudo verde e o build ok.

- [ ] **Passo 5: commit.** `feat: topo da landing marca a seção na tela e não cobre o título`.

### Tarefa 4: conferência no navegador

Sem código novo, a menos que a conferência ache algo. Nesse caso, o achado ganha teste que falha primeiro e um commit `fix:` próprio.

- [ ] **Passo 1:** subir o front local pelo PowerShell (`npm run dev`, porta 5190). A landing é pública e não precisa de API.
- [ ] **Passo 2:** no computador (1552px), conferir:
  - no alto, a barra se confunde com o degradê;
  - depois de rolar, fica sólida e com sombra;
  - cada clique leva à seção sem o título embaixo da barra;
  - a seção marcada acompanha a rolagem;
  - o hover dos links não pega a cor do tema;
  - o "Ver como funciona ↓" funciona;
  - Shift+Tab subindo pela página não esconde o foco atrás da barra.
- [ ] **Passo 3:** no iframe de 390px, conferir:
  - o "Entrar" e o ☰ cabem;
  - o menu abre embaixo da barra e fecha no toque, no ✕ e no Esc;
  - a barra não passa de 60px;
  - não aparece rolagem de lado.
- [ ] **Passo 4:** desligar o servidor e fechar a aba.
