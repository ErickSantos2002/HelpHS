import { describe, expect, it } from "vitest";
import { nomeCurto, primeiroNome } from "../../lib/nome";

describe("nomeCurto", () => {
  it("fica com o primeiro e o segundo nome", () => {
    expect(nomeCurto("Emanuele Stefane Rodrigues Sant'Ana")).toBe("Emanuele Stefane");
  });

  it("pula as partículas entre os nomes", () => {
    expect(nomeCurto("Maria da Silva")).toBe("Maria Silva");
    expect(nomeCurto("João dos Santos Souza")).toBe("João Santos");
    expect(nomeCurto("Ana De Souza")).toBe("Ana Souza");
  });

  it("nome de uma palavra só fica como está", () => {
    expect(nomeCurto("Gabriel")).toBe("Gabriel");
  });

  it("espaços sobrando não viram nome", () => {
    expect(nomeCurto("  Gabriel   Moura  ")).toBe("Gabriel Moura");
  });

  it("conta anonimizada mantém o código que a distingue das outras", () => {
    expect(nomeCurto("Usuário Anonimizado 1a2b3c4d")).toBe("Usuário Anonimizado 1a2b3c4d");
  });

  it("sem nome, devolve vazio", () => {
    expect(nomeCurto("")).toBe("");
    expect(nomeCurto(null)).toBe("");
    expect(nomeCurto(undefined)).toBe("");
  });
});

describe("primeiroNome", () => {
  it("fica só com o primeiro nome", () => {
    expect(primeiroNome("Emanuele Stefane Rodrigues")).toBe("Emanuele");
    expect(primeiroNome("  Gabriel Moura")).toBe("Gabriel");
  });

  it("sem nome, devolve vazio", () => {
    expect(primeiroNome(null)).toBe("");
  });
});
