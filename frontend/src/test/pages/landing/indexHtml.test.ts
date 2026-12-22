import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("index.html", () => {
  const doc = new DOMParser().parseFromString(
    readFileSync(resolve(process.cwd(), "index.html"), "utf-8"),
    "text/html"
  );

  // Decidido em 22/12/2026: o título fica só "HelpHS" (vale para a landing e
  // para o sistema).
  it("o título é só o nome do sistema", () => {
    expect(doc.title).toBe("HelpHS");
  });

  it("a descrição é a linha de apoio do topo da landing", () => {
    expect(doc.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final."
    );
  });
});
