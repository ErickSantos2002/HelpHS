import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/groupService", () => ({
  getCompanySuggestions: vi.fn(),
  linkSuggestedClients: vi.fn(),
  createCompanyFromSuggestion: vi.fn(),
  createGroupFromSuggestion: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../../services/equipmentService", () => ({ lookupCnpj: vi.fn() }));

import { toast } from "sonner";
import { SolicitacoesModal } from "../../pages/groups/SolicitacoesModal";
import {
  createCompanyFromSuggestion,
  createGroupFromSuggestion,
  getCompanySuggestions,
  linkSuggestedClients,
  type CompanySuggestion,
  type GroupResponse,
} from "../../services/groupService";
import { EVENTO_SOLICITACOES_MUDARAM } from "../../lib/solicitacoesDeVinculo";
import { lookupCnpj, type CnpjInfo } from "../../services/equipmentService";

/** O `Selector` abre por um botão; a lista vem num painel com busca. */
function escolherGrupo(nome: string) {
  fireEvent.click(screen.getByRole("button", { name: /Grupo da empresa nova/ }));
  fireEvent.click(screen.getByRole("option", { name: nome }));
}

const criarEVincular = () =>
  screen.getByRole("button", { name: "Criar empresa e vincular" }) as HTMLButtonElement;

/** O botão espera a consulta da Receita terminar antes de deixar clicar. */
async function esperaReceita() {
  await waitFor(() => expect(criarEVincular().disabled).toBe(false));
}

/** Da solicitação sem empresa até o formulário do grupo novo. */
async function abrirGrupoNovo() {
  fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
  await esperaReceita();
  fireEvent.click(criarEVincular());
  fireEvent.click(await screen.findByRole("button", { name: "Criar grupo novo" }));
}

const nomeDoGrupo = () => screen.getByRole("textbox", { name: "Nome do grupo" }) as HTMLInputElement;
const criarGrupoEVincular = () =>
  screen.getByRole("button", { name: "Criar grupo e vincular" }) as HTMLButtonElement;

const RESULTADO_GRUPO = {
  group: {
    id: "g-padaria",
    name: "Padaria",
    description: null,
    notes: null,
    company_count: 1,
    created_at: "2026-12-24T00:00:00Z",
    updated_at: "2026-12-24T00:00:00Z",
  },
  company: {
    id: "e-nova",
    group_id: "g-padaria",
    name: "PADARIA NOVA COMERCIO DE PAES LTDA",
    cnpj: "11222333000181",
    phone: null,
    address: null,
    city: null,
    state: null,
    notes: null,
    client_count: 1,
    note_count: 0,
    created_at: "2026-12-24T00:00:00Z",
    updated_at: "2026-12-24T00:00:00Z",
  },
  company_created: true,
  linked_clients: [
    { id: "c2", name: "Cliente Dois", email: "dois@x.com", phone: null, client_notes: null },
  ],
};

const RECEITA: CnpjInfo = {
  cnpj: "11222333000181",
  company_name: "PADARIA NOVA COMERCIO DE PAES LTDA",
  trade_name: "PADARIA NOVA",
  city: "Recife",
  state: "PE",
};

/**
 * O painel em que admin e técnico decidem a empresa de quem se cadastrou.
 *
 * O que se prende aqui é a decisão continuar sendo da equipe: a tela mostra a
 * empresa que já existe com o CNPJ declarado, mas só liga alguém depois de a
 * pessoa ver a lista e clicar. E que cada vínculo avisa o menu, para o número
 * ao lado de "Grupos" baixar sem recarregar a página.
 */

const GRUPOS: GroupResponse[] = [
  {
    id: "g-rumo",
    name: "Rumo",
    description: null,
    notes: null,
    company_count: 1,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
  {
    id: "g-novo",
    name: "Clientes novos",
    description: null,
    notes: null,
    company_count: 0,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

const CLIENTE = { id: "c1", name: "Cliente Um", email: "um@x.com", phone: null, client_notes: null };

const COM_EMPRESA: CompanySuggestion = {
  company_name: "RUMO MALHA NORTE",
  cnpj: "11444777000161",
  city: "Cuiabá",
  state: "MT",
  address: null,
  client_count: 1,
  clients: [CLIENTE],
  existing_companies: [
    { id: "e-rumo", name: "Rumo Logística", group_id: "g-rumo", group_name: "Rumo" },
  ],
  same_root_companies: [],
};

const SEM_EMPRESA: CompanySuggestion = {
  company_name: "Padaria Nova",
  cnpj: "11222333000181",
  city: null,
  state: null,
  address: null,
  client_count: 1,
  clients: [{ ...CLIENTE, id: "c2", name: "Cliente Dois", email: "dois@x.com" }],
  existing_companies: [],
  same_root_companies: [],
};

/** Mesma raiz de CNPJ de uma empresa do grupo "Clientes novos": possível filial. */
const FILIAL: CompanySuggestion = {
  ...SEM_EMPRESA,
  company_name: "Padaria Nova Filial",
  cnpj: "11222333000262",
  same_root_companies: [
    { id: "e-matriz", name: "Padaria Nova Matriz", group_id: "g-novo", group_name: "Clientes novos" },
  ],
};

const RESULTADO = {
  company: {
    id: "e-rumo",
    group_id: "g-rumo",
    name: "Rumo Logística",
    cnpj: "11444777000161",
    phone: null,
    address: null,
    city: null,
    state: null,
    notes: null,
    client_count: 1,
    note_count: 0,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
  company_created: false,
  linked_clients: [CLIENTE],
};

function montar() {
  const onMudou = vi.fn();
  render(<SolicitacoesModal grupos={GRUPOS} onClose={() => {}} onMudou={onMudou} />);
  return { onMudou };
}

describe("SolicitacoesModal", () => {
  let avisos: number;
  const contaAviso = () => { avisos += 1; };

  beforeEach(() => {
    avisos = 0;
    window.addEventListener(EVENTO_SOLICITACOES_MUDARAM, contaAviso);
    // Padrão: a Receita não responde, e vale o nome que o cliente informou.
    vi.mocked(lookupCnpj).mockRejectedValue(new Error("sem rede"));
  });

  afterEach(() => {
    window.removeEventListener(EVENTO_SOLICITACOES_MUDARAM, contaAviso);
    vi.clearAllMocks();
  });

  it("mostra a empresa que já existe com o CNPJ declarado", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA, SEM_EMPRESA]);
    montar();
    expect(
      await screen.findByText("Empresa já cadastrada: Rumo Logística (grupo Rumo)"),
    ).toBeTruthy();
    expect(screen.getByText("Empresa ainda não cadastrada")).toBeTruthy();
  });

  it("sem pendência, explica de onde as solicitações vêm", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([]);
    montar();
    expect(await screen.findByText(/Nenhuma solicitação pendente/)).toBeTruthy();
  });

  it("vincula à empresa existente só depois de mostrar quem será vinculado", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    vi.mocked(linkSuggestedClients).mockResolvedValue(RESULTADO);
    const { onMudou } = montar();

    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    // Passo de conferência: a lista de clientes, e nada gravado ainda.
    expect(screen.getByText("Cliente Um")).toBeTruthy();
    expect(linkSuggestedClients).not.toHaveBeenCalled();

    vi.mocked(getCompanySuggestions).mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));

    await waitFor(() =>
      expect(linkSuggestedClients).toHaveBeenCalledWith("g-rumo", "e-rumo", ["c1"]),
    );
    expect(createCompanyFromSuggestion).not.toHaveBeenCalled();
    await waitFor(() => expect(onMudou).toHaveBeenCalledTimes(1));
    expect(avisos).toBe(1);
    expect(toast.success).toHaveBeenCalled();
    expect(await screen.findByText(/Nenhuma solicitação pendente/)).toBeTruthy();
  });

  it("sem grupo escolhido, pergunta antes; escolhendo na lista, cria no grupo escolhido", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createCompanyFromSuggestion).mockResolvedValue({
      ...RESULTADO,
      company: { ...RESULTADO.company, id: "e-nova", group_id: "g-novo", name: "Padaria Nova" },
      company_created: true,
    });
    montar();

    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    await esperaReceita();
    fireEvent.click(criarEVincular());
    expect(await screen.findByText("Esta empresa ainda não tem grupo.")).toBeTruthy();
    expect(screen.getByText("Quer criar um grupo novo para ela?")).toBeTruthy();
    expect(screen.queryByText("Escolha o grupo em que a empresa nova vai ficar.")).toBeNull();
    expect(createCompanyFromSuggestion).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Escolher na lista" }));
    escolherGrupo("Clientes novos");
    fireEvent.click(criarEVincular());

    await waitFor(() =>
      expect(createCompanyFromSuggestion).toHaveBeenCalledWith(
        "g-novo",
        SEM_EMPRESA,
        ["c2"],
        "Padaria Nova",
      ),
    );
    expect(createGroupFromSuggestion).not.toHaveBeenCalled();
    await waitFor(() => expect(avisos).toBe(1));
  });

  it("com empresa já cadastrada, escolher nova sem grupo pergunta sem dizer que não há grupo", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    fireEvent.click(screen.getByRole("radio", { name: "Cadastrar como empresa nova" }));
    await esperaReceita();
    fireEvent.click(criarEVincular());
    expect(await screen.findByText("Falta escolher o grupo da empresa nova.")).toBeTruthy();
    expect(screen.getByText("Escolha um grupo na lista ou crie um grupo novo.")).toBeTruthy();
    expect(screen.queryByText("Esta empresa ainda não tem grupo.")).toBeNull();
    expect(screen.getByRole("button", { name: "Escolher na lista" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Criar grupo novo" })).toBeTruthy();
  });

  it("com empresa existente, ainda dá para cadastrar como nova", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    vi.mocked(createCompanyFromSuggestion).mockResolvedValue({ ...RESULTADO, company_created: true });
    montar();

    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    fireEvent.click(screen.getByRole("radio", { name: "Cadastrar como empresa nova" }));
    escolherGrupo("Clientes novos");
    await esperaReceita();
    fireEvent.click(screen.getByRole("button", { name: "Criar empresa e vincular" }));

    await waitFor(() =>
      expect(createCompanyFromSuggestion).toHaveBeenCalledWith(
        "g-novo",
        COM_EMPRESA,
        ["c1"],
        "RUMO MALHA NORTE",
      ),
    );
    expect(linkSuggestedClients).not.toHaveBeenCalled();
  });

  it("a recusa do servidor fica no painel, e o menu não é avisado", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    vi.mocked(linkSuggestedClients).mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { detail: "Cliente Um já está vinculado a uma empresa." } },
    });
    const { onMudou } = montar();

    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));

    expect(await screen.findByText("Não foi possível vincular.")).toBeTruthy();
    expect(onMudou).not.toHaveBeenCalled();
    expect(avisos).toBe(0);
  });

  it("as que já têm empresa cadastrada vêm primeiro", async () => {
    // SEM_EMPRESA ("Padaria") viria antes na ordem alfabética.
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA, COM_EMPRESA]);
    montar();
    const botoes = await screen.findAllByRole("button", { name: /^(Vincular|Cadastrar e vincular)$/ });
    expect(botoes.map((b) => b.textContent)).toEqual(["Vincular", "Cadastrar e vincular"]);
  });

  it("filial com empresas da mesma raiz em grupos diferentes: lista as duas e não escolhe grupo", async () => {
    const emDoisGrupos: CompanySuggestion = {
      ...FILIAL,
      same_root_companies: [
        ...FILIAL.same_root_companies,
        { id: "e-sul", name: "Padaria Nova Sul", group_id: "g-rumo", group_name: "Rumo" },
      ],
    };
    vi.mocked(getCompanySuggestions).mockResolvedValue([emDoisGrupos]);
    montar();
    expect(
      await screen.findByText("Parece filial de empresas de grupos diferentes"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar e vincular" }));
    expect(screen.getByText("Parece filial de empresas de grupos diferentes.")).toBeTruthy();
    expect(
      screen.getByText(
        "Mesma raiz de CNPJ de Padaria Nova Matriz (grupo Clientes novos) e Padaria Nova Sul (grupo Rumo). Escolha o grupo certo na lista.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Grupo da empresa nova/ }).textContent).toContain(
      "Escolha o grupo",
    );
  });

  it("filial: avisa, já deixa o grupo dela escolhido e só vincula no clique", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([FILIAL]);
    vi.mocked(createCompanyFromSuggestion).mockResolvedValue({ ...RESULTADO, company_created: true });
    montar();
    expect(
      await screen.findByText("Parece filial de Padaria Nova Matriz (grupo Clientes novos)"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar e vincular" }));
    expect(
      screen.getByText('Parece filial de "Padaria Nova Matriz", do grupo Clientes novos.'),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Grupo da empresa nova/ }).textContent).toContain(
      "Clientes novos",
    );
    expect(createCompanyFromSuggestion).not.toHaveBeenCalled();
    await esperaReceita();
    fireEvent.click(screen.getByRole("button", { name: "Criar empresa e vincular" }));
    await waitFor(() => expect(createCompanyFromSuggestion).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createCompanyFromSuggestion).mock.calls[0].slice(0, 3)).toEqual([
      "g-novo",
      FILIAL,
      ["c2"],
    ]);
  });

  it("empresa nova sai com a razão social da Receita", async () => {
    vi.mocked(lookupCnpj).mockResolvedValue(RECEITA);
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createCompanyFromSuggestion).mockResolvedValue({ ...RESULTADO, company_created: true });
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(
      await screen.findByText('A empresa será criada como "PADARIA NOVA COMERCIO DE PAES LTDA".'),
    ).toBeTruthy();
    expect(screen.getByText("Nome: razão social na Receita.")).toBeTruthy();
    escolherGrupo("Clientes novos");
    fireEvent.click(criarEVincular());
    await waitFor(() =>
      expect(createCompanyFromSuggestion).toHaveBeenCalledWith(
        "g-novo",
        SEM_EMPRESA,
        ["c2"],
        "PADARIA NOVA COMERCIO DE PAES LTDA",
      ),
    );
    expect(lookupCnpj).toHaveBeenCalledTimes(1);
    expect(lookupCnpj).toHaveBeenCalledWith("11222333000181");
  });

  it.each([
    ["a consulta falha", () => vi.mocked(lookupCnpj).mockRejectedValue({ response: { status: 429 } })],
    [
      "a Receita não traz razão social",
      () => vi.mocked(lookupCnpj).mockResolvedValue({ ...RECEITA, company_name: "  " }),
    ],
  ])("quando %s, a empresa sai com o nome do cliente e sem erro na tela", async (_caso, prepara) => {
    prepara();
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createCompanyFromSuggestion).mockResolvedValue({ ...RESULTADO, company_created: true });
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(await screen.findByText("Nome: informado pelo cliente.")).toBeTruthy();
    expect(screen.getByText('A empresa será criada como "Padaria Nova".')).toBeTruthy();
    expect(screen.queryByText("Não foi possível vincular.")).toBeNull();
    escolherGrupo("Clientes novos");
    await esperaReceita();
    fireEvent.click(criarEVincular());
    await waitFor(() =>
      expect(vi.mocked(createCompanyFromSuggestion).mock.calls[0][3]).toBe("Padaria Nova"),
    );
  });

  it("o botão espera a Receita responder", async () => {
    let responde: (info: CnpjInfo) => void = () => {};
    vi.mocked(lookupCnpj).mockReturnValue(new Promise((r) => { responde = r; }));
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(screen.getByText("Consultando o CNPJ na Receita...")).toBeTruthy();
    expect(criarEVincular().disabled).toBe(true);
    responde(RECEITA);
    await esperaReceita();
    expect(screen.queryByText("Consultando o CNPJ na Receita...")).toBeNull();
  });

  it("com empresa existente, só consulta a Receita ao escolher cadastrar como nova", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    expect(lookupCnpj).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "Cadastrar como empresa nova" }));
    await waitFor(() => expect(lookupCnpj).toHaveBeenCalledTimes(1));
  });

  it("no modo estrito do React (o do npm run dev), a Receita responde e o botão solta", async () => {
    vi.mocked(lookupCnpj).mockResolvedValue(RECEITA);
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    render(
      <StrictMode>
        <SolicitacoesModal grupos={GRUPOS} onClose={() => {}} onMudou={() => {}} />
      </StrictMode>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(
      await screen.findByText('A empresa será criada como "PADARIA NOVA COMERCIO DE PAES LTDA".'),
    ).toBeTruthy();
    expect(criarEVincular().disabled).toBe(false);
  });

  it("trocar de empresa existente para nova enquanto a Receita consulta não trava o botão", async () => {
    let responde!: (info: CnpjInfo) => void;
    vi.mocked(lookupCnpj).mockReturnValue(
      new Promise<CnpjInfo>((r) => {
        responde = r;
      }),
    );
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    fireEvent.click(screen.getByRole("radio", { name: "Cadastrar como empresa nova" }));
    fireEvent.click(screen.getByRole("radio", { name: "Rumo Logística (grupo Rumo)" }));
    fireEvent.click(screen.getByRole("radio", { name: "Cadastrar como empresa nova" }));
    responde({ ...RECEITA, company_name: "RUMO MALHA NORTE S.A." });
    expect(
      await screen.findByText('A empresa será criada como "RUMO MALHA NORTE S.A.".'),
    ).toBeTruthy();
    expect(criarEVincular().disabled).toBe(false);
    expect(lookupCnpj).toHaveBeenCalledTimes(1);
  });

  it("sem CNPJ não consulta a Receita", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([{ ...SEM_EMPRESA, cnpj: null }]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(criarEVincular().disabled).toBe(false);
    expect(lookupCnpj).not.toHaveBeenCalled();
  });

  it("sem CNPJ, o aviso diz que o cliente não informou o CNPJ", async () => {
    // Dizia "Nenhuma empresa cadastrada com este CNPJ." numa solicitação que
    // não tem CNPJ nenhum.
    vi.mocked(getCompanySuggestions).mockResolvedValue([{ ...SEM_EMPRESA, cnpj: null }]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    expect(await screen.findByText("O cliente não informou o CNPJ.")).toBeTruthy();
    expect(screen.queryByText("Nenhuma empresa cadastrada com este CNPJ.")).toBeNull();
  });

  it("grupo novo vem com o nome fantasia da Receita e o nome é editável", async () => {
    vi.mocked(lookupCnpj).mockResolvedValue(RECEITA);
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockResolvedValue(RESULTADO_GRUPO);
    montar();
    await abrirGrupoNovo();
    expect(screen.getByText("Grupo novo")).toBeTruthy();
    expect(nomeDoGrupo().value).toBe("PADARIA NOVA");
    expect(screen.getByText("Sugestão: nome fantasia na Receita.")).toBeTruthy();
    expect(
      screen.getByText('A empresa "PADARIA NOVA COMERCIO DE PAES LTDA" será criada neste grupo.'),
    ).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Descrição" })).toBeTruthy();
    expect(createGroupFromSuggestion).not.toHaveBeenCalled();

    fireEvent.change(nomeDoGrupo(), { target: { value: "Padaria" } });
    fireEvent.click(criarGrupoEVincular());
    await waitFor(() =>
      expect(createGroupFromSuggestion).toHaveBeenCalledWith(
        { name: "Padaria" },
        SEM_EMPRESA,
        ["c2"],
        "PADARIA NOVA COMERCIO DE PAES LTDA",
      ),
    );
    expect(createCompanyFromSuggestion).not.toHaveBeenCalled();
  });

  it("sem fantasia o grupo sugere a razão social; sem Receita, o nome do cliente", async () => {
    vi.mocked(lookupCnpj).mockResolvedValue({ ...RECEITA, trade_name: "" });
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    const primeiro = render(
      <SolicitacoesModal grupos={GRUPOS} onClose={() => {}} onMudou={() => {}} />,
    );
    await abrirGrupoNovo();
    expect(nomeDoGrupo().value).toBe("PADARIA NOVA COMERCIO DE PAES LTDA");
    expect(screen.getByText("Sugestão: razão social na Receita.")).toBeTruthy();
    primeiro.unmount();

    vi.mocked(lookupCnpj).mockRejectedValue(new Error("sem rede"));
    montar();
    await abrirGrupoNovo();
    expect(nomeDoGrupo().value).toBe("Padaria Nova");
    expect(screen.getByText("Sugestão: nome informado pelo cliente.")).toBeTruthy();
  });

  it("o foco acompanha as etapas: pergunta, nome do grupo e, ao voltar, o seletor de grupo", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e vincular" }));
    await esperaReceita();
    fireEvent.click(criarEVincular());
    const criarNovo = await screen.findByRole("button", { name: "Criar grupo novo" });
    expect(document.activeElement).toBe(criarNovo);
    fireEvent.click(criarNovo);
    expect(document.activeElement).toBe(nomeDoGrupo());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /Grupo da empresa nova/ }),
      ),
    );
  });

  it("o grupo novo é um formulário com título, e o Enter no nome cria", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockResolvedValue(RESULTADO_GRUPO);
    montar();
    await abrirGrupoNovo();
    expect(screen.getByRole("heading", { name: "Grupo novo" })).toBeTruthy();
    const formulario = screen.getByRole("form", { name: "Grupo novo" });
    fireEvent.submit(formulario);
    await waitFor(() => expect(createGroupFromSuggestion).toHaveBeenCalledTimes(1));
  });

  it("o botão travado pelo nome repetido aponta para o aviso que explica", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    montar();
    await abrirGrupoNovo();
    fireEvent.change(nomeDoGrupo(), { target: { value: "Clientes novos" } });
    const descrito = criarGrupoEVincular().getAttribute("aria-describedby");
    expect(descrito).toBeTruthy();
    expect(document.getElementById(descrito!)?.textContent).toContain(
      'Já existe um grupo chamado "Clientes novos".',
    );
  });

  it("nome vazio não cria nada", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    montar();
    await abrirGrupoNovo();
    fireEvent.change(nomeDoGrupo(), { target: { value: "   " } });
    fireEvent.click(criarGrupoEVincular());
    expect(await screen.findByText("Dê um nome ao grupo.")).toBeTruthy();
    expect(createGroupFromSuggestion).not.toHaveBeenCalled();
  });

  it("nome de grupo repetido trava o botão", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    montar();
    await abrirGrupoNovo();
    fireEvent.change(nomeDoGrupo(), { target: { value: "  clientes NOVOS " } });
    expect(
      screen.getByText('Já existe um grupo chamado "Clientes novos". Volte e escolha-o na lista.'),
    ).toBeTruthy();
    expect(criarGrupoEVincular().disabled).toBe(true);
    fireEvent.click(criarGrupoEVincular());
    expect(createGroupFromSuggestion).not.toHaveBeenCalled();
  });

  it("clique duplo cria um grupo so", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockReturnValue(new Promise(() => {}));
    montar();
    await abrirGrupoNovo();
    fireEvent.click(criarGrupoEVincular());
    fireEvent.click(criarGrupoEVincular());
    await waitFor(() => expect(createGroupFromSuggestion).toHaveBeenCalledTimes(1));
  });

  it("cria grupo, empresa e vínculo e avisa o menu", async () => {
    vi.mocked(lookupCnpj).mockResolvedValue(RECEITA);
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockResolvedValue(RESULTADO_GRUPO);
    const { onMudou } = montar();
    await abrirGrupoNovo();
    vi.mocked(getCompanySuggestions).mockResolvedValue([]);
    fireEvent.click(criarGrupoEVincular());
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Grupo "Padaria" criado, com a empresa "PADARIA NOVA COMERCIO DE PAES LTDA" e 1 cliente(s) vinculado(s).',
      ),
    );
    expect(avisos).toBe(1);
    await waitFor(() => expect(onMudou).toHaveBeenCalledTimes(1));
  });

  it("a recusa do servidor ao criar o grupo fica no painel", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 409,
        data: { detail: 'Já existe um grupo chamado "Padaria Nova". Volte e escolha-o na lista.' },
      },
    });
    const { onMudou } = montar();
    await abrirGrupoNovo();
    fireEvent.click(criarGrupoEVincular());
    expect(
      await screen.findByText('Já existe um grupo chamado "Padaria Nova". Volte e escolha-o na lista.'),
    ).toBeTruthy();
    expect(onMudou).not.toHaveBeenCalled();
    expect(avisos).toBe(0);
  });

  it("recusa do servidor ao criar o grupo recarrega a lista, e o grupo novo aparece para escolher", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([SEM_EMPRESA]);
    vi.mocked(createGroupFromSuggestion).mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 409,
        data: { detail: 'Já existe um grupo chamado "Padaria Nova". Volte e escolha-o na lista.' },
      },
    });
    const onRecarregarGrupos = vi.fn();
    const onMudou = vi.fn();
    const tela = render(
      <SolicitacoesModal
        grupos={GRUPOS}
        onClose={() => {}}
        onMudou={onMudou}
        onRecarregarGrupos={onRecarregarGrupos}
      />,
    );
    await abrirGrupoNovo();
    fireEvent.click(criarGrupoEVincular());
    await waitFor(() => expect(onRecarregarGrupos).toHaveBeenCalledTimes(1));
    expect(onMudou).not.toHaveBeenCalled();

    // A página devolve a lista nova; voltando, o grupo criado por outra pessoa está lá.
    const comONovo = [...GRUPOS, { ...GRUPOS[1], id: "g-padaria", name: "Padaria Nova" }];
    tela.rerender(
      <SolicitacoesModal
        grupos={comONovo}
        onClose={() => {}}
        onMudou={onMudou}
        onRecarregarGrupos={onRecarregarGrupos}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    escolherGrupo("Padaria Nova");
    fireEvent.click(criarEVincular());
    await waitFor(() =>
      expect(createCompanyFromSuggestion).toHaveBeenCalledWith(
        "g-padaria",
        SEM_EMPRESA,
        ["c2"],
        "Padaria Nova",
      ),
    );
  });

  it("a busca filtra por empresa, CNPJ (com ou sem pontuação) e cliente", async () => {
    vi.mocked(getCompanySuggestions).mockResolvedValue([COM_EMPRESA, SEM_EMPRESA]);
    montar();
    const campo = await screen.findByRole("textbox", { name: /Buscar solicitação/ });

    fireEvent.change(campo, { target: { value: "11.222.333" } });
    expect(screen.queryByText("RUMO MALHA NORTE")).toBeNull();
    expect(screen.getByText("Padaria Nova")).toBeTruthy();

    fireEvent.change(campo, { target: { value: "cliente um" } });
    expect(screen.getByText("RUMO MALHA NORTE")).toBeTruthy();
    expect(screen.queryByText("Padaria Nova")).toBeNull();

    fireEvent.change(campo, { target: { value: "zzz" } });
    expect(screen.getByText("Nenhuma solicitação encontrada.")).toBeTruthy();
  });
});
