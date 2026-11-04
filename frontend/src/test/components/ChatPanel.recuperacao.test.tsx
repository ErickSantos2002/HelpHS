/**
 * F1-B-04b — o chat contra um servidor que se comporta como o de verdade.
 *
 * O `ServidorFalso` abaixo implementa a semântica do `list_messages` do
 * backend (F1-B-04a): as `limit` mais recentes, `before` cortando em
 * `(created_at, id)`, `has_more` e `next_before`. Ele ordena por conta própria,
 * comparando o texto ISO — que, com o formato fixo do backend, é a ordem
 * cronológica — e NÃO usa `comparaMensagens`: se usasse, um defeito na ordem
 * da tela passaria aqui porque o servidor erraria igual.
 *
 * "Gravar" no servidor é o commit: a mensagem passa a aparecer no histórico.
 * Isso deixa reproduzir o caso que importa — uma mensagem com `created_at`
 * ANTIGO que só fica visível depois (o carimbo sai antes da Helô e do commit).
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Vários casos desenham de 100 a 300 bolhas: 1,7 a 2,8 s isolados, e o padrão
 * de 5 s do Vitest estourou em casos diferentes a cada rodada da suíte
 * completa (04/11/2026) — carga da máquina, não defeito. O limite maior é do
 * arquivo, como no ReportsPage.test.tsx, para o motivo ficar num lugar só.
 */
vi.setConfig({ testTimeout: 20000 });

vi.mock("../../services/chatService", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../services/chatService")>();
  return {
    buildWsUrl: (id: string) => `ws://teste/${id}`,
    getChatMessages: vi.fn(),
    improveMessage: vi.fn(),
    normalizaMensagem: real.normalizaMensagem,
    suggestReply: vi.fn(),
    summarizeConversation: vi.fn(),
    sendMessageWithLibraryFile: vi.fn(),
  };
});
vi.mock("../../services/libraryService", () => ({
  getLibraryFiles: vi.fn(),
  getLibraryFileUrl: vi.fn(),
}));
vi.mock("../../services/quickReplyService", () => ({
  listQuickReplies: vi.fn().mockResolvedValue([]),
  matchQuickReplies: () => [],
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from "sonner";
import { ChatPanel } from "../../components/chat/ChatPanel";
import {
  getChatMessages,
  sendMessageWithLibraryFile,
  type ChatMessage,
  type ChatMessageListResponse,
} from "../../services/chatService";
import { ESPERA_DA_CONFIRMACAO_MS } from "../../lib/useConversaDoChat";

// ── Relógio das mensagens ─────────────────────────────────────────────

const SEG = 1_000_000;

/** Instante a `micros` µs de 04/11/2026 12:00 UTC, no formato do backend. */
function iso(micros: number): string {
  const base = Date.UTC(2026, 10, 4, 12) * 1000 + micros;
  const resto = String(base % 1_000_000).padStart(6, "0");
  return new Date(Math.floor(base / 1000)).toISOString().replace(/\.\d{3}Z$/, `.${resto}+00:00`);
}

/** A mensagem `n`, de outra pessoa, carimbada `n` × `passo` depois do início. */
function m(n: number, over: Partial<ChatMessage> = {}, passo = SEG): ChatMessage {
  return {
    id: `m-${String(n).padStart(5, "0")}`,
    ticket_id: "t-1",
    sender_id: "outra-pessoa",
    sender_name: "Bruno Lima",
    sender_role: "technician",
    content: `msg ${n}`,
    is_system: false,
    is_ai: false,
    read_at: null,
    created_at: iso(n * passo),
    library_file_id: null,
    library_file_name: null,
    library_file_mime: null,
    library_file_size: null,
    ...over,
  };
}

// ── Servidor falso ────────────────────────────────────────────────────

class ServidorFalso {
  gravadas: ChatMessage[] = [];
  pedidos: Array<{ before?: string }> = [];
  /** Liga para a próxima leitura falhar (queda da API, 502…). */
  falhas = 0;

  grava(...msgs: ChatMessage[]) {
    this.gravadas.push(...msgs);
  }

  private static ordem(a: ChatMessage, b: ChatMessage) {
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  pagina(ticket: string, params: { limit?: number; before?: string }): ChatMessageListResponse {
    this.pedidos.push({ before: params.before });
    if (this.falhas > 0) {
      this.falhas -= 1;
      throw new Error("API fora");
    }
    const limite = params.limit ?? 100;
    let todas = this.gravadas.filter((x) => x.ticket_id === ticket).sort(ServidorFalso.ordem);
    if (params.before) {
      const [t, id] = params.before.split("|");
      const corte = { created_at: t, id } as ChatMessage;
      todas = todas.filter((x) => ServidorFalso.ordem(x, corte) < 0);
    }
    const lote = todas.slice(-(limite + 1));
    const has_more = lote.length > limite;
    const items = has_more ? lote.slice(1) : lote;
    return {
      items: structuredClone(items),
      total: this.gravadas.length,
      limit: limite,
      offset: 0,
      has_more,
      next_before: has_more ? `${items[0].created_at}|${items[0].id}` : null,
    };
  }
}

let servidor: ServidorFalso;
/** Atraso por pedido, em ordem: permite que uma resposta chegue DEPOIS da outra. */
let atrasos: number[] = [];

function ligaServidor() {
  vi.mocked(getChatMessages).mockImplementation(async (ticket, params = {}) => {
    // O retrato é tirado NA HORA do pedido, e entregue depois: é isso que faz
    // uma resposta atrasada ser também uma resposta velha.
    const espera = atrasos.shift() ?? 0;
    const resposta = servidor.pagina(ticket, params);
    if (espera > 0) await new Promise((r) => setTimeout(r, espera));
    return resposta;
  });
}

// ── Socket falso ──────────────────────────────────────────────────────

const sockets: SocketFalso[] = [];

class SocketFalso {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = SocketFalso.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  enviados: Array<{ content: string; client_message_id?: string }> = [];
  fechadoPeloCliente = false;
  url: string;
  constructor(url: string) {
    this.url = url;
    sockets.push(this);
  }
  /** O cliente fechando (desmonte). */
  close(code = 1000) {
    this.fechadoPeloCliente = true;
    this.readyState = SocketFalso.CLOSED;
    this.onclose?.({ code });
  }
  send(payload: string) {
    this.enviados.push(JSON.parse(payload));
  }
}

const ultimo = () => sockets[sockets.length - 1];

/** Deixa as promessas encadeadas andarem — vários degraus de `await`. */
async function drena() {
  await act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}

async function abre(ws = ultimo()) {
  await act(async () => {
    ws.readyState = SocketFalso.OPEN;
    ws.onopen?.();
  });
  await drena();
}

/** O servidor derrubando a conexão (ou a rede caindo). */
async function cai(ws = ultimo(), code = 1006) {
  await act(async () => {
    ws.readyState = SocketFalso.CLOSED;
    ws.onclose?.({ code });
  });
  await drena();
}

async function quadro(payload: unknown, ws = ultimo()) {
  await act(async () => {
    ws.onmessage?.({ data: JSON.stringify(payload) });
  });
  await drena();
}

async function passa(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
  await drena();
}

/** Os números das mensagens na tela, na ordem em que aparecem. */
function naTela(): number[] {
  // O texto PRÓPRIO da bolha casa; o `textContent` inclui o anexo dentro dela.
  return screen
    .queryAllByText(/^msg \d+$/)
    .map((el) => Number(/^msg (\d+)/.exec(el.textContent ?? "")![1]));
}

const intervalo = (de: number, ate: number) =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

async function montar(props: Partial<Parameters<typeof ChatPanel>[0]> = {}) {
  const r = render(<ChatPanel ticketId="t-1" currentUserId="u-1" {...props} />);
  await drena();
  return r;
}

async function carregaTodasAsAnteriores() {
  for (let i = 0; i < 20; i++) {
    const botao = screen.queryByRole("button", { name: "Carregar mensagens anteriores" });
    if (!botao) return;
    await act(async () => {
      fireEvent.click(botao);
    });
    await drena();
  }
  throw new Error("o botão de anteriores não sumiu");
}

beforeEach(() => {
  sockets.length = 0;
  atrasos = [];
  servidor = new ServidorFalso();
  ligaServidor();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("WebSocket", SocketFalso);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// ── Histórico e paginação ─────────────────────────────────────────────

describe("histórico por cursor", () => {
  it("150 mensagens: abre nas 100 MAIS RECENTES, e as anteriores vêm pelo botão", async () => {
    servidor.grava(...intervalo(1, 150).map((n) => m(n)));
    await montar();

    expect(naTela()).toEqual(intervalo(51, 150));

    await carregaTodasAsAnteriores();

    expect(naTela()).toEqual(intervalo(1, 150));
    // O segundo pedido foi pelo cursor que o servidor deu, não por offset.
    const comCursor = servidor.pedidos.filter((p) => p.before);
    expect(comCursor).toHaveLength(1);
    expect(comCursor[0].before).toBe(`${m(51).created_at}|${m(51).id}`);
  });

  it("150 mensagens no MESMO instante: o id desempata e nenhuma repete ou falta", async () => {
    const mesmo = iso(SEG);
    servidor.grava(...intervalo(1, 150).map((n) => m(n, { created_at: mesmo })));
    await montar();
    await carregaTodasAsAnteriores();

    expect(naTela()).toEqual(intervalo(1, 150));
  });

  it("sem mais nada antes, o botão nem aparece", async () => {
    servidor.grava(m(1), m(2));
    await montar();
    expect(screen.queryByRole("button", { name: "Carregar mensagens anteriores" })).toBeNull();
  });

  it("falha ao carregar anteriores avisa e mantém o botão para tentar de novo", async () => {
    servidor.grava(...intervalo(1, 120).map((n) => m(n)));
    await montar();
    servidor.falhas = 1;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Carregar mensagens anteriores" }));
    });
    await drena();

    expect(toast.error).toHaveBeenCalled();
    expect(naTela()).toEqual(intervalo(21, 120));
    await carregaTodasAsAnteriores();
    expect(naTela()).toEqual(intervalo(1, 120));
  });
});

// ── Corrida REST × WebSocket ──────────────────────────────────────────

describe("corrida entre o histórico e o socket", () => {
  it("o frame que chega ANTES do histórico não é apagado por ele", async () => {
    servidor.grava(m(1), m(2));
    atrasos = [500, 500]; // os dois GET (montagem e abertura) demoram
    await montar();
    await abre();
    await quadro({ type: "message", data: m(3) });
    expect(naTela()).toEqual([3]);

    await passa(500);
    expect(naTela()).toEqual([1, 2, 3]);
  });

  it("a resposta ATRASADA da montagem não sobrescreve a da abertura", async () => {
    servidor.grava(m(1));
    // Montagem: 2 s. Abertura: na hora. A da montagem é mais velha.
    atrasos = [2000, 0];
    await montar();
    servidor.grava(m(2));
    await abre();
    expect(naTela()).toEqual([1, 2]);

    await passa(2000);
    expect(naTela()).toEqual([1, 2]);
  });

  it("frame repetido (o mesmo id pelo socket e pelo histórico) aparece uma vez", async () => {
    servidor.grava(m(1), m(2));
    await montar();
    await abre();
    await quadro({ type: "message", data: m(2) });
    await quadro({ type: "message", data: m(2) });
    expect(naTela()).toEqual([1, 2]);
  });

  it("frame de outro chamado não entra na conversa", async () => {
    await montar();
    await abre();
    await quadro({ type: "message", data: m(9, { ticket_id: "t-outro" }) });
    expect(naTela()).toEqual([]);
  });
});

// ── Recuperação depois da queda ───────────────────────────────────────

describe("reconexão e recuperação", () => {
  it("o que foi gravado durante a queda aparece depois de reconectar", async () => {
    servidor.grava(...intervalo(1, 10).map((n) => m(n)));
    await montar();
    await abre();
    await cai();
    expect(screen.getByText("reconectando…")).toBeInTheDocument();

    servidor.grava(...intervalo(11, 15).map((n) => m(n)));
    await passa(1000);
    expect(sockets).toHaveLength(2);
    await abre();

    expect(naTela()).toEqual(intervalo(1, 15));
    expect(screen.getByText("ao vivo")).toBeInTheDocument();
  });

  it("a espera cresce a cada queda seguida e volta ao começo depois de abrir", async () => {
    await montar();
    await cai();
    await passa(999);
    expect(sockets).toHaveLength(1);
    await passa(1);
    expect(sockets).toHaveLength(2);

    await cai();
    await passa(1999);
    expect(sockets).toHaveLength(2);
    await passa(1);
    expect(sockets).toHaveLength(3);

    await abre();
    await cai();
    await passa(1000);
    expect(sockets).toHaveLength(4);
  });

  it("a rede voltando reconecta sem esperar o fim da espera", async () => {
    await montar();
    await cai();
    await cai(); // segunda queda já sem socket aberto: ignorada
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(sockets).toHaveLength(2);
    // E a espera que estava correndo morreu junto: não nasce um terceiro.
    await passa(60_000);
    expect(sockets).toHaveLength(2);
  });

  it("evento atrasado do socket ANTERIOR do mesmo chamado é ignorado", async () => {
    // O socket que caiu ainda pode disparar `onclose`/`onmessage` depois de o
    // substituto abrir. Sem a guarda, o fechamento velho derrubaria o estado
    // para "reconectando…" e agendaria uma segunda conexão em paralelo.
    await montar();
    const velho = ultimo();
    await abre(velho);
    await cai(velho);
    await passa(1000);
    await abre();

    await cai(velho);
    await passa(60_000);

    expect(sockets).toHaveLength(2);
    expect(screen.getByText("ao vivo")).toBeInTheDocument();
  });

  it("lacuna MAIOR que uma página: troca a janela em vez de deixar buraco", async () => {
    servidor.grava(...intervalo(1, 10).map((n) => m(n)));
    await montar();
    await abre();
    await cai();

    servidor.grava(...intervalo(11, 260).map((n) => m(n)));
    await passa(1000);
    await abre();

    // Mesclar daria [1..10, 161..260]: parece inteira e falta 150 no meio.
    expect(naTela()).toEqual(intervalo(161, 260));

    await carregaTodasAsAnteriores();
    expect(naTela()).toEqual(intervalo(1, 260));
  });

  it("queda prolongada, com várias tentativas, recupera tudo na primeira que abre", async () => {
    servidor.grava(...intervalo(1, 5).map((n) => m(n)));
    await montar();
    await abre();
    await cai();
    // Cinco tentativas que falham antes de abrir (1+2+4+8+16 s).
    for (const espera of [1000, 2000, 4000, 8000, 16000]) {
      servidor.grava(m(servidor.gravadas.length + 1));
      await passa(espera);
      await cai();
    }
    servidor.grava(m(11), m(12));
    await passa(30_000);
    await abre();

    expect(naTela()).toEqual(intervalo(1, 12));
  });

  it("conexão que cai ANTES de a releitura terminar não esconde a lacuna", async () => {
    // A âncora não pode avançar pelos frames de uma conexão não sincronizada:
    // eles são mais novos que o buraco.
    servidor.grava(...intervalo(1, 10).map((n) => m(n)));
    await montar();
    await abre();
    await cai();

    servidor.grava(...intervalo(11, 300).map((n) => m(n)));
    atrasos = [5000]; // a releitura da segunda conexão demora
    await passa(1000);
    await abre();
    await quadro({ type: "message", data: m(301) });
    servidor.grava(m(301));
    await cai(); // cai antes de a releitura voltar

    await passa(2000);
    await abre(); // terceira conexão: releitura na hora
    await passa(5000); // a da segunda chega velha e é descartada

    expect(naTela()).toEqual(intervalo(202, 301));
    await carregaTodasAsAnteriores();
    expect(naTela()).toEqual(intervalo(1, 301));
  });

  it("releitura que falha vira aviso escrito, e 'Tentar de novo' recupera", async () => {
    servidor.grava(m(1));
    await montar();
    await abre();
    await cai();
    servidor.grava(m(2));
    servidor.falhas = 1;
    await passa(1000);
    await abre();

    const aviso = screen.getByText(/Não foi possível atualizar a conversa/);
    // FORA da lista rolável: dentro dela, ficava no topo, fora da vista de quem
    // está no fim da conversa (conferência visual de 04/11/2026).
    expect(screen.getByTestId("lista-do-chat").contains(aviso)).toBe(false);
    expect(naTela()).toEqual([1]);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    });
    await drena();
    expect(naTela()).toEqual([1, 2]);
    expect(screen.queryByText(/Não foi possível atualizar a conversa/)).toBeNull();
  });

  it("histórico que falha na montagem se recupera quando o socket abre", async () => {
    servidor.grava(m(1));
    servidor.falhas = 1;
    await montar();
    expect(screen.getByText("Não foi possível carregar o histórico.")).toBeInTheDocument();
    await abre();
    expect(naTela()).toEqual([1]);
    expect(screen.queryByText("Não foi possível carregar o histórico.")).toBeNull();
  });
});

// ── Mensagens fora de ordem (o ponto de controle da F1-B-04b) ─────────

describe("mensagem com created_at antigo e commit posterior", () => {
  it("com o socket aberto, o frame dela entra no LUGAR dela, não no fim", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    // Carimbada em 15,5 s e só comitada agora (a Helô demorou).
    const tardia = m(0, { id: "tardia", content: "msg 1550", created_at: iso(15.5 * SEG) });
    servidor.grava(tardia);
    await quadro({ type: "message", data: tardia });

    expect(naTela()).toEqual([...intervalo(1, 15), 1550, ...intervalo(16, 20)]);
  });

  it("comitada DURANTE a queda e dentro da página recente: a releitura a traz", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    await cai();
    servidor.grava(m(0, { id: "tardia", content: "msg 1550", created_at: iso(15.5 * SEG) }));
    servidor.grava(m(21));
    await passa(1000);
    await abre();

    expect(naTela()).toEqual([...intervalo(1, 15), 1550, ...intervalo(16, 21)]);
  });

  it("conversa movimentada: a descida de margem traz a tardia de páginas atrás", async () => {
    // 300 mensagens em 60 s (uma a cada 0,2 s). A tardia é carimbada aos 10 s,
    // 50 s antes da âncora — dentro da margem de 90 s, três páginas atrás.
    const passo = 0.2 * SEG;
    servidor.grava(...intervalo(1, 300).map((n) => m(n, {}, passo)));
    await montar();
    await carregaTodasAsAnteriores();
    await abre();
    await cai();
    servidor.grava(m(0, { id: "tardia", content: "msg 9999", created_at: iso(10 * SEG + 1) }));
    await passa(1000);
    await abre();

    expect(naTela()).toEqual([...intervalo(1, 50), 9999, ...intervalo(51, 300)]);
  });

  it("LACUNA CONHECIDA: tardia além da margem, no trecho já carregado, NÃO é recuperada", async () => {
    // O que este caso prova é o LIMITE, e ele fica verde enquanto o limite
    // existir. 150 mensagens a 1 s; a tardia é carimbada aos 40 s — 110 s antes
    // da âncora (150 s), fora da margem de 90 s — e comita durante a queda. Ela
    // está atrás da página relida e dentro do trecho que a tela já mostrava.
    // Só um recarregamento a traz. Fechar isto pede sequência por chamado no
    // backend (relatório da F1-B-04b).
    servidor.grava(...intervalo(1, 150).map((n) => m(n)));
    await montar();
    await carregaTodasAsAnteriores();
    await abre();
    await cai();
    servidor.grava(m(0, { id: "tardia", content: "msg 4050", created_at: iso(40.5 * SEG) }));
    await passa(1000);
    await abre();

    expect(naTela()).not.toContain(4050);
    expect(naTela()).toEqual(intervalo(1, 150));
  });
});

// ── Envio confirmado e não confirmado ─────────────────────────────────

function campo() {
  return screen.getByPlaceholderText(/Escreva uma mensagem/) as HTMLTextAreaElement;
}

async function escreveEEnvia(texto: string) {
  fireEvent.change(campo(), { target: { value: texto } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
  });
  await drena();
}

const minha = (chave: string, over: Partial<ChatMessage> = {}) =>
  m(500, {
    id: "minha",
    sender_id: "u-1",
    content: "msg 500",
    client_message_id: chave,
    ...over,
  });

describe("envio com client_message_id", () => {
  it("sai com chave, o campo TRAVA com o texto, e só esvazia no ack", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");

    const enviado = ultimo().enviados[0];
    expect(enviado.content).toBe("msg 500");
    expect(enviado.client_message_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(campo().value).toBe("msg 500");
    expect(campo().readOnly).toBe(true);

    await quadro({
      type: "ack",
      client_message_id: enviado.client_message_id,
      duplicate: false,
      data: minha(enviado.client_message_id!),
    });
    expect(campo().value).toBe("");
    expect(campo().readOnly).toBe(false);
    expect(naTela()).toEqual([500]);
  });

  it("o eco na sala com a minha chave também confirma, mesmo sem o ack", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await quadro({ type: "message", data: minha(chave) });
    expect(campo().value).toBe("");
  });

  it("a mesma chave vinda de OUTRA pessoa não confirma o meu envio", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await quadro({ type: "message", data: minha(chave, { sender_id: "intruso" }) });
    expect(campo().value).toBe("msg 500");
    expect(campo().readOnly).toBe(true);
  });

  it("queda sem confirmação: o rascunho fica, destrava e diz que não foi confirmado", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    await cai();

    expect(campo().value).toBe("msg 500");
    expect(campo().readOnly).toBe(false);
    expect(screen.getByText(/Envio não confirmado/)).toBeInTheDocument();
  });

  it("perdeu o ack mas GRAVOU: a releitura acha a chave e limpa o rascunho", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    servidor.grava(minha(chave)); // comitou; o ack é que se perdeu
    await cai();
    await passa(1000);
    await abre();

    expect(campo().value).toBe("");
    expect(naTela()).toEqual([500]);
    expect(screen.queryByText(/Envio não confirmado/)).toBeNull();
  });

  it("perdeu o ack e NÃO gravou: reenviar usa a MESMA chave, e o duplicate aparece uma vez", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await cai();
    await passa(1000);
    await abre();
    expect(campo().value).toBe("msg 500");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });
    expect(ultimo().enviados[0].client_message_id).toBe(chave);

    await quadro({ type: "message", data: minha(chave) });
    await quadro({ type: "ack", client_message_id: chave, duplicate: true, data: minha(chave) });
    expect(naTela()).toEqual([500]);
    expect(campo().value).toBe("");
  });

  it("texto mudado depois da falha sai com chave NOVA", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await cai();
    await passa(1000);
    await abre();
    await escreveEEnvia("outro texto");
    expect(ultimo().enviados[0].client_message_id).not.toBe(chave);
  });

  it("sem ack no prazo, destrava e mantém o rascunho; ack tardio ainda confirma", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;

    await passa(ESPERA_DA_CONFIRMACAO_MS - 1);
    expect(campo().readOnly).toBe(true);
    await passa(1);
    expect(campo().readOnly).toBe(false);
    expect(screen.getByText(/Envio não confirmado/)).toBeInTheDocument();

    await quadro({ type: "ack", client_message_id: chave, duplicate: false, data: minha(chave) });
    expect(campo().value).toBe("");
  });

  it("erro do servidor com a chave do envio destrava, avisa e mantém o texto", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await quadro({ type: "error", detail: "Mensagem longa demais", client_message_id: chave });

    expect(toast.error).toHaveBeenCalledWith("Mensagem longa demais");
    expect(campo().value).toBe("msg 500");
    expect(campo().readOnly).toBe(false);
    // A recusa pode ser da própria chave: o próximo envio nasce com outra.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });
    expect(ultimo().enviados[1].client_message_id).not.toBe(chave);
  });

  it("texto editado enquanto não confirmado não é apagado pela confirmação tardia", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    const chave = ultimo().enviados[0].client_message_id!;
    await passa(ESPERA_DA_CONFIRMACAO_MS);
    fireEvent.change(campo(), { target: { value: "msg 500 e mais" } });
    await quadro({ type: "ack", client_message_id: chave, duplicate: false, data: minha(chave) });
    expect(campo().value).toBe("msg 500 e mais");
  });
});

// ── Encerramentos definitivos ─────────────────────────────────────────

describe("recusas do servidor não reconectam", () => {
  it.each([
    [4004, "Este chamado não está disponível para você."],
    [4003, "Este chamado não está disponível para você."],
  ])("%i: para de tentar e diz por quê", async (codigo, fala) => {
    await montar();
    await cai(ultimo(), codigo);
    await passa(60_000);

    expect(sockets).toHaveLength(1);
    expect(screen.getByText(fala)).toBeInTheDocument();
    expect(campo()).toBeDisabled();
  });

  it("4001: renova a sessão por um GET e tenta UMA vez; o segundo 4001 encerra", async () => {
    await montar();
    const antes = vi.mocked(getChatMessages).mock.calls.length;
    await cai(ultimo(), 4001);
    expect(vi.mocked(getChatMessages).mock.calls.length).toBe(antes + 1);
    expect(sockets).toHaveLength(2);

    await cai(ultimo(), 4001);
    await passa(60_000);
    expect(sockets).toHaveLength(2);
    expect(screen.getByText(/Sua sessão expirou/)).toBeInTheDocument();
  });

  it("4001 depois de uma conexão que abriu volta a ter direito à renovação", async () => {
    await montar();
    await cai(ultimo(), 4001);
    await abre();
    await cai(ultimo(), 4001);
    expect(sockets).toHaveLength(3);
  });

  it("4428: encerra sem reconectar", async () => {
    await montar();
    await cai(ultimo(), 4428);
    await passa(60_000);
    expect(sockets).toHaveLength(1);
    expect(screen.getByText(/Falta aceitar a Política/)).toBeInTheDocument();
  });

  it("envio pendente numa recusa fica como não confirmado, com o texto", async () => {
    await montar();
    await abre();
    await escreveEEnvia("msg 500");
    await cai(ultimo(), 4004);
    expect(campo().value).toBe("msg 500");
  });
});

// ── Troca de chamado ──────────────────────────────────────────────────

describe("troca de chamado", () => {
  it("fecha o socket do anterior, e frame atrasado dele não aparece no novo", async () => {
    servidor.grava(m(1));
    const { rerender } = await montar();
    const doA = ultimo();
    await abre(doA);

    rerender(<ChatPanel ticketId="t-2" currentUserId="u-1" />);
    await drena();
    expect(doA.fechadoPeloCliente).toBe(true);
    expect(sockets).toHaveLength(2);

    await quadro({ type: "message", data: m(7) }, doA);
    expect(naTela()).not.toContain(7);
  });

  it("resposta REST atrasada do chamado anterior não entra no novo", async () => {
    servidor.grava(m(1), m(2));
    atrasos = [3000];
    const { rerender } = await montar();
    rerender(<ChatPanel ticketId="t-2" currentUserId="u-1" />);
    await drena();
    await passa(3000);
    // O GET do t-1 saiu antes da troca e chega depois dela.
    expect(naTela()).toEqual([]);
  });

  it("o rascunho de um chamado não vai para o outro", async () => {
    const { rerender } = await montar();
    await abre();
    fireEvent.change(campo(), { target: { value: "era para o A" } });
    rerender(<ChatPanel ticketId="t-2" currentUserId="u-1" />);
    await drena();
    expect(campo().value).toBe("");
  });

  it("desmontar no meio da espera não reconecta depois", async () => {
    const { unmount } = await montar();
    await cai();
    unmount();
    await passa(60_000);
    expect(sockets).toHaveLength(1);
  });
});

// ── Anexos em tempo real ──────────────────────────────────────────────

describe("anexo da biblioteca pelo socket", () => {
  it("o frame com arquivo desenha o anexo sem recarregar", async () => {
    await montar();
    await abre();
    await quadro({
      type: "message",
      data: m(1, {
        library_file_id: "lib-7",
        library_file_name: "manual.pdf",
        library_file_mime: "application/pdf",
        library_file_size: 2048,
      }),
    });
    expect(screen.getByRole("button", { name: "Baixar manual.pdf" })).toBeInTheDocument();
  });

  it("arquivo que virou interno chega como indisponível, sem nome e sem botão", async () => {
    await montar();
    await abre();
    await quadro({ type: "message", data: m(1, { library_file_unavailable: true }) });
    expect(screen.getByText("Arquivo indisponível")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Baixar/ })).toBeNull();
  });

  it("frame novo da mesma mensagem troca para indisponível", async () => {
    servidor.grava(
      m(1, { library_file_id: "lib-7", library_file_name: "manual.pdf", library_file_size: 10 }),
    );
    await montar();
    await abre();
    await quadro({ type: "message", data: m(1, { library_file_unavailable: true }) });
    expect(screen.queryByText("manual.pdf")).toBeNull();
    expect(screen.getByText("Arquivo indisponível")).toBeInTheDocument();
  });

  it("envio com arquivo pelo REST entra na lista mesmo sem o frame voltar", async () => {
    const { getLibraryFiles } = await import("../../services/libraryService");
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [
        {
          id: "lib-7",
          title: "Manual",
          original_name: "manual.pdf",
          size_bytes: 10,
          product_name: null,
        },
      ],
    } as unknown as Awaited<ReturnType<typeof getLibraryFiles>>);
    vi.mocked(sendMessageWithLibraryFile).mockImplementation(async (_t, content, fileId, chave) =>
      m(800, {
        sender_id: "u-1",
        content,
        library_file_id: fileId,
        library_file_name: "manual.pdf",
        client_message_id: chave,
      }),
    );
    await montar({ currentUserRole: "technician" });
    await abre();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await drena();
    await act(async () => {
      fireEvent.click(screen.getByText("Manual"));
    });
    await escreveEEnvia("msg 800");

    expect(naTela()).toEqual([800]);
    expect(campo().value).toBe("");
    expect(screen.queryByRole("button", { name: /Remover o anexo/ })).toBeNull();
  });

  it("envio com arquivo sem resposta da rede: fica não confirmado e reenvia com a mesma chave", async () => {
    const { getLibraryFiles } = await import("../../services/libraryService");
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [{ id: "lib-7", title: "Manual", original_name: "m.pdf", size_bytes: 1, product_name: null }],
    } as unknown as Awaited<ReturnType<typeof getLibraryFiles>>);
    const semRede = Object.assign(new Error("Network Error"), { isAxiosError: true });
    vi.mocked(sendMessageWithLibraryFile).mockRejectedValueOnce(semRede);
    await montar({ currentUserRole: "technician" });
    await abre();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await drena();
    await act(async () => {
      fireEvent.click(screen.getByText("Manual"));
    });
    await escreveEEnvia("msg 800");

    expect(screen.getByText(/Envio não confirmado/)).toBeInTheDocument();
    expect(campo().value).toBe("msg 800");
    const primeira = vi.mocked(sendMessageWithLibraryFile).mock.calls[0][3];

    vi.mocked(sendMessageWithLibraryFile).mockResolvedValueOnce(
      m(800, { sender_id: "u-1", client_message_id: primeira }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });
    await drena();
    expect(vi.mocked(sendMessageWithLibraryFile).mock.calls[1][3]).toBe(primeira);
    expect(campo().value).toBe("");
  });
});

// ── Rolagem ───────────────────────────────────────────────────────────

/**
 * O happy-dom não faz layout: a altura da lista é simulada como 40 px por
 * mensagem, e a janela visível como 300 px. É o bastante para medir o que a
 * tela FAZ com a rolagem — o cálculo de manter a posição e o de descer.
 */
function simulaAltura() {
  const lista = screen.getByTestId("lista-do-chat");
  Object.defineProperty(lista, "scrollHeight", {
    configurable: true,
    get: () => naTela().length * 40,
  });
  Object.defineProperty(lista, "clientHeight", { configurable: true, get: () => 300 });
  let topo = 0;
  Object.defineProperty(lista, "scrollTop", {
    configurable: true,
    get: () => topo,
    set: (v: number) => {
      topo = v;
    },
  });
  return lista;
}

describe("rolagem", () => {
  it("carregar anteriores mantém na tela o que a pessoa estava lendo", async () => {
    servidor.grava(...intervalo(1, 150).map((n) => m(n)));
    await montar();
    const lista = simulaAltura();
    lista.scrollTop = 120; // lendo perto do topo das 100
    fireEvent.scroll(lista);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Carregar mensagens anteriores" }));
    });
    await drena();

    // Entraram 50 × 40 px acima: o topo anda o mesmo tanto.
    expect(lista.scrollTop).toBe(120 + 50 * 40);
  });

  it("mensagem nova com a pessoa no fim: desce junto", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    const lista = simulaAltura();
    lista.scrollTop = 20 * 40 - 300;
    fireEvent.scroll(lista);

    await quadro({ type: "message", data: m(21) });
    expect(lista.scrollTop).toBe(21 * 40);
    expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
  });

  it("mensagem nova com a pessoa lendo acima: não arrasta, e avisa", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    const lista = simulaAltura();
    lista.scrollTop = 100;
    fireEvent.scroll(lista);

    await quadro({ type: "message", data: m(21) });
    expect(lista.scrollTop).toBe(100);

    fireEvent.click(screen.getByRole("button", { name: "Novas mensagens" }));
    expect(lista.scrollTop).toBe(21 * 40);
    expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
  });

  it("a minha mensagem desce mesmo com a pessoa lendo acima", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    const lista = simulaAltura();
    lista.scrollTop = 100;
    fireEvent.scroll(lista);

    await quadro({ type: "message", data: m(21, { sender_id: "u-1" }) });
    expect(lista.scrollTop).toBe(21 * 40);
  });

  it("mensagem tardia no MEIO não rola nem avisa", async () => {
    servidor.grava(...intervalo(1, 20).map((n) => m(n)));
    await montar();
    await abre();
    const lista = simulaAltura();
    lista.scrollTop = 100;
    fireEvent.scroll(lista);

    await quadro({
      type: "message",
      data: m(0, { id: "tardia", content: "msg 1550", created_at: iso(15.5 * SEG) }),
    });
    expect(lista.scrollTop).toBe(100);
    expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
  });
});
