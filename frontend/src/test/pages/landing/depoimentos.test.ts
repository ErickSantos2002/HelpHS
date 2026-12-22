import { describe, expect, it } from "vitest";
import {
  depoimentosParaExibir,
  ehAmbienteDeTeste,
  type Depoimento,
} from "../../../pages/landing/depoimentos";

/**
 * Depoimento inventado na produção seria propaganda enganosa (CDC, CONAR),
 * e ainda ficaria colado nos logos reais. A regra testa "é homologação ou
 * máquina local", e nunca "é produção". Se a produção mudar de domínio, os
 * exemplos continuam fora: a regra falha para o lado seguro.
 */
const REAL: Depoimento = {
  texto: "Resolveram no mesmo dia.",
  nome: "Fulana",
  cargo: "Coordenadora",
  empresa: "Empresa X",
};
const EXEMPLO: Depoimento = {
  texto: "Texto de exemplo.",
  nome: "Nome do cliente",
  cargo: "Cargo",
  empresa: "Empresa",
};

describe("ehAmbienteDeTeste", () => {
  it.each([
    ["homo-helphs.healthsafetytech.com", true],
    ["HOMO-HELPHS.healthsafetytech.com", true],
    ["localhost", true],
    ["127.0.0.1", true],
    ["helphs.healthsafetytech.com", false],
    ["helphs-homo.healthsafetytech.com", false],
    ["localhost.exemplo.com", false],
    ["help.outrodominio.com.br", false],
    ["", false],
  ])("%s → %s", (host, esperado) => {
    expect(ehAmbienteDeTeste(host)).toBe(esperado);
  });
});

describe("depoimentosParaExibir", () => {
  it.each([
    ["homo-helphs.healthsafetytech.com", [], { itens: [EXEMPLO], exemplo: true }],
    ["homo-helphs.healthsafetytech.com", [REAL], { itens: [REAL], exemplo: false }],
    ["localhost", [], { itens: [EXEMPLO], exemplo: true }],
    ["localhost", [REAL], { itens: [REAL], exemplo: false }],
    ["helphs.healthsafetytech.com", [], null],
    ["helphs.healthsafetytech.com", [REAL], { itens: [REAL], exemplo: false }],
    ["help.outrodominio.com.br", [], null],
    ["help.outrodominio.com.br", [REAL], { itens: [REAL], exemplo: false }],
  ] as [string, Depoimento[], ReturnType<typeof depoimentosParaExibir>][])(
    "%s com %j → %j",
    (host, reais, esperado) => {
      expect(depoimentosParaExibir(host, reais, [EXEMPLO])).toEqual(esperado);
    },
  );
});
