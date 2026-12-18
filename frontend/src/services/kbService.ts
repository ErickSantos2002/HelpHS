import { api } from "./api";

export type KBArticleStatus = "draft" | "published" | "archived";

export interface KBArticleProduct {
  id: string;
  name: string;
}

/**
 * O manual em PDF ligado ao artigo, guardado na Biblioteca. O link não vem
 * aqui: ele tem validade e sai de `/library/{id}/download` na hora do clique.
 */
export interface KBArticleManual {
  id: string;
  title: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
}

export interface KBArticle {
  id: string;
  title: string;
  content: string;
  slug: string;
  category: string;
  tags: string[];
  status: KBArticleStatus;
  author_id: string;
  author_name: string;
  view_count: number;
  helpful: number;
  not_helpful: number;
  created_at: string;
  updated_at: string;
  /** Vazio significa que o artigo vale para todos os produtos. */
  products: KBArticleProduct[];
  /** O manual em PDF. Para cliente, só vem se o arquivo está aberto para ele. */
  manual?: KBArticleManual | null;
}

export interface KBArticleListResponse {
  items: KBArticle[];
  total: number;
  limit: number;
  offset: number;
}

export interface KBArticleFilters {
  search?: string;
  category?: string;
  product_id?: string;
  status?: KBArticleStatus;
  offset?: number;
  limit?: number;
}

export interface KBArticleCreatePayload {
  title: string;
  content: string;
  category: string;
  tags: string[];
  status: KBArticleStatus;
  /** Vazio = vale para todos os produtos. */
  product_ids: string[];
  /** Arquivo da Biblioteca aberto para o cliente; a API recusa o interno. */
  library_file_id?: string | null;
}

export interface KBArticleUpdatePayload {
  title?: string;
  content?: string;
  category?: string;
  tags?: string[];
  status?: KBArticleStatus;
  product_ids?: string[];
  /** `null` tira o manual do artigo; ausente não mexe. */
  library_file_id?: string | null;
}

/**
 * Garante que `products` sempre exista.
 *
 * Sem isso, uma resposta de backend anterior à v1.2.0 (ou um proxy/cache com a
 * versão antiga) derruba a página inteira num "Cannot read properties of
 * undefined".
 */
function normalizeArticle(article: KBArticle): KBArticle {
  return { ...article, products: article.products ?? [] };
}

export async function getKBArticles(
  filters: KBArticleFilters = {},
): Promise<KBArticleListResponse> {
  const p = new URLSearchParams();
  if (filters.search) p.set("search", filters.search);
  if (filters.category) p.set("category", filters.category);
  if (filters.product_id) p.set("product_id", filters.product_id);
  if (filters.status) p.set("status", filters.status);
  if (filters.offset !== undefined) p.set("offset", String(filters.offset));
  if (filters.limit !== undefined) p.set("limit", String(filters.limit));
  const { data } = await api.get<KBArticleListResponse>(`/kb/articles?${p}`);
  return { ...data, items: (data.items ?? []).map(normalizeArticle) };
}

export async function getKBArticle(id: string): Promise<KBArticle> {
  const { data } = await api.get<KBArticle>(`/kb/articles/${id}`);
  return normalizeArticle(data);
}

export async function createKBArticle(
  payload: KBArticleCreatePayload,
): Promise<KBArticle> {
  const { data } = await api.post<KBArticle>("/kb/articles", payload);
  return normalizeArticle(data);
}

export async function updateKBArticle(
  id: string,
  payload: KBArticleUpdatePayload,
): Promise<KBArticle> {
  const { data } = await api.patch<KBArticle>(`/kb/articles/${id}`, payload);
  return normalizeArticle(data);
}

export async function deleteKBArticle(id: string): Promise<void> {
  await api.delete(`/kb/articles/${id}`);
}

export async function submitKBFeedback(
  id: string,
  helpful: boolean,
): Promise<void> {
  await api.post(`/kb/articles/${id}/feedback`, { helpful });
}

export interface KBComment {
  id: string;
  article_id: string;
  author_id: string | null;
  author_name: string;
  author_role: string;
  content: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
  replies: KBComment[];
}

export interface KBCommentListResponse {
  items: KBComment[];
  total: number;
}

export async function getKBComments(articleId: string): Promise<KBComment[]> {
  const { data } = await api.get<KBCommentListResponse>(
    `/kb/articles/${articleId}/comments`,
  );
  return data.items;
}

export async function createKBComment(
  articleId: string,
  content: string,
  parentId?: string,
): Promise<KBComment> {
  const { data } = await api.post<KBComment>(
    `/kb/articles/${articleId}/comments`,
    { content, parent_id: parentId ?? null },
  );
  return data;
}

export async function deleteKBComment(commentId: string): Promise<void> {
  await api.delete(`/kb/comments/${commentId}`);
}

export async function suggestArticlesForTicket(
  ticketId: string,
  limit = 5,
): Promise<KBArticle[]> {
  const { data } = await api.get<KBArticleListResponse>(
    `/kb/articles/suggestions?ticket_id=${ticketId}&limit=${limit}`,
  );
  return (data.items ?? []).map(normalizeArticle);
}
