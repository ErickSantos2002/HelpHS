import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * #2741, critério 373: quem mostra erro da API passa por `getApiError`, que
 * troca o texto do servidor pela mensagem fixa nos 5xx. Uma tela que lesse
 * `response.data.detail` direto contornaria essa troca.
 *
 * Os arquivos da lista leem o `detail` por outro motivo e só depois de conferir
 * um status 4xx; nenhum deles põe o texto na tela num 5xx.
 */
const LEITORES_PERMITIDOS: Record<string, string> = {
  "src/lib/apiError.ts": "o tratamento central",
  "src/lib/errosDeCampo.ts": "só lê no 422",
  "src/lib/slaJustificativa.ts": "só lê no 422",
  "src/pages/tickets/TicketFormPage.tsx": "só compara no 400/403/422",
  "src/pages/products/ProductsPage.tsx": "só compara com a frase do nome repetido; nunca exibe o detail",
};

function arquivosDe(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return e.name === "test" ? [] : arquivosDe(caminho);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

/** `data.detail`, `data?.detail` e a mesma leitura quebrada em várias linhas. */
const LEITURA_DO_DETAIL = /\bdata\??\.detail\b/;

/** O código sem comentários e sem espaços: comentário que cita `data.detail` não conta. */
function codigoDe(arquivo: string): string {
  return readFileSync(arquivo, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/\s+/g, "");
}

describe("nenhuma tela lê o detail da API por fora do tratamento central", () => {
  const raiz = process.cwd();
  const leitores = arquivosDe(join(raiz, "src"))
    .filter((arquivo) => LEITURA_DO_DETAIL.test(codigoDe(arquivo)))
    .map((arquivo) => relative(raiz, arquivo).split("\\").join("/"));

  it("só os leitores conhecidos leem o detail", () => {
    expect(leitores.filter((arquivo) => !(arquivo in LEITORES_PERMITIDOS))).toEqual([]);
  });

  it("a varredura enxerga o tratamento central (o padrão não ficou cego)", () => {
    expect(leitores).toContain("src/lib/apiError.ts");
  });
});
