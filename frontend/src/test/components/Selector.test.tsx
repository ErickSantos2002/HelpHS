import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "../../components/ui/Modal";
import { Selector } from "../../components/ui/Selector";
import { AA, contraste } from "../helpers/contraste";

/**
 * O seletor único da Fase 8, e o que ele passou a fazer.
 *
 * Os três testes de contrato — `FilterSelect`, `FormDropdown`, `SearchSelect` —
 * provam que os invólucros não mudaram o que as telas já faziam. Este arquivo
 * prova o que **não existia em nenhum dos três**: teclado, papéis de widget,
 * anel de foco e tokens no lugar das 45 cores cravadas.
 *
 * Por que isso importa mais do que parece: o `SearchSelect` já declarava
 * `role="listbox"` e `role="option"` **sem teclado nenhum**. Declarar o papel
 * promete o contrato do widget a quem usa leitor de tela — setas andam, `Enter`
 * escolhe, `Escape` fecha. Prometer e não cumprir é pior que não declarar: a
 * pessoa fica esperando um comportamento que nunca vem.
 */

const SITUACOES = [
  { value: "open", label: "Aberto", dot: "#22c55e" },
  { value: "closed", label: "Fechado", dot: "#64748b" },
];

/** Piso da WCAG 1.4.11 para indicador não textual: borda, anel de foco. */
const NAO_TEXTO = 3;

function montar(props: Partial<React.ComponentProps<typeof Selector>> = {}) {
  const onChange = vi.fn();
  const utils = render(
    <Selector value={null} onChange={onChange} options={SITUACOES} {...props} />,
  );
  return { ...utils, onChange };
}

const gatilho = () => screen.getAllByRole("button")[0];

describe("Selector — os papéis que o widget promete", () => {
  it("o gatilho anuncia que abre uma lista, e se está aberta", async () => {
    montar();

    expect(gatilho()).toHaveAttribute("aria-haspopup", "listbox");
    expect(gatilho()).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(gatilho());

    expect(gatilho()).toHaveAttribute("aria-expanded", "true");
  });

  it("o gatilho aponta para o painel que abriu", async () => {
    montar();
    await userEvent.click(gatilho());

    const alvo = gatilho().getAttribute("aria-controls");
    expect(alvo).toBeTruthy();
    expect(screen.getByRole("listbox").id).toBe(alvo);
  });

  it("as opções são opções, e dizem qual está escolhida", async () => {
    montar({ value: "open" });
    await userEvent.click(gatilho());

    expect(screen.getByRole("option", { name: "Aberto" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("option", { name: "Fechado" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });
});

describe("Selector — o teclado, que não existia", () => {
  it("a seta para baixo abre a lista fechada", async () => {
    montar();
    gatilho().focus();

    await userEvent.keyboard("{ArrowDown}");

    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("as setas andam e o Enter escolhe a opção em que se parou", async () => {
    const { onChange } = montar();

    await userEvent.click(gatilho());
    // O índice 0 é a linha que limpa; a primeira opção é o passo seguinte.
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalledWith("open", SITUACOES[0]);
  });

  it("duas setas param na segunda opção, e não passam do fim", async () => {
    const { onChange } = montar();

    await userEvent.click(gatilho());
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");

    // Só há duas opções: as setas extras não podem escolher nada além delas.
    expect(onChange).toHaveBeenCalledWith("closed", SITUACOES[1]);
  });

  it("o End vai à última e o Home volta à linha que limpa", async () => {
    const { onChange } = montar({ value: "open" });

    await userEvent.click(gatilho());
    await userEvent.keyboard("{End}{Home}{Enter}");

    expect(onChange).toHaveBeenCalledWith(null, null);
  });

  it("o Escape fecha sem escolher, e devolve o foco ao gatilho", async () => {
    const { onChange } = montar();

    await userEvent.click(gatilho());
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(gatilho()).toHaveFocus();
  });
});

describe("Selector — o foco, que estava ausente", () => {
  it("o gatilho tem anel de foco, e ele sai do degrau de AÇÃO", () => {
    // Os dois seletores de formulário traziam `focus:outline-none` e **nada**
    // no lugar: quem navegava por teclado não via onde estava. É o mesmo
    // defeito que a emenda E9 consertou no `Checkbox` e no `Switch`.
    montar();

    const c = gatilho().className;
    expect(c).toContain("focus-visible:ring-2");
    expect(c).toContain("focus-visible:ring-action");
    expect(c).not.toContain("focus:ring-primary");
  });
});

describe("Selector — os tokens no lugar do slate cravado", () => {
  it("não sobra cor cravada em nenhuma das duas variantes", async () => {
    for (const variant of ["filter", "form"] as const) {
      const { container, unmount } = render(
        <Selector
          value="open"
          onChange={vi.fn()}
          options={SITUACOES}
          variant={variant}
          label="Situação"
        />,
      );
      await userEvent.click(screen.getAllByRole("button")[0]);

      // O painel do filtro vai para o `body` por portal, então olhar só o
      // `container` deixaria metade do componente de fora.
      const html = container.innerHTML + document.body.innerHTML;
      expect(html).not.toMatch(/slate-\d/);
      expect(html).not.toMatch(/background-surface|background-elevated/);

      unmount();
    }
  });

  it("a borda de repouso é contorno de controle, não separador", () => {
    // `--border-control`, da E7. Antes era `border-border/60`, que é a linha de
    // cabelo entre superfícies — 1,23:1.
    montar();

    expect(gatilho().className).toContain("border-borda-control");
  });

  it("o rótulo usa token de texto, e não o slate-300 do tema escuro", () => {
    // O `FormDropdown` e o `SearchSelect` pintavam o rótulo com `text-slate-300`
    // **sem `dark:`** — eram escritos só para o tema escuro. No claro, o rótulo
    // ficava slate-300 sobre fundo claro.
    render(
      <Selector value={null} onChange={vi.fn()} options={SITUACOES} label="Situação" />,
    );

    expect(screen.getByText("Situação").className).toContain("text-conteudo");
  });
});

describe("Selector — contraste", () => {
  it.each(["claro", "escuro"] as const)(
    "borda de repouso e anel de foco passam o piso de componente, tema %s",
    (tema) => {
      expect(
        contraste("--surface", "--border-control", tema),
      ).toBeGreaterThanOrEqual(NAO_TEXTO);
      expect(contraste("--surface", "--action", tema)).toBeGreaterThanOrEqual(
        NAO_TEXTO,
      );
    },
  );

  it.each(["claro", "escuro"] as const)(
    "rótulo, opção e linha secundária são texto, tema %s",
    (tema) => {
      expect(contraste("--surface", "--text-body", tema)).toBeGreaterThanOrEqual(AA);
      expect(contraste("--surface", "--text-muted", tema)).toBeGreaterThanOrEqual(AA);
      expect(
        contraste("--surface", "--text-heading", tema),
      ).toBeGreaterThanOrEqual(AA);
    },
  );

  it.each(["claro", "escuro"] as const)(
    "a opção escolhida usa o par medido da tinta, tema %s",
    (tema) => {
      // `bg-tint-primary` + `text-on-tint-primary`, o mesmo par do `Badge`. O
      // original usava `bg-primary/10 text-primary`, e `--color-primary-500`
      // como texto sobre `--bg-base` dá 3,66:1 — reprova, e opção é texto.
      expect(
        contraste("--tint-primary", "--on-tint-primary", tema),
      ).toBeGreaterThanOrEqual(AA);
    },
  );
});

describe("Selector — o nome acessível do gatilho", () => {
  const OPCOES = [{ value: "open", label: "Aberto" }];

  function gatilhoDe(variant: "filter" | "form", value: string | null) {
    render(
      <Selector
        variant={variant}
        label="Situação"
        value={value}
        onChange={vi.fn()}
        options={OPCOES}
      />,
    );
    return screen.getAllByRole("button")[0];
  }

  it.each(["filter", "form"] as const)(
    "%s: o nome contém o RÓTULO e o VALOR escolhido",
    (variant) => {
      // `aria-label` **não soma** ao conteúdo do elemento: substitui. Uma versão
      // deste componente punha `aria-label={label}` no gatilho, e com isso ele
      // mostrava "Aberto" na tela e anunciava só "Situação" — a escolha atual,
      // que é a única informação que o gatilho carrega, sumia do canal não
      // visual. Numa barra com quatro filtros, os quatro se anunciavam igual.
      const gatilho = gatilhoDe(variant, "open");

      expect(gatilho).toHaveAccessibleName(/Situação/);
      expect(gatilho).toHaveAccessibleName(/Aberto/);
    },
  );

  it.each(["filter", "form"] as const)(
    "%s: sem escolha, o nome contém o texto do estado vazio",
    (variant) => {
      const gatilho = gatilhoDe(variant, null);

      expect(gatilho).toHaveAccessibleName(/Situação/);
      expect(gatilho).toHaveAccessibleName(
        variant === "filter" ? /Todos/ : /Selecione/,
      );
    },
  );

  it("não usa aria-label no gatilho", () => {
    // A guarda contra a regressão: `aria-label` substituiria tudo isto.
    render(
      <Selector label="Situação" value="open" onChange={vi.fn()} options={OPCOES} />,
    );

    expect(screen.getAllByRole("button")[0]).not.toHaveAttribute("aria-label");
  });

  it("nenhum dos dois ids é o do próprio gatilho", () => {
    // O padrão do APG usa `aria-labelledby="rotulo gatilho"`, com auto-
    // referência. Medido aqui, isso dá resultado DIFERENTE conforme exista ou
    // não um `<label for>` associado — "Situação Aberto" no filtro e só
    // "Situação" no formulário. A auto-referência é ambígua na especificação, e
    // um padrão que depende de como cada implementação a resolve não garante
    // nada.
    render(
      <Selector label="Situação" value="open" onChange={vi.fn()} options={OPCOES} />,
    );
    const gatilho = screen.getAllByRole("button")[0];
    const ids = (gatilho.getAttribute("aria-labelledby") ?? "").split(" ");

    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(gatilho.id);
    // O rótulo é IRMÃO do gatilho e o valor é FILHO dele; o que importa é que
    // nenhum dos dois seja o próprio gatilho, e que os dois existam.
    for (const id of ids) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it("sem rótulo, não inventa apontamento", () => {
    render(<Selector value="open" onChange={vi.fn()} options={OPCOES} />);

    expect(screen.getAllByRole("button")[0]).not.toHaveAttribute("aria-labelledby");
  });
});

describe("Selector — a peneira local", () => {
  const TECNICOS = [
    { value: "1", label: "Ana Silva" },
    { value: "2", label: "Técnico Noturno" },
    { value: "3", label: "Bruno Costa" },
  ];

  function abrir(props = {}) {
    render(
      <Selector
        label="Técnico"
        variant="filter"
        searchable
        options={TECNICOS}
        value={null}
        onChange={() => {}}
        {...props}
      />,
    );
    fireEvent.click(screen.getByRole("button"));
  }

  it("termo em branco mostra a lista INTEIRA", () => {
    // A regressão que impediu a D9.2 de fechar: `searchable` sem `onSearch`
    // devolvia lista vazia enquanto nada fosse digitado, então abrir o filtro
    // não mostrava nada. A busca peneira o que já estava visível — ela não
    // substitui a navegação por ele.
    abrir();
    for (const t of TECNICOS) {
      expect(screen.getByRole("option", { name: t.label })).toBeInTheDocument();
    }
  });

  it("peneira pelo termo, e ACHA SEM ACENTO", () => {
    // Em português isto não é refinamento: sem achatar, quem digita `tecnico`
    // não acha `Técnico`, e a busca parece quebrada justamente para quem
    // digita rápido.
    abrir();
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "tecnico" },
    });
    expect(screen.getByRole("option", { name: "Técnico Noturno" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ana Silva" })).not.toBeInTheDocument();
  });

  it("termo sem resultado esvazia — e não devolve a lista toda", () => {
    // O recuo errado seria "não achei nada, então mostro tudo": quem digitou
    // leria a lista inteira como se fosse o resultado da busca.
    abrir();
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "zzz" },
    });
    expect(screen.queryByRole("option", { name: "Ana Silva" })).not.toBeInTheDocument();
  });

  it("com `onSearch`, quem manda é o servidor — a peneira local NÃO entra", async () => {
    // Os dois modos convivem, e confundi-los faria a lista local esconder o
    // que o servidor acabou de devolver.
    const onSearch = vi.fn().mockResolvedValue([
      { value: "9", label: "Resposta do servidor" },
    ]);
    abrir({ onSearch });
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "ana" },
    });
    // A assercao tem de ser POSITIVA sobre o servidor. A negativa sobre a
    // lista local passava de graca: durante a busca o painel mostra carregando
    // e nao renderiza opcao nenhuma, entao "Ana Silva nao esta na tela" era
    // verdade sem que a peneira tivesse sido consultada.
    expect(await screen.findByRole("option", { name: "Resposta do servidor" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ana Silva" })).not.toBeInTheDocument();
  });
});

describe("Selector — o erro no modo filtro", () => {
  const OPCOES = [{ value: "1", label: "Ana" }];

  it("no FORMULÁRIO, o erro é desenhado e apontado", () => {
    // A metade que já funcionava. Ela fica no mesmo caso que a outra porque
    // sozinha ela não distingue nada: um `aria-describedby` incondicional
    // passa aqui exatamente como o condicional.
    render(
      <Selector
        label="Técnico"
        variant="form"
        error="Escolha um técnico"
        options={OPCOES}
        value={null}
        onChange={() => {}}
      />,
    );
    const gatilho = screen.getByRole("button");
    const id = gatilho.getAttribute("aria-describedby");
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)).toHaveTextContent("Escolha um técnico");
  });

  it("no FILTRO, não aponta para um id que não existe", () => {
    // O defeito, e ele estava ARMADO e não ativo: o `<p id={idErro}>` só sai
    // com `!filtro`, e o `aria-describedby` era incondicional. Nenhuma das
    // quatro chamadas com `variant="filter"` passa `error` hoje — a primeira
    // que passasse teria um apontamento órfão.
    //
    // E órfão não dá erro em lugar nenhum: nem JavaScript, nem HTML, nem
    // `tsc`. O leitor de tela apenas não anuncia nada, e a mensagem some para
    // quem depende dela.
    render(
      <Selector
        label="Técnico"
        variant="filter"
        error="Escolha um técnico"
        options={OPCOES}
        value={null}
        onChange={() => {}}
      />,
    );
    const gatilho = screen.getByRole("button");
    const id = gatilho.getAttribute("aria-describedby");

    // Ou não aponta, ou aponta para algo que existe. As duas afirmações
    // juntas: a primeira sozinha proibiria uma solução legítima (desenhar o
    // erro no filtro um dia), e a segunda sozinha passaria com `null`.
    if (id !== null) {
      expect(document.getElementById(id)).not.toBeNull();
    } else {
      expect(id).toBeNull();
    }
    // E o invariante que vale nos dois desenhos: nunca um id órfão.
    expect(id === null || document.getElementById(id) !== null).toBe(true);
  });
});

describe("Selector — o painel do formulário não fica preso no modal", () => {
  it("abre num portal no body, para o overflow de quem o contém não cortar", async () => {
    const { container } = render(
      <div style={{ overflow: "hidden", height: 40 }} data-testid="caixa">
        <Selector
          label="Grupo"
          variant="form"
          options={SITUACOES}
          value={null}
          onChange={() => {}}
        />
      </div>,
    );
    await userEvent.click(screen.getByRole("button"));

    const painel = screen.getByRole("listbox");
    expect(container.contains(painel)).toBe(false);
    expect(document.body.contains(painel)).toBe(true);
  });

  it("escolher no painel em portal ainda avisa o onChange", async () => {
    const onChange = vi.fn();
    render(
      <Selector label="Grupo" variant="form" options={SITUACOES} value={null} onChange={onChange} />,
    );
    await userEvent.click(screen.getByRole("button"));
    await userEvent.click(screen.getByRole("option", { name: "Fechado" }));
    expect(onChange.mock.calls[0][0]).toBe("closed");
  });
});

describe("Selector — o Escape dentro de uma modal", () => {
  it("fecha só a lista, e a modal continua aberta", async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Solicitações de vínculo">
        <Selector label="Grupo" variant="form" options={SITUACOES} value={null} onChange={() => {}} />
      </Modal>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Grupo/ }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Com a lista fechada, o Escape volta a ser da modal.
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
