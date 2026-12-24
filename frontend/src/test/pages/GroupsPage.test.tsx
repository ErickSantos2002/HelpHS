import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/productService", () => ({
  listAllEquipments: vi.fn(),
}));

vi.mock("../../services/groupService", () => ({
  getCompany: vi.fn(),
  getCompanyById: vi.fn(),
  listCompanyNotes: vi.fn(),
  updateCompany: vi.fn(),
  deleteCompany: vi.fn(),
  assignClient: vi.fn(),
  unassignClient: vi.fn(),
  updateClientNotes: vi.fn(),
  listUnassignedClients: vi.fn(),
  createCompanyNote: vi.fn(),
  deleteCompanyNote: vi.fn(),
  // A página inteira, que os casos da Fase 16 montam. Um nome que falta aqui
  // só estoura quando a tela CHAMA a função — por isso a lista antiga passava
  // sem eles, e por isso ela precisa crescer junto com o que se monta.
  listGroups: vi.fn(),
  getGroup: vi.fn(),
  createGroup: vi.fn(),
  updateGroup: vi.fn(),
  deleteGroup: vi.fn(),
  createCompany: vi.fn(),
  getCompanySuggestions: vi.fn(),
  createCompanyFromSuggestion: vi.fn(),
  linkSuggestedClients: vi.fn(),
  // O botão de solicitações conta pendências ao montar a página.
  getSuggestionCount: vi.fn(() => Promise.resolve({ pending_clients: 0 })),
  listGroupNotes: vi.fn(),
  createGroupNote: vi.fn(),
  deleteGroupNote: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

// Quem está logado. Admin por padrão: é quem tem todas as ações da tela, e os
// casos que não falam de papel continuam vendo o que sempre viram.
const sessao = vi.hoisted(() => ({ role: "admin" as "admin" | "technician" }));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "eu", role: sessao.role } }),
}));

import { toast } from "sonner";
import GroupsPage, { CompanyDetailModal } from "../../pages/groups/GroupsPage";
import { listAllEquipments } from "../../services/productService";
import {
  getCompanyById,
  deleteCompany,
  deleteCompanyNote,
  deleteGroup,
  deleteGroupNote,
  getCompany,
  getCompanySuggestions,
  getSuggestionCount,
  unassignClient,
  getGroup,
  listCompanyNotes,
  listGroupNotes,
  listGroups,
} from "../../services/groupService";
import type {
  ClientInCompany,
  CompanyNote,
  CompanyResponse,
  GroupDetail,
  GroupNote,
  GroupResponse,
} from "../../services/groupService";

/**
 * O aviso do ESLint pedia `load` nas deps do efeito deste modal. Atender ao
 * pedido do jeito ingênuo — só acrescentar `load` — dá laço infinito, porque
 * `load` era redefinido a cada render e chama `setState`.
 *
 * A correção foi `useCallback(load, [groupId, company.id])` com
 * `useEffect(() => load(), [load])`. Estes testes prendem as duas metades
 * dessa correção:
 *
 *   1. o efeito NÃO dispara em re-render sem mudança — se disparasse, seria o
 *      laço que a correção ingênua causaria;
 *   2. o efeito dispara quando `groupId` muda — que é a dependência que estava
 *      FALTANDO antes e a razão de a correção não ser só cosmética.
 *
 * O teste 2 é o que importa: tirar `groupId` das deps do useCallback deixa o
 * teste 1 verde e derruba só ele.
 */

const EMPRESA: CompanyResponse = {
  id: "empresa-1",
  group_id: "grupo-A",
  name: "Transportes Alfa",
  cnpj: "12.345.678/0001-90",
  phone: null,
  address: null,
  city: null,
  state: null,
  notes: null,
  client_count: 0,
  note_count: 0,
  created_at: "2026-09-01T12:00:00Z",
  updated_at: "2026-09-01T12:00:00Z",
};

const DETALHE = { ...EMPRESA, clients: [] };

describe("CompanyDetailModal — recarga do efeito", () => {
  beforeEach(() => {
    vi.mocked(getCompany).mockResolvedValue(DETALHE);
    vi.mocked(listCompanyNotes).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("carrega uma vez só, por mais que o pai re-renderize", async () => {
    const { rerender } = render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    await waitFor(() => expect(getCompany).toHaveBeenCalledTimes(1));

    // Cinco re-renders com as MESMAS props, e callbacks inline novos a cada vez
    // — que é como o pai realmente renderiza este modal.
    for (let i = 0; i < 5; i++) {
      rerender(
        <CompanyDetailModal
          groupId="grupo-A"
          company={EMPRESA}
          onClose={() => {}}
          onUpdated={() => {}}
        />,
      );
    }

    expect(getCompany).toHaveBeenCalledTimes(1);
  });

  it("recarrega quando o grupo muda, mesmo com a mesma empresa", async () => {
    // Esta é a dependência que faltava. Antes da correção o efeito olhava só
    // `company.id`: com `groupId` novo e a mesma empresa, o modal seguiria
    // mostrando o que carregou pelo grupo anterior.
    const { rerender } = render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    await waitFor(() => expect(getCompany).toHaveBeenCalledTimes(1));
    expect(getCompany).toHaveBeenLastCalledWith("grupo-A", "empresa-1");

    rerender(
      <CompanyDetailModal
        groupId="grupo-B"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    await waitFor(() => expect(getCompany).toHaveBeenCalledTimes(2));
    expect(getCompany).toHaveBeenLastCalledWith("grupo-B", "empresa-1");
  });

  it("recarrega quando a empresa muda", async () => {
    const { rerender } = render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    await waitFor(() => expect(getCompany).toHaveBeenCalledTimes(1));

    rerender(
      <CompanyDetailModal
        groupId="grupo-A"
        company={{ ...EMPRESA, id: "empresa-2" }}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    await waitFor(() => expect(getCompany).toHaveBeenCalledTimes(2));
    expect(getCompany).toHaveBeenLastCalledWith("grupo-A", "empresa-2");
  });
});

/**
 * Os casos abaixo entraram com a migração da Fase 16, e todos medem o que a
 * tela PROMETE — o rótulo que a pessoa lê, o nome acessível do controle, o
 * estado vazio —, nunca a classe que pinta.
 *
 * A distinção não é preciosismo: o jsdom não aplica CSS nenhum, então um caso
 * escrito sobre classe passaria com o elemento invisível e reprovaria com ele
 * visível. Cada um destes foi validado por mutação no próprio arquivo da tela.
 */

const NOTA_EMPRESA: CompanyNote = {
  id: "nota-1",
  company_id: "empresa-1",
  author_id: "user-1",
  author_name: "Ana Souza",
  content: "Contrato renovado em janeiro.",
  created_at: "2026-09-02T10:00:00Z",
};

describe("CompanyDetailModal — a aba de notas", () => {
  beforeEach(() => {
    vi.mocked(getCompany).mockResolvedValue(DETALHE);
    vi.mocked(listCompanyNotes).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("mostra o estado vazio quando a empresa não tem nota", async () => {
    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(0\)/ }));

    expect(screen.getByText("Nenhuma nota ainda.")).toBeInTheDocument();
  });

  it("dá nome acessível ao botão de deletar de cada nota", async () => {
    // O botão é só o ícone, e o `Icon` do pacote é `aria-hidden`. Sem
    // `aria-label` quem usa leitor de tela ouve "botão" e mais nada — foi o
    // mesmo defeito achado no `TicketListPage`.
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA_EMPRESA]);

    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(1\)/ }));

    expect(
      screen.getByRole("button", { name: "Deletar nota" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Contrato renovado em janeiro.")).toBeInTheDocument();
  });

  /**
   * Os quatro `confirm()` nativos desta tela saíram pela D9.3, e este é o
   * primeiro deles. O que ele perguntava era "Deletar esta nota?" — a mesma
   * frase para todas as notas da aba —, sem dizer de quem era a nota, de que
   * empresa, nem que não volta.
   *
   * O caso mede a FRASE, não a casca: `getByText` cai no parágrafo do diálogo,
   * e `toHaveTextContent` cobra que o nome esteja NAQUELE parágrafo. Contar
   * ocorrências na tela não serviria — o autor da nota já está escrito na
   * lista atrás do diálogo.
   */
  it("o diálogo se anuncia nomeando o que será excluído", async () => {
    // O título do `Modal` é o NOME ACESSÍVEL do diálogo: o componente põe
    // `role="dialog"` com `aria-labelledby` apontando para o `<h2>` do título.
    // É a primeira coisa que o leitor de tela anuncia — e um título "Excluir"
    // seco deixaria quem não vê a tela sem saber o quê. O corpo também nomeia,
    // mas o corpo vem DEPOIS do nome, e só se a pessoa continuar.
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA_EMPRESA]);

    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Deletar nota" }));

    // O modal da empresa também é um `dialog`, e continua aberto atrás. É
    // por isso que o caso pesca pelo NOME, e não por `getByRole("dialog")`
    // solto: o nome é o que distingue os dois para quem só ouve.
    expect(
      await screen.findByRole("dialog", { name: "Excluir nota da empresa" }),
    ).toBeInTheDocument();
  });

  it("deletar nota abre diálogo que nomeia a nota e a empresa", async () => {
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA_EMPRESA]);

    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Deletar nota" }));

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent("Ana Souza");
    expect(frase).toHaveTextContent("Transportes Alfa");
    expect(deleteCompanyNote).not.toHaveBeenCalled();
  });

  it("cancelar fecha o diálogo e a nota da empresa continua lá", async () => {
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA_EMPRESA]);

    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Deletar nota" }));
    await screen.findByText(/não pode ser desfeita/);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    await waitFor(() =>
      expect(screen.queryByText(/não pode ser desfeita/)).not.toBeInTheDocument(),
    );
    expect(deleteCompanyNote).not.toHaveBeenCalled();
    expect(screen.getByText("Contrato renovado em janeiro.")).toBeInTheDocument();
  });

  it("só o «Excluir» do diálogo apaga a nota da empresa", async () => {
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA_EMPRESA]);
    vi.mocked(deleteCompanyNote).mockResolvedValue(undefined);

    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Notas \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Deletar nota" }));
    await screen.findByText(/não pode ser desfeita/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

    await waitFor(() =>
      expect(deleteCompanyNote).toHaveBeenCalledWith(
        "grupo-A",
        "empresa-1",
        "nota-1",
      ),
    );
  });
});

const CLIENTE: ClientInCompany = {
  id: "cli-1",
  name: "Carla Dias",
  email: "carla@transportesalfa.com",
  phone: null,
  client_notes: null,
};

/**
 * A desvinculacao era o ULTIMO `confirm()` nativo de `src/pages/**`, e a D9.3
 * mandou converte-lo com uma diferenca deliberada: o botao de acao e `primary`,
 * nao `danger` — desvincular nao destroi a conta, tira o vinculo.
 *
 * Os casos abaixo NAO afirmam a cor: o jsdom nao aplica CSS, e um caso sobre
 * classe passaria com o botao invisivel. O que eles prendem e o que a pessoa
 * alcanca — o nome do dialogo, o nome dos dois botoes, e o que a frase promete
 * que acontece com a conta.
 */
describe("CompanyDetailModal — desvincular cliente", () => {
  beforeEach(() => {
    vi.mocked(getCompany).mockResolvedValue({
      ...DETALHE,
      clients: [CLIENTE],
      client_count: 1,
    });
    vi.mocked(listCompanyNotes).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  function montar() {
    render(
      <CompanyDetailModal
        groupId="grupo-A"
        company={EMPRESA}
        onClose={() => {}}
        onUpdated={() => {}}
      />,
    );
  }

  it("o dialogo se anuncia nomeando o cliente e a empresa", async () => {
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );

    // O modal da empresa tambem e um `dialog` e continua aberto atras: pescar
    // pelo NOME e o que distingue os dois para quem so ouve.
    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    expect(dialogo).toHaveTextContent("Carla Dias");
    expect(dialogo).toHaveTextContent("Transportes Alfa");
    expect(unassignClient).not.toHaveBeenCalled();
  });

  it("avisa quantos equipamentos do cliente continuam classificados na empresa", async () => {
    // ECE-01: desvincular nao tira a empresa do aparelho. O operador tem de
    // saber disso ANTES de confirmar — com o numero, e sem a tela prometer
    // que algo sera movido.
    vi.mocked(getCompany).mockResolvedValue({
      ...DETALHE,
      clients: [{ ...CLIENTE, company_equipment_count: 2 }],
      client_count: 1,
    });
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );

    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    const aviso = within(dialogo).getByRole("note");
    expect(aviso).toHaveTextContent(
      "2 equipamentos sob responsabilidade de Carla Dias continuam classificados em Transportes Alfa",
    );
    expect(aviso).toHaveTextContent("Nada muda neles");
    // O aviso nao bloqueia: o botao de confirmar segue disponivel.
    expect(
      within(dialogo).getByRole("button", { name: "Desvincular" }),
    ).toBeEnabled();
    expect(unassignClient).not.toHaveBeenCalled();
  });

  it("no singular, o aviso concorda com um equipamento so", async () => {
    vi.mocked(getCompany).mockResolvedValue({
      ...DETALHE,
      clients: [{ ...CLIENTE, company_equipment_count: 1 }],
      client_count: 1,
    });
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );

    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    expect(within(dialogo).getByRole("note")).toHaveTextContent(
      "1 equipamento sob responsabilidade de Carla Dias continua classificado em Transportes Alfa",
    );
  });

  it.each([
    ["zero", 0],
    ["ausente (backend que ainda nao conta)", undefined],
    ["nulo", null],
  ])("sem equipamento na empresa (%s), o dialogo nao inventa aviso", async (_caso, contagem) => {
    vi.mocked(getCompany).mockResolvedValue({
      ...DETALHE,
      clients: [{ ...CLIENTE, company_equipment_count: contagem }],
      client_count: 1,
    });
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );

    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    expect(within(dialogo).queryByRole("note")).not.toBeInTheDocument();
    expect(dialogo).not.toHaveTextContent(/equipamento/i);
  });

  it("a frase promete que a conta CONTINUA cadastrada", async () => {
    // Este e o caso que a decisao pediu de verdade: desvincular nao destroi, e
    // o texto tem de dizer isso. Se a frase virar a de uma exclusao, reprova.
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );

    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    expect(dialogo).toHaveTextContent(/continua cadastrada/);
    expect(dialogo).not.toHaveTextContent(/não pode ser desfeita/);
  });

  it("os dois botoes se chamam Cancelar e Desvincular, e nao Excluir", async () => {
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );
    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });

    expect(
      within(dialogo).getByRole("button", { name: "Cancelar" }),
    ).toBeInTheDocument();
    expect(
      within(dialogo).getByRole("button", { name: "Desvincular" }),
    ).toBeInTheDocument();
    expect(
      within(dialogo).queryByRole("button", { name: "Excluir" }),
    ).not.toBeInTheDocument();
  });

  it("cancelar fecha o dialogo e o cliente continua vinculado", async () => {
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );
    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Desvincular cliente" }),
      ).not.toBeInTheDocument(),
    );
    expect(unassignClient).not.toHaveBeenCalled();
    expect(screen.getByText("Carla Dias")).toBeInTheDocument();
  });

  it("so o «Desvincular» do dialogo chama o servico", async () => {
    vi.mocked(unassignClient).mockResolvedValue(undefined);
    montar();

    fireEvent.click(
      await screen.findByRole("button", { name: "Desvincular Carla Dias" }),
    );
    const dialogo = await screen.findByRole("dialog", {
      name: "Desvincular cliente",
    });
    fireEvent.click(
      within(dialogo).getByRole("button", { name: "Desvincular" }),
    );

    await waitFor(() =>
      expect(unassignClient).toHaveBeenCalledWith("grupo-A", "empresa-1", "cli-1"),
    );
  });
});

const GRUPO_ALFA: GroupResponse = {
  id: "grupo-A",
  name: "Grupo Alfa",
  description: "Transportadoras do litoral",
  notes: null,
  company_count: 1,
  created_at: "2026-09-01T12:00:00Z",
  updated_at: "2026-09-01T12:00:00Z",
};

const GRUPO_BETA: GroupResponse = {
  ...GRUPO_ALFA,
  id: "grupo-B",
  name: "Grupo Beta",
  description: null,
  company_count: 0,
};

const DETALHE_ALFA: GroupDetail = { ...GRUPO_ALFA, companies: [EMPRESA] };

const NOTA_GRUPO: GroupNote = {
  id: "nota-G",
  group_id: "grupo-A",
  author_id: "user-2",
  author_name: "Beto Reis",
  content: "Reunião trimestral marcada.",
  created_at: "2026-09-03T10:00:00Z",
};

describe("GroupsPage — a lista de grupos", () => {
  beforeEach(() => {
    vi.mocked(listGroups).mockResolvedValue([GRUPO_ALFA, GRUPO_BETA]);
    vi.mocked(getGroup).mockResolvedValue(DETALHE_ALFA);
    vi.mocked(listGroupNotes).mockResolvedValue([]);
    vi.mocked(getCompany).mockResolvedValue(DETALHE);
    vi.mocked(listCompanyNotes).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("lista os grupos e pede que se escolha um", async () => {
    render(<GroupsPage />, { wrapper: MemoryRouter });

    expect(await screen.findByText("Grupo Alfa")).toBeInTheDocument();
    expect(screen.getByText("Grupo Beta")).toBeInTheDocument();
    expect(screen.getByText("Selecione um grupo")).toBeInTheDocument();
  });

  it("dá nome acessível ao campo de busca de grupos", async () => {
    // O campo só tinha `placeholder`, e placeholder some ao digitar: quem
    // volta ao campo depois não tem como saber o que ele filtra.
    render(<GroupsPage />, { wrapper: MemoryRouter });
    await screen.findByText("Grupo Alfa");

    expect(
      screen.getByRole("textbox", { name: "Pesquisar grupos" }),
    ).toBeInTheDocument();
  });

  it("a busca esconde o grupo que não casa com o texto", async () => {
    render(<GroupsPage />, { wrapper: MemoryRouter });
    await screen.findByText("Grupo Alfa");

    fireEvent.change(screen.getByRole("textbox", { name: "Pesquisar grupos" }), {
      target: { value: "beta" },
    });

    expect(screen.queryByText("Grupo Alfa")).not.toBeInTheDocument();
    expect(screen.getByText("Grupo Beta")).toBeInTheDocument();
  });

  it("Novo grupo abre com o foco no campo Nome", async () => {
    // Abria com o foco no X de fechar: quem começava a digitar fechava a
    // janela no primeiro espaço.
    render(<GroupsPage />, { wrapper: MemoryRouter });
    await screen.findByText("Grupo Alfa");

    fireEvent.click(screen.getByRole("button", { name: "Novo grupo" }));

    expect(await screen.findByRole("dialog", { name: "Novo Grupo" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveFocus();
  });

  it("escolher um grupo traz as empresas dele", async () => {
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));

    expect(await screen.findByText("Transportes Alfa")).toBeInTheDocument();
    expect(getGroup).toHaveBeenCalledWith("grupo-A");
  });

  /**
   * Os outros três `confirm()` da tela, agora diálogos da frota (D9.3). Os
   * três perguntavam com o nome interpolado — "Deletar o grupo \"X\"?" —, mas
   * numa caixa que o tema não alcança, que não diz que não volta e que não
   * tem como ser lida por caso nenhum. O que mudou de verdade é a última
   * parte: o `confirm()` do jsdom devolve `undefined`, então o caminho de
   * exclusão desta tela NUNCA foi exercido por teste até aqui.
   */
  it("os diálogos de grupo e de empresa se anunciam nomeando o que some", async () => {
    // O título do `Modal` é o NOME ACESSÍVEL do diálogo: o componente põe
    // `role="dialog"` com `aria-labelledby` apontando para o `<h2>` do título.
    // É a primeira coisa que o leitor de tela anuncia — e um título "Excluir"
    // seco deixaria quem não vê a tela sem saber o quê. O corpo também nomeia,
    // mas o corpo vem DEPOIS do nome, e só se a pessoa continuar.
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    await screen.findByText("Transportes Alfa");

    fireEvent.click(
      screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Excluir grupo" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Excluir empresa" }),
    ).toBeInTheDocument();
  });

  it("o diálogo da nota do grupo se anuncia nomeando o que some", async () => {
    vi.mocked(listGroupNotes).mockResolvedValue([NOTA_GRUPO]);
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    const botoes = await screen.findAllByRole("button", {
      name: "Deletar nota",
    });
    fireEvent.click(botoes[0]);

    // Nome exato: «Excluir nota» NÃO casa com «Excluir nota da empresa»,
    // e é essa distinção que o caso prende.
    expect(
      await screen.findByRole("dialog", { name: "Excluir nota" }),
    ).toBeInTheDocument();
  });

  it("excluir grupo abre diálogo que nomeia o grupo, e só apaga ao confirmar", async () => {
    vi.mocked(deleteGroup).mockResolvedValue(undefined);
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    await screen.findByText("Transportes Alfa");
    fireEvent.click(
      screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }),
    );

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent("Grupo Alfa");
    expect(deleteGroup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByText(/não pode ser desfeita/)).not.toBeInTheDocument(),
    );
    expect(deleteGroup).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }),
    );
    await screen.findByText(/não pode ser desfeita/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(deleteGroup).toHaveBeenCalledWith("grupo-A"));
  });

  it("excluir empresa abre diálogo que nomeia a empresa, e só apaga ao confirmar", async () => {
    vi.mocked(deleteCompany).mockResolvedValue(undefined);
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    await screen.findByText("Transportes Alfa");
    fireEvent.click(
      screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    );

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent("Transportes Alfa");
    expect(deleteCompany).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByText(/não pode ser desfeita/)).not.toBeInTheDocument(),
    );
    expect(deleteCompany).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    );
    await screen.findByText(/não pode ser desfeita/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

    await waitFor(() =>
      expect(deleteCompany).toHaveBeenCalledWith("grupo-A", "empresa-1"),
    );
  });

  it("deletar nota do grupo nomeia a nota, e só apaga ao confirmar", async () => {
    vi.mocked(listGroupNotes).mockResolvedValue([NOTA_GRUPO]);
    vi.mocked(deleteGroupNote).mockResolvedValue(undefined);
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    const botoes = await screen.findAllByRole("button", {
      name: "Deletar nota",
    });
    fireEvent.click(botoes[0]);

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent("Beto Reis");
    expect(deleteGroupNote).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() =>
      expect(deleteGroupNote).toHaveBeenCalledWith("grupo-A", "nota-G"),
    );
  });
});

// ── Exclusão de grupo e de empresa (F1-D1) ────────────────────

/**
 * Desde a F1-D1 o backend só exclui grupo ou empresa VAZIOS, e só para admin:
 * com conteúdo devolve 409 com as contagens no `detail`, e técnico recebe 403.
 * A tela dizia o contrário — que o grupo saía "com as empresas e as notas" e a
 * empresa "com os clientes vinculados" —, a exclusão de empresa engolia o erro
 * sem aviso, e o técnico via a lixeira que o servidor recusa.
 */
describe("GroupsPage — exclusão de grupo e de empresa (F1-D1)", () => {
  const RECUSA_GRUPO =
    "Não é possível excluir o grupo: ele ainda tem 1 empresa(s). Remova ou mova esses itens antes de excluí-lo.";
  const RECUSA_EMPRESA =
    "Não é possível excluir a empresa: ela ainda tem 2 cliente(s) vinculado(s). Remova ou mova esses itens antes de excluí-la.";

  beforeEach(() => {
    sessao.role = "admin";
    vi.mocked(listGroups).mockResolvedValue([GRUPO_ALFA, GRUPO_BETA]);
    vi.mocked(getGroup).mockResolvedValue(DETALHE_ALFA);
    vi.mocked(listGroupNotes).mockResolvedValue([]);
  });

  afterEach(() => {
    sessao.role = "admin";
    vi.clearAllMocks();
  });

  async function abrirGrupoAlfa() {
    render(<GroupsPage />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole("button", { name: /Grupo Alfa/ }));
    await screen.findByText("Transportes Alfa");
  }

  async function confirmar(nomeDoBotao: string, titulo: string) {
    fireEvent.click(screen.getByRole("button", { name: nomeDoBotao }));
    const dialogo = await screen.findByRole("dialog", { name: titulo });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Excluir" }));
    return dialogo;
  }

  it("o diálogo do grupo diz a regra e não promete levar empresas e notas", async () => {
    await abrirGrupoAlfa();
    fireEvent.click(screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }));

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent(
      "Só é possível excluir um grupo sem empresas, clientes vinculados nem notas.",
    );
    expect(frase).not.toHaveTextContent(/com as empresas/);
  });

  it("o diálogo da empresa diz a regra e não promete levar os clientes", async () => {
    await abrirGrupoAlfa();
    fireEvent.click(
      screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    );

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent(
      "Só é possível excluir uma empresa sem clientes vinculados nem notas.",
    );
    expect(frase).not.toHaveTextContent(/com os clientes/);
  });

  it("admin vê a lixeira do grupo e a da empresa", async () => {
    await abrirGrupoAlfa();

    expect(
      screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    ).toBeInTheDocument();
  });

  it("técnico não vê nenhuma das duas lixeiras, e o resto da tela segue", async () => {
    sessao.role = "technician";
    await abrirGrupoAlfa();

    expect(
      screen.queryByRole("button", { name: "Excluir grupo Grupo Alfa" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Excluir empresa Transportes Alfa" }),
    ).not.toBeInTheDocument();
    // O que o técnico pode fazer continua lá.
    expect(screen.getByRole("button", { name: /Editar/ })).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Adicionar empresa/ }).length,
    ).toBeGreaterThan(0);
  });

  it("409 no grupo: mostra o motivo no diálogo, troca Excluir por Fechar, e o grupo fica", async () => {
    vi.mocked(deleteGroup).mockRejectedValue({
      response: { status: 409, data: { detail: RECUSA_GRUPO } },
    });
    await abrirGrupoAlfa();

    const dialogo = await confirmar("Excluir grupo Grupo Alfa", "Excluir grupo");

    // O motivo fica dentro do diálogo, que continua dizendo de qual grupo se trata.
    const aviso = await within(dialogo).findByRole("alert");
    expect(aviso).toHaveTextContent("Não foi possível excluir o grupo.");
    expect(aviso).toHaveTextContent(RECUSA_GRUPO);
    expect(toast.error).not.toHaveBeenCalled();
    // Não sobra "Excluir" para repetir a recusa: só "Fechar".
    expect(within(dialogo).queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Grupo Alfa" })).toBeInTheDocument();
    expect(screen.getByText("Transportes Alfa")).toBeInTheDocument();

    fireEvent.click(within(dialogo).getByText("Fechar", { selector: "button" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Reabrir começa limpo, sem o motivo da tentativa anterior.
    fireEvent.click(screen.getByRole("button", { name: "Excluir grupo Grupo Alfa" }));
    const denovo = await screen.findByRole("dialog", { name: "Excluir grupo" });
    expect(within(denovo).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(denovo).getByRole("button", { name: "Excluir" })).toBeEnabled();
  });

  it("409 na empresa: mostra o motivo no diálogo, troca Excluir por Fechar, e a empresa fica", async () => {
    vi.mocked(deleteCompany).mockRejectedValue({
      response: { status: 409, data: { detail: RECUSA_EMPRESA } },
    });
    await abrirGrupoAlfa();

    const dialogo = await confirmar(
      "Excluir empresa Transportes Alfa",
      "Excluir empresa",
    );

    const aviso = await within(dialogo).findByRole("alert");
    expect(aviso).toHaveTextContent("Não foi possível excluir a empresa.");
    expect(aviso).toHaveTextContent(RECUSA_EMPRESA);
    expect(toast.error).not.toHaveBeenCalled();
    // O cartão da empresa (`<p>`), não o nome citado no diálogo (`<span>`).
    expect(screen.getByText("Transportes Alfa", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Empresas (1)")).toBeInTheDocument();
    expect(within(dialogo).queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();

    fireEvent.click(within(dialogo).getByText("Fechar", { selector: "button" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Reabrir começa limpo, e o "excluindo" não ficou preso.
    fireEvent.click(screen.getByRole("button", { name: "Excluir empresa Transportes Alfa" }));
    const denovo = await screen.findByRole("dialog", { name: "Excluir empresa" });
    expect(within(denovo).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(denovo).getByRole("button", { name: "Excluir" })).toBeEnabled();
  });

  it("403 na empresa: diz que falta permissão, sem tirar nada da tela", async () => {
    vi.mocked(deleteCompany).mockRejectedValue({
      response: { status: 403, data: {} },
    });
    await abrirGrupoAlfa();

    const dialogo = await confirmar("Excluir empresa Transportes Alfa", "Excluir empresa");

    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(
      "Você não tem permissão para realizar esta ação.",
    );
    expect(screen.getByText("Transportes Alfa", { selector: "p" })).toBeInTheDocument();
  });

  it("403 no grupo: diz que falta permissão, sem tirar nada da tela", async () => {
    vi.mocked(deleteGroup).mockRejectedValue({
      response: { status: 403, data: {} },
    });
    await abrirGrupoAlfa();

    const dialogo = await confirmar("Excluir grupo Grupo Alfa", "Excluir grupo");

    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(
      "Você não tem permissão para realizar esta ação.",
    );
    expect(screen.getByRole("heading", { name: "Grupo Alfa" })).toBeInTheDocument();
  });

  it("exclusão de empresa aceita tira a empresa da lista e fecha o diálogo", async () => {
    vi.mocked(deleteCompany).mockResolvedValue(undefined);
    await abrirGrupoAlfa();

    await confirmar("Excluir empresa Transportes Alfa", "Excluir empresa");

    await waitFor(() =>
      expect(screen.queryByText("Transportes Alfa")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Empresas (0)")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("exclusão de grupo aceita tira o grupo da lista e volta à escolha", async () => {
    vi.mocked(deleteGroup).mockResolvedValue(undefined);
    await abrirGrupoAlfa();

    await confirmar("Excluir grupo Grupo Alfa", "Excluir grupo");

    expect(await screen.findByText("Selecione um grupo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Grupo Alfa/ })).not.toBeInTheDocument();
    expect(screen.getByText("Grupo Beta")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

// ── Modo somente leitura (tela de Empresas) ───────────────────

/**
 * A tela de Empresas abre ESTE modal, e não uma cópia. Lá ele é consulta: some
 * tudo que muda alguma coisa, aparecem o grupo e os equipamentos. Aqui, na tela
 * de Grupos, ele continua exatamente como era — o segundo bloco prende isso.
 */
describe("CompanyDetailModal — somente leitura", () => {
  const CLIENTE: ClientInCompany = {
    id: "cli-1",
    name: "Maria Souza",
    email: "maria@alfa.com",
    phone: null,
    client_notes: "Prefere contato por e-mail",
  };
  const NOTA: CompanyNote = {
    id: "nota-1",
    company_id: EMPRESA.id,
    author_id: "u-1",
    author_name: "Téc. Ana",
    content: "Contrato renovado em setembro",
    created_at: "2026-09-10T12:00:00Z",
  } as CompanyNote;

  beforeEach(() => {
    vi.mocked(getCompanyById).mockResolvedValue({
      ...EMPRESA,
      clients: [CLIENTE],
      client_count: 1,
      group_name: "Grupo Norte",
      equipment_count: 2,
    });
    vi.mocked(getCompany).mockResolvedValue({ ...DETALHE, clients: [CLIENTE], client_count: 1 });
    vi.mocked(listCompanyNotes).mockResolvedValue([NOTA]);
    vi.mocked(listAllEquipments).mockResolvedValue({
      items: [
        {
          id: "e1",
          product_id: "p1",
          product_name: "Titan",
          name: "Titan da recepção",
          serial_number: "SN-1",
          model: null,
          description: null,
          is_active: true,
          owner_name: "Maria Souza",
        },
      ],
      total: 2,
      limit: 10,
      offset: 0,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  function montar(somenteLeitura: boolean) {
    return render(
      <MemoryRouter>
        <CompanyDetailModal
          groupId="grupo-A"
          company={EMPRESA}
          onClose={() => {}}
          onUpdated={() => {}}
          somenteLeitura={somenteLeitura}
        />
      </MemoryRouter>,
    );
  }

  it("não oferece nenhuma manutenção: vincular, desvincular, notas do cliente, editar", async () => {
    montar(true);
    const modal = await screen.findByRole("dialog");
    await within(modal).findByText("Maria Souza");

    for (const nome of [/vincular/i, /desvincular/i, /editar empresa/i]) {
      expect(within(modal).queryByRole("button", { name: nome }), String(nome)).toBeNull();
    }
    expect(within(modal).queryByTitle("Notas")).toBeNull();
    // Carrega pela rota da consulta, sem depender do grupo.
    expect(getCompanyById).toHaveBeenCalledWith(EMPRESA.id);
    expect(getCompany).not.toHaveBeenCalled();
  });

  it("as notas da empresa podem ser lidas, mas não criadas nem excluídas", async () => {
    montar(true);
    const modal = await screen.findByRole("dialog");
    await within(modal).findByText("Maria Souza");

    fireEvent.click(within(modal).getByRole("button", { name: /Notas \(1\)/ }));

    expect(await within(modal).findByText("Contrato renovado em setembro")).toBeInTheDocument();
    expect(within(modal).queryByRole("button", { name: /adicionar nota/i })).toBeNull();
    expect(within(modal).queryByRole("button", { name: "Deletar nota" })).toBeNull();
  });

  it("mostra o grupo e os equipamentos do vínculo oficial, com o caminho para a lista completa", async () => {
    montar(true);
    const modal = await screen.findByRole("dialog");
    expect(await within(modal).findByText("Grupo Norte")).toBeInTheDocument();

    fireEvent.click(within(modal).getByRole("button", { name: "Equipamentos (2)" }));

    expect(await within(modal).findByText("Titan da recepção")).toBeInTheDocument();
    expect(listAllEquipments).toHaveBeenCalledWith({ company_id: EMPRESA.id, limit: 10 });
    const link = within(modal).getByRole("link", { name: /Ver os 2 equipamentos em Equipamentos/ });
    expect(link.getAttribute("href")).toBe(`/equipamentos?empresa=${EMPRESA.id}`);
    expect(within(modal).getByRole("link", { name: "Gerenciar em Grupos" }).getAttribute("href")).toBe(
      "/grupos",
    );
  });

  it("na tela de Grupos (modo normal) nada mudou: manutenção presente, sem equipamentos", async () => {
    montar(false);
    const modal = await screen.findByRole("dialog");
    await within(modal).findByText("Maria Souza");

    expect(within(modal).getByRole("button", { name: /^Vincular$/ })).toBeInTheDocument();
    expect(within(modal).getByRole("button", { name: /editar empresa/i })).toBeInTheDocument();
    expect(within(modal).getByRole("button", { name: "Desvincular Maria Souza" })).toBeInTheDocument();
    expect(within(modal).queryByRole("button", { name: /^Equipamentos/ })).toBeNull();
    expect(getCompany).toHaveBeenCalledWith("grupo-A", EMPRESA.id);
    expect(listAllEquipments).not.toHaveBeenCalled();
  });
});

describe("GroupsPage — solicitações de vínculo", () => {
  beforeEach(() => {
    vi.mocked(listGroups).mockResolvedValue([GRUPO_ALFA, GRUPO_BETA]);
    vi.mocked(getCompanySuggestions).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("o botão do cabeçalho anuncia quantas estão pendentes", async () => {
    vi.mocked(getSuggestionCount).mockResolvedValue({ pending_clients: 2 });
    render(<GroupsPage />, { wrapper: MemoryRouter });

    expect(
      await screen.findByRole("button", { name: "Solicitações de vínculo, 2 pendentes" }),
    ).toBeInTheDocument();
  });

  it("abre o painel pelo botão", async () => {
    render(<GroupsPage />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole("button", { name: /^Solicitações de vínculo/ }));

    expect(await screen.findByRole("dialog", { name: "Solicitações de vínculo" })).toBeInTheDocument();
    expect(getCompanySuggestions).toHaveBeenCalled();
  });

  it("o link da notificação (?solicitacoes=1) já chega com o painel aberto", async () => {
    render(
      <MemoryRouter initialEntries={["/grupos?solicitacoes=1"]}>
        <GroupsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("dialog", { name: "Solicitações de vínculo" })).toBeInTheDocument();
    expect(await screen.findByText(/Nenhuma solicitação pendente/)).toBeInTheDocument();
  });
});
