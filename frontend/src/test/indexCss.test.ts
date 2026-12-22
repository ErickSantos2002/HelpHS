import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O happy-dom não carrega CSS, então a regra é conferida no próprio arquivo.
 *
 * No iPhone, tocar num campo com letra menor que 16px faz o Safari ampliar a
 * tela — e ela fica ampliada depois. Os campos do sistema são de 14px. Decidido
 * em 22/12/2026: onde o toque é o jeito principal de apontar, campo de texto
 * tem 16px; no computador nada muda.
 */
describe("index.css — campos de texto no celular", () => {
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf-8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const bloco = css.match(/@media \(pointer: coarse\)\s*\{([\s\S]*?\})\s*\}/);

  it("existe uma regra só para telas de toque", () => {
    expect(bloco).not.toBeNull();
  });

  it("ela põe input, select e textarea em 16px, acima das utilidades do Tailwind", () => {
    const corpo = bloco?.[1] ?? "";
    expect(corpo).toMatch(/\binput\b/);
    expect(corpo).toMatch(/\bselect\b/);
    expect(corpo).toMatch(/\btextarea\b/);
    // `!important` porque `text-sm` é classe e venceria um seletor de elemento.
    expect(corpo).toMatch(/font-size:\s*16px\s*!important/);
  });

  it("caixa de marcar e botão de opção ficam de fora", () => {
    const corpo = bloco?.[1] ?? "";
    expect(corpo).toContain(':not([type="checkbox"])');
    expect(corpo).toContain(':not([type="radio"])');
  });
});
