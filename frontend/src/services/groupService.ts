import { api } from "./api";

export interface GroupResponse {
  id: string;
  name: string;
  description: string | null;
  notes: string | null;
  company_count: number;
  created_at: string;
  updated_at: string;
}

export interface CompanyResponse {
  id: string;
  group_id: string;
  name: string;
  cnpj: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  notes: string | null;
  client_count: number;
  note_count: number;
  created_at: string;
  updated_at: string;
}

export interface ClientInCompany {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  client_notes: string | null;
  /**
   * ECE-01. Só no detalhe da empresa: quantos equipamentos de que este cliente
   * é o responsável estão classificados NESTA empresa, ativos ou não. É o que
   * continua na empresa se ele for desvinculado. Ausente ou nulo = o backend
   * não contou; não é zero.
   */
  company_equipment_count?: number | null;
}

export interface GroupDetail extends GroupResponse {
  companies: CompanyResponse[];
}

export interface CompanyDetail extends CompanyResponse {
  clients: ClientInCompany[];
}

/**
 * Linha da tela de Empresas (consulta da equipe, todos os grupos).
 *
 * `equipment_count` conta os equipamentos cujo responsável tem vínculo OFICIAL
 * com a empresa — o mesmo conjunto de `GET /equipments?company_id=`.
 */
export interface CompanyStaffItem extends CompanyResponse {
  group_name: string;
  equipment_count: number;
}

export interface CompanyStaffListResponse {
  items: CompanyStaffItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CompanyStaffDetail extends CompanyDetail {
  group_name: string;
  equipment_count: number;
}

/**
 * Todas as empresas, de todos os grupos — só para a equipe (`GET /companies`).
 * O backend recusa cliente com 403. A busca casa nome e CNPJ (com ou sem
 * pontuação).
 */
export async function listAllCompanies(
  params: { search?: string; group_id?: string; limit?: number; offset?: number } = {},
): Promise<CompanyStaffListResponse> {
  const p = new URLSearchParams();
  if (params.search) p.set("search", params.search);
  if (params.group_id) p.set("group_id", params.group_id);
  if (params.limit !== undefined) p.set("limit", String(params.limit));
  if (params.offset !== undefined) p.set("offset", String(params.offset));
  const { data } = await api.get<CompanyStaffListResponse>(`/companies?${p}`);
  return data;
}

/** O detalhe sem precisar do grupo — a tela de Empresas parte do id. */
export async function getCompanyById(companyId: string): Promise<CompanyStaffDetail> {
  const { data } = await api.get<CompanyStaffDetail>(
    `/companies/${encodeURIComponent(companyId)}`,
  );
  return data;
}

export interface GroupCreate {
  name: string;
  description?: string;
  notes?: string;
}

export interface GroupUpdate {
  name?: string;
  description?: string;
  notes?: string;
}

export interface CompanyCreate {
  name: string;
  cnpj?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  notes?: string;
}

export interface CompanyUpdate {
  name?: string;
  cnpj?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  notes?: string;
}

// ── Groups ────────────────────────────────────────────────────

export async function listGroups(): Promise<GroupResponse[]> {
  const { data } = await api.get<GroupResponse[]>("/groups");
  return data;
}

export async function getGroup(groupId: string): Promise<GroupDetail> {
  const { data } = await api.get<GroupDetail>(`/groups/${groupId}`);
  return data;
}

export async function createGroup(body: GroupCreate): Promise<GroupResponse> {
  const { data } = await api.post<GroupResponse>("/groups", body);
  return data;
}

export async function updateGroup(groupId: string, body: GroupUpdate): Promise<GroupResponse> {
  const { data } = await api.put<GroupResponse>(`/groups/${groupId}`, body);
  return data;
}

export async function deleteGroup(groupId: string): Promise<void> {
  await api.delete(`/groups/${groupId}`);
}

// ── Companies ─────────────────────────────────────────────────

export async function getCompany(groupId: string, companyId: string): Promise<CompanyDetail> {
  const { data } = await api.get<CompanyDetail>(
    `/groups/${groupId}/companies/${companyId}`,
  );
  return data;
}

export async function createCompany(
  groupId: string,
  body: CompanyCreate,
): Promise<CompanyResponse> {
  const { data } = await api.post<CompanyResponse>(`/groups/${groupId}/companies`, body);
  return data;
}

export async function updateCompany(
  groupId: string,
  companyId: string,
  body: CompanyUpdate,
): Promise<CompanyResponse> {
  const { data } = await api.put<CompanyResponse>(
    `/groups/${groupId}/companies/${companyId}`,
    body,
  );
  return data;
}

export async function deleteCompany(groupId: string, companyId: string): Promise<void> {
  await api.delete(`/groups/${groupId}/companies/${companyId}`);
}

// ── Clients ───────────────────────────────────────────────────

export async function assignClient(
  groupId: string,
  companyId: string,
  userId: string,
): Promise<ClientInCompany> {
  const { data } = await api.post<ClientInCompany>(
    `/groups/${groupId}/companies/${companyId}/clients`,
    { user_id: userId },
  );
  return data;
}

export async function unassignClient(
  groupId: string,
  companyId: string,
  clientId: string,
): Promise<void> {
  await api.delete(
    `/groups/${groupId}/companies/${companyId}/clients/${clientId}`,
  );
}

export async function updateClientNotes(
  groupId: string,
  companyId: string,
  clientId: string,
  notes: string | null,
): Promise<ClientInCompany> {
  const { data } = await api.patch<ClientInCompany>(
    `/groups/${groupId}/companies/${companyId}/clients/${clientId}/notes`,
    { client_notes: notes },
  );
  return data;
}

export async function listUnassignedClients(): Promise<ClientInCompany[]> {
  const { data } = await api.get<ClientInCompany[]>("/clients/unassigned");
  return data;
}

export interface CompanySuggestion {
  company_name: string;
  cnpj: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  client_count: number;
  /** Quem será vinculado. O admin confere os nomes antes de confirmar. */
  clients: ClientInCompany[];
  /**
   * Empresas JÁ cadastradas com o mesmo CNPJ, em qualquer grupo. Com uma
   * delas, "Vincular" liga os clientes a ela sem criar nada. Lista porque o
   * CNPJ de empresa não é único no banco.
   */
  existing_companies: EmpresaJaCadastrada[];
  /**
   * Empresas com a mesma raiz de CNPJ (8 primeiros dígitos) e CNPJ diferente:
   * a possível matriz ou outra filial. Só sugere o grupo; quem vincula é o
   * clique da equipe.
   */
  same_root_companies: EmpresaJaCadastrada[];
}

export interface EmpresaJaCadastrada {
  id: string;
  name: string;
  group_id: string;
  group_name: string;
}

export interface CompanyFromSuggestionResult {
  company: CompanyResponse;
  /** `false` quando uma empresa do grupo com o mesmo CNPJ foi reaproveitada. */
  company_created: boolean;
  linked_clients: ClientInCompany[];
}

export async function getCompanySuggestions(): Promise<CompanySuggestion[]> {
  const { data } = await api.get<CompanySuggestion[]>("/companies/suggestions");
  return data;
}

/** Quantos clientes esperam vínculo — o número ao lado de "Grupos" no menu. */
export async function getSuggestionCount(): Promise<{ pending_clients: number }> {
  const { data } = await api.get<{ pending_clients: number }>("/companies/suggestions/count");
  return data;
}

/**
 * Vincula a uma empresa JÁ cadastrada os clientes que declararam o CNPJ dela.
 * O servidor recusa (409) quem declarou outro CNPJ ou já tem empresa.
 */
export async function linkSuggestedClients(
  groupId: string,
  companyId: string,
  clientIds: string[],
): Promise<CompanyFromSuggestionResult> {
  const { data } = await api.post<CompanyFromSuggestionResult>(
    `/groups/${groupId}/companies/${companyId}/link-suggested`,
    { client_ids: clientIds },
  );
  return data;
}

/**
 * Cria (ou reaproveita) a empresa e vincula os clientes escolhidos.
 *
 * `clientIds` é a lista que a tela mostrou e o admin confirmou — o servidor
 * não refaz a consulta. Endpoint próprio, e não o `createCompany`: cadastro
 * manual não pode ganhar efeito colateral de vínculo em massa.
 */
export async function createCompanyFromSuggestion(
  groupId: string,
  suggestion: CompanySuggestion,
  clientIds: string[],
  companyName?: string,
): Promise<CompanyFromSuggestionResult> {
  const { data } = await api.post<CompanyFromSuggestionResult>(
    `/groups/${groupId}/companies/from-suggestion`,
    {
      ...corpoDaEmpresa(suggestion, companyName ?? suggestion.company_name),
      client_ids: clientIds,
    },
  );
  return data;
}

export interface GroupFromSuggestionResult extends CompanyFromSuggestionResult {
  group: GroupResponse;
}

/**
 * Cria o grupo, a empresa e o vínculo numa chamada só, para a solicitação cuja
 * empresa ainda não tem grupo. O servidor recusa (409) nome de grupo que já
 * existe e cliente que já foi vinculado; nesses casos nada é gravado.
 */
export async function createGroupFromSuggestion(
  group: { name: string; description?: string },
  suggestion: CompanySuggestion,
  clientIds: string[],
  companyName?: string,
): Promise<GroupFromSuggestionResult> {
  const { data } = await api.post<GroupFromSuggestionResult>("/groups/from-suggestion", {
    group_name: group.name,
    ...(group.description ? { group_description: group.description } : {}),
    ...corpoDaEmpresa(suggestion, companyName ?? suggestion.company_name),
    client_ids: clientIds,
  });
  return data;
}

/**
 * Os campos da empresa que a solicitação cria. O nome vem da tela (a razão
 * social da Receita, ou o nome do cliente como reserva); o resto, do que o
 * cliente informou.
 */
function corpoDaEmpresa(suggestion: CompanySuggestion, companyName: string) {
  return {
    name: companyName,
    ...(suggestion.cnpj ? { cnpj: suggestion.cnpj } : {}),
    ...(suggestion.address ? { address: suggestion.address } : {}),
    ...(suggestion.city ? { city: suggestion.city } : {}),
    ...(suggestion.state ? { state: suggestion.state } : {}),
  };
}

// ── Group Notes ───────────────────────────────────────────────

export interface GroupNote {
  id: string;
  group_id: string;
  author_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export async function listGroupNotes(groupId: string): Promise<GroupNote[]> {
  const { data } = await api.get<GroupNote[]>(`/groups/${groupId}/notes`);
  return data;
}

export async function createGroupNote(groupId: string, content: string): Promise<GroupNote> {
  const { data } = await api.post<GroupNote>(`/groups/${groupId}/notes`, { content });
  return data;
}

export async function deleteGroupNote(groupId: string, noteId: string): Promise<void> {
  await api.delete(`/groups/${groupId}/notes/${noteId}`);
}

// ── Company Notes ─────────────────────────────────────────────

export interface CompanyNote {
  id: string;
  company_id: string;
  author_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export async function listCompanyNotes(
  groupId: string,
  companyId: string,
): Promise<CompanyNote[]> {
  const { data } = await api.get<CompanyNote[]>(
    `/groups/${groupId}/companies/${companyId}/notes`,
  );
  return data;
}

export async function createCompanyNote(
  groupId: string,
  companyId: string,
  content: string,
): Promise<CompanyNote> {
  const { data } = await api.post<CompanyNote>(
    `/groups/${groupId}/companies/${companyId}/notes`,
    { content },
  );
  return data;
}

export async function deleteCompanyNote(
  groupId: string,
  companyId: string,
  noteId: string,
): Promise<void> {
  await api.delete(`/groups/${groupId}/companies/${companyId}/notes/${noteId}`);
}
