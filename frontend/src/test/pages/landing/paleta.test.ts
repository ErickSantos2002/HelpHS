import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AA, contrasteEntreCores } from "../../helpers/contraste";

/**
 * A paleta fixa da landing (`hs-*`) medida contra o piso AA.
 *
 * A varredura de contraste do repositório não vê estas classes: ela só
 * resolve os tokens do design system. Sem este arquivo, a landing não teria
 * medida nenhuma. A regra é: cada par de texto e fundo que a landing usa
 * está aqui.
 */
const CONFIG = readFileSync(resolve(process.cwd(), "tailwind.config.js"), "utf-8");

/** O hex de um token `hs-*`, lido do bloco `hs: { … }` do tailwind.config.js. */
function hs(nome: string): string {
  const bloco = CONFIG.match(/\bhs:\s*\{([^}]*)\}/);
  if (!bloco) throw new Error("bloco `hs: {…}` não achado no tailwind.config.js");
  const chave = nome.includes("-") ? `"${nome}"` : nome;
  const achado = bloco[1].match(new RegExp(`${chave}:\\s*"(#[0-9A-Fa-f]{6})"`));
  if (!achado) throw new Error(`hs-${nome} não achado`);
  return achado[1];
}

const BRANCO = "#FFFFFF";

const PARES: [string, string, string][] = [
  ["texto sobre branco", BRANCO, hs("ink")],
  ["texto sobre a seção cinza", hs("mist"), hs("ink")],
  ["texto secundário sobre branco", BRANCO, hs("muted")],
  ["texto secundário sobre a seção cinza", hs("mist"), hs("muted")],
  ["branco no topo", hs("navy"), BRANCO],
  ["branco no fim do degradê", hs("navy-2"), BRANCO],
  ["branco sobre o brilho do degradê", hs("glow"), BRANCO],
  ["segunda frase do título", hs("navy"), hs("sky")],
  ["segunda frase do título no fim do degradê", hs("navy-2"), hs("sky")],
  ["segunda frase do título sobre o brilho", hs("glow"), hs("sky")],
  ["apoio no topo e na chamada final", hs("navy"), hs("haze")],
  ["apoio no fim do degradê", hs("navy-2"), hs("haze")],
  ["apoio e checks sobre o brilho da chamada final", hs("glow"), hs("haze")],
  ["botão principal", hs("blue"), BRANCO],
  ["botão principal no hover", hs("blue-dark"), BRANCO],
  ["link sobre branco", BRANCO, hs("blue")],
  ["link e rótulo sobre a seção cinza", hs("mist"), hs("blue")],
  ["rodapé", hs("footer"), BRANCO],
  ["texto secundário do rodapé", hs("footer"), hs("line")],
  ["botão branco da chamada final", BRANCO, hs("navy")],
  ["selo de exemplo dos depoimentos", hs("aviso"), hs("aviso-texto")],
  // A janelinha da Helô: os balões da Helô usam a seção cinza e os da pessoa,
  // o botão principal (já medidos acima); os botões da fala usam o link sobre
  // branco e, no hover, o botão principal. Falta só o link no hover dentro do
  // balão cinza.
  ["link no hover dentro do balão da Helô", hs("mist"), hs("blue-dark")],
];

describe("paleta da landing", () => {
  it.each(PARES)("%s passa do AA", (_onde, fundo, texto) => {
    expect(contrasteEntreCores(fundo, texto)).toBeGreaterThanOrEqual(AA);
  });

  it("o check verde na coluna do Help passa dos 3:1 de elemento gráfico", () => {
    expect(contrasteEntreCores(hs("navy"), hs("green"))).toBeGreaterThanOrEqual(3);
  });

  it("a estrela da nota dos depoimentos passa dos 3:1 de elemento gráfico", () => {
    expect(contrasteEntreCores(BRANCO, hs("estrela"))).toBeGreaterThanOrEqual(3);
  });
});
