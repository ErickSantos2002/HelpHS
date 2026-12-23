import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NaPalavraDeQuemUsa } from "../../../pages/landing/NaPalavraDeQuemUsa";
import type { Depoimento } from "../../../pages/landing/depoimentos";

/**
 * Cada depoimento junta o que as pessoas de uma empresa escreveram nas
 * avaliações do atendimento. Por isso o card leva só a empresa: sem nome de
 * quem respondeu e sem cargo (decidido em 23/12/2026).
 */
function montar(nota = 9.6) {
  const itens: Depoimento[] = [
    { texto: "Atendimento rápido e certeiro.", empresa: "Empresa X", nota },
  ];
  render(<NaPalavraDeQuemUsa itens={itens} exemplo={false} />);
  return screen.getByRole("region", { name: "Na palavra de quem usa" });
}

/** Quanto de cada uma das cinco estrelas está pintado, em %. */
function preenchimento(card: HTMLElement) {
  return [...card.querySelectorAll("[data-estrela]")].map(
    (estrela) => estrela.querySelector<HTMLElement>("[style]")?.style.width
  );
}

describe("NaPalavraDeQuemUsa", () => {
  it("o card mostra o texto entre aspas e só o nome da empresa", () => {
    const secao = montar();
    const card = within(secao).getByRole("listitem");
    expect(card.querySelector("blockquote")).toHaveTextContent("“Atendimento rápido e certeiro.”");
    expect(card.querySelector("figcaption")?.textContent).toBe("Empresa X");
  });

  it("o nome da empresa desce para o pé do card, alinhado entre os cards", () => {
    // Os cards da linha têm a mesma altura (grid), mas o texto não. A
    // empresa vai para o fim do card, e não logo depois do texto.
    const secao = montar();
    const card = within(secao).getByRole("listitem");
    const separa = (el: Element | null) => (el?.className ?? "").split(/\s+/);
    expect(separa(card)).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(separa(card.querySelector("figure"))).toEqual(
      expect.arrayContaining(["flex", "flex-1", "flex-col"])
    );
    expect(separa(card.querySelector("figcaption"))).toEqual(
      expect.arrayContaining(["mt-auto", "pt-[18px]"])
    );
  });

  it("a nota vem no topo do card: cinco estrelas e o número, antes do texto", () => {
    const card = within(montar()).getByRole("listitem");
    const nota = card.querySelector("[data-nota]");
    expect(nota).not.toBeNull();
    expect(nota?.querySelectorAll("[data-estrela]")).toHaveLength(5);
    expect(nota).toHaveTextContent("9,6");
    const blockquote = card.querySelector("blockquote")!;
    expect(
      nota!.compareDocumentPosition(blockquote) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it.each([
    // A nota vai de 0 a 10 e cada estrela vale 2 pontos.
    [9.6, "9,6", ["100%", "100%", "100%", "100%", "80%"]],
    [9.8, "9,8", ["100%", "100%", "100%", "100%", "90%"]],
    [10, "10", ["100%", "100%", "100%", "100%", "100%"]],
    [7, "7", ["100%", "100%", "100%", "50%", "0%"]],
  ])("nota %s: mostra %s e pinta as estrelas na proporção", (nota, texto, esperado) => {
    const card = within(montar(nota)).getByRole("listitem");
    expect(card.querySelector("[data-nota]")).toHaveTextContent(texto);
    expect(preenchimento(card)).toEqual(esperado);
  });

  it("o leitor de tela ouve a nota por extenso, e não as estrelas", () => {
    const card = within(montar()).getByRole("listitem");
    expect(within(card).getByText("Nota 9,6 de 10")).toHaveClass("sr-only");
    const nota = card.querySelector("[data-nota]")!;
    for (const filho of nota.children) {
      if (filho.textContent !== "Nota 9,6 de 10")
        expect(filho).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("a linha de apoio traz a nota média e diz que os textos vêm das avaliações", () => {
    const secao = montar();
    expect(
      within(secao).getByText(
        "Nota média de 9,8 de 10 nas avaliações do atendimento. Veja o que as equipes dos nossos clientes disseram."
      )
    ).toBeInTheDocument();
  });

  it("depoimento real não leva o selo de exemplo", () => {
    const secao = montar();
    expect(within(secao).queryByText(/Exemplos:/)).not.toBeInTheDocument();
  });
});
