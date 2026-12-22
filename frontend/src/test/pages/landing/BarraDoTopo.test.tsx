import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  vi.restoreAllMocks();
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
    const links = within(screen.getByRole("navigation", { name: "Seções da página" })).getAllByRole(
      "link"
    );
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

  // A `nav` inteira some no celular, e não só a lista: senão o leitor de tela
  // acha um marco "Seções da página" vazio (e dois, com o menu aberto).
  it("no celular a navegação em linha some inteira (o ☰ entra no lugar)", () => {
    montar();
    const nav = screen.getByRole("navigation", { name: "Seções da página" });
    expect(classes(nav)).toEqual(expect.arrayContaining(["hidden", "md:block"]));
    expect(classes(within(nav).getByRole("list"))).not.toContain("hidden");
  });

  // Pedido em 22/12/2026: na barra fina, o Entrar do tamanho dos botões do
  // topo (48px) parecia grande demais. Fica com 36px. O `cn` do projeto só
  // junta classes (não é o tailwind-merge): se o tamanho grande do botão base
  // continuasse na lista, ele venceria o pequeno no CSS.
  it("o Entrar da barra é compacto, sem o tamanho grande do botão base", () => {
    montar();
    const entrar = within(screen.getByTestId("barra-do-topo")).getByRole("link", {
      name: "Entrar",
    });
    expect(classes(entrar)).toEqual(
      expect.arrayContaining(["px-4", "py-2", "text-sm", "leading-5"])
    );
    expect(classes(entrar)).not.toContain("px-6");
    expect(classes(entrar)).not.toContain("py-3.5");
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

describe("Topo fixo — o menu do celular", () => {
  const botaoDoMenu = () => screen.getByRole("button", { name: "Menu" });
  const painel = () => {
    const id = botaoDoMenu().getAttribute("aria-controls");
    return id ? document.getElementById(id) : null;
  };

  it("o botão do menu só existe no celular e começa fechado", () => {
    montar();
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "false");
    expect(classes(botaoDoMenu())).toContain("md:hidden");
    expect(painel()).toBeNull();
  });

  it("o ☰ abre as 4 seções abaixo da barra", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "true");
    const aberto = painel();
    expect(aberto).not.toBeNull();
    // Se a janela alargar com o menu aberto, ele some no computador.
    expect(classes(aberto!)).toContain("md:hidden");
    const links = within(aberto!).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Como funciona",
      "Aparelhos",
      "Serviços",
      "Dúvidas",
    ]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(
      MENU_DA_LANDING.map(({ id }) => `#${id}`)
    );
  });

  // Com zoom alto, a tela fica baixa: o painel rola por dentro, em vez de
  // passar da borda de baixo com seções que não dá para alcançar.
  it("o menu aberto rola por dentro quando a tela é baixa", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    expect(classes(painel()!)).toEqual(
      expect.arrayContaining(["max-h-[calc(100dvh-60px)]", "overflow-y-auto", "overscroll-contain"])
    );
  });

  it("tocar numa seção fecha o menu", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    await userEvent.click(within(painel()!).getByRole("link", { name: "Aparelhos" }));
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "false");
    expect(painel()).toBeNull();
  });

  // Pedido em 22/12/2026: tocar fora do menu também fecha.
  it("tocar fora do menu fecha", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    await userEvent.click(screen.getByRole("heading", { level: 1 }));
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "false");
    expect(painel()).toBeNull();
  });

  it("tocar na própria barra (no logo) não fecha o menu", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    await userEvent.click(
      within(screen.getByTestId("barra-do-topo")).getByAltText("Health & Safety")
    );
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "true");
  });

  it("o ✕ fecha o menu", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    await userEvent.click(botaoDoMenu());
    expect(botaoDoMenu()).toHaveAttribute("aria-expanded", "false");
    expect(painel()).toBeNull();
  });

  it("Esc fecha o menu e devolve o foco ao botão", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    within(painel()!).getByRole("link", { name: "Serviços" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(painel()).toBeNull();
    expect(botaoDoMenu()).toHaveFocus();
  });

  it("Esc com o menu fechado não puxa o foco", async () => {
    montar();
    const abrir = screen.getByRole("link", { name: "Abrir um chamado" });
    abrir.focus();
    await userEvent.keyboard("{Escape}");
    expect(abrir).toHaveFocus();
  });

  it("com o menu aberto a barra fica sólida, mesmo no alto da página", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    expect(screen.getByTestId("barra-do-topo").className).toMatch(SOLIDA);
  });

  // O teste de cor de `LandingPage.test.tsx` não abre o menu, então não vê
  // estes links. O `base.css` pinta `a:hover` com a cor do tema.
  it("os links do menu aberto declaram a cor e o sublinhado do hover", async () => {
    montar();
    await userEvent.click(botaoDoMenu());
    for (const link of within(painel()!).getAllByRole("link")) {
      const nome = link.textContent ?? "";
      expect(link.className, nome).toMatch(/(^|\s)hover:text-(hs-[a-z0-9-]+|white)(\s|$)/);
      expect(link.className, nome).toMatch(
        /(^|\s)(underline|hover:underline|hover:no-underline)(\s|$)/
      );
    }
  });
});

describe("Topo fixo — a seção na tela", () => {
  /**
   * Põe a seção `id` atravessando a linha que decide a seção atual (30% da
   * altura da tela) e todas as outras fora dela. Sem `id`, nenhuma atravessa.
   */
  function seccaoNaTela(id: string | null) {
    const linha = window.innerHeight * 0.3;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      const naTela = id !== null && this.id === id;
      const [top, bottom] = naTela ? [linha - 100, linha + 500] : [linha + 2000, linha + 2600];
      return {
        top,
        bottom,
        left: 0,
        right: 0,
        width: 0,
        height: bottom - top,
        x: 0,
        y: top,
        toJSON: () => ({}),
      };
    });
  }

  const marcados = (raiz: HTMLElement) =>
    within(raiz)
      .getAllByRole("link")
      .filter((l) => l.getAttribute("aria-current") === "location")
      .map((l) => l.textContent);

  const menuDoComputador = () => screen.getByRole("navigation", { name: "Seções da página" });

  it("a seção na tela fica marcada no menu", () => {
    montar();
    seccaoNaTela("aparelhos");
    rolarAte(1500);
    expect(marcados(menuDoComputador())).toEqual(["Aparelhos"]);
  });

  it("entre duas seções do menu, nenhuma fica marcada", () => {
    montar();
    seccaoNaTela("aparelhos");
    rolarAte(1500);
    seccaoNaTela(null);
    rolarAte(1200);
    expect(marcados(menuDoComputador())).toEqual([]);
  });

  it("quem recarrega com a seção na tela já a vê marcada", () => {
    seccaoNaTela("servicos");
    document.documentElement.scrollTop = 2500;
    montar();
    expect(marcados(menuDoComputador())).toEqual(["Serviços"]);
  });

  it("o menu do celular marca a mesma seção", async () => {
    montar();
    seccaoNaTela("duvidas");
    rolarAte(4000);
    const botao = screen.getByRole("button", { name: "Menu" });
    await userEvent.click(botao);
    const painel = document.getElementById(botao.getAttribute("aria-controls")!)!;
    expect(marcados(painel)).toEqual(["Dúvidas"]);
  });

  // Pedido em 22/12/2026: no menu do celular a seção marcada não fica só
  // na cor (azul-claro contra branco quase não se distingue para quem tem
  // dificuldade com cores). Ganha um traço do lado, como o de baixo no
  // computador.
  it("no menu do celular a seção marcada tem um traço, não só a cor", async () => {
    montar();
    seccaoNaTela("aparelhos");
    rolarAte(1500);
    const botao = screen.getByRole("button", { name: "Menu" });
    await userEvent.click(botao);
    const painel = document.getElementById(botao.getAttribute("aria-controls")!)!;
    const comTraco = within(painel)
      .getAllByRole("link")
      .filter((l) => classes(l).includes("before:bg-hs-sky"))
      .map((l) => l.textContent);
    expect(comTraco).toEqual(["Aparelhos"]);
  });

  it("o invólucro da landing tem a marca que o CSS da rolagem usa", () => {
    const { container } = montar();
    expect(container.firstElementChild).toHaveAttribute("data-landing");
  });
});

/**
 * Endereço com a seção (`/#duvidas`) aberto do zero: o navegador procura a
 * âncora antes de a landing carregar (ela vem em partes), e a página abria no
 * alto. A landing leva até a seção quando monta. Pedido em 22/12/2026.
 */
describe("Topo fixo — link direto para uma seção", () => {
  function rolagensAte(hash: string) {
    window.history.replaceState(null, "", `/${hash}`);
    const alvos: { id: string; opcoes: unknown }[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
      opcoes?: boolean | ScrollIntoViewOptions
    ) {
      alvos.push({ id: this.id, opcoes });
    });
    montar();
    return alvos;
  }

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("quem abre o endereço com #duvidas cai direto na seção, sem animação", () => {
    expect(rolagensAte("#duvidas")).toContainEqual({
      id: "duvidas",
      opcoes: { behavior: "instant" },
    });
  });

  it("sem # no endereço, a página abre no alto", () => {
    expect(rolagensAte("")).toEqual([]);
  });

  it("um # que não é de nenhuma seção não faz nada", () => {
    expect(rolagensAte("#nao-existe")).toEqual([]);
  });

  it("um # malformado não quebra a página", () => {
    expect(rolagensAte("#%")).toEqual([]);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});
