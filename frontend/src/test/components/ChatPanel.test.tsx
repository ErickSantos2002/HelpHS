import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("../../services/chatService", async (importOriginal) => {
  // A normalização é a DE VERDADE: é ela que o frame do WebSocket atravessa, e
  // um dublê aqui deixaria passar justamente o defeito de esquecer de chamá-la.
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
  listQuickReplies: vi.fn(),
  matchQuickReplies: () => [],
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from "sonner";

import { ChatPanel } from "../../components/chat/ChatPanel";
import type { ChatMessage } from "../../services/chatService";
import {
  getChatMessages,
  sendMessageWithLibraryFile,
  summarizeConversation,
} from "../../services/chatService";
import { getLibraryFileUrl, getLibraryFiles } from "../../services/libraryService";
import type { LibraryFile } from "../../services/libraryService";
import type { Attachment } from "../../services/attachmentService";
import type { EventoDeAnexo } from "../../lib/anexoNaConversa";
import { fusoDoNavegador } from "../../lib/agenda";
import { dataHoraDaMensagem } from "../../lib/dataHoraDaConversa";
import { listQuickReplies } from "../../services/quickReplyService";
import { AA, contraste } from "../helpers/contraste";

/**
 * O aviso do ESLint em ChatPanel pede `onStatusChange` nas deps do useCallback
 * que cria `connect`. Atender ao pedido derruba o chat: o pai passa uma arrow
 * INLINE, então a prop muda de identidade a cada render dele; `connect` mudaria
 * junto, o efeito reexecutaria, o cleanup fecharia o socket e ele reconectaria.
 *
 * Estes testes existem para que a próxima pessoa que "consertar" o aviso veja o
 * estrago na hora, e não em produção. São duas metades:
 *
 *   1. o socket é construído UMA vez, por mais que o pai re-renderize;
 *   2. a mudança de status ainda chega ao pai depois desses re-renders — que é
 *      o que torna a closure velha inofensiva e justifica deixar a dep de fora.
 *
 * Sem a segunda, o teste 1 sozinho seria satisfeito por um componente que
 * simplesmente ignora o callback.
 */

const socketsConstruidos: SocketFalso[] = [];

/**
 * O `readyState` fica em CONNECTING e o `onopen` NUNCA dispara sozinho, de
 * propósito. O `connect` real começa com
 * `if (wsRef.current?.readyState === WebSocket.OPEN) return;` — se este falso
 * se declarasse aberto, esse atalho engoliria uma reexecução do efeito e o
 * teste ficaria verde mesmo com a dependência adicionada. Em CONNECTING, toda
 * reexecução vira um socket a mais e aparece na contagem.
 */
class SocketFalso {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState: number = SocketFalso.CONNECTING;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  /** O que foi enviado por aqui. Era descartado, e o anexo precisa provar que
      a mensagem com arquivo NÃO sai por este caminho. */
  enviados: string[] = [];

  constructor(url: string) {
    this.url = url;
    socketsConstruidos.push(this);
  }

  close(code = 1000) {
    this.readyState = SocketFalso.CLOSED;
    this.onclose?.({ code });
  }

  send(payload: string) {
    this.enviados.push(payload);
  }
}

/** Cada render devolve uma arrow NOVA, igual ao TicketDetailPage:1437. */
const callbacksCriados: Array<(status: string) => void> = [];

function Pai({ marca }: { marca: number }) {
  const [ticket, setTicket] = useState<{ status: string } | null>({ status: "open" });

  const onStatusChange = (s: string) =>
    setTicket((prev) => (prev ? { ...prev, status: s } : prev));
  callbacksCriados.push(onStatusChange);

  return (
    <>
      <span data-testid="marca">{marca}</span>
      <span data-testid="status">{ticket?.status}</span>
      <ChatPanel ticketId="t-1" currentUserId="u-1" onStatusChange={onStatusChange} />
    </>
  );
}

async function rerenderizaOPai(vezes: number) {
  const { rerender } = render(<Pai marca={0} />);
  await act(async () => {});
  for (let i = 1; i <= vezes; i++) {
    rerender(<Pai marca={i} />);
    await act(async () => {});
  }
}

describe("ChatPanel — o pai re-renderiza, o WebSocket não reconecta", () => {
  beforeEach(() => {
    socketsConstruidos.length = 0;
    callbacksCriados.length = 0;
    vi.mocked(getChatMessages).mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("WebSocket", SocketFalso);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("constrói o socket uma vez só, com o pai re-renderizando 5 vezes", async () => {
    await rerenderizaOPai(5);

    // A premissa do teste: o pai é mesmo hostil. Se alguém "consertar" o aviso
    // envolvendo o callback do pai num useCallback, esta linha avisa que o
    // cenário deixou de ser o que este teste queria exercitar.
    expect(callbacksCriados.length).toBeGreaterThanOrEqual(6);
    expect(new Set(callbacksCriados).size).toBe(callbacksCriados.length);

    expect(socketsConstruidos).toHaveLength(1);
  });

  it("a mudança de status ainda chega ao pai depois dos re-renders", async () => {
    await rerenderizaOPai(5);

    expect(screen.getByTestId("status")).toHaveTextContent("open");

    await act(async () => {
      socketsConstruidos[0].onmessage?.({
        data: JSON.stringify({ type: "status_update", data: { status: "resolved" } }),
      });
    });

    expect(screen.getByTestId("status")).toHaveTextContent("resolved");
  });
});

/**
 * ── O que o painel PROMETE ────────────────────────────────────────────
 *
 * Estes casos são da Fase 16, e nenhum deles olha classe. O happy-dom **não
 * aplica CSS**: um caso que afirmasse `toHaveClass("bg-tint-info")` passaria
 * com a classe presente e a bolha invisível, e um mutante que trocasse a classe
 * sobreviveria por um motivo que não tem nada a ver com o que o caso mede. O
 * que se mede aqui é o que a pessoa alcança — o texto que ela lê e o nome pelo
 * qual o controle se anuncia.
 *
 * Quatro deles existem por causa da **1.4.1**: quem não separa as cores precisa
 * que o autor da mensagem e o estado da conexão estejam ESCRITOS. A migração
 * trocou as tintas das três bolhas, e sem estes casos ela poderia ter trocado
 * junto o que sobra de informação quando a cor não chega.
 */

let sequencia = 0;

function mensagem(over: Partial<ChatMessage> = {}): ChatMessage {
  sequencia += 1;
  return {
    id: `m-${sequencia}`,
    ticket_id: "t-1",
    sender_id: "outra-pessoa",
    sender_name: "Bruno Lima",
    sender_role: "technician",
    content: "conteúdo",
    is_system: false,
    is_ai: false,
    // Sem anexo por padrão: é o caso comum, e a fixture o diz por escrito em
    // vez de omitir. O tipo passou a declarar os quatro campos quando o front
    // finalmente foi desenhar o anexo da biblioteca, e o `tsc -b` apontou esta
    // fixture na hora -- ela descrevia uma resposta que o servidor não manda
    // mais desde o PR #6.
    library_file_id: null,
    library_file_name: null,
    library_file_mime: null,
    library_file_size: null,
    read_at: null,
    created_at: "2026-09-08T12:00:00.000Z",
    ...over,
  };
}

async function montar({
  papel = "admin",
  historico = [],
  travado = false,
  falhaNoHistorico = false,
  identificacao,
}: {
  papel?: string;
  historico?: ChatMessage[];
  travado?: boolean;
  falhaNoHistorico?: boolean;
  identificacao?: ReactNode;
} = {}) {
  if (falhaNoHistorico) {
    vi.mocked(getChatMessages).mockRejectedValue(new Error("500"));
  } else {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: historico,
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
  }

  render(
    <ChatPanel
      ticketId="t-1"
      currentUserId="eu"
      currentUserRole={papel}
      locked={travado}
      identificacao={identificacao}
    />,
  );
  await act(async () => {});
  return socketsConstruidos[0];
}

/** O falso fica em CONNECTING de propósito; abrir é passo explícito. */
async function abre(ws: SocketFalso) {
  await act(async () => {
    ws.readyState = SocketFalso.OPEN;
    ws.onopen?.();
  });
}

/**
 * O preparo é UMA função porque ele é a mesma coisa em todo bloco, e porque a
 * versão duplicada já custou: os casos do anexo nasceram fora deste `describe`
 * e sem o `stubGlobal`, então o `WebSocket` era o de verdade e o socket falso
 * nunca chegava a existir. Três casos falharam dizendo "não enviou nada" —
 * quando o que faltava era o preparo, não o envio.
 */
function preparaOPainel() {
  beforeEach(() => {
    sequencia = 0;
    socketsConstruidos.length = 0;
    vi.mocked(listQuickReplies).mockResolvedValue([]);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("WebSocket", SocketFalso);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
}

describe("ChatPanel — o que o painel promete", () => {
  preparaOPainel();

  afterEach(() => {
  });

  it("o nome e o papel de quem escreveu ficam ESCRITOS", async () => {
    await montar({
      historico: [
        mensagem({ sender_name: "Bruno Lima", sender_role: "technician" }),
        mensagem({
          sender_id: "chefe",
          sender_name: "Ana Souza",
          sender_role: "admin",
        }),
      ],
    });

    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByText("Técnico")).toBeInTheDocument();

    // "Administrador", e não "Admin". O rótulo vem do `lib/papel.ts`, e a
    // divergência era DESTA tela — as outras seis cópias já escreviam por
    // extenso. Muda texto na tela, e é o que o módulo existe para fazer.
    expect(screen.getByText("Administrador")).toBeInTheDocument();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });

  it("a bolha da IA diz quem falou, e não só de que cor é", async () => {
    await montar({
      historico: [
        mensagem({
          is_ai: true,
          sender_id: null,
          sender_name: "Helô",
          content: "Tente reiniciar o roteador.",
        }),
      ],
    });

    expect(screen.getByText("Assistente IA")).toBeInTheDocument();
    expect(screen.getByText("Tente reiniciar o roteador.")).toBeInTheDocument();
  });

  it("a mensagem do sistema não ganha autor — ela não é de ninguém", async () => {
    await montar({
      historico: [
        mensagem({
          is_system: true,
          sender_id: null,
          sender_name: "Sistema",
          sender_role: "",
          content: "Status alterado para Em andamento.",
        }),
      ],
    });

    expect(
      screen.getByText("Status alterado para Em andamento."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sistema")).not.toBeInTheDocument();
  });

  it("o estado da conexão está em TEXTO, e não só no ponto colorido", async () => {
    const ws = await montar();

    expect(screen.getByText("conectando…")).toBeInTheDocument();
    await abre(ws);
    expect(screen.getByText("ao vivo")).toBeInTheDocument();
  });

  it("o botão de enviar tem nome acessível", async () => {
    // Ele era um `<svg>` dentro de um `<button>`, sem título nem rótulo: o
    // nome acessível era vazio e o leitor de tela anunciava só "botão".
    await montar();
    expect(
      screen.getByRole("button", { name: "Enviar mensagem" }),
    ).toBeInTheDocument();
  });

  it("enviar só libera com o socket aberto E com texto digitado", async () => {
    const ws = await montar();
    const botao = screen.getByRole("button", { name: "Enviar mensagem" });
    const campo = screen.getByRole("textbox");

    expect(botao).toBeDisabled();

    fireEvent.change(campo, { target: { value: "oi" } });
    expect(botao).toBeDisabled();

    await abre(ws);
    expect(botao).toBeEnabled();

    fireEvent.change(campo, { target: { value: "   " } });
    expect(botao).toBeDisabled();
  });

  it("quem não é da equipe não vê nenhuma ação de IA", async () => {
    await montar({ papel: "client" });

    expect(
      screen.queryByRole("button", { name: /Sugerir resposta/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Melhorar texto/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Resumir" }),
    ).not.toBeInTheDocument();
  });

  it("a equipe vê as três ações de IA, cada uma com o próprio rótulo", async () => {
    await montar({ papel: "technician" });

    expect(
      screen.getByRole("button", { name: /Sugerir resposta \(IA\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Melhorar texto \(IA\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resumir" })).toBeInTheDocument();
  });

  it("chamado encerrado tira o campo, e diz por quê", async () => {
    await montar({ travado: true });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Enviar mensagem" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/o chat está bloqueado/)).toBeInTheDocument();
  });

  it("histórico que não carrega vira aviso escrito", async () => {
    await montar({ falhaNoHistorico: true });

    expect(
      await screen.findByText("Não foi possível carregar o histórico."),
    ).toBeInTheDocument();
  });

  it("o resumo aparece, e os dois controles dele têm nome próprio", async () => {
    vi.mocked(summarizeConversation).mockResolvedValue(
      "Cliente sem internet desde ontem.",
    );
    await montar();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Resumir" }));
    });

    expect(
      screen.getByText("Cliente sem internet desde ontem."),
    ).toBeInTheDocument();
    // Gerado o resumo, o botão passa a oferecer o que já existe.
    expect(screen.getByRole("button", { name: "Resumo" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Regenerar resumo" }),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Fechar resumo" }));
    });

    await waitFor(() =>
      expect(
        screen.queryByText("Cliente sem internet desde ontem."),
      ).not.toBeInTheDocument(),
    );
  });
});


/**
 * O anexo da biblioteca (PR #6).
 *
 * Duas metades que não se encostam: a BOLHA, que todo mundo vê e cujo link é
 * buscado no clique; e o SELETOR, que só staff tem, e cujo envio sai pelo REST
 * porque o WebSocket descarta o `library_file_id`.
 */
function arquivo(over: Partial<LibraryFile> = {}): LibraryFile {
  return {
    id: "lib-7",
    title: "Manual do Phoebus",
    description: null,
    product_id: null,
    product_name: null,
    visibility: "client",
    original_name: "manual.pdf",
    mime_type: "application/pdf",
    size_bytes: 1048576,
    virus_scanned: true,
    virus_clean: true,
    uploaded_by: "u-1",
    created_at: "2026-09-01T12:00:00Z",
    updated_at: "2026-09-01T12:00:00Z",
    ...over,
  };
}

describe("anexo da biblioteca na bolha", () => {
  preparaOPainel();

  it("mostra o nome e o tamanho do arquivo anexado", async () => {
    await montar({
      historico: [
        mensagem({
          content: "Segue o manual.",
          library_file_id: "lib-7",
          library_file_name: "manual.pdf",
          library_file_size: 1048576,
        }),
      ],
    });

    expect(screen.getByText("manual.pdf")).toBeInTheDocument();
    expect(screen.getByText("1,0 MB")).toBeInTheDocument();
  });

  it("busca o link no CLIQUE, e não ao desenhar a bolha", async () => {
    // O link tem validade e a API confere a visibilidade ao EMITIR. Um href
    // gravado na bolha continuaria valendo depois de o item ser fechado.
    vi.mocked(getLibraryFileUrl).mockResolvedValue("https://exemplo/arquivo.pdf");
    const abrir = vi.spyOn(window, "open").mockReturnValue(null);

    await montar({
      historico: [
        mensagem({ library_file_id: "lib-7", library_file_name: "manual.pdf" }),
      ],
    });

    expect(getLibraryFileUrl).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Baixar manual.pdf" }));
    });

    expect(getLibraryFileUrl).toHaveBeenCalledWith("lib-7");
    await waitFor(() =>
      expect(abrir).toHaveBeenCalledWith(
        "https://exemplo/arquivo.pdf",
        "_blank",
        "noopener,noreferrer",
      ),
    );
    abrir.mockRestore();
  });

  it("o nome do arquivo entra no nome acessível do botão", async () => {
    // São vários anexos na mesma conversa. Quatro botões dizendo só "Baixar"
    // não deixam escolher qual.
    await montar({
      historico: [
        mensagem({ library_file_id: "a", library_file_name: "manual.pdf" }),
        mensagem({ library_file_id: "b", library_file_name: "ficha.pdf" }),
      ],
    });

    expect(screen.getByRole("button", { name: "Baixar manual.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar ficha.pdf" })).toBeInTheDocument();
  });

  it("link recusado vira frase honesta, e não erro cru", async () => {
    // O admin pode ter fechado o item DEPOIS do envio. Para o cliente a API
    // responde 404, igual a id inexistente — ele não pode aprender que existe.
    vi.mocked(getLibraryFileUrl).mockRejectedValue(new Error("404"));

    await montar({
      historico: [
        mensagem({ library_file_id: "lib-7", library_file_name: "manual.pdf" }),
      ],
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Baixar manual.pdf" }));
    });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Este arquivo não está mais disponível para você.",
      ),
    );
  });

  it("mensagem sem anexo não desenha nada de arquivo", async () => {
    // Controle negativo: sem ele, um componente que sempre desenhasse a caixa
    // passaria nos casos acima.
    await montar({ historico: [mensagem({ content: "Sem anexo aqui." })] });

    expect(screen.queryByRole("button", { name: /^Baixar/ })).not.toBeInTheDocument();
  });
});

describe("seletor da biblioteca", () => {
  preparaOPainel();

  it("o botão de anexar é só do staff", async () => {
    // `GET /library` recusa cliente: um botão que abrisse lista vazia seria
    // pior que botão nenhum.
    await montar({ papel: "client" });
    expect(
      screen.queryByRole("button", { name: "Anexar arquivo da biblioteca" }),
    ).not.toBeInTheDocument();
  });

  it("o staff tem o botão, e ele abre a lista pedindo só o que é anexável", async () => {
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [arquivo()],
      total: 1,
      limit: 20,
      offset: 0,
    });

    await montar({ papel: "technician" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });

    // `visibility: "client"` é o filtro da PRÓPRIA API, não a tela repetindo a
    // regra: quem define o que "client" significa segue sendo o backend.
    await waitFor(() =>
      expect(getLibraryFiles).toHaveBeenCalledWith(
        expect.objectContaining({ visibility: "client" }),
      ),
    );
    expect(await screen.findByText("Manual do Phoebus")).toBeInTheDocument();
  });

  it("escolher um arquivo mostra o chip, e enviar vai pelo REST — não pelo socket", async () => {
    // A metade que importa: o manipulador do WebSocket lê SÓ `content`, então
    // um `library_file_id` mandado por lá sumiria em silêncio.
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [arquivo()],
      total: 1,
      limit: 20,
      offset: 0,
    });
    vi.mocked(sendMessageWithLibraryFile).mockResolvedValue(mensagem());

    const ws = await montar({ papel: "technician" });
    await abre(ws);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByText("Manual do Phoebus"));
    });

    expect(
      screen.getByRole("button", { name: "Remover o anexo Manual do Phoebus" }),
    ).toBeInTheDocument();

    const campo = screen.getByPlaceholderText(/Escreva uma mensagem/);
    fireEvent.change(campo, { target: { value: "Segue o manual." } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });

    await waitFor(() =>
      expect(sendMessageWithLibraryFile).toHaveBeenCalledWith("t-1", "Segue o manual.", "lib-7"),
    );
    expect(ws.enviados).toHaveLength(0);
  });

  it("sem anexo, o envio continua indo pelo socket", async () => {
    // Controle negativo do caso acima: sem ele, mandar TUDO pelo REST passaria.
    vi.mocked(sendMessageWithLibraryFile).mockResolvedValue(mensagem());
    const ws = await montar({ papel: "technician" });
    await abre(ws);

    const campo = screen.getByPlaceholderText(/Escreva uma mensagem/);
    fireEvent.change(campo, { target: { value: "só texto" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });

    expect(sendMessageWithLibraryFile).not.toHaveBeenCalled();
    expect(ws.enviados).toHaveLength(1);
  });

  it("anexo não dispensa o texto: o envio segue travado com o campo vazio", async () => {
    // `content` é `min_length=1` no schema. Não existe mensagem só com
    // arquivo, e isso é restrição de contrato, não escolha de tela.
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [arquivo()],
      total: 1,
      limit: 20,
      offset: 0,
    });

    const ws = await montar({ papel: "technician" });
    await abre(ws);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByText("Manual do Phoebus"));
    });

    expect(screen.getByRole("button", { name: "Enviar mensagem" })).toBeDisabled();
  });

  it("o 422 do item interno chega ao técnico com a razão que a API escreveu", async () => {
    // A recusa é da API, e ela é quem sabe o porquê. A tela não inventa texto.
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [arquivo()],
      total: 1,
      limit: 20,
      offset: 0,
    });
    vi.mocked(sendMessageWithLibraryFile).mockRejectedValue({
      response: { data: { detail: "Este arquivo da biblioteca é de uso interno." } },
    });

    const ws = await montar({ papel: "technician" });
    await abre(ws);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByText("Manual do Phoebus"));
    });
    fireEvent.change(screen.getByPlaceholderText(/Escreva uma mensagem/), {
      target: { value: "Segue." },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Este arquivo da biblioteca é de uso interno."),
    );
  });

  it("o 422 de validação em lista também chega com a mensagem do campo (F1-B-02)", async () => {
    // O `detail` em lista de `{field, message}` caía no texto genérico: a tela
    // só aceitava `detail` em texto.
    vi.mocked(getLibraryFiles).mockResolvedValue({
      items: [arquivo()],
      total: 1,
      limit: 20,
      offset: 0,
    });
    vi.mocked(sendMessageWithLibraryFile).mockRejectedValue({
      response: {
        status: 422,
        data: { detail: [{ field: "content", message: "Deve ter no máximo 4000 caractere(s)" }] },
      },
    });

    const ws = await montar({ papel: "technician" });
    await abre(ws);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anexar arquivo da biblioteca" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByText("Manual do Phoebus"));
    });
    fireEvent.change(screen.getByPlaceholderText(/Escreva uma mensagem/), {
      target: { value: "Segue." },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Deve ter no máximo 4000 caractere(s)"),
    );
  });
});

/**
 * ── Anexo enviado, contado na conversa ───────────────────────────────
 *
 * O acontecimento NÃO é mensagem: não vem do `getChatMessages`, não tem bolha e
 * não tem autor no cabeçalho. Vem do histórico do chamado, pronto, pelo pai. O
 * que se mede é o que a pessoa lê — a 1.4.1 de novo: "Anexo adicionado" fica
 * ESCRITO, e não só um estilo diferente.
 */
describe("ChatPanel — anexo adicionado aparece na conversa", () => {
  preparaOPainel();

  const ANEXO: Attachment = {
    id: "a1",
    ticket_id: "t-1",
    uploaded_by: "outra-pessoa",
    uploaded_by_name: "Bruno Lima",
    uploaded_by_role: "technician",
    original_name: "laudo.pdf",
    mime_type: "application/pdf",
    size_bytes: 1024,
    virus_scanned: true,
    virus_clean: true,
    created_at: "2026-09-08T12:05:00.000Z",
  };

  function evento(over: Partial<EventoDeAnexo> = {}): EventoDeAnexo {
    return {
      id: "h1",
      created_at: "2026-09-08T12:05:00.000Z",
      autor: "Bruno Lima",
      papel: "technician",
      anexo: ANEXO,
      ...over,
    };
  }

  async function montarComEventos(
    eventos: EventoDeAnexo[],
    historico: ChatMessage[] = [],
    onAbrirAnexo = vi.fn(),
  ) {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: historico,
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    render(
      <ChatPanel
        ticketId="t-1"
        currentUserId="eu"
        currentUserRole="client"
        eventosDeAnexo={eventos}
        onAbrirAnexo={onAbrirAnexo}
      />,
    );
    await act(async () => {});
    return onAbrirAnexo;
  }

  it("diz quem anexou, com o papel, por escrito", async () => {
    await montarComEventos([evento()]);
    expect(screen.getByText(/Anexo adicionado por Bruno Lima \(Técnico\)/)).toBeInTheDocument();
  });

  it("entra na ordem do tempo, entre as mensagens", async () => {
    await montarComEventos(
      [evento()],
      [
        mensagem({ content: "antes", created_at: "2026-09-08T12:00:00.000Z" }),
        mensagem({ content: "depois", created_at: "2026-09-08T12:10:00.000Z" }),
      ],
    );
    const antes = screen.getByText("antes");
    const ev = screen.getByText(/Anexo adicionado por/);
    const depois = screen.getByText("depois");
    expect(antes.compareDocumentPosition(ev) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ev.compareDocumentPosition(depois) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("não é bolha de mensagem: o nome não vira cabeçalho de autor", async () => {
    await montarComEventos([evento()]);
    // A bolha de outra pessoa escreve o nome sozinho num <span>. No evento o
    // nome está dentro da frase — nenhum elemento tem só "Bruno Lima".
    expect(screen.queryByText("Bruno Lima", { exact: true })).not.toBeInTheDocument();
    expect(
      screen.queryByText("Nenhuma mensagem ainda. Seja o primeiro a escrever."),
    ).not.toBeInTheDocument();
  });

  it("o nome do arquivo abre pelo mesmo caminho da aba Anexos", async () => {
    const onAbrir = await montarComEventos([evento()]);
    fireEvent.click(screen.getByRole("button", { name: "Abrir laudo.pdf" }));
    expect(onAbrir).toHaveBeenCalledWith(ANEXO);
  });

  it("anexo excluído depois: o acontecimento fica, sem botão para abrir", async () => {
    await montarComEventos([evento({ anexo: null })]);
    expect(screen.getByText(/arquivo removido depois/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Abrir/ })).not.toBeInTheDocument();
  });

  it("sem autor no histórico, não inventa um", async () => {
    await montarComEventos([evento({ autor: null, papel: null })]);
    expect(screen.getByText(/Anexo adicionado/)).toBeInTheDocument();
    expect(screen.queryByText(/ por /)).not.toBeInTheDocument();
  });

  it("não envia nada pelo socket nem conta como mensagem", async () => {
    const ws = await (async () => {
      await montarComEventos([evento()]);
      return socketsConstruidos[0];
    })();
    expect(ws.enviados).toEqual([]);
  });
});

// ── Foto de quem falou (Fase 3B) ──────────────────────────────

describe("ChatPanel — a foto de quem falou", () => {
  preparaOPainel();

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("a mensagem de outra pessoa mostra a foto que o backend mandou", async () => {
    await montar({
      historico: [
        mensagem({ sender_name: "Bruno Lima", sender_avatar_url: "https://cdn.x/b.png" }),
      ],
    });

    expect(screen.getByRole("img", { name: "Bruno Lima" })).toHaveAttribute(
      "src",
      "https://cdn.x/b.png",
    );
  });

  it("sem foto, continua nas iniciais", async () => {
    await montar({
      historico: [mensagem({ sender_name: "Bruno Lima", sender_avatar_url: null })],
    });

    expect(screen.queryByRole("img", { name: "Bruno Lima" })).not.toBeInTheDocument();
    expect(screen.getByText("BL")).toBeInTheDocument();
  });

  it("a mensagem nova pelo WebSocket já chega com a foto, sem recarregar", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.exemplo.com/api/v1");
    const ws = await montar();

    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: "message",
          data: mensagem({
            sender_name: "Ana Souza",
            sender_avatar_url: "/api/v1/files/tok",
          }),
        }),
      });
    });

    // Relativo vira absoluto pela MESMA regra do histórico: com a API em
    // outro domínio, um <img> com caminho relativo pediria ao front.
    expect(screen.getByRole("img", { name: "Ana Souza" })).toHaveAttribute(
      "src",
      "https://api.exemplo.com/api/v1/files/tok",
    );
  });

  it("link que falha cai nas iniciais e um link novo volta a ser tentado", async () => {
    const ws = await montar({
      historico: [
        mensagem({ sender_name: "Bruno Lima", sender_avatar_url: "https://cdn.x/velho.png" }),
      ],
    });

    fireEvent.error(screen.getByRole("img", { name: "Bruno Lima" }));
    expect(screen.queryByRole("img", { name: "Bruno Lima" })).not.toBeInTheDocument();

    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: "message",
          data: mensagem({ sender_name: "Bruno Lima", sender_avatar_url: "https://cdn.x/novo.png" }),
        }),
      });
    });

    expect(screen.getByRole("img", { name: "Bruno Lima" })).toHaveAttribute(
      "src",
      "https://cdn.x/novo.png",
    );
  });

  it("Helô e sistema mantêm a identidade própria, mesmo se viesse um link", async () => {
    await montar({
      historico: [
        mensagem({
          is_ai: true,
          sender_id: null,
          sender_name: "Helô",
          sender_avatar_url: "https://cdn.x/h.png",
        }),
        mensagem({
          is_system: true,
          sender_id: null,
          sender_name: "Sistema",
          sender_avatar_url: "https://cdn.x/s.png",
          content: "Status alterado.",
        }),
      ],
    });

    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.getByText("Assistente IA")).toBeInTheDocument();
  });

  it("a minha mensagem continua sem avatar ao lado", async () => {
    await montar({
      historico: [
        mensagem({ sender_id: "eu", sender_name: "Eu Mesmo", sender_avatar_url: "https://cdn.x/eu.png" }),
      ],
    });

    expect(screen.queryByRole("img", { name: "Eu Mesmo" })).not.toBeInTheDocument();
  });
});

/**
 * ── O 4428: aceite da Política pendente ───────────────────────────────
 *
 * O backend aceita a conexão e fecha com 4428 quando falta o aceite (ou quando
 * a pessoa revoga com o chat aberto). Reconectar só repetiria o 4428 a cada
 * 3 s, sem fim — foi o que a sondagem de 28/10/2026 mediu com o painel antigo.
 */
describe("ChatPanel — fechamento 4428 (aceite da Política pendente)", () => {
  beforeEach(() => {
    socketsConstruidos.length = 0;
    vi.mocked(getChatMessages).mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("WebSocket", SocketFalso);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  async function fechaCom(codigo: number) {
    const { aoAceitePoliticaPendente } = await import("../../services/aceitePolitica");
    const aviso = vi.fn();
    const para = aoAceitePoliticaPendente(aviso);
    render(<ChatPanel ticketId="t-1" currentUserId="u-1" />);
    await act(async () => {});
    vi.useFakeTimers();
    act(() => socketsConstruidos[0].close(codigo));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    para();
    return aviso;
  }

  it("não reconecta e leva à tela de aceite", async () => {
    const aviso = await fechaCom(4428);

    expect(socketsConstruidos).toHaveLength(1);
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("queda comum continua reconectando, sem abrir a tela de aceite", async () => {
    const aviso = await fechaCom(1006);

    expect(socketsConstruidos.length).toBeGreaterThan(1);
    expect(aviso).not.toHaveBeenCalled();
  });
});

/**
 * ── O lado da bolha é do GRUPO de quem escreveu (TaskHS #2746) ─────────
 *
 * O defeito: o lado era "é minha?", e o administrador via a fala do técnico do
 * lado do cliente. A regra em si está em `test/lib/ladoNaConversa.test.ts`;
 * aqui o que se prende é que o painel a USA — no histórico e no frame do
 * socket — e que o colega à direita continua identificado.
 *
 * Os casos esperam com `findBy`, e não com `getBy` logo depois de um `act`
 * vazio: os casos mais antigos deste arquivo dependem do mock do histórico
 * resolver na mesma microtarefa, e caem se ele atrasar (achado da F1-B-04b).
 */
describe("ChatPanel — o lado da bolha pelo grupo (#2746)", () => {
  preparaOPainel();

  async function ladoDe(texto: string): Promise<string | null | undefined> {
    const el = await screen.findByText(texto);
    return el.closest("[data-lado]")?.getAttribute("data-lado");
  }

  it("administrador: toda a equipe e a Helô à direita, o cliente à esquerda", async () => {
    await montar({
      papel: "admin",
      historico: [
        mensagem({
          sender_id: "eu",
          sender_name: "Eu Mesmo",
          sender_role: "admin",
          content: "fala minha",
        }),
        mensagem({
          sender_id: "ana",
          sender_name: "Ana Souza",
          sender_role: "admin",
          content: "fala do admin",
        }),
        mensagem({ sender_id: "bruno", sender_role: "technician", content: "fala do técnico" }),
        mensagem({
          sender_id: "carla",
          sender_name: "Carla Dias",
          sender_role: "client",
          content: "fala do cliente",
        }),
        mensagem({
          sender_id: null,
          sender_name: "",
          sender_role: "",
          is_ai: true,
          content: "fala da Helô",
        }),
        mensagem({
          sender_id: null,
          sender_name: "",
          sender_role: "",
          is_system: true,
          content: "Status alterado.",
        }),
      ],
    });

    expect(await ladoDe("fala minha")).toBe("direita");
    expect(await ladoDe("fala do admin")).toBe("direita");
    expect(await ladoDe("fala do técnico")).toBe("direita");
    expect(await ladoDe("fala da Helô")).toBe("direita");
    expect(await ladoDe("fala do cliente")).toBe("esquerda");
    expect(await ladoDe("Status alterado.")).toBe("centro");
  });

  it("técnico: admin, outro técnico e a Helô à direita, o cliente à esquerda", async () => {
    await montar({
      papel: "technician",
      historico: [
        mensagem({ sender_id: "ana", sender_role: "admin", content: "fala do admin" }),
        mensagem({
          sender_id: "bruno",
          sender_role: "technician",
          content: "fala do outro técnico",
        }),
        mensagem({ sender_id: "carla", sender_role: "client", content: "fala do cliente" }),
        mensagem({ sender_id: null, sender_role: "", is_ai: true, content: "fala da Helô" }),
      ],
    });

    expect(await ladoDe("fala do admin")).toBe("direita");
    expect(await ladoDe("fala do outro técnico")).toBe("direita");
    expect(await ladoDe("fala da Helô")).toBe("direita");
    expect(await ladoDe("fala do cliente")).toBe("esquerda");
  });

  it("cliente: a equipe e a Helô à esquerda, a própria fala à direita", async () => {
    await montar({
      papel: "client",
      historico: [
        mensagem({
          sender_id: "eu",
          sender_name: "Eu Mesmo",
          sender_role: "client",
          content: "fala minha",
        }),
        mensagem({ sender_id: "ana", sender_role: "admin", content: "fala do admin" }),
        mensagem({ sender_id: "bruno", sender_role: "technician", content: "fala do técnico" }),
        mensagem({ sender_id: null, sender_role: "", is_ai: true, content: "fala da Helô" }),
        mensagem({
          sender_id: null,
          sender_role: "",
          is_system: true,
          content: "Status alterado.",
        }),
      ],
    });

    expect(await ladoDe("fala minha")).toBe("direita");
    expect(await ladoDe("fala do admin")).toBe("esquerda");
    expect(await ladoDe("fala do técnico")).toBe("esquerda");
    expect(await ladoDe("fala da Helô")).toBe("esquerda");
    expect(await ladoDe("Status alterado.")).toBe("centro");
    // À esquerda, nada espelha: a equipe fica como sempre ficou para o cliente.
    for (const texto of ["fala do admin", "fala da Helô"]) {
      expect(screen.getByText(texto).closest("[data-lado]")).not.toHaveClass("flex-row-reverse");
    }
  });

  it("cliente: a fala de outro cliente da conversa também fica à direita", async () => {
    // Hoje só o autor do chamado o lê; a regra é por grupo e já cobre o dia em
    // que outro cliente autorizado participar.
    await montar({
      papel: "client",
      historico: [
        mensagem({
          sender_id: "outro-cliente",
          sender_name: "Cliente Dois",
          sender_role: "client",
          content: "fala do outro cliente",
        }),
      ],
    });

    expect(await ladoDe("fala do outro cliente")).toBe("direita");
    expect(screen.getByText("Cliente Dois")).toBeInTheDocument();
  });

  it("papel vazio ou desconhecido não vira equipe: esquerda", async () => {
    await montar({
      papel: "admin",
      historico: [
        mensagem({ sender_id: "x", sender_role: "", content: "sem papel" }),
        mensagem({ sender_id: "y", sender_role: "supervisor", content: "papel novo" }),
      ],
    });

    expect(await ladoDe("sem papel")).toBe("esquerda");
    expect(await ladoDe("papel novo")).toBe("esquerda");
  });

  it("o colega à direita mantém nome, papel e foto — só espelhados", async () => {
    await montar({
      papel: "admin",
      historico: [
        mensagem({
          sender_id: "bruno",
          sender_name: "Bruno Lima",
          sender_role: "technician",
          sender_avatar_url: "https://cdn.x/b.png",
          content: "fala do técnico",
        }),
      ],
    });

    expect(await ladoDe("fala do técnico")).toBe("direita");
    // O `data-lado` diz o lado; a classe é o que de fato o desenha. Sem esta
    // linha, perder o espelhamento passaria com o atributo certo.
    expect(screen.getByText("fala do técnico").closest("[data-lado]")).toHaveClass(
      "flex-row-reverse"
    );
    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
    expect(screen.getByText("Técnico")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Bruno Lima" })).toHaveAttribute(
      "src",
      "https://cdn.x/b.png"
    );
  });

  it("colega sem foto autorizada, ou anonimizado, fica à direita nas iniciais", async () => {
    // A foto só vem quando o backend deixa; anonimizada, a conta perde nome e
    // foto mas mantém o papel — e portanto o lado.
    await montar({
      papel: "technician",
      historico: [
        mensagem({
          sender_id: "z",
          sender_name: "Usuário Anonimizado 1a2b3c4d",
          sender_role: "technician",
          sender_avatar_url: null,
          content: "fala antiga",
        }),
      ],
    });

    expect(await ladoDe("fala antiga")).toBe("direita");
    expect(
      screen.queryByRole("img", { name: "Usuário Anonimizado 1a2b3c4d" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Usuário Anonimizado 1a2b3c4d")).toBeInTheDocument();
  });

  it("a minha fala continua sem autor escrito; a do colega, com", async () => {
    // Lado não é autoria: o colega divide o lado comigo, não a bolha.
    await montar({
      papel: "admin",
      historico: [
        mensagem({
          sender_id: "eu",
          sender_name: "Eu Mesmo",
          sender_role: "admin",
          content: "fala minha",
        }),
        mensagem({
          sender_id: "ana",
          sender_name: "Ana Souza",
          sender_role: "admin",
          content: "fala da Ana",
        }),
      ],
    });

    expect(await ladoDe("fala minha")).toBe("direita");
    expect(await ladoDe("fala da Ana")).toBe("direita");
    expect(screen.queryByText("Eu Mesmo")).not.toBeInTheDocument();
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
  });

  it("a Helô à direita mantém o selo e o nome escrito", async () => {
    await montar({
      papel: "admin",
      historico: [
        mensagem({ sender_id: null, sender_role: "", is_ai: true, content: "fala da Helô" }),
      ],
    });

    expect(await ladoDe("fala da Helô")).toBe("direita");
    expect(screen.getByText("fala da Helô").closest("[data-lado]")).toHaveClass("flex-row-reverse");
    expect(screen.getByText("Assistente IA")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();
  });

  it.each([
    ["admin", "direita"],
    ["client", "esquerda"],
  ])("Helô com o id do leitor (%s) continua sendo a Helô, à %s", async (papel, lado) => {
    // Estado que o contrato não produz (a Helô grava `sender_id` nulo). Se
    // vier, a identidade da IA vence a autoria: nada de virar a "minha" bolha.
    await montar({
      papel,
      historico: [mensagem({ sender_id: "eu", sender_role: "", is_ai: true, content: "fala" })],
    });

    expect(await ladoDe("fala")).toBe(lado);
    expect(screen.getByText("Assistente IA")).toBeInTheDocument();
  });

  it("a mensagem que chega pelo WebSocket já entra do lado do grupo", async () => {
    const ws = await montar({ papel: "admin" });

    await act(async () => {
      for (const data of [
        mensagem({ sender_id: "bruno", sender_role: "technician", content: "técnico ao vivo" }),
        mensagem({ sender_id: "carla", sender_role: "client", content: "cliente ao vivo" }),
        mensagem({ sender_id: null, sender_role: "", is_ai: true, content: "Helô ao vivo" }),
      ]) {
        ws.onmessage?.({ data: JSON.stringify({ type: "message", data }) });
      }
    });

    expect(await ladoDe("técnico ao vivo")).toBe("direita");
    expect(await ladoDe("cliente ao vivo")).toBe("esquerda");
    expect(await ladoDe("Helô ao vivo")).toBe("direita");
  });

  it.each(["admin", "client"])("o anexo adicionado segue no centro para %s", async (papel) => {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    render(
      <ChatPanel
        ticketId="t-1"
        currentUserId="eu"
        currentUserRole={papel}
        eventosDeAnexo={[
          {
            id: "h1",
            created_at: "2026-09-08T12:05:00.000Z",
            autor: "Bruno Lima",
            papel: "technician",
            anexo: null,
          },
        ]}
      />
    );

    const ev = await screen.findByText(/Anexo adicionado por Bruno Lima/);
    expect(ev.closest("[data-lado]")?.getAttribute("data-lado")).toBe("centro");
  });
});

// ── Data e hora completas, e o dia por extenso (TaskHS #2747) ─

describe("ChatPanel — data e hora completas e separadores de dia (#2747)", () => {
  preparaOPainel();

  // Dados de teste: o que o contrato mandaria em `ticket.expediente.fuso`.
  const RECIFE = "America/Recife";
  const TOQUIO = "Asia/Tokyo";

  function eventoEm(created_at: string, id = `ev-${created_at}`): EventoDeAnexo {
    return { id, created_at, autor: "Bruno Lima", papel: "technician", anexo: null };
  }

  async function montarNoFuso({
    papel = "admin",
    historico = [],
    eventos = [],
    fuso = RECIFE,
  }: {
    papel?: string;
    historico?: ChatMessage[];
    eventos?: EventoDeAnexo[];
    fuso?: string | null;
  } = {}) {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: historico,
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    const r = render(
      <ChatPanel
        ticketId="t-1"
        currentUserId="eu"
        currentUserRole={papel}
        eventosDeAnexo={eventos}
        fuso={fuso}
      />
    );
    await act(async () => {});
    return { ws: socketsConstruidos[0], container: r.container };
  }

  /** Os rótulos dos separadores, na ordem da tela. */
  function separadores(container: HTMLElement): string[] {
    return [...container.querySelectorAll("[data-separador-dia]")].map((s) => s.textContent ?? "");
  }

  function vemDepois(a: Node, b: Node): boolean {
    return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  }

  it("cada bolha diz dia e hora, num <time> com o instante original", async () => {
    await montarNoFuso({
      historico: [
        mensagem({ sender_id: "eu", content: "minha", created_at: "2026-11-30T14:34:00Z" }),
        mensagem({ content: "do colega", created_at: "2026-11-30T14:35:00Z" }),
        mensagem({
          sender_id: "carla",
          sender_role: "client",
          content: "da cliente",
          created_at: "2026-11-30T14:36:00Z",
        }),
        mensagem({
          sender_id: null,
          sender_role: "",
          is_ai: true,
          content: "da Helô",
          created_at: "2026-11-30T14:37:00Z",
        }),
      ],
    });

    for (const [texto, iso] of [
      ["30/11/2026 às 11:34", "2026-11-30T14:34:00Z"],
      ["30/11/2026 às 11:35", "2026-11-30T14:35:00Z"],
      ["30/11/2026 às 11:36", "2026-11-30T14:36:00Z"],
      ["30/11/2026 às 11:37", "2026-11-30T14:37:00Z"],
    ]) {
      const quando = await screen.findByText(texto);
      expect(quando.tagName).toBe("TIME");
      expect(quando.getAttribute("datetime")).toBe(iso);
    }
    // O formato antigo, só a hora, não sobra em lugar nenhum.
    expect(screen.queryByText(/^\d{2}:\d{2}$/)).not.toBeInTheDocument();
  });

  it("a mensagem de sistema também traz dia e hora", async () => {
    await montarNoFuso({
      historico: [
        mensagem({
          sender_id: null,
          sender_role: "",
          is_system: true,
          content: "Chamado atribuído",
          created_at: "2026-11-30T14:34:00Z",
        }),
      ],
    });
    const quando = await screen.findByText("30/11/2026 às 11:34");
    const linha = quando.closest("[data-lado]");
    expect(linha?.getAttribute("data-lado")).toBe("centro");
    expect(linha?.textContent).toContain("Chamado atribuído");
  });

  it("o evento de anexo usa o mesmo formato e o mesmo fuso", async () => {
    await montarNoFuso({ eventos: [eventoEm("2026-11-30T14:34:00Z")] });
    const quando = await screen.findByText("30/11/2026 às 11:34");
    expect(quando.closest("[data-lado]")?.textContent).toMatch(/^Anexo adicionado por Bruno Lima/);
  });

  it("o fuso do chamado manda: Tóquio escreve outro dia e outra hora", async () => {
    const { container } = await montarNoFuso({
      fuso: TOQUIO,
      historico: [mensagem({ content: "noite em Tóquio", created_at: "2026-11-30T16:00:00Z" })],
    });
    expect(await screen.findByText("01/12/2026 às 01:00")).toBeInTheDocument();
    expect(separadores(container)).toEqual(["1 de dezembro de 2026"]);
  });

  it("sem fuso no chamado, vale o do navegador", async () => {
    const iso = "2026-11-30T14:34:00Z";
    await montarNoFuso({ fuso: null, historico: [mensagem({ content: "x", created_at: iso })] });
    const esperado = dataHoraDaMensagem(iso, fusoDoNavegador());
    expect(await screen.findByText(esperado as string)).toBeInTheDocument();
  });

  it("conversa vazia: nenhum separador", async () => {
    const { container } = await montarNoFuso();
    expect(
      await screen.findByText("Nenhuma mensagem ainda. Seja o primeiro a escrever.")
    ).toBeInTheDocument();
    expect(separadores(container)).toEqual([]);
  });

  it("um separador por dia, por extenso, antes do primeiro item do dia", async () => {
    // Relógio em 1º/12 à tarde: "1 de dezembro" é HOJE e "30 de novembro" é
    // ONTEM — o cenário em que um rótulo relativo apareceria, se existisse.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T15:00:00Z"));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { container } = await montarNoFuso({
      historico: [
        mensagem({ content: "dia 30, cedo", created_at: "2026-11-30T03:00:00Z" }),
        mensagem({ content: "dia 30, tarde", created_at: "2026-11-30T20:00:00Z" }),
        mensagem({ content: "dia 30, 23h59", created_at: "2026-12-01T02:59:00Z" }),
        mensagem({ content: "dia 1º", created_at: "2026-12-01T03:00:00Z" }),
        mensagem({ content: "véspera de ano", created_at: "2026-12-31T20:00:00Z" }),
        mensagem({ content: "ano novo", created_at: "2027-01-01T03:01:00Z" }),
      ],
    });
    await screen.findByText("dia 30, cedo");
    expect(separadores(container)).toEqual([
      "30 de novembro de 2026",
      "1 de dezembro de 2026",
      "31 de dezembro de 2026",
      "1 de janeiro de 2027",
    ]);
    // Nada de rótulo relativo.
    expect(screen.queryByText(/^(Hoje|Ontem)$/)).not.toBeInTheDocument();

    // O separador vem DEPOIS do último item do dia anterior e ANTES do primeiro do dia.
    const sep = container.querySelector('[data-separador-dia="2026-12-01"]')!;
    expect(vemDepois(screen.getByText("dia 30, 23h59"), sep)).toBe(true);
    expect(vemDepois(sep, screen.getByText("dia 1º"))).toBe(true);
    // O <time> do separador leva o dia civil, legível por máquina.
    expect(sep.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-01");
  });

  it("horários idênticos no mesmo dia: um separador só", async () => {
    const { container } = await montarNoFuso({
      historico: [
        mensagem({ content: "um", created_at: "2026-11-30T14:00:00Z" }),
        mensagem({ content: "dois", created_at: "2026-11-30T14:00:00Z" }),
      ],
    });
    await screen.findByText("dois");
    expect(separadores(container)).toEqual(["30 de novembro de 2026"]);
  });

  it("anexo intercalado abre o dia quando é o primeiro item dele", async () => {
    const { container } = await montarNoFuso({
      historico: [
        mensagem({ content: "antes", created_at: "2026-11-30T14:00:00Z" }),
        mensagem({ content: "depois do anexo", created_at: "2026-12-01T15:00:00Z" }),
      ],
      eventos: [eventoEm("2026-12-01T12:00:00Z")],
    });
    await screen.findByText("depois do anexo");
    expect(separadores(container)).toEqual(["30 de novembro de 2026", "1 de dezembro de 2026"]);

    const sep = container.querySelector('[data-separador-dia="2026-12-01"]')!;
    const ev = screen.getByText(/Anexo adicionado por/);
    expect(vemDepois(sep, ev)).toBe(true);
    expect(vemDepois(ev, screen.getByText("depois do anexo"))).toBe(true);
  });

  it("mensagem que chega ao vivo num dia novo ganha o separador; a seguinte, não", async () => {
    const { ws, container } = await montarNoFuso({
      historico: [mensagem({ content: "ontem", created_at: "2026-11-30T20:00:00Z" })],
    });
    await screen.findByText("ontem");
    expect(separadores(container)).toEqual(["30 de novembro de 2026"]);

    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: "message",
          data: mensagem({ content: "ao vivo, dia novo", created_at: "2026-12-01T03:01:00Z" }),
        }),
      });
    });
    expect(await screen.findByText("ao vivo, dia novo")).toBeInTheDocument();
    expect(screen.getByText("01/12/2026 às 00:01")).toBeInTheDocument();
    expect(separadores(container)).toEqual(["30 de novembro de 2026", "1 de dezembro de 2026"]);

    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: "message",
          data: mensagem({ content: "ao vivo, mesmo dia", created_at: "2026-12-01T10:00:00Z" }),
        }),
      });
    });
    expect(await screen.findByText("ao vivo, mesmo dia")).toBeInTheDocument();
    expect(separadores(container)).toEqual(["30 de novembro de 2026", "1 de dezembro de 2026"]);
  });

  it('data inválida não vira "Invalid Date" nem a hora de agora', async () => {
    const { container } = await montarNoFuso({
      historico: [mensagem({ content: "sem data", created_at: "lixo" })],
    });
    const bolha = (await screen.findByText("sem data")).closest("[data-lado]")!;
    expect(bolha.querySelector("time")).toBeNull();
    expect(container.textContent).not.toMatch(/Invalid Date|NaN/);
    expect(separadores(container)).toEqual([]);
  });

  it("data inválida no meio da conversa não embaralha os dias nem repete separador", async () => {
    // `NaN` no comparador deixava "30 de novembro" duas vezes e o dia 29 depois
    // do 30. Agora o item sem data vai para o fim, ainda visível.
    const erros = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = await montarNoFuso({
      historico: [
        mensagem({ id: "m1", content: "dia 30, cedo", created_at: "2026-11-30T14:00:00Z" }),
        mensagem({ id: "m2", content: "sem data", created_at: "lixo" }),
        mensagem({ id: "m3", content: "dia 30, noite", created_at: "2026-11-30T20:00:00Z" }),
      ],
      eventos: [eventoEm("2026-11-29T15:00:00Z")],
    });
    await screen.findByText("dia 30, noite");

    expect(separadores(container)).toEqual(["29 de novembro de 2026", "30 de novembro de 2026"]);
    const ev = screen.getByText(/Anexo adicionado por/);
    expect(vemDepois(ev, screen.getByText("dia 30, cedo"))).toBe(true);
    expect(vemDepois(screen.getByText("dia 30, cedo"), screen.getByText("dia 30, noite"))).toBe(
      true
    );
    expect(vemDepois(screen.getByText("dia 30, noite"), screen.getByText("sem data"))).toBe(true);
    // Chave React repetida vira aviso no console.
    expect(erros.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    erros.mockRestore();
  });

  it("evento de anexo sem data válida não ganha <time> nem separador", async () => {
    const { container } = await montarNoFuso({ eventos: [eventoEm("lixo")] });
    const linha = (await screen.findByText(/Anexo adicionado por/)).closest("[data-lado]")!;
    expect(linha.querySelector("time")).toBeNull();
    expect(container.textContent).not.toMatch(/Invalid Date|NaN/);
    expect(separadores(container)).toEqual([]);
  });

  it("Helô ou sistema como primeiro item do dia abrem o separador", async () => {
    const { container } = await montarNoFuso({
      historico: [
        mensagem({ id: "m1", content: "pergunta", created_at: "2026-11-30T14:00:00Z" }),
        mensagem({
          id: "m2",
          sender_id: null,
          sender_role: "",
          is_ai: true,
          content: "Helô de madrugada",
          created_at: "2026-12-01T04:00:00Z",
        }),
        mensagem({
          id: "m3",
          sender_id: null,
          sender_role: "",
          is_system: true,
          content: "Chamado reaberto",
          created_at: "2026-12-02T12:00:00Z",
        }),
      ],
    });
    await screen.findByText("Chamado reaberto");
    expect(separadores(container)).toEqual([
      "30 de novembro de 2026",
      "1 de dezembro de 2026",
      "2 de dezembro de 2026",
    ]);
    const dia1 = container.querySelector('[data-separador-dia="2026-12-01"]')!;
    const dia2 = container.querySelector('[data-separador-dia="2026-12-02"]')!;
    expect(vemDepois(dia1, screen.getByText("Helô de madrugada"))).toBe(true);
    expect(vemDepois(dia2, screen.getByText("Chamado reaberto"))).toBe(true);
  });

  it("o lado de cada bolha não muda (CHAT-01), e o separador não tem lado", async () => {
    const { container } = await montarNoFuso({
      papel: "client",
      historico: [
        mensagem({
          sender_id: "eu",
          sender_role: "client",
          content: "eu",
          created_at: "2026-11-30T14:00:00Z",
        }),
        mensagem({ content: "técnico", created_at: "2026-12-01T14:00:00Z" }),
        mensagem({
          sender_id: null,
          sender_role: "",
          is_ai: true,
          content: "Helô",
          created_at: "2026-12-01T15:00:00Z",
        }),
      ],
    });
    const lado = async (t: string) =>
      (await screen.findByText(t)).closest("[data-lado]")?.getAttribute("data-lado");
    expect(await lado("eu")).toBe("direita");
    expect(await lado("técnico")).toBe("esquerda");
    expect(await lado("Helô")).toBe("esquerda");
    expect(screen.getByText("Assistente IA")).toBeInTheDocument();
    for (const sep of container.querySelectorAll("[data-separador-dia]")) {
      expect(sep.closest("[data-lado]")).toBeNull();
    }
  });

  // ── Temas claro e escuro (TaskHS #2747, item 417) ─────────────────────
  //
  // O tema só troca as variáveis de cor (`.dark` no <html>, `colors.css`);
  // tamanho e posição saem das MESMAS classes nos dois. Sem navegador, o que se
  // prova é: (1) toda data/hora e todo separador pintam com token semântico —
  // nunca com paleta crua nem com variante `dark:`, que fariam o tema mudar
  // outra coisa além da cor —, e (2) o par texto/fundo de cada um aprova em AA
  // nos dois temas. A geometria em tela estreita, que por (1) não depende do
  // tema, foi medida na homologação mobile (R23: 360 a 1366 px).
  describe("temas claro e escuro (#2747, item 417)", () => {
    // Classe → token do `colors.css`, como o `tailwind.config` mapeia. Classe
    // de cor fora destas tabelas reprova: é token novo a medir, ou paleta crua.
    const TEXTO: Record<string, string> = {
      "text-conteudo-muted": "--text-muted",
      "text-conteudo": "--text-body",
    };
    const FUNDO: Record<string, string> = {
      "bg-surface": "--surface",
      "bg-surface-elevated": "--surface-elevated",
    };
    // `text-` de tamanho e alinhamento não é cor.
    const NAO_E_COR = /^text-(xs|sm|base|lg|\d?xl|\[\d+px\]|left|right|center|justify)$/;

    function corMaisProxima(el: Element, eCor: (c: string) => boolean): string | null {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = [...e.classList].find(eCor);
        if (c) return c;
      }
      return null;
    }

    async function montarTudo() {
      return montarNoFuso({
        historico: [
          mensagem({ id: "m1", sender_id: "eu", content: "minha", created_at: "2026-11-30T14:00:00Z" }),
          mensagem({ id: "m2", content: "do colega", created_at: "2026-11-30T14:05:00Z" }),
          mensagem({
            id: "m3",
            sender_id: "carla",
            sender_role: "client",
            content: "da cliente",
            created_at: "2026-12-01T14:00:00Z",
          }),
          mensagem({
            id: "m4",
            sender_id: null,
            sender_role: "",
            is_ai: true,
            content: "da Helô",
            created_at: "2026-12-01T14:05:00Z",
          }),
          mensagem({
            id: "m5",
            sender_id: null,
            sender_role: "",
            is_system: true,
            content: "Chamado atribuído",
            created_at: "2026-12-01T14:10:00Z",
          }),
        ],
        eventos: [eventoEm("2026-12-01T14:15:00Z")],
      });
    }

    it("toda data/hora e todo separador pintam só com token semântico, sem variante dark:", async () => {
      const { container } = await montarTudo();
      await screen.findByText("Chamado atribuído");
      const tempos = [...container.querySelectorAll("time")];
      // 5 mensagens, 1 evento de anexo e 2 separadores de dia.
      expect(tempos).toHaveLength(8);
      for (const t of tempos) {
        const texto = corMaisProxima(t, (c) => c.startsWith("text-") && !NAO_E_COR.test(c));
        const fundo = corMaisProxima(t, (c) => c.startsWith("bg-"));
        expect(Object.keys(TEXTO), `cor do texto de "${t.textContent}"`).toContain(texto);
        expect(Object.keys(FUNDO), `fundo de "${t.textContent}"`).toContain(fundo);
        for (let e: Element | null = t; e && e !== container; e = e.parentElement) {
          expect([...e.classList].filter((c) => c.startsWith("dark:")), `"${t.textContent}"`).toEqual([]);
        }
      }
    });

    it("o par texto/fundo de cada data/hora e separador aprova em AA nos dois temas", async () => {
      const { container } = await montarTudo();
      await screen.findByText("Chamado atribuído");
      const pares = new Set<string>();
      for (const t of container.querySelectorAll("time")) {
        const texto = corMaisProxima(t, (c) => c.startsWith("text-") && !NAO_E_COR.test(c))!;
        const fundo = corMaisProxima(t, (c) => c.startsWith("bg-"))!;
        pares.add(`${FUNDO[fundo]}|${TEXTO[texto]}`);
      }
      // A pílula do sistema e a do anexo assentam no elevado; o resto, no painel.
      expect([...pares].sort()).toEqual(["--surface-elevated|--text-muted", "--surface|--text-muted"]);
      for (const par of pares) {
        const [fundo, texto] = par.split("|");
        const claro = contraste(fundo, texto, "claro");
        const escuro = contraste(fundo, texto, "escuro");
        expect(claro, `${par}, tema claro`).toBeGreaterThanOrEqual(AA);
        expect(escuro, `${par}, tema escuro`).toBeGreaterThanOrEqual(AA);
        // Os dois temas foram lidos de fato: valores diferentes do mesmo par.
        expect(claro).not.toBe(escuro);
      }
    });
  });
});

describe("ChatPanel — cabeçalho da bolha com nome curto e hora", () => {
  preparaOPainel();

  it("mostra só primeiro e segundo nome, com o nome inteiro no title", async () => {
    await montar({
      historico: [
        mensagem({
          sender_id: "cliente-1",
          sender_name: "Emanuele Stefane Rodrigues Sant'Ana",
          sender_role: "client",
          content: "segue o comprovante",
        }),
      ],
    });
    const nome = await screen.findByText("Emanuele Stefane");
    expect(nome).toHaveAttribute("title", "Emanuele Stefane Rodrigues Sant'Ana");
    expect(screen.queryByText(/Rodrigues/)).not.toBeInTheDocument();
  });

  it("pula a partícula no nome curto", async () => {
    await montar({
      historico: [mensagem({ sender_name: "Maria da Silva Costa", content: "oi" })],
    });
    expect(await screen.findByText("Maria Silva")).toBeInTheDocument();
  });

  it("a hora vem no cabeçalho, antes do texto da bolha", async () => {
    await montar({
      historico: [
        mensagem({ content: "do colega", created_at: "2026-11-30T14:35:00Z" }),
        mensagem({ sender_id: "eu", content: "minha", created_at: "2026-11-30T14:36:00Z" }),
      ],
    });
    const textos = ["do colega", "minha"];
    const horas = [...document.querySelectorAll("time")].filter((t) =>
      /\d{2}\/\d{2}\/\d{4} às/.test(t.textContent ?? ""),
    );
    expect(horas).toHaveLength(2);
    for (const [i, texto] of textos.entries()) {
      const conteudo = await screen.findByText(texto);
      expect(
        horas[i].compareDocumentPosition(conteudo) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("o anexo adicionado também usa o nome curto", async () => {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    render(
      <ChatPanel
        ticketId="t-1"
        currentUserId="eu"
        currentUserRole="admin"
        eventosDeAnexo={[
          {
            id: "ev-1",
            created_at: "2026-11-30T14:35:00Z",
            autor: "Emanuele Stefane Rodrigues Sant'Ana",
            papel: "client",
            anexo: null,
          },
        ]}
      />,
    );
    await act(async () => {});
    expect(screen.getByText(/Anexo adicionado por Emanuele Stefane \(/)).toBeInTheDocument();
  });
});

/**
 * Celular e tablet. A conversa era uma caixa de 320px dentro de uma página que
 * também rola, e a rolagem automática até a última mensagem arrastava a página
 * inteira: quem abria o chamado caía no meio dela, sem título nem status.
 * Decidido em 22/12/2026: a rolagem fica presa à caixa da conversa, um botão
 * abre a conversa em tela cheia abaixo de `lg`, e onde o toque é o jeito
 * principal de apontar o Enter pula linha e só o botão envia.
 */
describe("ChatPanel — no celular", () => {
  preparaOPainel();

  /** Finge a forma principal de apontar. Sem stub, `matchMedia` diria "mouse". */
  function telaDeToque(toque: boolean) {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: toque && query.includes("pointer: coarse"),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  }

  it("abrir a conversa rola só a caixa de mensagens, e não a página", async () => {
    const altura = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(500);
    onTestFinished(() => altura.mockRestore());

    await montar({ historico: [mensagem({ content: "primeira" })] });

    const lista = screen.getByTestId("mensagens-do-chat");
    await waitFor(() => expect(lista.scrollTop).toBe(500));
    // `scrollIntoView` rola TODOS os ancestrais que rolam — a página junto.
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("o botão de tela cheia só aparece abaixo do computador", async () => {
    await montar();
    expect(
      screen.getByRole("button", { name: "Expandir a conversa" }),
    ).toHaveClass("lg:hidden");
  });

  it("a tela cheia cobre tudo, identifica o chamado e já traz o campo", async () => {
    await montar({ papel: "client", identificacao: <span>HS-2026-0024</span> });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("HS-2026-0024")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));

    const tela = screen.getByRole("dialog", { name: "Conversa do chamado" });
    expect(tela).toHaveAttribute("aria-modal", "true");
    expect(tela).toHaveClass("fixed", "inset-0");
    expect(within(tela).getByText("HS-2026-0024")).toBeInTheDocument();
    expect(within(tela).getByRole("textbox")).toBeInTheDocument();
    expect(within(tela).getByRole("button", { name: "Voltar ao chamado" })).toHaveFocus();
  });

  it("na tela cheia a caixa de mensagens perde a altura fixa e ocupa o espaço", async () => {
    await montar();
    const lista = screen.getByTestId("mensagens-do-chat");
    expect(lista).toHaveClass("h-[320px]");

    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));

    expect(lista).not.toHaveClass("h-[320px]");
    expect(lista).toHaveClass("flex-1", "min-h-0");
  });

  it("Voltar ao chamado fecha a tela cheia e devolve o foco ao botão de expandir", async () => {
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));

    fireEvent.click(screen.getByRole("button", { name: "Voltar ao chamado" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expandir a conversa" }),
    ).toHaveFocus();
  });

  it("abrir o chamado não puxa o foco para o botão de expandir (StrictMode roda o efeito 2 vezes)", async () => {
    vi.mocked(getChatMessages).mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof getChatMessages>>);
    render(
      <StrictMode>
        <ChatPanel ticketId="t-1" currentUserId="eu" currentUserRole="client" />
      </StrictMode>,
    );
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Expandir a conversa" })).not.toHaveFocus();
  });

  it("Escape também fecha a tela cheia", async () => {
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Expandir a conversa" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("no computador, Enter envia e Shift+Enter não", async () => {
    telaDeToque(false);
    const ws = await montar();
    await abre(ws);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "oi" } });

    await act(async () => {
      fireEvent.keyDown(campo, { key: "Enter", shiftKey: true });
    });
    expect(ws.enviados).toHaveLength(0);

    await act(async () => {
      fireEvent.keyDown(campo, { key: "Enter" });
    });
    expect(ws.enviados).toHaveLength(1);
    expect(screen.getByText(/Enter para enviar/)).toBeInTheDocument();
  });

  it("no celular, Enter pula linha e só o botão envia", async () => {
    telaDeToque(true);
    const ws = await montar({ papel: "client" });
    await abre(ws);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "oi" } });

    let seguiu = false;
    await act(async () => {
      seguiu = fireEvent.keyDown(campo, { key: "Enter" });
    });
    // Não prevenido: quem pula a linha é o próprio navegador.
    expect(seguiu).toBe(true);
    expect(ws.enviados).toHaveLength(0);

    // Celular não tem Shift: a dica de teclado sai, e o campo não promete Enter.
    expect(screen.queryByText(/Enter para enviar/)).not.toBeInTheDocument();
    expect(campo).toHaveAttribute("placeholder", "Escreva uma mensagem…");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    });
    expect(ws.enviados).toHaveLength(1);
  });
});
