import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getCompanySuggestions,
  createCompanyFromSuggestion,
  createGroupFromSuggestion,
  listAllCompanies,
  getCompanyById,
  type CompanySuggestion,
} from "../../services/groupService";
import { api } from "../../services/api";

vi.mock("../../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);

beforeEach(() => {
  vi.clearAllMocks();
});

const sugestao: CompanySuggestion = {
  company_name: "Acme",
  cnpj: "11222333000181",
  city: "Recife",
  state: "PE",
  address: "Rua A, 10",
  client_count: 2,
  clients: [
    { id: "u1", name: "Um", email: "um@x.com", phone: null, client_notes: null },
    { id: "u2", name: "Dois", email: "dois@x.com", phone: null, client_notes: null },
  ],
  existing_companies: [],
  same_root_companies: [],
};

describe("getCompanySuggestions", () => {
  it("traz os clientes de cada sugestão, para o admin conferir antes de vincular", async () => {
    mockGet.mockResolvedValueOnce({ data: [sugestao] });

    const resultado = await getCompanySuggestions();

    expect(mockGet).toHaveBeenCalledWith("/companies/suggestions");
    expect(resultado[0].clients.map((c) => c.name)).toEqual(["Um", "Dois"]);
  });
});

describe("createCompanyFromSuggestion", () => {
  it("envia os ids que a tela mostrou, não a sugestão inteira", async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        company: { id: "c1", name: "Acme" },
        company_created: true,
        linked_clients: sugestao.clients,
      },
    });

    await createCompanyFromSuggestion("g1", sugestao, ["u1", "u2"]);

    expect(mockPost).toHaveBeenCalledWith("/groups/g1/companies/from-suggestion", {
      name: "Acme",
      cnpj: "11222333000181",
      address: "Rua A, 10",
      city: "Recife",
      state: "PE",
      client_ids: ["u1", "u2"],
    });
  });

  it("manda o nome da empresa que a tela decidiu, quando vem", async () => {
    mockPost.mockResolvedValueOnce({
      data: { company: { id: "c1" }, company_created: true, linked_clients: [] },
    });

    await createCompanyFromSuggestion("g1", sugestao, ["u1"], "ACME COMERCIO LTDA");

    expect(mockPost.mock.calls[0][1]).toMatchObject({ name: "ACME COMERCIO LTDA" });
  });

  it("omite o CNPJ quando a sugestão não tem", async () => {
    mockPost.mockResolvedValueOnce({
      data: { company: { id: "c1" }, company_created: true, linked_clients: [] },
    });

    await createCompanyFromSuggestion("g1", { ...sugestao, cnpj: null }, ["u1"]);

    expect(mockPost.mock.calls[0][1]).not.toHaveProperty("cnpj");
  });

  it("devolve se a empresa foi criada ou reaproveitada", async () => {
    mockPost.mockResolvedValueOnce({
      data: { company: { id: "c1" }, company_created: false, linked_clients: [] },
    });

    const resultado = await createCompanyFromSuggestion("g1", sugestao, ["u1"]);

    expect(resultado.company_created).toBe(false);
  });
});

describe("createGroupFromSuggestion", () => {
  it("manda grupo e empresa num pedido só", async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        group: { id: "g9" },
        company: { id: "c1" },
        company_created: true,
        linked_clients: [],
      },
    });

    await createGroupFromSuggestion({ name: "Acme" }, sugestao, ["u1"], "ACME COMERCIO LTDA");

    expect(mockPost).toHaveBeenCalledWith("/groups/from-suggestion", {
      group_name: "Acme",
      name: "ACME COMERCIO LTDA",
      cnpj: "11222333000181",
      address: "Rua A, 10",
      city: "Recife",
      state: "PE",
      client_ids: ["u1"],
    });
  });

  it("leva a descrição só quando vem", async () => {
    mockPost.mockResolvedValueOnce({ data: {} });

    await createGroupFromSuggestion({ name: "Acme", description: "Rede" }, sugestao, ["u1"]);

    expect(mockPost.mock.calls[0][1]).toMatchObject({ group_description: "Rede", name: "Acme" });
  });
});

describe("consulta transversal de empresas", () => {
  it("listAllCompanies chama GET /companies com busca, grupo e página", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { items: [], total: 0, limit: 20, offset: 20 } });

    await listAllCompanies({ search: "11.222", group_id: "g1", limit: 20, offset: 20 });

    const chamadas = vi.mocked(api.get).mock.calls;
    const url = chamadas[chamadas.length - 1][0] as string;
    expect(url.startsWith("/companies?")).toBe(true);
    expect(Object.fromEntries(new URLSearchParams(url.split("?")[1]))).toEqual({
      search: "11.222",
      group_id: "g1",
      limit: "20",
      offset: "20",
    });
  });

  it("getCompanyById chama GET /companies/:id, sem o grupo", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { id: "c1" } });

    await getCompanyById("c1");

    expect(api.get).toHaveBeenLastCalledWith("/companies/c1");
  });
});
