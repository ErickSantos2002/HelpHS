import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import LandingPage from "../../../pages/landing/LandingPage";
import { MENU_DA_LANDING } from "../../../pages/landing/conteudo";

/**
 * O topo fixo da landing (spec de 22/12/2026): a barra com o logo, as quatro
 * seções e o "Entrar" fica no alto da tela enquanto a página rola.
 *
 * O `window.scrollY` do happy-dom lê o `scrollTop` da raiz do documento, então
 * é ele que os testes mexem para fingir a rolagem.
 */

function montar() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<LandingPage host="helphs.healthsafetytech.com" />} />
        <Route path="/login" element={<p>tela de login</p>} />
      </Routes>
    </MemoryRouter>
  );
}

function rolarAte(y: number) {
  act(() => {
    document.documentElement.scrollTop = y;
    fireEvent.scroll(window);
  });
}

const classes = (el: Element) => el.className.split(/\s+/);
const SOLIDA = /(^|\s)bg-hs-navy(\s|$)/;

afterEach(() => {
  document.documentElement.scrollTop = 0;
});

describe("Topo fixo — a barra", () => {
  it("a barra fica fixa no alto da tela, acima do resto", () => {
    montar();
    expect(classes(screen.getByTestId("barra-do-topo"))).toEqual(
      expect.arrayContaining(["fixed", "inset-x-0", "top-0", "z-50"])
    );
  });

  it("as 4 seções, na ordem, cada uma levando à sua âncora", () => {
    montar();
    const links = within(
      screen.getByRole("navigation", { name: "Seções da página" })
    ).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Como funciona",
      "Aparelhos",
      "Serviços",
      "Dúvidas",
    ]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "#como-funciona",
      "#aparelhos",
      "#servicos",
      "#duvidas",
    ]);
  });

  it("cada âncora do menu é uma seção da página", () => {
    const { container } = montar();
    for (const { id } of MENU_DA_LANDING) {
      expect(container.querySelector(`#${id}`)?.tagName, id).toBe("SECTION");
    }
  });

  it("no celular as seções em linha somem (o ☰ entra no lugar)", () => {
    montar();
    const lista = within(
      screen.getByRole("navigation", { name: "Seções da página" })
    ).getByRole("list");
    expect(classes(lista)).toEqual(expect.arrayContaining(["hidden", "md:flex"]));
  });

  it("o topo abre espaço para a barra, para o título não ficar embaixo dela", () => {
    montar();
    expect(classes(screen.getByRole("banner"))).toEqual(
      expect.arrayContaining(["pt-[60px]", "md:pt-16"])
    );
  });
});

describe("Topo fixo — a cor ao rolar", () => {
  it("no alto da página a barra é transparente; depois de rolar fica azul-escuro com sombra", () => {
    montar();
    const barra = screen.getByTestId("barra-do-topo");
    expect(barra.className).not.toMatch(SOLIDA);

    rolarAte(200);
    expect(barra.className).toMatch(SOLIDA);
    expect(barra.className).toMatch(/(^|\s)shadow-/);

    rolarAte(0);
    expect(barra.className).not.toMatch(SOLIDA);
  });

  it("quem recarrega no meio da página já vê a barra sólida", () => {
    document.documentElement.scrollTop = 300;
    montar();
    expect(screen.getByTestId("barra-do-topo").className).toMatch(SOLIDA);
  });
});
