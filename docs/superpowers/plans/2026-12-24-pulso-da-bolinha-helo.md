# Pulso da bolinha da Helô — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um anel azul pulsa sem parar na bolinha da Helô pública até o primeiro clique que abre a conversa.

**Architecture:** um `span` decorativo dentro do botão da bolinha, com uma animação nova do Tailwind; um `useState` no `HeloPublica` some com ele na primeira abertura.

**Tech Stack:** React 19, Tailwind 3, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-24-pulso-da-bolinha-helo-design.md`

## Global Constraints

- Anel `bg-hs-blue` (`#1A71A8`), da escala 1 a 1,9, com a opacidade de 0,55 a 0, em 1,6 s `ease-out`, `infinite` (o mesmo da prévia aprovada).
- Some no clique que abre e não volta na mesma visita; recarregar a página volta a pulsar. Nada no `localStorage`/`sessionStorage`.
- `motion-reduce:hidden` no anel.
- O `tailwind.config.js` é editado à mão: o Prettier reformata o arquivo inteiro.
- Commit e push na main, e deploy do front na homologação junto com o plano dos grupos (OK do operador de 24/12/2026). Produção, só com novo OK.

## Review Focus

1. O anel cobre o ícone ou rouba o clique: o ícone fica por cima e o anel tem `pointer-events-none` (o teste abre pela bolinha).
2. Abrir e fechar pelo Esc, ou pelo próprio botão, não traz o anel de volta (teste abaixo).
3. O anel aparece para o leitor de tela: `aria-hidden="true"`.

---

### Task 1: Anel na bolinha até a primeira abertura

**Files:**
- Modify: `frontend/tailwind.config.js` (keyframe `anel-helo` e animação `anel-helo`)
- Modify: `frontend/src/pages/landing/HeloPublica.tsx` (botão da bolinha)
- Test: `frontend/src/test/pages/landing/HeloPublica.test.tsx`

- [ ] **Step 1: Teste que falha**

`it("a bolinha pulsa até a primeira abertura e não volta a pulsar ao fechar")`:
- logo depois do `montar()`, a bolinha tem um `[data-anel]` dentro, com `aria-hidden="true"`;
- depois de `abrir(usuario)`, `bolinha.querySelector("[data-anel]")` é `null`;
- depois de `usuario.keyboard("{Escape}")`, continua `null`.

- [ ] **Step 2: Rodar e ver falhar**

Run (de `frontend/`, com o drive em maiúscula): `npx vitest run src/test/pages/landing/HeloPublica.test.tsx --testTimeout=20000`
Expected: FAIL, sem `[data-anel]`.

- [ ] **Step 3: Implementar**
- No `tailwind.config.js`: keyframe `"anel-helo"` (`0%`: `scale(1)` e opacidade `0.55`; `100%`: `scale(1.9)` e opacidade `0`) e animação `"anel-helo": "anel-helo 1.6s ease-out infinite"`.
- No `HeloPublica`: `const [jaAbriu, setJaAbriu] = useState(false)`, ligado quando o clique abre. Enquanto for `false`, o botão traz `<span data-anel aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full bg-hs-blue animate-anel-helo motion-reduce:hidden" />`, e o ícone vai num `span` `relative` para ficar por cima do anel.

- [ ] **Step 4: Rodar, typecheck e lint**

Run: `npx vitest run src/test/pages/landing --testTimeout=20000 && timeout 300 ./node_modules/.bin/tsc -b < /dev/null && npx eslint src/pages/landing/HeloPublica.tsx src/test/pages/landing/HeloPublica.test.tsx`
Expected: tudo passa.

- [ ] **Step 5: Conferir no navegador e fazer o commit**

Ver a bolinha pulsando no localhost apontado para a API da homologação (nunca o `npm run dev` puro, que fala com a produção), ou na homologação depois do deploy. Commit: `feat: bolinha da Helô pulsa até a primeira abertura`.
