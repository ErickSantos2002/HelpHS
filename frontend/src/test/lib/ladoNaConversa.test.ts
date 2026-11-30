import { describe, expect, it } from "vitest";
import {
  ehDoLeitor,
  grupoDoPapel,
  grupoDoRemetente,
  ladoDaMensagem,
  type LeitorDaConversa,
} from "../../lib/ladoNaConversa";

/**
 * A regra do TaskHS #2746: o lado vem do GRUPO de quem escreveu, e não de quem
 * está logado. O defeito era o administrador ver a fala do técnico do lado do
 * cliente.
 */

type Msg = Parameters<typeof ladoDaMensagem>[0];

function msg(over: Partial<Msg> = {}): Msg {
  return {
    sender_id: "outra-pessoa",
    sender_role: "technician",
    is_ai: false,
    is_system: false,
    ...over,
  };
}

const ADMIN: LeitorDaConversa = { id: "eu-admin", papel: "admin" };
const TECNICO: LeitorDaConversa = { id: "eu-tecnico", papel: "technician" };
const CLIENTE: LeitorDaConversa = { id: "eu-cliente", papel: "client" };

describe("ladoDaMensagem — a tabela do cartão", () => {
  // [leitor, papel de quem escreveu, lado esperado]
  const casos: [string, LeitorDaConversa, string, string][] = [
    ["admin lê outro admin", ADMIN, "admin", "direita"],
    ["admin lê técnico", ADMIN, "technician", "direita"],
    ["admin lê cliente", ADMIN, "client", "esquerda"],
    ["técnico lê admin", TECNICO, "admin", "direita"],
    ["técnico lê outro técnico", TECNICO, "technician", "direita"],
    ["técnico lê cliente", TECNICO, "client", "esquerda"],
    ["cliente lê admin", CLIENTE, "admin", "esquerda"],
    ["cliente lê técnico", CLIENTE, "technician", "esquerda"],
    ["cliente lê outro cliente da conversa", CLIENTE, "client", "direita"],
  ];

  it.each(casos)("%s", (_nome, leitor, papel, esperado) => {
    expect(ladoDaMensagem(msg({ sender_role: papel }), leitor)).toBe(esperado);
  });
});

describe("ladoDaMensagem — a própria mensagem", () => {
  it("o admin vê a própria fala à direita", () => {
    expect(ladoDaMensagem(msg({ sender_id: ADMIN.id, sender_role: "admin" }), ADMIN)).toBe(
      "direita"
    );
  });

  it("o cliente vê a própria fala à direita", () => {
    expect(ladoDaMensagem(msg({ sender_id: CLIENTE.id, sender_role: "client" }), CLIENTE)).toBe(
      "direita"
    );
  });

  it("a própria fala fica à direita mesmo com o papel chegando vazio", () => {
    // Era o comportamento de antes da regra, e a regra nova não o tira.
    expect(ladoDaMensagem(msg({ sender_id: ADMIN.id, sender_role: "" }), ADMIN)).toBe("direita");
  });
});

describe("ladoDaMensagem — Helô e sistema, pelos campos próprios", () => {
  it("a Helô fica à direita para a equipe, apesar do papel vazio", () => {
    const helo = msg({ sender_id: null, sender_role: "", is_ai: true });
    expect(ladoDaMensagem(helo, ADMIN)).toBe("direita");
    expect(ladoDaMensagem(helo, TECNICO)).toBe("direita");
  });

  it("a Helô fica à esquerda para o cliente", () => {
    expect(ladoDaMensagem(msg({ sender_id: null, sender_role: "", is_ai: true }), CLIENTE)).toBe(
      "esquerda"
    );
  });

  it("a Helô é da equipe mesmo se viesse um papel de cliente", () => {
    // O `is_ai` decide antes do papel; o papel da Helô não é dado dela.
    expect(
      ladoDaMensagem(msg({ sender_id: null, sender_role: "client", is_ai: true }), CLIENTE)
    ).toBe("esquerda");
  });

  it("a mensagem de sistema fica no centro para os três", () => {
    const sistema = msg({ sender_id: null, sender_role: "", is_system: true });
    for (const leitor of [ADMIN, TECNICO, CLIENTE]) {
      expect(ladoDaMensagem(sistema, leitor)).toBe("centro");
    }
  });

  it("sistema vence a Helô e o papel: centro", () => {
    expect(ladoDaMensagem(msg({ sender_role: "admin", is_ai: true, is_system: true }), ADMIN)).toBe(
      "centro"
    );
  });
});

/**
 * Combinações que o contrato atual não produz — a Helô e o sistema gravam
 * `sender_id` nulo, e todo remetente com id tem um dos três papéis —, mas que
 * um registro antigo ou um backend futuro poderia trazer. O que se prende aqui
 * é qual campo manda quando eles discordam.
 */
describe("ladoDaMensagem — estados inconsistentes", () => {
  it("Helô com o id do leitor segue a regra da Helô, e não a da autoria", () => {
    const comMeuId = (leitor: LeitorDaConversa) =>
      msg({ sender_id: leitor.id, sender_role: "", is_ai: true });
    expect(ladoDaMensagem(comMeuId(ADMIN), ADMIN)).toBe("direita");
    expect(ladoDaMensagem(comMeuId(CLIENTE), CLIENTE)).toBe("esquerda");
  });

  it("sistema com o id do leitor fica no centro", () => {
    expect(
      ladoDaMensagem(msg({ sender_id: ADMIN.id, sender_role: "admin", is_system: true }), ADMIN)
    ).toBe("centro");
  });

  it("a própria fala fica à direita mesmo com o leitor sem papel", () => {
    // Autoria não é classificação de grupo: a fala é de quem lê, e não é
    // apresentada como da equipe nem do cliente.
    expect(
      ladoDaMensagem(msg({ sender_id: "eu", sender_role: "" }), { id: "eu", papel: undefined })
    ).toBe("direita");
  });

  it("Helô com papel de equipe continua à esquerda para o cliente", () => {
    expect(
      ladoDaMensagem(msg({ sender_id: null, sender_role: "admin", is_ai: true }), CLIENTE)
    ).toBe("esquerda");
  });

  it("mensagem humana sem remetente e sem papel vai para a esquerda", () => {
    expect(ladoDaMensagem(msg({ sender_id: null, sender_role: "" }), ADMIN)).toBe("esquerda");
    expect(ladoDaMensagem(msg({ sender_id: null, sender_role: "" }), CLIENTE)).toBe("esquerda");
  });
});

describe("ladoDaMensagem — o que não se conhece não vira equipe", () => {
  it.each(["", "supervisor", "ADMIN"])("papel de remetente %j vai para a esquerda", (papel) => {
    expect(ladoDaMensagem(msg({ sender_role: papel }), ADMIN)).toBe("esquerda");
    expect(ladoDaMensagem(msg({ sender_role: papel }), CLIENTE)).toBe("esquerda");
  });

  it("leitor sem papel vê a fala dos outros à esquerda", () => {
    const semPapel = { id: "eu", papel: undefined };
    expect(ladoDaMensagem(msg({ sender_role: "admin" }), semPapel)).toBe("esquerda");
    expect(ladoDaMensagem(msg({ sender_role: "client" }), semPapel)).toBe("esquerda");
  });

  it("dois desconhecidos não formam grupo: esquerda", () => {
    // Sem a guarda, "desconhecido" === "desconhecido" poria à direita a fala
    // de alguém que não se sabe quem é, para um leitor que não se sabe quem é.
    expect(ladoDaMensagem(msg({ sender_role: "" }), { id: "eu", papel: undefined })).toBe(
      "esquerda"
    );
    expect(ladoDaMensagem(msg({ sender_role: "supervisor" }), { id: "eu", papel: "outro" })).toBe(
      "esquerda"
    );
  });

  it("conta anonimizada segue o papel, que a anonimização não troca", () => {
    // `users.py` troca nome, e-mail e foto, e mantém o `role`.
    expect(ladoDaMensagem(msg({ sender_role: "technician" }), ADMIN)).toBe("direita");
    expect(ladoDaMensagem(msg({ sender_role: "client" }), ADMIN)).toBe("esquerda");
  });
});

describe("ehDoLeitor — autoria, e não lado", () => {
  it("é do leitor só quando o id bate", () => {
    expect(ehDoLeitor(msg({ sender_id: ADMIN.id }), ADMIN)).toBe(true);
    expect(ehDoLeitor(msg({ sender_id: "colega" }), ADMIN)).toBe(false);
  });

  it("mesmo grupo não é mesma pessoa", () => {
    // O colega fica à direita, mas a fala continua não sendo minha.
    const doColega = msg({ sender_id: "colega", sender_role: "admin" });
    expect(ladoDaMensagem(doColega, ADMIN)).toBe("direita");
    expect(ehDoLeitor(doColega, ADMIN)).toBe(false);
  });

  it("remetente nulo nunca é do leitor, nem de leitor sem id", () => {
    expect(ehDoLeitor(msg({ sender_id: null }), ADMIN)).toBe(false);
    expect(ehDoLeitor(msg({ sender_id: null }), { id: "", papel: "admin" })).toBe(false);
    expect(ehDoLeitor(msg({ sender_id: "" }), { id: "", papel: "admin" })).toBe(false);
  });
});

describe("grupos", () => {
  it("administrador e técnico são equipe; cliente é cliente", () => {
    expect(grupoDoPapel("admin")).toBe("equipe");
    expect(grupoDoPapel("technician")).toBe("equipe");
    expect(grupoDoPapel("client")).toBe("cliente");
  });

  it("vazio, nulo ou novo é desconhecido", () => {
    expect(grupoDoPapel("")).toBe("desconhecido");
    expect(grupoDoPapel(null)).toBe("desconhecido");
    expect(grupoDoPapel(undefined)).toBe("desconhecido");
    expect(grupoDoPapel("supervisor")).toBe("desconhecido");
  });

  it.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
    "chave herdada do protótipo (%s) é desconhecida, e não forma grupo",
    (papel) => {
      expect(grupoDoPapel(papel)).toBe("desconhecido");
      expect(ladoDaMensagem(msg({ sender_role: papel }), { id: "eu", papel })).toBe("esquerda");
    }
  );

  it("a Helô é equipe pelo `is_ai`", () => {
    expect(grupoDoRemetente(msg({ sender_role: "", is_ai: true }))).toBe("equipe");
  });
});
