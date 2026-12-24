import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CONSULTA_CERTIFICADOS_URL } from "../../../lib/linksExternos";
import { RODAPE } from "../../../pages/landing/conteudo";

/**
 * Os textos da Helô pública moram no back (`helo_publica_textos.py`) e citam
 * coisas que moram no front: o link da consulta, o WhatsApp e o e-mail do
 * rodapé, e os nomes dos botões das telas. Se um lado muda sem o outro, a
 * Helô manda a pessoa tocar num botão que não existe. Este teste lê os dois.
 */
const TEXTOS = readFileSync(
  resolve(process.cwd(), "../backend/app/services/helo_publica_textos.py"),
  "utf-8"
);

function fonte(caminho: string): string {
  return readFileSync(resolve(process.cwd(), caminho), "utf-8");
}

function arquivosEm(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivosEm(caminho) : [caminho];
  });
}

/** O nome do botão que o texto da Helô cita, no trecho dado. */
function botaoCitado(padrao: RegExp): string {
  const nomes = new Set([...TEXTOS.matchAll(padrao)].map((m) => m[1]));
  expect(nomes.size, `o texto da Helô cita ${padrao}`).toBe(1);
  return [...nomes][0];
}

/** O nome aparece como texto de um elemento (entre `>` e `<`). */
function comoRotulo(nome: string): RegExp {
  return new RegExp(`>\\s*${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*<`);
}

describe("textos da Helô pública × front", () => {
  it("o link da consulta de certificados é o mesmo do front", () => {
    expect(TEXTOS).toContain(`"${CONSULTA_CERTIFICADOS_URL}"`);
  });

  it("o WhatsApp é o mesmo do rodapé", () => {
    const numero = RODAPE.whatsapp.match(/\(\d{2}\)[\d\s-]+\d/)?.[0];
    expect(numero).toBeDefined();
    expect(TEXTOS).toContain(`"${numero}"`);
  });

  it('o e-mail de serviços é o "Serviços e manutenção" do rodapé', () => {
    const servicos = RODAPE.emails.find((e) => e.rotulo === "Serviços e manutenção");
    expect(servicos).toBeDefined();
    expect(TEXTOS).toContain(`"${servicos!.endereco}"`);
  });

  it('o "Entrar" que a Helô cita é o botão da barra do topo da landing', () => {
    const nome = botaoCitado(/1\. Toque em (.+?), no alto da página/g);
    expect(nome).toBe("Entrar");
    expect(fonte("src/pages/landing/BarraDoTopo.tsx")).toMatch(comoRotulo(nome));
  });

  it("o botão de criar a conta que a Helô cita é o que a tela de entrar mostra", () => {
    const nome = botaoCitado(/não tem conta, toque em (.+?) e preencha/g);
    expect(fonte("src/pages/auth/LoginPage.tsx")).toMatch(comoRotulo(nome));
  });

  it('o "Abrir chamado" que a Helô cita existe nas telas do sistema', () => {
    const nome = botaoCitado(/Dentro do HelpHS, toque em (.+?)(?:,| e conte)/g);
    expect(nome).toBe("Abrir chamado");
    const telas = arquivosEm(resolve(process.cwd(), "src/pages")).filter((c) => c.endsWith(".tsx"));
    expect(telas.some((c) => comoRotulo(nome).test(readFileSync(c, "utf-8")))).toBe(true);
  });
});
