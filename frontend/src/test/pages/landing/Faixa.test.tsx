import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Faixa } from "../../../pages/landing/Faixa";

const ITENS = [{ nome: "Alfa" }, { nome: "Beta" }, { nome: "Gama" }];

function montar(
  renderItem = (i: { nome: string }, copia: boolean) => <span data-copia={copia}>{i.nome}</span>
) {
  return render(
    <Faixa
      itens={ITENS}
      chave={(i) => i.nome}
      rotulo="Faixa de teste"
      animacao="animate-faixa-logos"
      renderItem={renderItem}
    />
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
      ["Alfa", false],
      ["Beta", false],
      ["Gama", false],
      ["Alfa", true],
      ["Beta", true],
      ["Gama", true],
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

  // Pelo teclado, o foco já pausa. Enter e Espaço fazem o mesmo que o toque,
  // para a faixa continuar parada depois que o foco sai (revisão final).
  it("Enter e Espaço pausam e retomam, como o toque", async () => {
    montar();
    const regiao = screen.getByRole("region", { name: "Faixa de teste" });
    regiao.focus();
    await userEvent.keyboard("{Enter}");
    expect(trilho().style.animationPlayState).toBe("paused");
    await userEvent.keyboard(" ");
    expect(trilho().style.animationPlayState).toBe("");
  });

  // Na tela de toque o `:hover` gruda depois do toque, até tocar em outro
  // lugar. Com a pausa do hover valendo ali, o segundo toque tiraria a pausa
  // do clique mas o hover grudado seguraria a faixa parada (revisão final).
  // Por isso a pausa do mouse só vale onde existe mouse.
  it("a pausa do mouse só vale onde existe mouse, para o segundo toque retomar", () => {
    montar();
    const classes = trilho().className.split(/\s+/);
    expect(classes).toContain("[@media(hover:hover)]:group-hover:[animation-play-state:paused]");
    expect(classes.filter((c) => c.startsWith("group-hover:"))).toEqual([]);
  });

  it("o fundo pedido vai no trilho que anda, e não na região", () => {
    // A animação faz do trilho um grupo isolado: o mix-blend-multiply dos
    // logos só some com o branco deles se o fundo estiver dentro do grupo.
    render(
      <Faixa
        itens={ITENS}
        chave={(i) => i.nome}
        rotulo="Faixa de teste"
        animacao="animate-faixa-logos"
        trilhoClassName="bg-hs-mist"
        renderItem={(i) => <span>{i.nome}</span>}
      />
    );
    expect(trilho().className).toContain("bg-hs-mist");
  });

  it("o espaço entre os itens pode ser trocado, e vale nas duas cópias", () => {
    const { container } = render(
      <Faixa
        itens={ITENS}
        chave={(i) => i.nome}
        rotulo="Faixa de teste"
        animacao="animate-faixa-aparelhos"
        espacoClassName="pr-6"
        renderItem={(i) => <span>{i.nome}</span>}
      />
    );
    const itens = [...container.querySelectorAll("li")];
    expect(itens).toHaveLength(ITENS.length * 2);
    for (const li of itens) expect(li.className).toContain("pr-6");
  });

  it("quem pede menos movimento vê a faixa parada, sem a cópia", () => {
    const { container } = montar();
    expect(trilho().className).toContain("motion-reduce:animate-none");
    expect(container.querySelectorAll("ul")[1].className).toContain("motion-reduce:hidden");
  });
});
