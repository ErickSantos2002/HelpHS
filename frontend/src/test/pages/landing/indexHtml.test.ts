import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("index.html", () => {
  const doc = new DOMParser().parseFromString(
    readFileSync(resolve(process.cwd(), "index.html"), "utf-8"),
    "text/html"
  );

  it("o título fala do suporte da Health & Safety (vale para a landing e para o sistema)", () => {
    expect(doc.title).toBe("HelpHS — Suporte técnico Health & Safety");
  });

  it("a descrição é a linha de apoio do topo da landing", () => {
    expect(doc.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final."
    );
  });
});
