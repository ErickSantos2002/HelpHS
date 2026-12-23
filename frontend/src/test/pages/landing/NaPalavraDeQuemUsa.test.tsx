import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NaPalavraDeQuemUsa } from "../../../pages/landing/NaPalavraDeQuemUsa";

/**
 * Cada depoimento junta o que as pessoas de uma empresa escreveram nas
 * avaliações do atendimento. Por isso o card leva só a empresa: sem nome de
 * quem respondeu e sem cargo (decidido em 23/12/2026).
 */
function montar() {
  render(
    <NaPalavraDeQuemUsa
      itens={[{ texto: "Atendimento rápido e certeiro.", empresa: "Empresa X" }]}
      exemplo={false}
    />
  );
  return screen.getByRole("region", { name: "Na palavra de quem usa" });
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

  it("a linha de apoio diz que os textos vêm das avaliações", () => {
    const secao = montar();
    expect(
      within(secao).getByText(
        "O que as equipes dos nossos clientes disseram nas avaliações do atendimento."
      )
    ).toBeInTheDocument();
  });

  it("depoimento real não leva o selo de exemplo", () => {
    const secao = montar();
    expect(within(secao).queryByText(/Exemplos:/)).not.toBeInTheDocument();
  });
});
