import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ICON_PATHS } from "../../../components/ui/Icon";
import { HeloPublica } from "../../../pages/landing/HeloPublica";
import {
  enviaParaAHelo,
  type BotaoDaHelo,
  type FalaDaHelo,
  type RespostaDaHelo,
} from "../../../services/heloPublicaService";

vi.mock("../../../services/heloPublicaService", () => ({
  enviaParaAHelo: vi.fn(),
}));

const mockEnvia = vi.mocked(enviaParaAHelo);

const BOTOES_INICIAIS = [
  { acao: "certificado", rotulo: "Quero meu certificado" },
  { acao: "aparelho", rotulo: "Dúvida sobre meu aparelho" },
  { acao: "como_abrir_chamado", rotulo: "Como abro um chamado?" },
];

const ABERTURA: FalaDaHelo = {
  mensagens: [
    [
      {
        texto: "Oi! Eu sou a Helô, assistente virtual da Health & Safety. Posso te ajudar com:",
        href: null,
      },
    ],
  ],
  botoes: BOTOES_INICIAIS,
  depois_dos_botoes: "Ou, se preferir, escreva sua dúvida aqui embaixo.",
};

const RESERVA: FalaDaHelo = {
  mensagens: [[{ texto: "Não consegui resolver por aqui.", href: null }]],
  botoes: BOTOES_INICIAIS,
  depois_dos_botoes: null,
};

function resposta(
  texto: string,
  conversa_id: string | null,
  botoes: BotaoDaHelo[] = BOTOES_INICIAIS
): RespostaDaHelo {
  return {
    conversa_id,
    fala: {
      mensagens: [[{ texto, href: null }]],
      botoes,
      depois_dos_botoes: null,
    },
  };
}

function montar() {
  const usuario = userEvent.setup();
  render(<HeloPublica abertura={ABERTURA} reserva={RESERVA} />);
  return usuario;
}

async function abrir(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByRole("button", { name: "Abrir conversa com a Helô" }));
  return screen.getByRole("dialog", { name: "Helô" });
}

function caixa() {
  return screen.getByRole("textbox", { name: /sua mensagem/i });
}

beforeEach(() => {
  mockEnvia.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HeloPublica", () => {
  it("a bolinha pulsa até a primeira abertura e não volta a pulsar ao fechar", async () => {
    const usuario = montar();
    const bolinha = screen.getByRole("button", { name: "Abrir conversa com a Helô" });
    const anel = bolinha.querySelector("[data-anel]");
    expect(anel).not.toBeNull();
    expect(anel).toHaveAttribute("aria-hidden", "true");

    await abrir(usuario);
    expect(bolinha.querySelector("[data-anel]")).toBeNull();

    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bolinha.querySelector("[data-anel]")).toBeNull();
  });

  it("abre pela bolinha com a abertura, os três botões e a linha de baixo; Esc fecha e devolve o foco", async () => {
    const usuario = montar();
    const bolinha = screen.getByRole("button", {
      name: "Abrir conversa com a Helô",
    });
    expect(bolinha).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const painel = await abrir(usuario);

    expect(bolinha).toHaveAttribute("aria-expanded", "true");
    expect(bolinha.getAttribute("aria-controls")).toBe(painel.id);
    expect(painel).toHaveFocus();
    expect(within(painel).getByText("Assistente virtual da Health & Safety")).toBeInTheDocument();
    const log = within(painel).getByRole("log");
    expect(log).toHaveAttribute("aria-live", "polite");
    expect(within(log).getByText(/Oi! Eu sou a Helô/)).toBeInTheDocument();
    for (const { rotulo } of BOTOES_INICIAIS) {
      expect(within(painel).getByRole("button", { name: rotulo })).toBeInTheDocument();
    }
    expect(
      within(painel).getByText("Ou, se preferir, escreva sua dúvida aqui embaixo.")
    ).toBeInTheDocument();

    await usuario.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bolinha).toHaveFocus();
  });

  it("o X fecha, e abrir de novo mantém a conversa", async () => {
    mockEnvia.mockResolvedValueOnce(resposta("Resposta da Helô", "c-1", []));
    const usuario = montar();
    await abrir(usuario);
    await usuario.type(caixa(), "como ligo{Enter}");
    await screen.findByText("Resposta da Helô");

    await usuario.click(screen.getByRole("button", { name: "Fechar conversa" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir conversa com a Helô" })).toHaveFocus();

    await abrir(usuario);
    expect(screen.getByText("como ligo")).toBeInTheDocument();
    expect(screen.getByText("Resposta da Helô")).toBeInTheDocument();
  });

  it('tocar em "Quero meu certificado" mostra o toque como fala da pessoa, manda a ação e desenha o link da consulta em outra aba', async () => {
    mockEnvia.mockResolvedValueOnce({
      conversa_id: null,
      fala: {
        mensagens: [
          [
            { texto: "Você mesmo consulta pela ", href: null },
            {
              texto: "consulta de certificados",
              href: "https://gestorhs.healthsafetytech.com/consulta",
            },
            { texto: ".", href: null },
          ],
        ],
        botoes: [],
        depois_dos_botoes: null,
      },
    });
    const usuario = montar();
    const painel = await abrir(usuario);

    await usuario.click(within(painel).getByRole("button", { name: "Quero meu certificado" }));

    expect(mockEnvia).toHaveBeenCalledWith({
      conversa_id: null,
      acao: "certificado",
    });
    const log = within(painel).getByRole("log");
    expect(within(log).getByText("Quero meu certificado")).toBeInTheDocument();
    const link = await within(log).findByRole("link", {
      name: /consulta de certificados/,
    });
    expect(link).toHaveAttribute("href", "https://gestorhs.healthsafetytech.com/consulta");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.className).toMatch(/(^|\s)hover:text-hs-[a-z-]+/);
    // Os botões da fala anterior somem com o toque.
    expect(
      within(painel).queryByRole("button", { name: "Quero meu certificado" })
    ).not.toBeInTheDocument();
  });

  it("Enter envia o texto e Shift+Enter não; a conversa_id da resposta vai no pedido seguinte, e null recomeça", async () => {
    mockEnvia
      .mockResolvedValueOnce(resposta("primeira", "c-1", []))
      .mockResolvedValueOnce(resposta("segunda", null))
      .mockResolvedValueOnce(resposta("terceira", "c-2", []));
    const usuario = montar();
    await abrir(usuario);

    await usuario.type(caixa(), "linha um{Shift>}{Enter}{/Shift}linha dois");
    expect(mockEnvia).not.toHaveBeenCalled();
    expect(caixa()).toHaveValue("linha um\nlinha dois");

    await usuario.keyboard("{Enter}");
    expect(mockEnvia).toHaveBeenLastCalledWith({
      conversa_id: null,
      texto: "linha um\nlinha dois",
    });
    await screen.findByText("primeira");
    expect(caixa()).toHaveValue("");

    await usuario.type(caixa(), "de novo{Enter}");
    expect(mockEnvia).toHaveBeenLastCalledWith({
      conversa_id: "c-1",
      texto: "de novo",
    });
    await screen.findByText("segunda");

    await usuario.type(caixa(), "outra conversa{Enter}");
    expect(mockEnvia).toHaveBeenLastCalledWith({
      conversa_id: null,
      texto: "outra conversa",
    });
  });

  it("com toque principal, Enter não envia", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((consulta: string) => ({
        matches: consulta === "(pointer: coarse)",
        media: consulta,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
    mockEnvia.mockResolvedValueOnce(resposta("ok", "c-1", []));
    const usuario = montar();
    await abrir(usuario);

    await usuario.type(caixa(), "pergunta{Enter}");
    expect(mockEnvia).not.toHaveBeenCalled();
    expect(caixa()).toHaveValue("pergunta\n");

    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(mockEnvia).toHaveBeenCalledWith({
      conversa_id: null,
      texto: "pergunta",
    });
  });

  it.each([
    ["falha na rede", new Error("Network Error")],
    ["404", Object.assign(new Error("404"), { response: { status: 404 } })],
    ["422", Object.assign(new Error("422"), { response: { status: 422 } })],
    ["429", Object.assign(new Error("429"), { response: { status: 429 } })],
    ["500", Object.assign(new Error("500"), { response: { status: 500 } })],
  ])("%s mostra a reserva e os três botões voltam", async (_caso, erro) => {
    mockEnvia
      .mockResolvedValueOnce(resposta("Qual é o seu aparelho?", "c-1", []))
      .mockRejectedValueOnce(erro)
      .mockResolvedValueOnce(resposta("de volta", "c-9", []));
    const usuario = montar();
    const painel = await abrir(usuario);

    await usuario.type(caixa(), "o bocal quebrou{Enter}");
    await screen.findByText("Qual é o seu aparelho?");
    await usuario.type(caixa(), "Titan{Enter}");

    expect(await within(painel).findByText("Não consegui resolver por aqui.")).toBeInTheDocument();
    for (const { rotulo } of BOTOES_INICIAIS) {
      expect(within(painel).getByRole("button", { name: rotulo })).toBeEnabled();
    }

    // A conversa que deu erro não continua: o próximo toque começa outra.
    await usuario.click(within(painel).getByRole("button", { name: "Como abro um chamado?" }));
    expect(mockEnvia).toHaveBeenLastCalledWith({
      conversa_id: null,
      acao: "como_abrir_chamado",
    });
  });

  it("enquanto espera, um segundo envio não sai", async () => {
    let solta: (r: RespostaDaHelo) => void = () => {};
    mockEnvia.mockImplementationOnce(
      () =>
        new Promise<RespostaDaHelo>((resolver) => {
          solta = resolver;
        })
    );
    const usuario = montar();
    const painel = await abrir(usuario);

    await usuario.click(within(painel).getByRole("button", { name: "Dúvida sobre meu aparelho" }));

    expect(within(painel).getByRole("status")).toHaveTextContent("A Helô está escrevendo…");
    // Só leitura, e não desligada: desligar a caixa jogaria o foco do teclado fora.
    expect(caixa()).toHaveAttribute("readonly");
    expect(caixa()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(mockEnvia).toHaveBeenCalledTimes(1);

    await act(async () => {
      solta(resposta("Qual é o seu aparelho?", "c-1", []));
    });
    expect(screen.getByText("Qual é o seu aparelho?")).toBeInTheDocument();
    expect(within(painel).queryByRole("status")).not.toBeInTheDocument();
    expect(caixa()).not.toHaveAttribute("readonly");
    expect(caixa()).not.toHaveAttribute("aria-disabled");
  });

  describe("o foco do teclado não se perde a cada troca", () => {
    function respostaQueEspera() {
      let solta: (r: RespostaDaHelo) => void = () => {};
      mockEnvia.mockImplementationOnce(
        () =>
          new Promise<RespostaDaHelo>((resolver) => {
            solta = resolver;
          })
      );
      return (r: RespostaDaHelo) => act(async () => solta(r));
    }

    const APARELHOS = [
      { acao: "aparelho:titan", rotulo: "Titan" },
      { acao: "aparelho:phoebus", rotulo: "Phoebus" },
    ];
    const TROCAR = { acao: "trocar_aparelho", rotulo: "Trocar de aparelho", secundario: true };

    it("quem escreve na caixa continua na caixa, esperando e depois da resposta", async () => {
      const solta = respostaQueEspera();
      const usuario = montar();
      await abrir(usuario);

      await usuario.type(caixa(), "como ligo o Titan{Enter}");
      expect(caixa()).toHaveFocus();

      await solta(resposta("Segure o botão.", "c-1", []));
      expect(caixa()).toHaveFocus();
    });

    it("quem envia pelo botão Enviar volta para a caixa", async () => {
      const solta = respostaQueEspera();
      const usuario = montar();
      await abrir(usuario);

      await usuario.type(caixa(), "como ligo o Titan");
      await usuario.click(screen.getByRole("button", { name: "Enviar" }));
      expect(caixa()).toHaveFocus();

      await solta(resposta("Segure o botão.", "c-1", []));
      expect(caixa()).toHaveFocus();
    });

    it("quem toca num botão vai ao painel enquanto espera e ao primeiro botão novo depois", async () => {
      const solta = respostaQueEspera();
      const usuario = montar();
      const painel = await abrir(usuario);

      await usuario.click(
        within(painel).getByRole("button", { name: "Dúvida sobre meu aparelho" })
      );
      expect(painel).toHaveFocus();

      await solta(resposta("Qual é o seu aparelho?", "c-1", APARELHOS));
      expect(within(painel).getByRole("button", { name: "Titan" })).toHaveFocus();
    });

    it("quem toca num botão e recebe resposta sem botões vai à caixa, no computador", async () => {
      const solta = respostaQueEspera();
      const usuario = montar();
      const painel = await abrir(usuario);

      await usuario.click(within(painel).getByRole("button", { name: "Como abro um chamado?" }));
      await solta(resposta("Entre e toque em Abrir chamado.", null, []));

      expect(caixa()).toHaveFocus();
    });

    it("quem escolhe o aparelho vai à caixa: o Trocar de aparelho é secundário e não pega o foco", async () => {
      const usuario = montar();
      const painel = await abrir(usuario);
      mockEnvia.mockResolvedValueOnce(resposta("Qual é o seu aparelho?", "c-1", APARELHOS));
      await usuario.click(
        within(painel).getByRole("button", { name: "Dúvida sobre meu aparelho" })
      );

      const solta = respostaQueEspera();
      await usuario.click(within(painel).getByRole("button", { name: "Titan" }));
      await solta(resposta("Certo, Titan. Qual é a sua dúvida?", "c-1", [TROCAR]));

      expect(within(painel).getByRole("button", { name: "Trocar de aparelho" })).toBeVisible();
      expect(caixa()).toHaveFocus();
    });

    it("com toque principal, a resposta sem botões deixa o foco no painel, sem subir o teclado", async () => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((consulta: string) => ({
          matches: consulta === "(pointer: coarse)",
          media: consulta,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }))
      );
      const solta = respostaQueEspera();
      const usuario = montar();
      const painel = await abrir(usuario);

      await usuario.click(within(painel).getByRole("button", { name: "Como abro um chamado?" }));
      await solta(resposta("Entre e toque em Abrir chamado.", null, []));

      expect(painel).toHaveFocus();
    });
  });

  it("o Trocar de aparelho é discreto, sem o formato das respostas, e manda a ação com a conversa", async () => {
    const usuario = montar();
    const painel = await abrir(usuario);
    mockEnvia.mockResolvedValueOnce(
      resposta("Segure o botão por três segundos.", "c-1", [
        { acao: "trocar_aparelho", rotulo: "Trocar de aparelho", secundario: true },
      ])
    );
    await usuario.type(caixa(), "como ligo o Titan{Enter}");

    const trocar = within(painel).getByRole("button", { name: "Trocar de aparelho" });
    expect(trocar.className).not.toContain("rounded-full");

    mockEnvia.mockResolvedValueOnce(
      resposta("Qual é o seu aparelho?", null, [{ acao: "aparelho:titan", rotulo: "Titan" }])
    );
    await usuario.click(trocar);

    expect(mockEnvia).toHaveBeenLastCalledWith({ conversa_id: "c-1", acao: "trocar_aparelho" });
    expect(within(painel).getByText("Qual é o seu aparelho?")).toBeVisible();
  });

  it("dois toques no mesmo instante, antes de a tela redesenhar, mandam um pedido só", async () => {
    mockEnvia.mockImplementation(() => new Promise<RespostaDaHelo>(() => {}));
    const usuario = montar();
    const painel = await abrir(usuario);
    const botao = within(painel).getByRole("button", { name: "Dúvida sobre meu aparelho" });

    // Os dois cliques no mesmo act: o React não redesenha entre eles, então o
    // botão ainda está lá e ligado no segundo. Só a trava por ref segura.
    act(() => {
      botao.click();
      botao.click();
    });

    expect(mockEnvia).toHaveBeenCalledTimes(1);
  });

  describe("tela cheia do celular", () => {
    function telaDe(largura: "celular" | "computador") {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((consulta: string) => ({
          matches: consulta === "(min-width: 640px)" ? largura === "computador" : false,
          media: consulta,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }))
      );
    }

    it("no celular a janelinha é modal e o Tab não sai dela", async () => {
      telaDe("celular");
      const usuario = montar();
      const painel = await abrir(usuario);

      expect(painel).toHaveAttribute("aria-modal", "true");
      const fechar = within(painel).getByRole("button", { name: "Fechar conversa" });

      caixa().focus();
      await usuario.tab();
      expect(fechar).toHaveFocus();

      await usuario.tab({ shift: true });
      expect(caixa()).toHaveFocus();
    });

    it("no computador a janelinha flutua e não prende o foco", async () => {
      telaDe("computador");
      const usuario = montar();
      const painel = await abrir(usuario);

      expect(painel).not.toHaveAttribute("aria-modal");
    });
  });

  it("o registro da conversa tem só as falas: os botões e o aviso de escrevendo ficam fora dele", async () => {
    mockEnvia.mockImplementation(() => new Promise<RespostaDaHelo>(() => {}));
    const usuario = montar();
    const painel = await abrir(usuario);

    const registro = within(painel).getByRole("log");
    expect(within(registro).queryByRole("button")).not.toBeInTheDocument();
    expect(within(registro).getByText(/Posso te ajudar com/)).toBeInTheDocument();

    await usuario.click(within(painel).getByRole("button", { name: "Quero meu certificado" }));
    expect(within(painel).getByRole("status")).toBeInTheDocument();
    expect(within(registro).queryByRole("status")).not.toBeInTheDocument();
  });

  it("a bolinha e o topo da janelinha mostram a atendente com fone", async () => {
    const usuario = montar();
    const desenhoDaAtendente = ICON_PATHS.assistente[0];

    const bolinha = screen.getByRole("button", { name: "Abrir conversa com a Helô" });
    expect(bolinha.querySelector("path")?.getAttribute("d")).toBe(desenhoDaAtendente);

    const painel = await abrir(usuario);
    const topo = within(painel)
      .getByRole("heading", { name: "Helô" })
      .closest("div")!.parentElement!;
    expect(topo.querySelector("path")?.getAttribute("d")).toBe(desenhoDaAtendente);
  });

  it("o botão de enviar é a setinha, sem texto na tela, e continua com o nome Enviar para o leitor de tela", async () => {
    const usuario = montar();
    const painel = await abrir(usuario);

    const enviar = within(painel).getByRole("button", { name: "Enviar" });
    expect(enviar).toHaveTextContent("");
    expect(enviar.querySelector("svg")).not.toBeNull();
  });

  it("a caixa limita a 1000 caracteres e texto em branco não envia", async () => {
    const usuario = montar();
    await abrir(usuario);

    expect(caixa()).toHaveAttribute("maxLength", "1000");
    // 16px no celular: abaixo disso o iPhone dá zoom ao tocar na caixa.
    expect(caixa().className).toMatch(/(^|\s)text-base(\s|$)/);

    await usuario.type(caixa(), "   {Enter}");
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));

    expect(mockEnvia).not.toHaveBeenCalled();
  });
});
