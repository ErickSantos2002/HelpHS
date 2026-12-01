import { describe, expect, it } from "vitest";
import { fusoDoNavegador } from "../../lib/agenda";
import {
  chaveDoDiaNaConversa,
  comSeparadoresDeDia,
  dataHoraDaMensagem,
  fusoDaConversa,
  instanteParaOrdenar,
  rotuloDoDia,
} from "../../lib/dataHoraDaConversa";

// Os fusos aqui são DADOS de teste, o que o contrato mandaria em
// `expediente.fuso`: o código de produção não tem literal de fuso.
const RECIFE = "America/Recife"; // UTC−3, sem horário de verão
const TOQUIO = "Asia/Tokyo"; // UTC+9

describe("dataHoraDaMensagem", () => {
  it("escreve DD/MM/AAAA às HH:mm, no fuso pedido", () => {
    expect(dataHoraDaMensagem("2026-11-30T14:34:00Z", RECIFE)).toBe("30/11/2026 às 11:34");
  });

  it("põe zero à esquerda no dia, no mês, na hora e no minuto", () => {
    expect(dataHoraDaMensagem("2026-02-05T10:07:00Z", RECIFE)).toBe("05/02/2026 às 07:07");
  });

  it("meia-noite é 00, e não 24", () => {
    expect(dataHoraDaMensagem("2026-11-30T03:00:00Z", RECIFE)).toBe("30/11/2026 às 00:00");
  });

  it("o mesmo instante escrito com offsets diferentes dá a mesma data e hora", () => {
    const esperado = "30/11/2026 às 11:34";
    expect(dataHoraDaMensagem("2026-11-30T14:34:00Z", RECIFE)).toBe(esperado);
    expect(dataHoraDaMensagem("2026-11-30T14:34:00.000+00:00", RECIFE)).toBe(esperado);
    expect(dataHoraDaMensagem("2026-11-30T11:34:00-03:00", RECIFE)).toBe(esperado);
    expect(dataHoraDaMensagem("2026-11-30T23:34:00+09:00", RECIFE)).toBe(esperado);
  });

  it("o fuso do contrato manda, e não o da máquina", () => {
    expect(dataHoraDaMensagem("2026-11-30T14:34:00Z", TOQUIO)).toBe("30/11/2026 às 23:34");
    expect(dataHoraDaMensagem("2026-11-30T14:34:00Z", "UTC")).toBe("30/11/2026 às 14:34");
  });

  it.each([
    ["02:59 UTC", "2026-11-30T02:59:00Z", "29/11/2026 às 23:59"],
    ["03:00 UTC", "2026-11-30T03:00:00Z", "30/11/2026 às 00:00"],
    ["03:01 UTC", "2026-11-30T03:01:00Z", "30/11/2026 às 00:01"],
  ])("virada do dia em UTC−3: %s", (_rotulo, iso, esperado) => {
    expect(dataHoraDaMensagem(iso, RECIFE)).toBe(esperado);
  });

  it("virada de mês e de ano em UTC−3", () => {
    expect(dataHoraDaMensagem("2026-12-01T02:59:00Z", RECIFE)).toBe("30/11/2026 às 23:59");
    expect(dataHoraDaMensagem("2027-01-01T02:59:00Z", RECIFE)).toBe("31/12/2026 às 23:59");
    expect(dataHoraDaMensagem("2027-01-01T03:00:00Z", RECIFE)).toBe("01/01/2027 às 00:00");
  });

  it.each([null, undefined, "", "abc", "2026-13-45T99:99:99Z"])(
    "sem data válida (%s) não inventa data: devolve null",
    (iso) => {
      expect(dataHoraDaMensagem(iso, RECIFE)).toBeNull();
    }
  );
});

describe("rotuloDoDia", () => {
  it("é a data por extenso, com o ano", () => {
    expect(rotuloDoDia("2026-11-30T14:34:00Z", RECIFE)).toBe("30 de novembro de 2026");
  });

  it("usa o dia do fuso, e não o de UTC", () => {
    // 02:59 UTC do dia 1º ainda é 30 de novembro em Recife.
    expect(rotuloDoDia("2026-12-01T02:59:00Z", RECIFE)).toBe("30 de novembro de 2026");
    expect(rotuloDoDia("2027-01-01T03:00:00Z", RECIFE)).toBe("1 de janeiro de 2027");
  });

  it('nunca é relativo: o dia de hoje sai por extenso, e não como "Hoje"', () => {
    const agora = new Date().toISOString();
    const rotulo = rotuloDoDia(agora, RECIFE);
    expect(rotulo).not.toMatch(/hoje|ontem/i);
    expect(rotulo).toMatch(/^\d{1,2} de [a-zç]+ de \d{4}$/);
  });

  it("sem data válida, null", () => {
    expect(rotuloDoDia("não é data", RECIFE)).toBeNull();
  });
});

describe("chaveDoDiaNaConversa", () => {
  it.each([
    ["2026-11-30T02:59:00Z", "2026-11-29"],
    ["2026-11-30T03:00:00Z", "2026-11-30"],
    ["2026-11-30T03:01:00Z", "2026-11-30"],
  ])("%s é o dia %s em UTC−3", (iso, dia) => {
    expect(chaveDoDiaNaConversa(iso, RECIFE)).toBe(dia);
  });

  it("o mesmo instante cai em dias diferentes conforme o fuso", () => {
    expect(chaveDoDiaNaConversa("2026-11-30T16:00:00Z", RECIFE)).toBe("2026-11-30");
    expect(chaveDoDiaNaConversa("2026-11-30T16:00:00Z", TOQUIO)).toBe("2026-12-01");
  });

  it("sem data válida, null", () => {
    expect(chaveDoDiaNaConversa(undefined, RECIFE)).toBeNull();
  });
});

describe("fusoDaConversa", () => {
  it("usa o fuso que veio no contrato", () => {
    expect(fusoDaConversa(RECIFE)).toBe(RECIFE);
    expect(fusoDaConversa(TOQUIO)).toBe(TOQUIO);
  });

  it.each([null, undefined, "", "   "])("sem fuso (%s), cai no do navegador", (fuso) => {
    expect(fusoDaConversa(fuso)).toBe(fusoDoNavegador());
  });

  it("fuso que o navegador não conhece também cai no do navegador, sem quebrar", () => {
    expect(fusoDaConversa("Marte/Olympus_Mons")).toBe(fusoDoNavegador());
  });
});

// ── Separadores ───────────────────────────────────────────────

interface Item {
  id: string;
  em: string | null;
}

const item = (id: string, em: string | null): Item => ({ id, em });

/** A sequência como texto: "[30/11]" é separador, o resto é o id do item. */
function sequencia(itens: Item[], fuso = RECIFE): string[] {
  return comSeparadoresDeDia(itens, (i) => i.em, fuso).map((x) =>
    "tipo" in x ? `[${x.rotulo}]` : x.id
  );
}

describe("comSeparadoresDeDia", () => {
  it("conversa vazia: nada", () => {
    expect(sequencia([])).toEqual([]);
  });

  it("uma mensagem: um separador antes dela", () => {
    expect(sequencia([item("a", "2026-11-30T14:00:00Z")])).toEqual([
      "[30 de novembro de 2026]",
      "a",
    ]);
  });

  it("várias no mesmo dia: um separador só", () => {
    expect(
      sequencia([
        item("a", "2026-11-30T03:00:00Z"),
        item("b", "2026-11-30T14:00:00Z"),
        item("c", "2026-12-01T02:59:00Z"),
      ])
    ).toEqual(["[30 de novembro de 2026]", "a", "b", "c"]);
  });

  it("dias diferentes: um separador em cada virada, inclusive de mês e de ano", () => {
    expect(
      sequencia([
        item("a", "2026-11-30T14:00:00Z"),
        item("b", "2026-12-01T03:00:00Z"),
        item("c", "2026-12-31T20:00:00Z"),
        item("d", "2027-01-01T03:00:00Z"),
      ])
    ).toEqual([
      "[30 de novembro de 2026]",
      "a",
      "[1 de dezembro de 2026]",
      "b",
      "[31 de dezembro de 2026]",
      "c",
      "[1 de janeiro de 2027]",
      "d",
    ]);
  });

  it("horários idênticos não repetem separador", () => {
    expect(
      sequencia([item("a", "2026-11-30T14:00:00Z"), item("b", "2026-11-30T14:00:00Z")])
    ).toEqual(["[30 de novembro de 2026]", "a", "b"]);
  });

  it("o dia é o do fuso da conversa, e não o de UTC", () => {
    // Em UTC as duas são de 1º de dezembro; em Recife, a primeira é do dia 30.
    const itens = [item("a", "2026-12-01T02:30:00Z"), item("b", "2026-12-01T04:00:00Z")];
    expect(sequencia(itens, RECIFE)).toEqual([
      "[30 de novembro de 2026]",
      "a",
      "[1 de dezembro de 2026]",
      "b",
    ]);
    expect(sequencia(itens, "UTC")).toEqual(["[1 de dezembro de 2026]", "a", "b"]);
  });

  it("item sem data válida não abre nem fecha dia, e fica onde está", () => {
    expect(
      sequencia([
        item("a", "2026-11-30T14:00:00Z"),
        item("x", null),
        item("y", "lixo"),
        item("b", "2026-11-30T15:00:00Z"),
      ])
    ).toEqual(["[30 de novembro de 2026]", "a", "x", "y", "b"]);
  });

  it("não reordena: lê a ordem que recebeu", () => {
    // Quem ordena é o painel; aqui a ordem que chegou é a que sai.
    expect(
      sequencia([item("b", "2026-11-30T15:00:00Z"), item("a", "2026-11-30T14:00:00Z")])
    ).toEqual(["[30 de novembro de 2026]", "b", "a"]);
  });
});

describe("instanteParaOrdenar", () => {
  it("data válida: o instante em milissegundos", () => {
    expect(instanteParaOrdenar("2026-11-30T14:00:00Z")).toBe(Date.UTC(2026, 10, 30, 14));
  });

  it.each([null, undefined, "", "lixo"])("sem data válida (%s): vai para o fim", (iso) => {
    expect(instanteParaOrdenar(iso)).toBe(Number.POSITIVE_INFINITY);
  });

  it("ordenar com ele mantém os dias em ordem com um item inválido no meio", () => {
    const itens = [
      item("d", "2026-12-01T14:00:00Z"),
      item("x", "lixo"),
      item("a", "2026-11-30T14:00:00Z"),
    ];
    const ordenados = [...itens].sort(
      (p, q) => instanteParaOrdenar(p.em) - instanteParaOrdenar(q.em)
    );
    expect(sequencia(ordenados)).toEqual([
      "[30 de novembro de 2026]",
      "a",
      "[1 de dezembro de 2026]",
      "d",
      "x",
    ]);
  });
});

describe("formatadores por fuso", () => {
  it("alternar fusos não mistura um com o outro", () => {
    const iso = "2026-11-30T16:00:00Z";
    expect(dataHoraDaMensagem(iso, RECIFE)).toBe("30/11/2026 às 13:00");
    expect(dataHoraDaMensagem(iso, TOQUIO)).toBe("01/12/2026 às 01:00");
    expect(rotuloDoDia(iso, TOQUIO)).toBe("1 de dezembro de 2026");
    expect(rotuloDoDia(iso, RECIFE)).toBe("30 de novembro de 2026");
    expect(dataHoraDaMensagem(iso, RECIFE)).toBe("30/11/2026 às 13:00");
  });

  it("o fuso do contrato com espaços em volta ainda vale", () => {
    expect(fusoDaConversa(" America/Recife ")).toBe(RECIFE);
  });
});
