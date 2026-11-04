import { describe, expect, it } from "vitest";

import {
  CONVERSA_VAZIA,
  comparaMensagens,
  instanteEmMicros,
  integraPaginaAnterior,
  integraPaginaDeMargem,
  integraPaginaRecente,
  mesclaMensagens,
  novaChaveDeEnvio,
  precisaDescerMais,
  type EstadoDaConversa,
} from "../../lib/conversaDoChat";
import type { ChatMessage, ChatMessageListResponse } from "../../services/chatService";

/** Um instante a `micros` µs depois de 04/11/2026 12:00, no formato do backend. */
function iso(micros: number): string {
  const base = Date.UTC(2026, 10, 4, 12) * 1000 + micros;
  const ms = Math.floor(base / 1000);
  const resto = String(base % 1_000_000).padStart(6, "0");
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, `.${resto}+00:00`);
}

function msg(id: string, micros: number, over: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    ticket_id: "t-1",
    sender_id: "outra",
    sender_name: "Bruno",
    sender_role: "technician",
    content: id,
    is_system: false,
    is_ai: false,
    read_at: null,
    created_at: iso(micros),
    library_file_id: null,
    library_file_name: null,
    library_file_mime: null,
    library_file_size: null,
    ...over,
  };
}

function pagina(
  items: ChatMessage[],
  has_more = false,
  next_before: string | null = null,
): ChatMessageListResponse {
  return { items, total: items.length, limit: 100, offset: 0, has_more, next_before };
}

const ids = (e: EstadoDaConversa) => e.mensagens.map((m) => m.id);

describe("a ordem é a do backend: (created_at em µs, id)", () => {
  it("lê os microssegundos que o Date descarta", () => {
    // O Date guarda ms: estes dois seriam o MESMO instante, e o empate cairia
    // no id — ordem diferente da do Postgres.
    expect(instanteEmMicros(iso(1_000_900))).toBeGreaterThan(instanteEmMicros(iso(1_000_100)));
    expect(instanteEmMicros(iso(1_000_900)) - instanteEmMicros(iso(1_000_100))).toBe(800);
  });

  it("dentro do mesmo milissegundo, quem decide é o µs, não o id", () => {
    const a = msg("zzz", 1_000_100);
    const b = msg("aaa", 1_000_900);
    expect(mesclaMensagens([], [b, a]).map((m) => m.id)).toEqual(["zzz", "aaa"]);
  });

  it("no mesmo instante exato, o id desempata como o uuid do Postgres", () => {
    const t = 5_000_000;
    const lista = mesclaMensagens(
      [],
      [msg("c3", t), msg("a1", t), msg("b2", t)],
    );
    expect(lista.map((m) => m.id)).toEqual(["a1", "b2", "c3"]);
    expect(comparaMensagens(msg("x", t), msg("x", t))).toBe(0);
  });

  it("aceita instante sem fração e com outro deslocamento", () => {
    expect(instanteEmMicros("2026-11-04T09:00:00-03:00")).toBe(
      instanteEmMicros("2026-11-04T12:00:00.000000+00:00"),
    );
  });
});

describe("mescla", () => {
  it("não repete mensagem, e a versão nova vence", () => {
    const velha = msg("m1", 1, { sender_avatar_url: "/velha" });
    const nova = msg("m1", 1, { sender_avatar_url: "/nova" });
    const r = mesclaMensagens([velha, msg("m2", 2)], [nova]);
    expect(r.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(r[0].sender_avatar_url).toBe("/nova");
  });

  it("mensagem que chega fora de ordem entra no lugar dela, não no fim", () => {
    const r = mesclaMensagens([msg("m1", 10), msg("m3", 30)], [msg("m2", 20)]);
    expect(r.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
  });
});

describe("integraPaginaRecente", () => {
  const carregado = (mensagens: ChatMessage[], cursor: string | null = "c-velho") => ({
    mensagens,
    cursor,
    temAnteriores: cursor !== null,
    carregado: true,
  });

  it("primeira página MESCLA com os frames que chegaram antes dela", () => {
    // O `setMessages(res.items)` de antes apagava o frame.
    const comFrame = { ...CONVERSA_VAZIA, mensagens: [msg("frame", 500)] };
    const r = integraPaginaRecente(comFrame, pagina([msg("m1", 100)], true, "c1"), null);
    expect(ids(r.estado)).toEqual(["m1", "frame"]);
    expect(r.estado).toMatchObject({ cursor: "c1", temAnteriores: true, carregado: true });
    expect(r.lacuna).toBe(false);
  });

  it("página que alcança a âncora mescla e PRESERVA o cursor das antigas", () => {
    const antes = carregado([msg("m1", 1), msg("m2", 2), msg("m3", 3)]);
    const r = integraPaginaRecente(
      antes,
      pagina([msg("m3", 3), msg("m4", 4)], true, "c-novo"),
      msg("m3", 3),
    );
    expect(ids(r.estado)).toEqual(["m1", "m2", "m3", "m4"]);
    expect(r.estado.cursor).toBe("c-velho");
    expect(r.lacuna).toBe(false);
  });

  it("sem página anterior no servidor, é contínua mesmo sem alcançar a âncora", () => {
    const r = integraPaginaRecente(carregado([msg("m1", 1)]), pagina([msg("m5", 5)]), msg("m1", 1));
    expect(r.lacuna).toBe(false);
    expect(ids(r.estado)).toEqual(["m1", "m5"]);
  });

  it("lacuna maior que a página: descarta o trecho antigo em vez de deixar buraco", () => {
    const antes = carregado([msg("m1", 1), msg("m2", 2)]);
    // Um frame do socket já reaberto, mais novo que o começo da página: fica.
    antes.mensagens.push(msg("frame", 900));
    const r = integraPaginaRecente(
      antes,
      pagina([msg("m500", 500), msg("m600", 600)], true, "c-pagina"),
      msg("m2", 2),
    );
    expect(r.lacuna).toBe(true);
    expect(ids(r.estado)).toEqual(["m500", "m600", "frame"]);
    expect(r.estado).toMatchObject({ cursor: "c-pagina", temAnteriores: true });
  });

  it("a âncora no MESMO instante do começo da página ainda é continuidade", () => {
    const t = 7_000_000;
    const r = integraPaginaRecente(
      carregado([msg("a", t)]),
      pagina([msg("a", t), msg("b", t)], true, "c"),
      msg("a", t),
    );
    expect(r.lacuna).toBe(false);
  });
});

describe("integraPaginaAnterior", () => {
  it("entra e move o cursor", () => {
    const antes = { mensagens: [msg("m3", 3)], cursor: "c3", temAnteriores: true, carregado: true };
    const r = integraPaginaAnterior(antes, pagina([msg("m1", 1), msg("m2", 2)], false), "c3");
    expect(r && ids(r)).toEqual(["m1", "m2", "m3"]);
    expect(r).toMatchObject({ cursor: null, temAnteriores: false });
  });

  it("resposta de um cursor que não é mais o da tela é descartada", () => {
    // Uma lacuna trocou a janela enquanto a página antiga vinha: colá-la
    // deixaria mensagens velhas acima de um buraco.
    const antes = { mensagens: [msg("m900", 900)], cursor: "c-novo", temAnteriores: true, carregado: true };
    expect(integraPaginaAnterior(antes, pagina([msg("m1", 1)]), "c-velho")).toBeNull();
  });
});

describe("descida de margem (gravação tardia)", () => {
  const SEG = 1_000_000;

  it("desce enquanto a página não cobre a margem antes da âncora", () => {
    const ancora = msg("a", 100 * SEG);
    // Página começa 30 s antes da âncora; margem de 90 s: falta descer.
    expect(precisaDescerMais(pagina([msg("p", 70 * SEG)], true, "c"), ancora, 90_000)).toBe(true);
    // Começa 120 s antes: cobriu.
    expect(precisaDescerMais(pagina([msg("p", -20 * SEG)], true, "c"), ancora, 90_000)).toBe(false);
  });

  it("não desce sem âncora, sem página anterior ou sem cursor", () => {
    const p = pagina([msg("p", 99 * SEG)], true, "c");
    expect(precisaDescerMais(p, null, 90_000)).toBe(false);
    expect(precisaDescerMais({ ...p, has_more: false }, msg("a", 100 * SEG), 90_000)).toBe(false);
    expect(precisaDescerMais({ ...p, next_before: null }, msg("a", 100 * SEG), 90_000)).toBe(false);
  });

  it("página de margem além da mais antiga da tela leva o cursor junto", () => {
    const antes = { mensagens: [msg("m5", 5)], cursor: "c5", temAnteriores: true, carregado: true };
    const r = integraPaginaDeMargem(antes, pagina([msg("m2", 2)], true, "c2"));
    expect(ids(r)).toEqual(["m2", "m5"]);
    expect(r.cursor).toBe("c2");
  });

  it("página de margem dentro do que a tela já tem não mexe no cursor", () => {
    const antes = { mensagens: [msg("m1", 1), msg("m5", 5)], cursor: "c1", temAnteriores: true, carregado: true };
    const r = integraPaginaDeMargem(antes, pagina([msg("tardia", 3)], true, "c3"));
    expect(ids(r)).toEqual(["m1", "tardia", "m5"]);
    expect(r.cursor).toBe("c1");
  });
});

describe("novaChaveDeEnvio", () => {
  it("é UUID v4 em texto, que é o que o backend aceita", () => {
    const chave = novaChaveDeEnvio();
    expect(chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("não repete", () => {
    const chaves = new Set(Array.from({ length: 500 }, novaChaveDeEnvio));
    expect(chaves.size).toBe(500);
  });
});
