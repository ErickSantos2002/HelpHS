import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APARELHOS,
  COMPARATIVO,
  DEPOIMENTOS_EXEMPLO,
  DEPOIMENTOS_REAIS,
  FAQ,
  IMAGENS,
  LOGOS,
  RODAPE,
  SECOES,
  SEGMENTOS,
  SELOS,
  VIDEOS,
  miniaturaDoVideo,
} from "../../../pages/landing/conteudo";
import { CONSULTA_CERTIFICADOS_URL } from "../../../lib/linksExternos";

describe("conteúdo da landing", () => {
  it("o endereço da consulta de certificados é o aprovado (P11)", () => {
    expect(CONSULTA_CERTIFICADOS_URL).toBe("https://gestorhs.healthsafetytech.com/consulta");
  });

  it("os 14 logos, na ordem aprovada (P7)", () => {
    expect(LOGOS.map((l) => l.nome)).toEqual([
      "CCR",
      "Vale",
      "Gerdau",
      "CSN",
      "Rumo",
      "ArcelorMittal",
      "InterCement",
      "Mineração Caraíba",
      "Votorantim Cimentos",
      "EuroChem",
      "Guanabara",
      "VIX",
      "COFCO International",
      "CMOC",
    ]);
  });

  it("os 8 aparelhos, com o tipo de cada um (P4)", () => {
    expect(APARELHOS.map((a) => [a.nome, a.tipo])).toEqual([
      ["Phoebus", "Bafômetro de acesso"],
      ["EBS-010", "Bafômetro de acesso"],
      ["iBlow10 PRO", "Bafômetro passivo"],
      ["AlcoTorch V11", "Bafômetro passivo"],
      ["Titan", "Bafômetro profissional"],
      ["Deimos", "Bafômetro profissional"],
      ["Mark X", "Bafômetro profissional"],
      ["Mercury", "Bafômetro profissional"],
    ]);
  });

  it("os 4 vídeos, na ordem aprovada (P6)", () => {
    expect(VIDEOS.map((v) => v.id)).toEqual([
      "sByexR1w9vw",
      "1QjnA6nqNFI",
      "Uao4sdoxWLU",
      "UtxC1yaNgPg",
    ]);
  });

  it("as 8 perguntas, na ordem aprovada (P9 e P11)", () => {
    expect(FAQ.map((p) => p.pergunta)).toEqual([
      "Quem pode usar o Help?",
      "Como abro um chamado?",
      "Qual o horário de atendimento?",
      "Como acompanho meu chamado?",
      "Meu aparelho precisa de calibração ou está com defeito. O que faço?",
      "Como pego o certificado de calibração do meu aparelho?",
      "Onde encontro o manual do meu aparelho?",
      "Minha empresa já usa o Help. Preciso de uma conta própria?",
    ]);
  });

  it("a pergunta do certificado leva à consulta", () => {
    expect(FAQ[5].resposta).toContainEqual({
      texto: "consulta de certificados",
      href: CONSULTA_CERTIFICADOS_URL,
    });
  });

  it("calibração, manutenção e orçamento vão para o e-mail do CS; defeito, para o chamado", () => {
    const resposta = FAQ[4].resposta.join("");
    const cs = RODAPE.emails.find((e) => e.rotulo === "Serviços e manutenção")!.endereco;
    expect(resposta).toContain(`Para calibração, manutenção ou orçamento`);
    expect(resposta).toContain(cs);
    expect(resposta).toContain("Se o aparelho está com defeito, abra um chamado");
  });

  it("6 critérios no comparativo e 8 segmentos", () => {
    expect(COMPARATIVO).toHaveLength(6);
    expect(SEGMENTOS).toHaveLength(8);
  });

  it("a nota média dos clientes abre a linha de apoio dos depoimentos", () => {
    // Saiu da faixa de números, que deixou a página em 23/12/2026.
    expect(SECOES.depoimentos.apoio).toMatch(/^Nota média de 9,8 de 10 nas avaliações/);
  });

  it("exemplo se anuncia como exemplo, e nenhum exemplo vira real", () => {
    expect(DEPOIMENTOS_EXEMPLO).toHaveLength(3);
    for (const d of DEPOIMENTOS_EXEMPLO) expect(d.texto).toMatch(/^Texto de exemplo/);
    for (const d of DEPOIMENTOS_REAIS) expect(d.texto).not.toMatch(/Texto de exemplo/);
  });

  it("os depoimentos reais são da Rumo, da InterCement e da EuroChem, nessa ordem", () => {
    expect(DEPOIMENTOS_REAIS.map((d) => d.empresa)).toEqual(["Rumo", "InterCement", "EuroChem"]);
  });

  it("depoimento leva o texto, a empresa e a nota: sem nome de quem respondeu e sem cargo", () => {
    for (const d of [...DEPOIMENTOS_REAIS, ...DEPOIMENTOS_EXEMPLO]) {
      expect(Object.keys(d).sort()).toEqual(["empresa", "nota", "texto"]);
      expect(d.texto.trim()).not.toBe("");
      expect(d.nota).toBeGreaterThanOrEqual(0);
      expect(d.nota).toBeLessThanOrEqual(10);
    }
  });

  it("a nota de cada empresa é a média das avaliações, sem arredondar para cima", () => {
    // Médias de satisfação geral: Rumo 9,88, InterCement 10 e EuroChem 9,6.
    expect(DEPOIMENTOS_REAIS.map((d) => d.nota)).toEqual([9.8, 10, 9.6]);
  });

  it("toda imagem citada existe em public/", () => {
    // O nginx devolve o index.html para arquivo que falta (`try_files`), e
    // a imagem quebraria calada, com status 200.
    const caminhos = [
      ...Object.values(IMAGENS),
      ...LOGOS.map((l) => l.arquivo),
      ...APARELHOS.map((a) => a.arquivo),
      ...SELOS.map((s) => s.arquivo),
      ...VIDEOS.map((v) => miniaturaDoVideo(v.id)),
    ];
    const publico = resolve(process.cwd(), "public");
    expect(caminhos.filter((c) => !existsSync(resolve(publico, `.${c}`)))).toEqual([]);
  });
});
