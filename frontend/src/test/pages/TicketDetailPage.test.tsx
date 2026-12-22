import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// As props do chat ficam guardadas: o painel é mockado, e o que a página
// promete a ele (os acontecimentos de anexo) só se mede por aqui.
let propsDoChat: Record<string, unknown> = {};
vi.mock("../../components/chat/ChatPanel", () => ({
  ChatPanel: (p: Record<string, unknown>) => {
    propsDoChat = p;
    return null;
  },
}));
vi.mock("../../components/kb/KBSuggestionsPanel", () => ({
  KBSuggestionsPanel: () => null,
}));
// O papel e lido a CADA render (dentro do `useAuth`), entao a variavel pode
// ser trocada por teste — o `vi.mock` so e hoisted na definicao da fabrica.
let papelDoUsuario = "admin";
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", role: papelDoUsuario, name: "Admin" } }),
}));
// A rede é falsa; as regras puras (`tipoDePrevia`, `canPreview`) são as de
// verdade — o visualizador decide o que mostrar por elas.
vi.mock("../../services/attachmentService", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../services/attachmentService")>();
  return {
    ...real,
    getAttachments: vi.fn(),
    uploadAttachments: vi.fn(),
    deleteAttachment: vi.fn(),
    downloadAttachment: vi.fn(),
    getAttachmentUrl: vi.fn(),
    requestAttachmentsArchive: vi.fn(),
  };
});
vi.mock("../../services/ticketService", () => ({
  assignTicket: vi.fn(),
  toggleTicketAi: vi.fn(),
  createTicketCall: vi.fn(),
  createTicketNote: vi.fn(),
  deleteTicketNote: vi.fn(),
  getTicket: vi.fn(),
  getTicketHistory: vi.fn(),
  listTicketNotes: vi.fn(),
  reopenTicket: vi.fn(),
  resolveTicket: vi.fn(),
  extendSla: vi.fn(),
  previewSlaExtension: vi.fn(),
  updateClientObservation: vi.fn(),
  updateTicketPriority: vi.fn(),
  updateTicketStatus: vi.fn(),
}));
vi.mock("../../services/surveyService", () => ({
  getTicketSurvey: vi.fn(),
  submitSurvey: vi.fn(),
}));
vi.mock("../../services/userService", () => ({
  getTechnicians: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("../../services/tagService", () => ({
  getTags: vi.fn(),
  setTicketTags: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import TicketDetailPage, {
  CHAVE_WEBPHONE_ORIENTADO,
} from "../../pages/tickets/TicketDetailPage";
import * as ticketService from "../../services/ticketService";
import * as attachmentService from "../../services/attachmentService";
import * as surveyService from "../../services/surveyService";
import * as userService from "../../services/userService";
import * as tagService from "../../services/tagService";
import { escolherNoMenu } from "../helpers/menu";
import { ERRO_TELEFONE } from "../../lib/telefone";
import { fusoDoNavegador } from "../../lib/agenda";

/**
 * O que esta tela tinha, e que estes casos prendem.
 *
 * **Quatro mapas locais**, nenhum concordando com o resto: `STATUS_LABEL`
 * duplicava o módulo, `PRIORITY_LABEL` era o nono mapa de prioridade,
 * `PRIORITY_COLOR` era o décimo — com um quarto esquema de cor, sky/yellow/
 * orange/red — e `CATEGORY_LABEL` era a terceira cópia das categorias.
 *
 * **Duas navegações vestidas de botão.** A trilha era um `<button
 * onClick={navigate(-1)}>` com a linha inteira dentro, então o nome acessível
 * do controle era "Tickets / HS-2026-0001" — a página de onde se vem e a página
 * onde se está, num controle só. E o "Editar ticket" navegava por `onClick`.
 */
const TICKET = {
  id: "t1",
  protocol: "HS-2026-0001",
  title: "Impressora não imprime",
  description: "Não imprime nada",
  status: "open",
  priority: "high",
  category: "hardware",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  equipments: [],
  tags: [],
  creator_name: "Cliente",
  // O contrato do relógio de SLA (23/09/2026). Sem prazo nenhum aqui: o chip
  // não desenha, e os casos desta tela não são sobre ele.
  sla_response_vence_em: null,
  sla_resolve_vence_em: null,
  sla_response_restante_min: null,
  sla_resolve_restante_min: null,
  sla_response_total_min: null,
  sla_resolve_total_min: null,
  expediente: null,
  sla_resolve_extension_total_min: 0,
} as unknown as Awaited<ReturnType<typeof ticketService.getTicket>>;

/** Uma nota interna, para os casos do diálogo de exclusão. */
const NOTA = {
  id: "n1",
  ticket_id: "t1",
  author_id: "u9",
  author_name: "Bruno Lima",
  content: "Cliente ligou de novo.",
  created_at: new Date().toISOString(),
} as unknown as Awaited<
  ReturnType<typeof ticketService.listTicketNotes>
>[number];

/**
 * Leva a outro chamado sem remontar a página — o que o sino do Topbar faz.
 * A rota `/tickets/:id` não tem `key`, então a instância é a mesma.
 */
function IrPara({ destino }: { destino: string }) {
  const navegar = useNavigate();
  return (
    <button type="button" onClick={() => navegar(destino)}>
      ir para o outro chamado
    </button>
  );
}

async function montar(
  notas: (typeof NOTA)[] = [],
  chamado: typeof TICKET = TICKET,
  historico: unknown[] = [],
  extra?: ReactNode,
) {
  vi.mocked(ticketService.getTicket).mockResolvedValue(chamado as never);
  vi.mocked(ticketService.getTicketHistory).mockResolvedValue({
    items: historico,
  } as never);
  vi.mocked(ticketService.listTicketNotes).mockResolvedValue(notas as never);
  vi.mocked(attachmentService.getAttachments).mockResolvedValue({ items: [] } as never);
  vi.mocked(surveyService.getTicketSurvey).mockResolvedValue(null as never);
  vi.mocked(userService.getTechnicians).mockResolvedValue([] as never);
  vi.mocked(tagService.getTags).mockResolvedValue([] as never);

  render(
    <MemoryRouter initialEntries={["/tickets/t1"]}>
      {extra}
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Impressora não imprime" }),
    ).toBeInTheDocument(),
  );
}

describe("TicketDetailPage", () => {
  it("a trilha é um link para a lista, e o protocolo não finge ser clicável", async () => {
    await montar();
    expect(screen.getByRole("link", { name: "Tickets" })).toHaveAttribute(
      "href",
      "/tickets",
    );
    expect(
      screen.queryByRole("link", { name: /HS-2026-0001/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /HS-2026-0001/ }),
    ).not.toBeInTheDocument();
  });

  it("a tela cheia do chat no celular identifica o chamado: protocolo e status", async () => {
    await montar();
    const { container } = render(<>{propsDoChat.identificacao as ReactNode}</>);
    expect(within(container).getByText("HS-2026-0001")).toBeInTheDocument();
    expect(within(container).getByText("Aberto")).toBeInTheDocument();
  });

  it("Editar ticket é um LINK, e não um botão", async () => {
    // Navegação é link. O botão tirava dele abrir em aba nova, menu de
    // contexto, destino na barra de status e o anúncio certo.
    await montar();
    expect(
      screen.getByRole("link", { name: /Editar ticket/ }),
    ).toHaveAttribute("href", "/tickets/t1/edit");
  });

  it("a prioridade fala a língua do módulo", async () => {
    // `PRIORITY_LABEL` daqui já dizia o feminino certo — foi este mapa que a
    // emenda E17 citou como o lado correto da divergência. O que saiu foi a
    // duplicação, não o texto.
    await montar();
    expect(screen.getAllByText("Alta").length).toBeGreaterThan(0);
  });

  it("a categoria sai do módulo, e não da terceira cópia", async () => {
    await montar();
    expect(screen.getAllByText("Hardware").length).toBeGreaterThan(0);
  });

  /**
   * O `confirm()` nativo desta tela saiu pela D9.3. Ele perguntava "Deletar
   * esta nota?" — a mesma frase para todas as notas da coluna —, e o
   * `confirm()` do jsdom devolve `undefined`: o caminho de exclusão da nota
   * NUNCA foi exercido por caso nenhum até aqui.
   *
   * O caso mede a FRASE do diálogo, e cobra o nome NO MESMO parágrafo — o
   * autor já está escrito na lista atrás, então contar ocorrências na tela
   * deixaria passar uma frase que não nomeia nada.
   */
  it("o diálogo se anuncia nomeando o que será excluído", async () => {
    // O título do `Modal` é o NOME ACESSÍVEL do diálogo: o componente põe
    // `role="dialog"` com `aria-labelledby` apontando para o `<h2>` do título.
    // É a primeira coisa que o leitor de tela anuncia — e um título "Excluir"
    // seco deixaria quem não vê a tela sem saber o quê. O corpo também nomeia,
    // mas o corpo vem DEPOIS do nome, e só se a pessoa continuar.
    await montar([NOTA]);

    fireEvent.click(await screen.findByText("Cliente ligou de novo."));
    fireEvent.click(await screen.findByRole("button", { name: "Deletar" }));

    expect(
      await screen.findByRole("dialog", { name: "Excluir nota interna" }),
    ).toBeInTheDocument();
  });

  it("excluir nota interna nomeia a nota, e só apaga ao confirmar", async () => {
    vi.mocked(ticketService.deleteTicketNote).mockClear();
    vi.mocked(ticketService.deleteTicketNote).mockResolvedValue(
      undefined as never,
    );
    await montar([NOTA]);

    fireEvent.click(await screen.findByText("Cliente ligou de novo."));
    fireEvent.click(await screen.findByRole("button", { name: "Deletar" }));

    const frase = await screen.findByText(/não pode ser desfeita/);
    expect(frase).toHaveTextContent("Bruno Lima");
    expect(ticketService.deleteTicketNote).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByText(/não pode ser desfeita/)).not.toBeInTheDocument(),
    );
    expect(ticketService.deleteTicketNote).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByText("Cliente ligou de novo."));
    fireEvent.click(await screen.findByRole("button", { name: "Deletar" }));
    await screen.findByText(/não pode ser desfeita/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

    await waitFor(() =>
      expect(ticketService.deleteTicketNote).toHaveBeenCalledWith("t1", "n1"),
    );
  });
});

/**
 * O backend exige `sla_breach_justification` para resolver chamado fora do
 * prazo (`105878d`), e o front nunca ganhou o campo. Em 11/09 isso estava em
 * produção: quem tentava concluir um chamado vencido via um toast de 4 s com o
 * nome técnico do campo, e o modal ficava aberto sem ter onde escrever — cada
 * nova tentativa devolvia o mesmo 422.
 *
 * O campo aparece quando o SERVIDOR tem certeza: marca de violação ligada (que
 * ele sempre respeita), ou o próprio 422. Prever pela data no front foi
 * recusado — sem a pausa acumulada, o cálculo acha vencido o que não está, e o
 * relatório de SLA violado filtra pela presença da justificativa. Pela mesma
 * razão, nada pode sobrar de um pedido para o outro: um texto esquecido que
 * saísse no corpo de um chamado sem violação o poria no relatório.
 */
describe("justificativa de SLA violado", () => {
  const DETAIL_422 =
    "Este chamado passou do prazo (o de resolução). Informe 'sla_breach_justification' com o motivo do atraso para resolvê-lo.";
  const ERRO_422 = { response: { status: 422, data: { detail: DETAIL_422 } } };
  const EM_ATENDIMENTO = { ...TICKET, status: "in_progress" } as typeof TICKET;
  const VENCIDO = { ...EM_ATENDIMENTO, sla_resolve_breach: true } as typeof TICKET;

  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.mocked(ticketService.resolveTicket).mockReset();
    vi.mocked(ticketService.updateTicketStatus).mockReset();
  });

  async function abrirConclusao() {
    fireEvent.click(screen.getAllByRole("button", { name: "Concluir ticket" })[0]);
    const dialogo = await screen.findByRole("dialog", { name: "Concluir ticket" });
    fireEvent.change(within(dialogo).getByLabelText("Nota de resolução"), {
      target: { value: "Placa trocada." },
    });
    return dialogo;
  }

  async function abrirStatus() {
    fireEvent.click(screen.getByRole("button", { name: "Alterar status" }));
    return screen.findByRole("dialog", { name: "Alterar status" });
  }

  it("com a marca de violação ligada, o motivo é pedido antes de concluir", async () => {
    vi.mocked(ticketService.resolveTicket).mockResolvedValue({
      ...VENCIDO,
      status: "resolved",
    } as never);
    await montar([], VENCIDO);
    const dialogo = await abrirConclusao();

    expect(
      within(dialogo).getByText(/passou do prazo \(o de resolução\)/),
    ).toBeInTheDocument();
    // Aberto já com o aviso, ele é conteúdo do diálogo, e não região viva:
    // anunciá-lo de novo leria a consequência fora de ordem (emenda E12).
    expect(within(dialogo).queryByRole("status")).not.toBeInTheDocument();
    const campo = within(dialogo).getByLabelText("Motivo do atraso *");
    // O limite do backend. Sem ele, o excedente voltaria como 422 de
    // validação — que não é pedido de justificativa e cai no toast em inglês.
    expect(campo).toHaveAttribute("maxlength", "2000");
    const confirmar = within(dialogo).getByRole("button", { name: "Confirmar conclusão" });
    expect(confirmar).toBeDisabled();

    fireEvent.change(campo, { target: { value: "Peça importada atrasou." } });
    expect(confirmar).toBeEnabled();
    fireEvent.click(confirmar);

    await waitFor(() =>
      expect(vi.mocked(ticketService.resolveTicket).mock.lastCall).toEqual([
        "t1",
        "Placa trocada.",
        "Peça importada atrasou.",
      ]),
    );
  });

  it("sem marca, conclui sem pedir motivo e sem mandar justificativa", async () => {
    vi.mocked(ticketService.resolveTicket).mockResolvedValue({
      ...EM_ATENDIMENTO,
      status: "resolved",
    } as never);
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirConclusao();

    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar conclusão" }));

    await waitFor(() =>
      expect(vi.mocked(ticketService.resolveTicket).mock.lastCall).toEqual([
        "t1",
        "Placa trocada.",
        undefined,
      ]),
    );
  });

  it("o 422 da justificativa abre o campo no modal, e não vira toast", async () => {
    vi.mocked(ticketService.resolveTicket)
      .mockRejectedValueOnce(ERRO_422)
      .mockResolvedValueOnce({ ...EM_ATENDIMENTO, status: "resolved" } as never);
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirConclusao();
    const confirmar = within(dialogo).getByRole("button", { name: "Confirmar conclusão" });
    fireEvent.click(confirmar);

    const campo = await within(dialogo).findByLabelText("Motivo do atraso *");
    expect(toast.error).not.toHaveBeenCalled();
    // O aviso CHEGOU: aqui ele é região viva.
    expect(within(dialogo).getByRole("status")).toHaveTextContent(
      "passou do prazo (o de resolução)",
    );
    // A pessoa acabou de clicar em confirmar: o foco vai para o que falta, e
    // quem chega pelo foco ouve o porquê na descrição do campo — região viva
    // inserida já preenchida não tem anúncio garantido.
    await waitFor(() => expect(campo).toHaveFocus());
    expect(campo).toHaveAccessibleDescription(
      expect.stringContaining("passou do prazo (o de resolução)"),
    );
    // A nota que a pessoa escreveu não se perde no caminho.
    expect(within(dialogo).getByLabelText("Nota de resolução")).toHaveValue(
      "Placa trocada.",
    );
    expect(confirmar).toBeDisabled();

    fireEvent.change(campo, { target: { value: "Peça importada atrasou." } });
    fireEvent.click(confirmar);

    await waitFor(() =>
      expect(vi.mocked(ticketService.resolveTicket).mock.lastCall).toEqual([
        "t1",
        "Placa trocada.",
        "Peça importada atrasou.",
      ]),
    );
  });

  it("outro erro da API continua no toast, e não pede motivo", async () => {
    vi.mocked(ticketService.resolveTicket).mockRejectedValue({
      response: { status: 409, data: { detail: "Este chamado já foi resolvido." } },
    });
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirConclusao();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar conclusão" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
  });

  it("Cancelar descarta o motivo e o veredito do 422", async () => {
    // Antes, só o X, o Esc e o fundo limpavam. O Cancelar guardava o texto e o
    // 422 — e o próximo chamado aberto na mesma tela herdava os dois.
    vi.mocked(ticketService.resolveTicket).mockRejectedValueOnce(ERRO_422);
    await montar([], EM_ATENDIMENTO);
    let dialogo = await abrirConclusao();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar conclusão" }));
    fireEvent.change(await within(dialogo).findByLabelText("Motivo do atraso *"), {
      target: { value: "Peça importada atrasou." },
    });

    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Concluir ticket" })).not.toBeInTheDocument(),
    );

    dialogo = await abrirConclusao();
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
  });

  it("trocar de chamado na mesma tela não leva o motivo junto", async () => {
    // O sino leva a outro chamado sem remontar a página. Os dois estão
    // vencidos, então o campo aparece nos dois — e no segundo tem de vir vazio.
    const OUTRO_VENCIDO = { ...VENCIDO, id: "t2", protocol: "HS-2026-0002" } as typeof TICKET;
    await montar([], VENCIDO, [], <IrPara destino="/tickets/t2" />);
    vi.mocked(ticketService.getTicket).mockImplementation(
      async (id: string) => (id === "t2" ? OUTRO_VENCIDO : VENCIDO) as never,
    );
    const dialogo = await abrirConclusao();
    fireEvent.change(within(dialogo).getByLabelText("Motivo do atraso *"), {
      target: { value: "Peça importada atrasou." },
    });

    fireEvent.click(screen.getByText("ir para o outro chamado"));

    await waitFor(() => expect(ticketService.getTicket).toHaveBeenLastCalledWith("t2"));
    await waitFor(() =>
      expect(within(dialogo).getByLabelText("Motivo do atraso *")).toHaveValue(""),
    );
  });

  it("fechar com a resposta a caminho não engole o 422", async () => {
    // Fechado antes de o 422 chegar, o modal sumia e o erro também: nem toast,
    // nem campo, e o chamado continuava sem resolver.
    let rejeitar: (motivo: unknown) => void = () => {};
    vi.mocked(ticketService.resolveTicket).mockReturnValueOnce(
      new Promise((_, r) => {
        rejeitar = r;
      }) as never,
    );
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirConclusao();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar conclusão" }));

    fireEvent.keyDown(within(dialogo).getByLabelText("Nota de resolução"), {
      key: "Escape",
    });
    expect(screen.getByRole("dialog", { name: "Concluir ticket" })).toBeInTheDocument();

    rejeitar(ERRO_422);
    expect(await within(dialogo).findByLabelText("Motivo do atraso *")).toBeInTheDocument();
  });

  it("Alterar status pede o motivo só quando o destino é Resolvido", async () => {
    vi.mocked(ticketService.updateTicketStatus).mockResolvedValue({
      ...EM_ATENDIMENTO,
      status: "resolved",
    } as never);
    await montar([], { ...EM_ATENDIMENTO, sla_response_breach: true } as typeof TICKET);
    const dialogo = await abrirStatus();
    const status = within(dialogo).getByLabelText("Novo status");

    // O campo é um menu, e o menu escolhe pelo RÓTULO — "Aguardando cliente" é
    // o `awaiting_client`, "Resolvido" é o `resolved`. O painel abre num portal
    // fora do diálogo, e quem cuida disso é o auxiliar.
    escolherNoMenu(status, "Aguardando cliente");
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();

    escolherNoMenu(status, "Resolvido");
    expect(
      within(dialogo).getByText(/passou do prazo \(o de primeira resposta\)/),
    ).toBeInTheDocument();
    // Dois campos de "motivo" lado a lado induziam a escrever a justificativa
    // no comentário — que o cliente vê no histórico dele.
    expect(within(dialogo).queryAllByPlaceholderText(/motivo/i)).toHaveLength(0);
    const confirmar = within(dialogo).getByRole("button", { name: "Confirmar" });
    expect(confirmar).toBeDisabled();

    fireEvent.change(within(dialogo).getByLabelText("Motivo do atraso *"), {
      target: { value: "Peça importada atrasou." },
    });
    fireEvent.click(confirmar);

    await waitFor(() =>
      expect(vi.mocked(ticketService.updateTicketStatus).mock.lastCall).toEqual([
        "t1",
        "resolved",
        undefined,
        "Peça importada atrasou.",
      ]),
    );
  });

  it("o texto que ficou no campo não vai de carona para outro status", async () => {
    vi.mocked(ticketService.updateTicketStatus).mockResolvedValue({
      ...VENCIDO,
      status: "awaiting_client",
    } as never);
    await montar([], VENCIDO);
    const dialogo = await abrirStatus();
    const status = within(dialogo).getByLabelText("Novo status");

    escolherNoMenu(status, "Resolvido");
    fireEvent.change(within(dialogo).getByLabelText("Motivo do atraso *"), {
      target: { value: "Peça importada atrasou." },
    });
    escolherNoMenu(status, "Aguardando cliente");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

    await waitFor(() =>
      expect(vi.mocked(ticketService.updateTicketStatus).mock.lastCall).toEqual([
        "t1",
        "awaiting_client",
        undefined,
        undefined,
      ]),
    );
  });

  it("no Alterar status, o 422 da justificativa também abre o campo", async () => {
    vi.mocked(ticketService.updateTicketStatus)
      .mockRejectedValueOnce(ERRO_422)
      .mockResolvedValueOnce({ ...EM_ATENDIMENTO, status: "resolved" } as never);
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirStatus();
    escolherNoMenu(within(dialogo).getByLabelText("Novo status"), "Resolvido");
    const confirmar = within(dialogo).getByRole("button", { name: "Confirmar" });
    fireEvent.click(confirmar);

    const campo = await within(dialogo).findByLabelText("Motivo do atraso *");
    expect(toast.error).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: "Peça importada atrasou." } });
    fireEvent.click(confirmar);

    await waitFor(() =>
      expect(vi.mocked(ticketService.updateTicketStatus).mock.lastCall).toEqual([
        "t1",
        "resolved",
        undefined,
        "Peça importada atrasou.",
      ]),
    );
  });

  it("no Alterar status, outro erro da API continua no toast", async () => {
    vi.mocked(ticketService.updateTicketStatus).mockRejectedValue({
      response: { status: 409, data: { detail: "Transição de status não permitida." } },
    });
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirStatus();
    escolherNoMenu(within(dialogo).getByLabelText("Novo status"), "Resolvido");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
  });

  it("fechar pelo X também descarta o veredito do 422", async () => {
    vi.mocked(ticketService.resolveTicket).mockRejectedValueOnce(ERRO_422);
    await montar([], EM_ATENDIMENTO);
    let dialogo = await abrirConclusao();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar conclusão" }));
    await within(dialogo).findByLabelText("Motivo do atraso *");

    fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Concluir ticket" })).not.toBeInTheDocument(),
    );

    dialogo = await abrirConclusao();
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
  });

  it("no Alterar status, Cancelar também descarta o veredito do 422", async () => {
    vi.mocked(ticketService.updateTicketStatus).mockRejectedValueOnce(ERRO_422);
    await montar([], EM_ATENDIMENTO);
    let dialogo = await abrirStatus();
    escolherNoMenu(within(dialogo).getByLabelText("Novo status"), "Resolvido");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));
    await within(dialogo).findByLabelText("Motivo do atraso *");

    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Alterar status" })).not.toBeInTheDocument(),
    );

    dialogo = await abrirStatus();
    escolherNoMenu(within(dialogo).getByLabelText("Novo status"), "Resolvido");
    expect(within(dialogo).queryByLabelText("Motivo do atraso *")).not.toBeInTheDocument();
  });

  it("no Alterar status, a resposta a caminho trava o fechar e o destino", async () => {
    // Trocar o destino ou fechar com a requisição correndo faria o 422 chegar
    // sem ter onde aparecer: sem toast e sem campo.
    let rejeitar: (motivo: unknown) => void = () => {};
    vi.mocked(ticketService.updateTicketStatus).mockReturnValueOnce(
      new Promise((_, r) => {
        rejeitar = r;
      }) as never,
    );
    await montar([], EM_ATENDIMENTO);
    const dialogo = await abrirStatus();
    const status = within(dialogo).getByLabelText("Novo status");
    escolherNoMenu(status, "Resolvido");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

    expect(status).toBeDisabled();
    fireEvent.keyDown(within(dialogo).getByLabelText("Comentário (opcional)"), {
      key: "Escape",
    });
    expect(screen.getByRole("dialog", { name: "Alterar status" })).toBeInTheDocument();

    rejeitar(ERRO_422);
    expect(await within(dialogo).findByLabelText("Motivo do atraso *")).toBeInTheDocument();
  });

  it("o histórico mostra a justificativa com nome legível e o texto", async () => {
    // Antes, a entrada aparecia com o nome cru do campo, e o texto — a razão de
    // a entrada existir — não era desenhado.
    await montar([], TICKET, [
      {
        id: "h1",
        ticket_id: "t1",
        user_id: "u1",
        user_name: "Admin",
        field: "sla_breach_justification",
        old_value: null,
        new_value: "Peça importada atrasou.",
        comment: "Justificativa do SLA violado",
        created_at: new Date().toISOString(),
      },
    ]);
    fireEvent.click(screen.getByText("Atividade"));

    expect(
      await screen.findByText("Peça importada atrasou.", { exact: false }),
    ).toBeInTheDocument();
    // O rótulo aparece UMA vez. O comentário que o backend grava junto só o
    // repete — desenhado, diria a mesma coisa duas vezes, entre aspas.
    expect(screen.getAllByText(/Justificativa do SLA violado/)).toHaveLength(1);
    expect(screen.queryByText("sla_breach_justification")).not.toBeInTheDocument();
  });
});


/**
 * A triagem (22/09/2026).
 *
 * O chamado nasce sem prioridade, e quem a define e tecnico ou administrador.
 * O que estes casos prendem: o cliente nao ve o controle, a ausencia se le em
 * palavras, e a triagem passa pelo endpoint de prioridade — nao pelo PATCH
 * generico, que abriria junto titulo, categoria e produto.
 */
describe("prioridade na triagem", () => {
  const SEM_PRIORIDADE = { ...TICKET, priority: null } as typeof TICKET;

  beforeEach(() => {
    papelDoUsuario = "admin";
    vi.mocked(ticketService.updateTicketPriority).mockReset();
  });

  it("antes da triagem a tela diz 'Sem prioridade' nos tres lugares", async () => {
    // TRES: o cabecalho (ao lado do status) e o painel de Propriedades, que
    // ficam a vista; e a ficha "Informacoes do chamado", que mora na aba
    // Detalhes. Contar e o que distingue um deles regredindo —
    // `toBeGreaterThan(0)` continuava verde com dois dos tres quebrados, e foi
    // a mutacao do painel que mostrou isso.
    await montar([], SEM_PRIORIDADE);
    expect(screen.getAllByText("Sem prioridade")).toHaveLength(2);
    // E nao inventa um nivel no lugar.
    expect(screen.queryByText("Média")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Detalhes"));
    expect(screen.getAllByText("Sem prioridade")).toHaveLength(3);
  });

  it("o cliente nao ve controle de prioridade", async () => {
    papelDoUsuario = "client";
    await montar([], SEM_PRIORIDADE);
    expect(
      screen.queryByRole("button", { name: /prioridade/i }),
    ).not.toBeInTheDocument();
    // Mas continua vendo o estado do chamado.
    expect(screen.getAllByText("Sem prioridade").length).toBeGreaterThan(0);
  });

  it("o cliente com a secao de acoes ABERTA ainda nao ve a triagem", async () => {
    // O caso acima passa pelo guarda de FORA (`isStaff || canReopen`): com o
    // chamado aberto, o cliente nao recebe a secao de Acoes, e o guarda do
    // botao nunca chega a ser consultado. A mutacao mostrou isso — trocar o
    // `isStaff` do botao por `true` nao derrubava nada.
    //
    // Aqui a secao EXISTE para o cliente: chamado dele, resolvido, dentro do
    // prazo de reabertura. Ele ve "Reabrir chamado" ao lado, e e o guarda do
    // proprio botao que precisa segurar a triagem.
    papelDoUsuario = "client";
    const amanha = new Date(Date.now() + 86_400_000).toISOString();
    await montar([], {
      ...SEM_PRIORIDADE,
      status: "resolved",
      creator_id: "u1",
      reopen_deadline: amanha,
    } as typeof TICKET);

    // Dois controles levam a reabertura (a barra lateral e o rodape da
    // conversa); o que importa e que a secao de Acoes esta na tela.
    expect(screen.getAllByRole("button", { name: /Reabrir/i }).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /prioridade/i }),
    ).not.toBeInTheDocument();
  });

  it.each(["admin", "technician"])("%s pode definir a prioridade", async (papel) => {
    papelDoUsuario = papel;
    await montar([], SEM_PRIORIDADE);
    expect(
      screen.getByRole("button", { name: "Definir prioridade" }),
    ).toBeInTheDocument();
  });

  it("com prioridade ja definida o botao diz 'Alterar'", async () => {
    await montar([], TICKET);
    expect(
      screen.getByRole("button", { name: "Alterar prioridade" }),
    ).toBeInTheDocument();
  });

  it("confirmar chama o endpoint de prioridade e fecha o modal", async () => {
    vi.mocked(ticketService.updateTicketPriority).mockResolvedValue({
      ...SEM_PRIORIDADE,
      priority: "critical",
    } as never);
    await montar([], SEM_PRIORIDADE);

    fireEvent.click(screen.getByRole("button", { name: "Definir prioridade" }));
    const modal = screen.getByRole("dialog");
    // O campo e um menu (`SelectMenu`, D9.2), nao um `<select>`: o gatilho tem
    // `role="combobox"`, a escolha e pelo ROTULO, e o painel abre num portal
    // fora do dialogo. Quem cuida dos dois ultimos e o auxiliar de menu.
    escolherNoMenu(
      within(modal).getByRole("combobox", { name: "Prioridade" }),
      "Crítica",
    );
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(ticketService.updateTicketPriority).toHaveBeenCalledWith("t1", "critical"),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});


/**
 * Estender o SLA de resolução (23/09/2026).
 *
 * O que estes casos prendem: o cliente nunca vê o botão mas vê o RESULTADO, o
 * novo prazo do modal vem do backend, e a concessão passa pelo endpoint
 * próprio — nunca por um cálculo de calendário na tela.
 */
describe("estender SLA de resolução", () => {
  const COM_PRAZO = {
    ...TICKET,
    sla_resolve_due_at: "2026-09-24T15:11:00Z",
    sla_resolve_vence_em: "2026-09-24T15:11:00Z",
    sla_resolve_restante_min: 692,
    sla_resolve_total_min: 720,
    expediente: {
      agora: "2026-09-23T12:39:00Z",
      aberto: true,
      proxima_virada: "2026-09-23T20:00:00Z",
      fuso: "America/Sao_Paulo",
    },
  } as typeof TICKET;

  const PRORROGADO = {
    ...COM_PRAZO,
    sla_resolve_extension_total_min: 1620,
  } as typeof TICKET;

  beforeEach(() => {
    papelDoUsuario = "admin";
    vi.mocked(ticketService.extendSla).mockReset();
    vi.mocked(ticketService.previewSlaExtension).mockReset();
  });

  it("a equipe vê a ação de estender", async () => {
    await montar([], COM_PRAZO);
    expect(screen.getByRole("button", { name: "Estender SLA" })).toBeInTheDocument();
  });

  it("o cliente NÃO vê a ação", async () => {
    papelDoUsuario = "client";
    await montar([], COM_PRAZO);
    expect(screen.queryByRole("button", { name: "Estender SLA" })).not.toBeInTheDocument();
  });

  it("sem prazo de resolução não há o que estender", async () => {
    await montar([], TICKET);
    expect(screen.queryByRole("button", { name: "Estender SLA" })).not.toBeInTheDocument();
  });

  it("o indicativo aparece quando há extensão — e o CLIENTE também o vê", async () => {
    papelDoUsuario = "client";
    await montar([], PRORROGADO);
    expect(screen.getByText(/SLA estendido/)).toBeInTheDocument();
    expect(screen.getByText(/\+3 dias úteis/)).toBeInTheDocument();
  });

  it("sem extensão, nenhum indicativo", async () => {
    await montar([], COM_PRAZO);
    expect(screen.queryByText(/SLA estendido/)).not.toBeInTheDocument();
  });

  it("o novo prazo do modal vem do BACKEND, não de conta na tela", async () => {
    vi.mocked(ticketService.previewSlaExtension).mockResolvedValue({
      days: 3,
      business_minutes: 1620,
      prazo_atual: "2026-09-24T15:11:00Z",
      novo_prazo: "2026-09-29T15:11:00Z",
    } as never);
    await montar([], COM_PRAZO);

    fireEvent.click(screen.getByRole("button", { name: "Estender SLA" }));
    const modal = screen.getByRole("dialog");
    escolherNoMenu(
      within(modal).getByRole("combobox", { name: "Prazo adicional" }),
      "3 dias úteis",
    );

    await waitFor(() =>
      expect(ticketService.previewSlaExtension).toHaveBeenCalledWith("t1", 3),
    );
    expect(await within(modal).findByText("29/09/2026 às 12:11")).toBeInTheDocument();
    expect(within(modal).getByText("24/09/2026 às 12:11")).toBeInTheDocument();
  });

  it("a justificativa avisa que o cliente vai ler", async () => {
    await montar([], COM_PRAZO);
    fireEvent.click(screen.getByRole("button", { name: "Estender SLA" }));
    expect(
      screen.getByText(/ficará visível para o cliente/i),
    ).toBeInTheDocument();
  });

  it("sem justificativa o botão não confirma", async () => {
    vi.mocked(ticketService.previewSlaExtension).mockResolvedValue({
      days: 3,
      business_minutes: 1620,
      prazo_atual: "2026-09-24T15:11:00Z",
      novo_prazo: "2026-09-29T15:11:00Z",
    } as never);
    await montar([], COM_PRAZO);

    fireEvent.click(screen.getByRole("button", { name: "Estender SLA" }));
    const modal = screen.getByRole("dialog");
    escolherNoMenu(
      within(modal).getByRole("combobox", { name: "Prazo adicional" }),
      "3 dias úteis",
    );

    expect(within(modal).getByRole("button", { name: "Estender prazo" })).toBeDisabled();
  });

  it("confirmar chama o endpoint próprio e fecha o modal", async () => {
    vi.mocked(ticketService.previewSlaExtension).mockResolvedValue({
      days: 3,
      business_minutes: 1620,
      prazo_atual: "2026-09-24T15:11:00Z",
      novo_prazo: "2026-09-29T15:11:00Z",
    } as never);
    vi.mocked(ticketService.extendSla).mockResolvedValue(PRORROGADO as never);
    await montar([], COM_PRAZO);

    fireEvent.click(screen.getByRole("button", { name: "Estender SLA" }));
    const modal = screen.getByRole("dialog");
    escolherNoMenu(
      within(modal).getByRole("combobox", { name: "Prazo adicional" }),
      "3 dias úteis",
    );
    fireEvent.change(within(modal).getByLabelText(/Justificativa ao cliente/), {
      target: { value: "Aguardando peça de reposição do fabricante." },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Estender prazo" }));

    await waitFor(() =>
      expect(ticketService.extendSla).toHaveBeenCalledWith(
        "t1",
        3,
        "Aguardando peça de reposição do fabricante.",
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("o cliente vê a extensão na Atividade, com prazo e justificativa", async () => {
    papelDoUsuario = "client";
    await montar([], PRORROGADO, [
      {
        id: "h1",
        ticket_id: "t1",
        user_id: "u9",
        user_name: "Rickelme David",
        field: "sla_extension",
        old_value: "2026-09-24T15:11:00Z",
        new_value: "2026-09-29T15:11:00Z",
        comment: "Aguardando peça de reposição do fabricante.",
        created_at: new Date().toISOString(),
      },
    ]);
    fireEvent.click(screen.getByText("Atividade"));

    expect(await screen.findByText("SLA de resolução estendido")).toBeInTheDocument();
    expect(screen.getByText(/Novo prazo: 29\/09\/2026 às 12:11/)).toBeInTheDocument();
    expect(
      screen.getByText(/Aguardando peça de reposição do fabricante\./),
    ).toBeInTheDocument();
  });
});

// ── Ligar para cliente ────────────────────────────────────────

/** Erro no formato que o axios entrega, para o `toastApiError` ler. */
function erroDaApi(status: number, detail?: string) {
  return {
    request: {},
    response: { status, data: detail ? { detail } : {}, headers: {} },
  };
}

const TENTATIVA = {
  id: "c1",
  creation_status: "confirmed",
  created_at: new Date().toISOString(),
};

describe("TicketDetailPage — Ligar para cliente", () => {
  beforeEach(() => {
    papelDoUsuario = "admin";
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(ticketService.createTicketCall).mockReset();
    // Esta seção mede o DESFECHO da ligação, não a porta que a antecede. A
    // orientação do Webphone (2C.6a) aparece uma vez por sessão do navegador;
    // marcá-la como já vista aqui deixa cada caso medindo o que foi escrito
    // para medir. A porta tem seção própria, logo abaixo, que limpa a chave.
    sessionStorage.setItem(CHAVE_WEBPHONE_ORIENTADO, "1");
  });

  const botao = () => screen.getByRole("button", { name: /Ligar para cliente/ });

  it("o administrador vê a ação", async () => {
    await montar();
    expect(botao()).toBeInTheDocument();
  });

  it("o técnico vê a ação", async () => {
    papelDoUsuario = "technician";
    await montar();
    expect(botao()).toBeInTheDocument();
  });

  it("o cliente NÃO vê a ação — mesmo com o card de Ações na tela", async () => {
    // Esconder não é autorizar: o backend recusa cliente com 403 de qualquer
    // jeito. Isto é para não oferecer o que não é dele.
    //
    // ⚠️ O chamado aqui é `resolved` com prazo de reabertura aberto DE
    // PROPÓSITO. Num chamado `open`, o card "Ações" inteiro não renderiza
    // para cliente — `{(isStaff || canReopen) && ...}` —, e o caso passaria
    // sem provar nada sobre o botão. Medido: tirar o `isStaff` da linha do
    // botão não fazia este caso falhar. Com "Reabrir chamado" na tela, o
    // card existe, e a única coisa que segura o botão é a guarda dele.
    papelDoUsuario = "client";
    const daquiUmaSemana = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    await montar([], {
      ...TICKET,
      status: "resolved",
      creator_id: "u1",
      reopen_deadline: daquiUmaSemana,
    } as unknown as typeof TICKET);

    // O card existe — esta é a pré-condição que dá sentido ao caso.
    // Há dois na tela (o do corpo e o do card lateral) — o que importa é
    // que o card exista.
    expect(screen.getAllByRole("button", { name: /Reabrir chamado/ }).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /Ligar para cliente/ }),
    ).not.toBeInTheDocument();
  });

  it("some em chamado cancelado, que o backend não aceita", async () => {
    await montar([], { ...TICKET, status: "cancelled" } as typeof TICKET);
    expect(
      screen.queryByRole("button", { name: /Ligar para cliente/ }),
    ).not.toBeInTheDocument();
  });

  it("CONTINUA em chamado resolvido — a telefonia aceita esse estado", async () => {
    // `isClosed` da tela inclui `resolved`; a telefonia NÃO. Reaproveitar
    // aquele guarda esconderia o botão numa situação válida — ligar para
    // confirmar que o problema resolveu é exatamente um caso de uso.
    await montar([], { ...TICKET, status: "resolved" } as typeof TICKET);
    expect(botao()).toBeInTheDocument();
  });

  it("um clique manda uma requisição, com o id do chamado", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue(TENTATIVA as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(ticketService.createTicketCall).toHaveBeenCalledWith("t1"),
    );
    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
  });

  it("durante a espera o botão bloqueia e anuncia que está ligando", async () => {
    let libera: (v: unknown) => void = () => {};
    vi.mocked(ticketService.createTicketCall).mockReturnValue(
      new Promise((r) => {
        libera = r;
      }) as never,
    );
    await montar();
    fireEvent.click(botao());

    const emEspera = await screen.findByRole("button", { name: /Ligando/ });
    expect(emEspera).toBeDisabled();
    expect(emEspera).toHaveAttribute("aria-busy", "true");

    libera(TENTATIVA);
    await waitFor(() => expect(botao()).toBeEnabled());
  });

  it("clique duplo rápido continua sendo UMA requisição", async () => {
    // O telefone do cliente tocando duas vezes é o defeito que este caso
    // impede. O backend tem trava própria; isto evita chegar lá.
    //
    // Os cliques vão dentro de UM `act` só, e isso é o ponto: fora dele, o
    // `fireEvent` faz flush do estado a cada chamada, o botão já volta
    // `disabled` no segundo clique e a guarda de dentro do handler nunca é
    // exercitada — medido, a mutação que removia `|| ligando` sobrevivia.
    // Dois cliques antes de a tela repintar é o que acontece de verdade
    // quando alguém clica rápido.
    let libera: (v: unknown) => void = () => {};
    vi.mocked(ticketService.createTicketCall).mockReturnValue(
      new Promise((r) => {
        libera = r;
      }) as never,
    );
    await montar();
    const b = botao();
    act(() => {
      fireEvent.click(b);
      fireEvent.click(b);
      fireEvent.click(b);
    });

    await screen.findByRole("button", { name: /Ligando/ });
    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
    libera(TENTATIVA);
  });

  it("e o botão desabilitado barra o clique seguinte, depois do repintar", async () => {
    // A segunda linha de defesa, provada separadamente: depois que a tela
    // repinta, o próprio `disabled` impede o evento de sair.
    let libera: (v: unknown) => void = () => {};
    vi.mocked(ticketService.createTicketCall).mockReturnValue(
      new Promise((r) => {
        libera = r;
      }) as never,
    );
    await montar();
    fireEvent.click(botao());
    const emEspera = await screen.findByRole("button", { name: /Ligando/ });

    fireEvent.click(emEspera);
    fireEvent.click(emEspera);

    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
    libera(TENTATIVA);
  });

  it("confirmed avisa que a ligação saiu", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue(TENTATIVA as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Ligação iniciada com sucesso."),
    );
  });

  it("rejected avisa a falha sem detalhar o fornecedor", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      ...TENTATIVA,
      creation_status: "rejected",
    } as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação."),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("unavailable diz que a telefonia está fora", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      ...TENTATIVA,
      creation_status: "unavailable",
    } as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Serviço de telefonia indisponível no momento.",
      ),
    );
  });

  it("indeterminate manda NÃO repetir — pode ter havido efeito", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      ...TENTATIVA,
      creation_status: "indeterminate",
    } as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível confirmar o resultado da ligação.",
        { description: "Não tente novamente imediatamente." },
      ),
    );
  });

  it("409 mostra o motivo que o backend deu", async () => {
    // ⚠️ O motivo mudou em 25/09/2026. Este caso usava a mensagem da
    // antirrepetição temporal ("há poucos minutos"), que saiu do backend com a
    // regra. O 409 continua existindo — hoje quem o produz é o lock de
    // concorrência, e o tratamento do front sempre foi genérico: ele mostra o
    // `detail` que vier, sem conhecer nenhum motivo em particular.
    vi.mocked(ticketService.createTicketCall).mockRejectedValue(
      erroDaApi(409, "Já há uma ligação em andamento para este chamado."),
    );
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação.", {
        description: "Já há uma ligação em andamento para este chamado.",
      }),
    );
  });

  it("409 sem detail cai na mensagem genérica da casa", async () => {
    // Prova que o front NÃO depende de conhecer o motivo: um 409 de qualquer
    // regra futura continua legível.
    vi.mocked(ticketService.createTicketCall).mockRejectedValue(erroDaApi(409));
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação.", {
        description:
          "Esta ação conflita com o estado atual do registro. Atualize a página e tente de novo.",
      }),
    );
  });

  it("422 mostra o motivo que o backend deu", async () => {
    vi.mocked(ticketService.createTicketCall).mockRejectedValue(
      erroDaApi(422, "Você não tem ramal de telefonia configurado."),
    );
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação.", {
        description: "Você não tem ramal de telefonia configurado.",
      }),
    );
  });

  it("403 cai na mensagem de permissão da casa", async () => {
    vi.mocked(ticketService.createTicketCall).mockRejectedValue(erroDaApi(403));
    await montar();
    fireEvent.click(botao());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação.", {
        description: "Você não tem permissão para realizar esta ação.",
      }),
    );
  });

  it("falha na tentativa devolve o botão — sem travar a tela", async () => {
    vi.mocked(ticketService.createTicketCall).mockRejectedValue(erroDaApi(409, "x"));
    await montar();
    fireEvent.click(botao());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(botao()).toBeEnabled();
  });

  it("nenhum desfecho dispara nova tentativa sozinho", async () => {
    // Sem retry automático em caminho nenhum: depois de cruzar a fronteira,
    // "deu erro" não significa "nada aconteceu".
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      ...TENTATIVA,
      creation_status: "indeterminate",
    } as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
  });

  it("a aba Atividade recarrega, e o evento aparece com nome legível", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue(TENTATIVA as never);
    await montar();
    const antes = vi.mocked(ticketService.getTicketHistory).mock.calls.length;

    vi.mocked(ticketService.getTicketHistory).mockResolvedValue({
      items: [
        {
          id: "h1",
          field: "ligacao",
          old_value: null,
          new_value: "tentativa",
          user_name: "Suelen Patricia",
          created_at: new Date().toISOString(),
        },
      ],
    } as never);

    fireEvent.click(botao());
    await waitFor(() =>
      expect(vi.mocked(ticketService.getTicketHistory).mock.calls.length).toBe(
        antes + 1,
      ),
    );

    fireEvent.click(screen.getByText("Atividade"));
    expect(
      await screen.findByText("Tentativa de contato por telefone"),
    ).toBeInTheDocument();
    // E não o nome cru do campo.
    expect(screen.queryByText("ligacao")).not.toBeInTheDocument();
  });

  it("nada do fornecedor aparece na tela", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue(TENTATIVA as never);
    await montar();
    fireEvent.click(botao());
    await waitFor(() => expect(toast.success).toHaveBeenCalled());

    const texto = document.body.textContent ?? "";
    for (const proibido of [
      "provider_call_id",
      "caller",
      "called",
      "extension",
      "api4com",
      "API4COM",
      "1019",
    ]) {
      expect(texto).not.toContain(proibido);
    }
  });
});

// ── Solicitante ───────────────────────────────────────────────

const SOLICITANTE: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
} = {
  id: "u9",
  name: "Pedro Henrique",
  email: "pedro@empresa.com",
  phone: "+5581988887777",
  company_name: "Health & Safety",
};

describe("TicketDetailPage — Solicitante", () => {
  beforeEach(() => {
    papelDoUsuario = "admin";
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(userService.updateUser).mockReset();
  });

  const comSolicitante = (extra: Partial<typeof SOLICITANTE> = {}) =>
    ({ ...TICKET, requester: { ...SOLICITANTE, ...extra } }) as unknown as typeof TICKET;

  /**
   * Lê o valor de uma linha do bloco pelo RÓTULO dela.
   *
   * "Não informado" aparece em mais de um lugar da tela — o cartão de
   * propriedades também usa esse texto. Buscar pelo texto solto encontrava
   * três elementos e o caso falhava por ambiguidade, não por defeito. O rótulo
   * é o âncora estável.
   */
  function valorDoDado(rotulo: string): string {
    const etiqueta = screen
      .getAllByText(rotulo, { selector: "p" })
      .find((el) => el.className.includes("uppercase"));
    if (!etiqueta) throw new Error(`rótulo "${rotulo}" não encontrado no bloco`);
    const valor = etiqueta.parentElement?.querySelector("span");
    return valor?.textContent?.trim() ?? "";
  }

  async function abreBloco(chamado: typeof TICKET = comSolicitante()) {
    await montar([], chamado);
    return screen.getByText("Solicitante").closest("div") as HTMLElement;
  }

  it("o administrador vê os quatro dados do solicitante", async () => {
    await abreBloco();
    expect(screen.getByText("Pedro Henrique")).toBeInTheDocument();
    expect(screen.getByText("Health & Safety")).toBeInTheDocument();
    expect(screen.getByText("pedro@empresa.com")).toBeInTheDocument();
    // Formatado para leitura, não o E.164 cru.
    expect(screen.getByText("(81) 98888-7777")).toBeInTheDocument();
    expect(screen.queryByText("+5581988887777")).not.toBeInTheDocument();
  });

  it("o técnico vê o bloco", async () => {
    papelDoUsuario = "technician";
    await abreBloco();
    expect(screen.getByText("Pedro Henrique")).toBeInTheDocument();
  });

  it("o cliente vê os próprios dados, mas sem a ação de editar", async () => {
    // O cliente só alcança o chamado que ele mesmo abriu, então o solicitante
    // é ele. Ver o próprio cadastro não é vazamento; poder alterá-lo por aqui
    // seria outra conversa.
    papelDoUsuario = "client";
    await abreBloco();
    expect(screen.getByText("Pedro Henrique")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });

  it("sem empresa, diz 'Não informada'", async () => {
    await abreBloco(comSolicitante({ company_name: null }));
    expect(valorDoDado("Empresa")).toBe("Não informada");
  });

  it("sem telefone, diz 'Não informado' — e não some da tela", async () => {
    // Sumir seria pior: "este cliente não tem telefone" é informação para
    // quem vai atender, e é o que explica a telefonia recusar a ligação.
    await abreBloco(comSolicitante({ phone: null }));
    expect(valorDoDado("Telefone")).toBe("Não informado");
  });

  it("o bloco não existe quando a resposta não traz o solicitante", async () => {
    await montar([], TICKET);
    expect(screen.queryByText("Solicitante")).not.toBeInTheDocument();
  });

  it("nada de administrativo ou pessoal aparece no bloco", async () => {
    await abreBloco();
    const texto = document.body.textContent ?? "";
    for (const proibido of ["CPF", "CNPJ", "Ramal", "1019", "api4com", "Departamento"]) {
      expect(texto).not.toContain(proibido);
    }
  });

  it("o bloco SOBREVIVE a uma mutação que devolve o chamado sem solicitante", async () => {
    // A razão de o solicitante ser estado PRÓPRIO, e não um campo de `ticket`.
    //
    // As rotas de mutação devolvem `TicketResponse`, que não tem `requester` —
    // só o `GET /tickets/{id}` tem. A tela faz `setTicket(await mutacao())` em
    // uma dúzia de lugares; se o dado morasse dentro de `ticket`, desligar a
    // IA apagaria o bloco inteiro da lateral.
    vi.mocked(ticketService.toggleTicketAi).mockResolvedValue({
      ...TICKET,
      ai_enabled: false,
    } as never);
    await abreBloco();
    expect(screen.getByText("Pedro Henrique")).toBeInTheDocument();

    // O rótulo depende de `ai_enabled`, que o fixture não define — o que
    // importa aqui é a mutação acontecer, não qual das duas faces do botão.
    fireEvent.click(screen.getByRole("button", { name: /IA neste chamado/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(screen.getByText("Pedro Henrique")).toBeInTheDocument();
    expect(screen.getByText("pedro@empresa.com")).toBeInTheDocument();
  });
});

describe("TicketDetailPage — editar telefone do solicitante", () => {
  beforeEach(() => {
    papelDoUsuario = "technician";
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(userService.updateUser).mockReset();
  });

  const chamado = () =>
    ({ ...TICKET, requester: SOLICITANTE }) as unknown as typeof TICKET;

  async function abreModal() {
    await montar([], chamado());
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    return await screen.findByRole("dialog");
  }

  it("o técnico consegue abrir a edição", async () => {
    const dialogo = await abreModal();
    expect(within(dialogo).getByLabelText("Telefone")).toHaveValue("(81) 98888-7777");
  });

  it("salva mandando SOMENTE o telefone", async () => {
    // O ponto inteiro do modal próprio. Um corpo de um campo é o que torna a
    // permissão do técnico legível: ele não muda papel, situação nem ramal, e
    // o pedido que ele emite não contém nenhum deles.
    vi.mocked(userService.updateUser).mockResolvedValue({
      ...SOLICITANTE,
      phone: "+5581911112222",
    } as never);
    const dialogo = await abreModal();

    const campo = within(dialogo).getByLabelText("Telefone");
    fireEvent.change(campo, { target: { value: "(81) 91111-2222" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(userService.updateUser).toHaveBeenCalled());
    const [alvo, corpo] = vi.mocked(userService.updateUser).mock.calls[0];
    expect(alvo).toBe("u9");
    expect(Object.keys(corpo)).toEqual(["phone"]);
    expect(corpo).toEqual({ phone: "+5581911112222" });
  });

  it("nenhum campo administrativo aparece no modal", async () => {
    const dialogo = await abreModal();
    for (const rotulo of ["Ramal API4COM", "Tipo de usuário", "Situação", "Papel"]) {
      expect(within(dialogo).queryByLabelText(rotulo)).not.toBeInTheDocument();
    }
  });

  it("telefone inválido nem chega ao servidor", async () => {
    const dialogo = await abreModal();
    const campo = within(dialogo).getByLabelText("Telefone");
    fireEvent.change(campo, { target: { value: "123" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    // A mensagem exata do helper da casa, e não um regex que casa com o
    // rótulo do campo e com o título do modal ao mesmo tempo.
    expect(await within(dialogo).findByText(ERRO_TELEFONE)).toBeInTheDocument();
    expect(userService.updateUser).not.toHaveBeenCalled();
  });

  it("sucesso avisa e atualiza o que a tela mostra", async () => {
    vi.mocked(userService.updateUser).mockResolvedValue({
      ...SOLICITANTE,
      phone: "+5581911112222",
    } as never);
    const dialogo = await abreModal();
    fireEvent.change(within(dialogo).getByLabelText("Telefone"), {
      target: { value: "(81) 91111-2222" },
    });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Telefone atualizado."));
    // O bloco tem de refletir o valor novo sem recarregar a tela.
    await waitFor(() => {
      const etiqueta = screen
        .getAllByText("Telefone", { selector: "p" })
        .find((el) => el.className.includes("uppercase"));
      expect(etiqueta?.parentElement?.querySelector("span")?.textContent).toBe(
        "(81) 91111-2222",
      );
    });
  });

  it("erro do backend vira toast e o modal continua aberto", async () => {
    vi.mocked(userService.updateUser).mockRejectedValue({
      request: {},
      response: { status: 403, data: { detail: "Sem permissão." }, headers: {} },
    });
    const dialogo = await abreModal();
    fireEvent.change(within(dialogo).getByLabelText("Telefone"), {
      target: { value: "(81) 91111-2222" },
    });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível atualizar o telefone.", {
        description: "Sem permissão.",
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

// ── Prontidão do Webphone (2C.6a) ─────────────────────────────

describe("TicketDetailPage — orientação do Webphone", () => {
  beforeEach(() => {
    papelDoUsuario = "technician";
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(ticketService.createTicketCall).mockReset();
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "confirmed",
      created_at: new Date().toISOString(),
    } as never);
    // Sessão nova: a chave não existe.
    sessionStorage.removeItem(CHAVE_WEBPHONE_ORIENTADO);
  });

  const ligar = () => screen.getByRole("button", { name: /Ligar para cliente/ });
  const confirmar = (d: HTMLElement) =>
    within(d).getByRole("button", { name: /Já está conectado/ });

  it("a primeira ligação da sessão abre a orientação", async () => {
    await montar();
    fireEvent.click(ligar());

    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("Antes de ligar")).toBeInTheDocument();
    expect(within(dialogo).getByText(/Webphone API4COM/)).toBeInTheDocument();
  });

  it("não sai requisição nenhuma antes de confirmar", async () => {
    await montar();
    fireEvent.click(ligar());
    await screen.findByRole("dialog");

    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
  });

  it("o texto NÃO afirma que o sistema sabe o estado do Webphone", async () => {
    // A regra da fase: orientar sem mentir. O HelpHS não detecta o ramal.
    await montar();
    fireEvent.click(ligar());
    const dialogo = await screen.findByRole("dialog");
    const texto = dialogo.textContent ?? "";

    for (const mentira of [
      "Webphone conectado",
      "Ramal online",
      "está online",
      "detectado",
      "Conectado com sucesso",
    ]) {
      expect(texto).not.toContain(mentira);
    }
  });

  it("Cancelar não faz requisição e não marca a sessão", async () => {
    await montar();
    fireEvent.click(ligar());
    const dialogo = await screen.findByRole("dialog");

    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CHAVE_WEBPHONE_ORIENTADO)).toBeNull();
  });

  it("depois de cancelar, o clique seguinte mostra a orientação de novo", async () => {
    await montar();
    fireEvent.click(ligar());
    let dialogo = await screen.findByRole("dialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    fireEvent.click(ligar());
    dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("Antes de ligar")).toBeInTheDocument();
    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
  });

  it("confirmar faz exatamente UMA requisição e marca a sessão", async () => {
    await montar();
    fireEvent.click(ligar());
    const dialogo = await screen.findByRole("dialog");

    fireEvent.click(confirmar(dialogo));

    await waitFor(() =>
      expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1),
    );
    expect(ticketService.createTicketCall).toHaveBeenCalledWith("t1");
    expect(sessionStorage.getItem(CHAVE_WEBPHONE_ORIENTADO)).toBe("1");
  });

  it("a segunda ligação da mesma sessão vai direto, sem orientação", async () => {
    await montar();
    fireEvent.click(ligar());
    fireEvent.click(confirmar(await screen.findByRole("dialog")));
    await waitFor(() =>
      expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    fireEvent.click(ligar());

    await waitFor(() =>
      expect(ticketService.createTicketCall).toHaveBeenCalledTimes(2),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sessão nova (sem a chave) volta a mostrar a orientação", async () => {
    // É o que separa `sessionStorage` de `localStorage`: fechar o navegador
    // apaga a confirmação, e o Webphone também precisa ser aberto de novo.
    sessionStorage.setItem(CHAVE_WEBPHONE_ORIENTADO, "1");
    await montar();
    fireEvent.click(ligar());
    await waitFor(() =>
      expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1),
    );

    document.body.innerHTML = "";
    sessionStorage.clear();
    vi.mocked(ticketService.createTicketCall).mockClear();

    await montar();
    fireEvent.click(ligar());

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
  });

  it("duplo clique no botão abre UM modal, não dois", async () => {
    await montar();
    const b = ligar();
    act(() => {
      fireEvent.click(b);
      fireEvent.click(b);
      fireEvent.click(b);
    });

    expect(await screen.findAllByRole("dialog")).toHaveLength(1);
    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
  });

  it("duplo clique em 'Já está conectado' não duplica a requisição", async () => {
    // A trava síncrona do `ligandoRef` continua sendo a defesa — o modal não
    // pode ter reintroduzido a duplicidade que a 2C.5 consertou.
    let libera: (v: unknown) => void = () => {};
    vi.mocked(ticketService.createTicketCall).mockReturnValue(
      new Promise((r) => {
        libera = r;
      }) as never,
    );
    await montar();
    fireEvent.click(ligar());
    const dialogo = await screen.findByRole("dialog");
    const ok = confirmar(dialogo);

    act(() => {
      fireEvent.click(ok);
      fireEvent.click(ok);
      fireEvent.click(ok);
    });

    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
    libera({ id: "c1", creation_status: "confirmed", created_at: "x" });
  });

  it("o cliente continua sem o botão — a orientação não o trouxe de volta", async () => {
    papelDoUsuario = "client";
    await montar();
    expect(
      screen.queryByRole("button", { name: /Ligar para cliente/ }),
    ).not.toBeInTheDocument();
  });

  it("rejected continua com a mensagem genérica, sem falar em 424", async () => {
    // A mensagem específica do 424 espera a confirmação da API4COM (2C.6b).
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "rejected",
      created_at: new Date().toISOString(),
    } as never);
    await montar();
    fireEvent.click(ligar());
    fireEvent.click(confirmar(await screen.findByRole("dialog")));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação."),
    );
    const texto = document.body.textContent ?? "";
    expect(texto).not.toContain("424");
  });

  it("indeterminate continua avisando para não repetir, e não repete sozinho", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "indeterminate",
      created_at: new Date().toISOString(),
    } as never);
    await montar();
    fireEvent.click(ligar());
    fireEvent.click(confirmar(await screen.findByRole("dialog")));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível confirmar o resultado da ligação.",
        { description: "Não tente novamente imediatamente." },
      ),
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
  });
});

// ── O motivo público da recusa (2C.6b) ────────────────────────

describe("TicketDetailPage — recusa com motivo", () => {
  beforeEach(() => {
    papelDoUsuario = "technician";
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(ticketService.createTicketCall).mockReset();
    // A orientação da 2C.6a tem seção própria; aqui medimos o DESFECHO.
    sessionStorage.setItem(CHAVE_WEBPHONE_ORIENTADO, "1");
  });

  const ligar = () => screen.getByRole("button", { name: /Ligar para cliente/ });

  const recusaCom = (reason?: string | null) =>
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "rejected",
      created_at: new Date().toISOString(),
      ...(reason === undefined ? {} : { reason }),
    } as never);

  it("webphone_unavailable vira conselho acionável", async () => {
    recusaCom("webphone_unavailable");
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Webphone API4COM não está conectado.", {
        description:
          "Abra a extensão Webphone API4COM, aguarde o ramal ficar online e tente novamente.",
      }),
    );
  });

  it("a mensagem NÃO mostra jargão técnico do fornecedor", async () => {
    // O técnico precisa saber o que FAZER, não qual código HTTP voltou.
    recusaCom("webphone_unavailable");
    await montar();
    fireEvent.click(ligar());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    const dito = JSON.stringify(vi.mocked(toast.error).mock.calls);
    for (const jargao of ["424", "SIP", "provider", "extension", "1019", "webphone_unavailable"]) {
      expect(dito).not.toContain(jargao);
    }
  });

  it("rejected SEM motivo continua na mensagem genérica", async () => {
    // Token caído, cota estourada, número inválido: nada disso é webphone.
    recusaCom(null);
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação."),
    );
  });

  it("backend ANTIGO, sem o campo, continua funcionando", async () => {
    // Deploy desacoplado: front novo contra backend que ainda não manda
    // `reason`. Sem isto, a tela mostraria "undefined" ou quebraria.
    recusaCom(undefined);
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação."),
    );
  });

  it("motivo DESCONHECIDO cai no genérico, não vaza para a tela", async () => {
    // Um backend mais novo que esta versão do front. O valor cru não pode
    // aparecer como mensagem.
    recusaCom("algum_motivo_que_esta_versao_nao_conhece");
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível iniciar a ligação."),
    );
    const dito = JSON.stringify(vi.mocked(toast.error).mock.calls);
    expect(dito).not.toContain("algum_motivo_que_esta_versao_nao_conhece");
  });

  it("confirmed ignora o motivo e continua sucesso", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "confirmed",
      created_at: new Date().toISOString(),
      reason: null,
    } as never);
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Ligação iniciada com sucesso."),
    );
  });

  it("unavailable mantém a mensagem atual", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "unavailable",
      created_at: new Date().toISOString(),
    } as never);
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Serviço de telefonia indisponível no momento.",
      ),
    );
  });

  it("indeterminate mantém o aviso de não repetir", async () => {
    vi.mocked(ticketService.createTicketCall).mockResolvedValue({
      id: "c1",
      creation_status: "indeterminate",
      created_at: new Date().toISOString(),
    } as never);
    await montar();
    fireEvent.click(ligar());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Não foi possível confirmar o resultado da ligação.",
        { description: "Não tente novamente imediatamente." },
      ),
    );
  });

  it("a recusa por webphone NÃO dispara nova tentativa sozinha", async () => {
    // O conselho é para a pessoa agir, não para o sistema repetir.
    recusaCom("webphone_unavailable");
    await montar();
    fireEvent.click(ligar());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    await new Promise((r) => setTimeout(r, 50));
    expect(ticketService.createTicketCall).toHaveBeenCalledTimes(1);
  });

  it("a orientação da 2C.6a continua valendo numa sessão nova", async () => {
    // As duas fases se complementam: uma orienta antes, a outra explica
    // depois. Esta não pode ter apagado aquela.
    sessionStorage.removeItem(CHAVE_WEBPHONE_ORIENTADO);
    recusaCom("webphone_unavailable");
    await montar();
    fireEvent.click(ligar());

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(ticketService.createTicketCall).not.toHaveBeenCalled();
  });
});

// ── Anexo: quem enviou, e o acontecimento na conversa ─────────

describe("TicketDetailPage — anexo adicionado", () => {
  const ANEXO = {
    id: "a1",
    ticket_id: "t1",
    uploaded_by: "u9",
    uploaded_by_name: "Bruno Lima",
    uploaded_by_role: "technician",
    original_name: "laudo.pdf",
    mime_type: "application/pdf",
    size_bytes: 1024,
    virus_scanned: true,
    virus_clean: true,
    created_at: "2026-10-09T17:03:00.000Z",
  };
  const EVENTO = {
    id: "h9",
    ticket_id: "t1",
    user_id: "u9",
    user_name: "Bruno Lima",
    user_role: "technician",
    field: "attachment_added",
    old_value: null,
    new_value: "a1",
    comment: null,
    created_at: "2026-10-09T17:03:00.000Z",
  };

  beforeEach(() => {
    papelDoUsuario = "admin";
    propsDoChat = {};
    vi.clearAllMocks();
  });

  async function enviaUmArquivo() {
    fireEvent.click(screen.getByText("Anexos"));
    fireEvent.click(await screen.findByText("+ Adicionar arquivo"));
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement;
    const arquivo = new File(["%PDF"], "laudo.pdf", { type: "application/pdf" });
    fireEvent.change(entrada, { target: { files: [arquivo] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    });
  }

  it("o item do anexo diz quem enviou, com papel e data/hora", async () => {
    await montar();
    vi.mocked(attachmentService.getAttachments).mockResolvedValue({
      items: [ANEXO],
    } as never);
    // `montar` já carregou com lista vazia; a troca de chamado não cabe aqui,
    // então o anexo entra pelo envio, que recarrega a lista.
    vi.mocked(attachmentService.uploadAttachments).mockResolvedValue([ANEXO] as never);
    await enviaUmArquivo();

    // Nome, papel e data na MESMA linha do item. A hora local depende do fuso
    // do processo; a data, para este instante, não.
    const linha = await screen.findByText(/Enviado por Bruno Lima/);
    expect(linha.textContent).toMatch(/^Enviado por Bruno Lima \(Técnico\) · 09\/10\/2026/);
  });

  it("envio bem-sucedido recarrega anexos E histórico", async () => {
    await montar();
    const anexosAntes = vi.mocked(attachmentService.getAttachments).mock.calls.length;
    const historicoAntes = vi.mocked(ticketService.getTicketHistory).mock.calls.length;
    vi.mocked(attachmentService.uploadAttachments).mockResolvedValue([ANEXO] as never);

    await enviaUmArquivo();

    await waitFor(() =>
      expect(vi.mocked(ticketService.getTicketHistory).mock.calls.length).toBe(
        historicoAntes + 1,
      ),
    );
    expect(vi.mocked(attachmentService.getAttachments).mock.calls.length).toBe(anexosAntes + 1);
    expect(toast.success).toHaveBeenCalledWith("Anexos enviados com sucesso.");
  });

  it("envio recusado não anuncia sucesso nem recarrega o histórico", async () => {
    await montar();
    const historicoAntes = vi.mocked(ticketService.getTicketHistory).mock.calls.length;
    vi.mocked(attachmentService.uploadAttachments).mockRejectedValue(new Error("422"));

    await enviaUmArquivo();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(vi.mocked(ticketService.getTicketHistory).mock.calls.length).toBe(historicoAntes);
  });

  it("o cliente vê o evento de anexo na Atividade", async () => {
    papelDoUsuario = "client";
    await montar([], TICKET, [EVENTO]);
    fireEvent.click(screen.getByText("Atividade"));
    expect(await screen.findByText("Anexo adicionado")).toBeInTheDocument();
  });

  it("na Atividade, o evento de anexo traz nome, perfil e data/hora completa", async () => {
    // O changelog da v1.20.0 promete "quem enviou, com o perfil e a data e
    // hora" também na Atividade — não "2h atrás".
    papelDoUsuario = "client";
    await montar([], TICKET, [EVENTO]);
    fireEvent.click(screen.getByText("Atividade"));

    expect(await screen.findByText("por Bruno Lima (Técnico)")).toBeInTheDocument();
    // "às" e não vírgula desde o TaskHS #2747 (D12): o mesmo formato da conversa.
    const quando = screen.getAllByText(/^09\/10\/2026 às \d{2}:\d{2}$/)[0];
    expect(quando.tagName).toBe("TIME");
    expect(quando.getAttribute("datetime")).toBe(EVENTO.created_at);
  });

  it("na Atividade, os outros eventos continuam como eram", async () => {
    papelDoUsuario = "admin";
    await montar([], TICKET, [
      { ...EVENTO, id: "h11", field: "status", old_value: "open", new_value: "in_progress" },
    ]);
    fireEvent.click(screen.getByText("Atividade"));

    // Sem perfil e com o tempo relativo de antes: a mudança é só do anexo.
    expect(await screen.findByText("por Bruno Lima")).toBeInTheDocument();
    expect(screen.queryByText("por Bruno Lima (Técnico)")).toBeNull();
    expect(screen.getByText(/atrás$|^agora$/)).toBeInTheDocument();
  });

  it("a conversa recebe o acontecimento pronto, com autor e arquivo", async () => {
    vi.mocked(attachmentService.getAttachments).mockResolvedValue({
      items: [ANEXO],
    } as never);
    vi.mocked(ticketService.getTicket).mockResolvedValue(TICKET as never);
    vi.mocked(ticketService.getTicketHistory).mockResolvedValue({
      items: [EVENTO, { ...EVENTO, id: "h10", field: "status", new_value: "open" }],
    } as never);
    vi.mocked(ticketService.listTicketNotes).mockResolvedValue([] as never);
    vi.mocked(surveyService.getTicketSurvey).mockResolvedValue(null as never);
    vi.mocked(userService.getTechnicians).mockResolvedValue([] as never);
    vi.mocked(tagService.getTags).mockResolvedValue([] as never);
    render(
      <MemoryRouter initialEntries={["/tickets/t1"]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(propsDoChat.eventosDeAnexo).toEqual([
        {
          id: "h9",
          created_at: "2026-10-09T17:03:00.000Z",
          autor: "Bruno Lima",
          papel: "technician",
          anexo: ANEXO,
        },
      ]),
    );
    expect(typeof propsDoChat.onAbrirAnexo).toBe("function");
  });
});

// ── Visualizador e ZIP ───────────────────────────────────────

describe("TicketDetailPage — visualizador e ZIP dos anexos", () => {
  const ANEXO = {
    id: "a1",
    ticket_id: "t1",
    uploaded_by: "u9",
    uploaded_by_name: "Bruno Lima",
    uploaded_by_role: "technician",
    original_name: "foto.png",
    mime_type: "image/png",
    size_bytes: 1024,
    virus_scanned: true,
    virus_clean: true,
    created_at: "2026-10-09T17:03:00.000Z",
  };
  const PLANILHA = { ...ANEXO, id: "a2", original_name: "planilha.xlsx" };

  let abrir: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    papelDoUsuario = "admin";
    propsDoChat = {};
    vi.clearAllMocks();
    abrir = vi.spyOn(window, "open").mockReturnValue(null);
    vi.mocked(attachmentService.getAttachmentUrl).mockResolvedValue("/api/v1/files/tok?f=x");
  });

  afterEach(() => {
    abrir.mockRestore();
  });

  async function montarCom(anexos: unknown[]) {
    vi.mocked(ticketService.getTicket).mockResolvedValue(TICKET as never);
    vi.mocked(ticketService.getTicketHistory).mockResolvedValue({ items: [] } as never);
    vi.mocked(ticketService.listTicketNotes).mockResolvedValue([] as never);
    vi.mocked(attachmentService.getAttachments).mockResolvedValue({ items: anexos } as never);
    vi.mocked(surveyService.getTicketSurvey).mockResolvedValue(null as never);
    vi.mocked(userService.getTechnicians).mockResolvedValue([] as never);
    vi.mocked(tagService.getTags).mockResolvedValue([] as never);
    render(
      <MemoryRouter initialEntries={["/tickets/t1"]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: "Impressora não imprime" });
    fireEvent.click(screen.getByText("Anexos"));
  }

  it("clicar no nome abre o visualizador na própria tela, com a autoria", async () => {
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "foto.png" }));
    });
    const dialogo = screen.getByRole("dialog", { name: "foto.png" });
    expect(within(dialogo).getByText(/^Enviado por Bruno Lima \(Técnico\)/)).toBeInTheDocument();
    expect(await within(dialogo).findByRole("img", { name: "foto.png" })).toBeInTheDocument();
    expect(abrir).not.toHaveBeenCalled();
  });

  it("formato sem prévia também abre o visualizador, que oferece baixar", async () => {
    await montarCom([PLANILHA]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "planilha.xlsx" }));
    });
    expect(screen.getByText(/não tem visualização no navegador/)).toBeInTheDocument();
    expect(attachmentService.getAttachmentUrl).not.toHaveBeenCalled();
  });

  it("o olho abre o mesmo visualizador, e o X fecha", async () => {
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Visualizar foto.png" }));
    });
    expect(screen.getByRole("dialog", { name: "foto.png" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog", { name: "foto.png" })).not.toBeInTheDocument();
  });

  it("o botão de baixar da lista usa o download autorizado", async () => {
    vi.mocked(attachmentService.downloadAttachment).mockResolvedValue();
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Baixar foto.png" }));
    });
    expect(attachmentService.downloadAttachment).toHaveBeenCalledWith("a1");
  });

  it("excluir tem nome acessível com o arquivo, e só a equipe vê", async () => {
    vi.mocked(attachmentService.deleteAttachment).mockResolvedValue();
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Excluir foto.png" }));
    });
    expect(attachmentService.deleteAttachment).toHaveBeenCalledWith("a1");
  });

  it("o cliente não recebe o botão de excluir", async () => {
    papelDoUsuario = "client";
    await montarCom([ANEXO]);
    await screen.findByRole("button", { name: "foto.png" });
    expect(screen.queryByRole("button", { name: "Excluir foto.png" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar foto.png" })).toBeInTheDocument();
  });

  it("sem anexos, o ZIP fica desabilitado", async () => {
    await montarCom([]);
    expect(await screen.findByRole("button", { name: "Baixar todos (ZIP)" })).toBeDisabled();
  });

  it("ZIP sem não verificados: pede o lote e abre o link direto", async () => {
    vi.mocked(attachmentService.requestAttachmentsArchive).mockResolvedValue({
      url: "/api/v1/files/archive/tok",
      expires_in: 3600,
      total: 1,
      nao_verificados: [],
    });
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Baixar todos (ZIP)" }));
    });
    expect(attachmentService.requestAttachmentsArchive).toHaveBeenCalledWith("t1");
    expect(abrir).toHaveBeenCalledWith("/api/v1/files/archive/tok", "_blank");
  });

  it("ZIP com não verificados: avisa antes, e só baixa se a pessoa confirmar", async () => {
    vi.mocked(attachmentService.requestAttachmentsArchive).mockResolvedValue({
      url: "/api/v1/files/archive/tok",
      expires_in: 3600,
      total: 2,
      nao_verificados: [{ id: "a2", original_name: "planilha.xlsx" }],
    });
    await montarCom([ANEXO, { ...PLANILHA, virus_scanned: false }]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Baixar todos (ZIP)" }));
    });
    const aviso = screen.getByRole("dialog", { name: "Baixar anexos não verificados?" });
    expect(within(aviso).getByText("planilha.xlsx")).toBeInTheDocument();
    expect(abrir).not.toHaveBeenCalled();

    fireEvent.click(within(aviso).getByRole("button", { name: "Cancelar" }));
    expect(abrir).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Baixar todos (ZIP)" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Baixar mesmo assim" }));
    expect(abrir).toHaveBeenCalledWith("/api/v1/files/archive/tok", "_blank");
  });

  it("falha ao preparar o ZIP vira aviso, e nada é aberto", async () => {
    vi.mocked(attachmentService.requestAttachmentsArchive).mockRejectedValue(
      Object.assign(new Error("409"), { response: { status: 409, data: {} } }),
    );
    await montarCom([ANEXO]);
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Baixar todos (ZIP)" }));
    });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(abrir).not.toHaveBeenCalled();
  });

  it("o evento da conversa abre o mesmo visualizador", async () => {
    await montarCom([ANEXO]);
    await waitFor(() => expect(typeof propsDoChat.onAbrirAnexo).toBe("function"));
    await act(async () => {
      (propsDoChat.onAbrirAnexo as (a: unknown) => void)(ANEXO);
    });
    expect(screen.getByRole("dialog", { name: "foto.png" })).toBeInTheDocument();
  });
});

// ── Fotos do responsável e do solicitante (Fase 3B) ───────────

describe("TicketDetailPage — fotos dos participantes", () => {
  beforeEach(() => {
    papelDoUsuario = "admin";
    vi.mocked(ticketService.getTicket).mockReset();
    vi.mocked(ticketService.assignTicket).mockReset();
  });

  const comFotos = (extra: Record<string, unknown> = {}) =>
    ({
      ...TICKET,
      assignee_id: "tec1",
      assignee_name: "Bruno Lima",
      assignee_avatar_url: "https://cdn.x/bruno.png",
      requester: { ...SOLICITANTE, avatar_url: "https://cdn.x/pedro.png" },
      ...extra,
    }) as unknown as typeof TICKET;

  it("o responsável aparece com a foto, ao lado do nome", async () => {
    await montar([], comFotos());
    expect(screen.getByRole("img", { name: "Bruno Lima" })).toHaveAttribute(
      "src",
      "https://cdn.x/bruno.png",
    );
  });

  it("o solicitante aparece com a foto no bloco dele", async () => {
    await montar([], comFotos());
    // A linha "Nome" do bloco, pelo rótulo — o mesmo âncora do `valorDoDado`.
    const rotulo = screen
      .getAllByText("Nome", { selector: "p" })
      .find((el) => el.className.includes("uppercase")) as HTMLElement;
    const linha = rotulo.parentElement as HTMLElement;
    expect(within(linha).getByRole("img", { name: "Pedro Henrique" })).toHaveAttribute(
      "src",
      "https://cdn.x/pedro.png",
    );
  });

  it("sem foto, responsável e solicitante ficam nas iniciais", async () => {
    await montar(
      [],
      comFotos({
        assignee_avatar_url: null,
        requester: { ...SOLICITANTE, avatar_url: null },
      }),
    );
    expect(screen.queryAllByRole("img", { name: /Bruno Lima|Pedro Henrique/ })).toHaveLength(0);
    expect(screen.getByText("BL")).toBeInTheDocument();
    expect(screen.getByText("PH")).toBeInTheDocument();
  });

  it("chamado sem responsável continua dizendo 'Não atribuído'", async () => {
    await montar([], comFotos({ assignee_id: null, assignee_name: null, assignee_avatar_url: null }));
    expect(screen.getByText("Não atribuído")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Bruno Lima" })).not.toBeInTheDocument();
  });

  it("o cliente vê a foto do técnico e a própria, sem ganhar a ação de editar", async () => {
    papelDoUsuario = "client";
    await montar([], comFotos());
    expect(screen.getByRole("img", { name: "Bruno Lima" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Pedro Henrique" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });

  it("as fotos SOBREVIVEM a uma mutação que devolve o chamado sem os campos do detalhe", async () => {
    // Mesma razão do bloco do solicitante: a mutação devolve `TicketResponse`,
    // sem `assignee_avatar_url` nem `requester`, e a tela faz `setTicket` com ela.
    vi.mocked(toast.success).mockClear();
    vi.mocked(ticketService.toggleTicketAi).mockResolvedValue({
      ...TICKET,
      assignee_id: "tec1",
      assignee_name: "Bruno Lima",
      ai_enabled: false,
    } as never);
    await montar([], comFotos());

    fireEvent.click(screen.getByRole("button", { name: /IA neste chamado/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());

    expect(screen.getByRole("img", { name: "Bruno Lima" })).toHaveAttribute(
      "src",
      "https://cdn.x/bruno.png",
    );
    expect(screen.getByRole("img", { name: "Pedro Henrique" })).toBeInTheDocument();
    // O responsável é o mesmo: nada de consulta extra.
    expect(ticketService.getTicket).toHaveBeenCalledTimes(1);
  });

  it("depois de assumir o chamado, a foto antiga não fica ao lado do nome novo", async () => {
    papelDoUsuario = "technician";
    // A consulta da foto nova fica PENDENTE até o caso decidir: é no intervalo
    // entre a mutação e a resposta que a foto antiga poderia aparecer.
    let entregaDetalheNovo: (v: unknown) => void = () => {};
    const detalheNovo = new Promise((ok) => {
      entregaDetalheNovo = ok;
    });
    vi.mocked(ticketService.getTicket)
      .mockResolvedValueOnce(comFotos() as never)
      .mockReturnValueOnce(detalheNovo as never);
    vi.mocked(ticketService.getTicketHistory).mockResolvedValue({ items: [] } as never);
    vi.mocked(ticketService.listTicketNotes).mockResolvedValue([] as never);
    vi.mocked(attachmentService.getAttachments).mockResolvedValue({ items: [] } as never);
    vi.mocked(surveyService.getTicketSurvey).mockResolvedValue(null as never);
    vi.mocked(tagService.getTags).mockResolvedValue([] as never);
    vi.mocked(ticketService.assignTicket).mockResolvedValue({
      ...TICKET,
      assignee_id: "u1",
      assignee_name: "Admin",
    } as never);

    render(
      <MemoryRouter initialEntries={["/tickets/t1"]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByRole("img", { name: "Bruno Lima" })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Reatribuir" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Assumir ticket" }));
    });

    // Nome novo, consulta ainda no ar: iniciais, e nunca a foto do Bruno.
    await waitFor(() => expect(screen.getByTitle("Admin")).toBeInTheDocument());
    expect(screen.queryByRole("img", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Bruno Lima" })).not.toBeInTheDocument();

    await act(async () => {
      entregaDetalheNovo(
        comFotos({
          assignee_id: "u1",
          assignee_name: "Admin",
          assignee_avatar_url: "https://cdn.x/eu.png",
        }),
      );
    });

    await waitFor(() =>
      expect(screen.getByRole("img", { name: "Admin" })).toHaveAttribute(
        "src",
        "https://cdn.x/eu.png",
      ),
    );
    expect(screen.queryByRole("img", { name: "Bruno Lima" })).not.toBeInTheDocument();
    // Uma consulta a mais, e só uma: a da troca de responsável.
    expect(ticketService.getTicket).toHaveBeenCalledTimes(2);
  });
});

// ── O fuso do chamado na conversa e nos anexos (TaskHS #2747) ─

describe("TicketDetailPage — o fuso da jornada chega à conversa e aos anexos (#2747)", () => {
  // Tóquio de propósito: nenhum processo de CI roda nele, então a data só sai
  // certa se o fuso vier do contrato, e não da máquina.
  const TOQUIO = "Asia/Tokyo";
  const ANEXO = {
    id: "a1",
    ticket_id: "t1",
    uploaded_by: "u9",
    uploaded_by_name: "Bruno Lima",
    uploaded_by_role: "technician",
    original_name: "foto.png",
    mime_type: "image/png",
    size_bytes: 1024,
    virus_scanned: true,
    virus_clean: true,
    // 17:03 UTC é 02:03 do dia SEGUINTE em Tóquio.
    created_at: "2026-10-09T17:03:00.000Z",
  };

  beforeEach(() => {
    papelDoUsuario = "admin";
    propsDoChat = {};
    vi.clearAllMocks();
  });

  async function montarNoFuso(expediente: unknown, historico: unknown[] = []) {
    vi.mocked(ticketService.getTicket).mockResolvedValue({ ...TICKET, expediente } as never);
    vi.mocked(ticketService.getTicketHistory).mockResolvedValue({ items: historico } as never);
    vi.mocked(ticketService.listTicketNotes).mockResolvedValue([] as never);
    vi.mocked(attachmentService.getAttachments).mockResolvedValue({ items: [ANEXO] } as never);
    vi.mocked(surveyService.getTicketSurvey).mockResolvedValue(null as never);
    vi.mocked(userService.getTechnicians).mockResolvedValue([] as never);
    vi.mocked(tagService.getTags).mockResolvedValue([] as never);
    render(
      <MemoryRouter initialEntries={["/tickets/t1"]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByRole("heading", { name: "Impressora não imprime" });
  }

  const EXPEDIENTE_TOQUIO = {
    agora: "2026-10-09T17:00:00.000Z",
    aberto: true,
    proxima_virada: "2026-10-09T20:00:00.000Z",
    fuso: TOQUIO,
  };

  it("a conversa recebe o fuso do contrato", async () => {
    await montarNoFuso(EXPEDIENTE_TOQUIO);
    expect(propsDoChat.fuso).toBe(TOQUIO);
  });

  it("sem expediente, a conversa recebe o fuso de quem olha", async () => {
    await montarNoFuso(null);
    expect(propsDoChat.fuso).toBe(fusoDoNavegador());
  });

  it('a aba Anexos e o visualizador escrevem a data no fuso do contrato, com "às"', async () => {
    await montarNoFuso(EXPEDIENTE_TOQUIO);
    fireEvent.click(screen.getByText("Anexos"));

    const linha = await screen.findByText(/Enviado por Bruno Lima/);
    expect(linha.textContent).toBe("Enviado por Bruno Lima (Técnico) · 10/10/2026 às 02:03");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "foto.png" }));
    });
    const dialogo = screen.getByRole("dialog", { name: "foto.png" });
    expect(
      within(dialogo).getByText("Enviado por Bruno Lima (Técnico) · 10/10/2026 às 02:03")
    ).toBeInTheDocument();
  });

  const EVENTO_DE_ANEXO = {
    id: "h9",
    ticket_id: "t1",
    user_id: "u9",
    user_name: "Bruno Lima",
    user_role: "technician",
    field: "attachment_added",
    old_value: null,
    new_value: "a1",
    comment: null,
    created_at: "2026-10-09T17:03:00.000Z",
  };

  it("a Atividade escreve o evento de anexo no fuso do contrato", async () => {
    await montarNoFuso(EXPEDIENTE_TOQUIO, [EVENTO_DE_ANEXO]);
    fireEvent.click(screen.getByText("Atividade"));
    const quando = await screen.findByText("10/10/2026 às 02:03");
    expect(quando.tagName).toBe("TIME");
    expect(quando.getAttribute("datetime")).toBe(EVENTO_DE_ANEXO.created_at);
  });

  it("na Atividade, anexo sem data válida não ganha um <time> vazio", async () => {
    await montarNoFuso(EXPEDIENTE_TOQUIO, [{ ...EVENTO_DE_ANEXO, created_at: "lixo" }]);
    fireEvent.click(screen.getByText("Atividade"));
    const autoria = await screen.findByText("por Bruno Lima (Técnico)");
    const entrada = autoria.parentElement!;
    expect(entrada.querySelector("time")).toBeNull();
    expect(entrada.textContent).not.toMatch(/Invalid Date|NaN/);
  });
});
