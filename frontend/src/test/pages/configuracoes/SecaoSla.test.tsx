import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/slaService", () => ({
  getSLAConfigs: vi.fn(),
  updateSLAConfig: vi.fn(),
}));

import { SecaoSla } from "../../../pages/configuracoes/SecaoSla";
import * as slaService from "../../../services/slaService";
import type { SLAConfig } from "../../../services/slaService";

/**
 * O que esta tela tinha, e que estes casos prendem.
 *
 * **Três mapas locais de prioridade** — `LEVEL_LABEL`, `LEVEL_STYLE` e
 * `LEVEL_ORDER` — e o primeiro deles falava MASCULINO: "Crítico", "Alto",
 * "Médio", "Baixo", contra o feminino que a emenda E17 fixou. Duas telas do
 * mesmo sistema diziam palavras diferentes para o mesmo dado, e nenhum teste
 * segurava nenhuma das duas.
 *
 * Por isso os casos daqui olham para o **texto que a pessoa lê** e para o
 * **nome acessível do controle**, e não para classe nem para estrutura: classe
 * não é medida em ambiente de teste (o DOM virtual não aplica CSS nenhum), e
 * estrutura muda a cada refatoração sem que a promessa mude.
 */

/**
 * A fixture faz o MESMO caminho do backend: os minutos são a unidade guardada,
 * e as horas são derivadas deles — `None` quando não é hora cheia.
 *
 * Antes ela só tinha as horas, e por isso nenhum caso deste arquivo tocava no
 * ramo nulo. Agora quem passa só as horas ganha os minutos coerentes de graça,
 * e quem precisa dos 30 min passa os minutos e deixa as horas nulas.
 *
 * O `throw` é controle: fixture sem nenhuma das duas unidades não é resposta
 * que o servidor consiga produzir, e passar por ela em silêncio seria testar
 * contra um mundo que não existe.
 */
function config(level: string, over: Partial<SLAConfig> = {}): SLAConfig {
  const juntos = {
    response_time_hours: 4,
    resolve_time_hours: 24,
    warning_threshold: 80,
    is_active: true,
    ...over,
  };

  // Sem busca por chave montada: a versão anterior indexava com
  // `` `${campo}_minutes` `` e precisava de um cast para `Record<string, …>`,
  // que o `tsc -b` recusou — e com razão, porque o objeto tem `id: string` e o
  // cast dizia que todo campo era número. Passar os dois valores é mais longo
  // e não mente.
  function minutos(
    emMinutos: number | null | undefined,
    emHoras: number | null | undefined,
    campo: string,
  ): number {
    if (emMinutos != null) return emMinutos;
    if (emHoras != null) return emHoras * 60;
    throw new Error(
      `fixture de ${level}: ${campo} sem horas e sem minutos — o servidor ` +
        "nunca devolve isso, e o caso estaria medindo um mundo inexistente.",
    );
  }

  return {
    id: `sla-${level}`,
    level,
    response_time_minutes: minutos(
      over.response_time_minutes,
      juntos.response_time_hours,
      "response_time",
    ),
    resolve_time_minutes: minutos(
      over.resolve_time_minutes,
      juntos.resolve_time_hours,
      "resolve_time",
    ),
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
    ...juntos,
  } as SLAConfig;
}

/**
 * De propósito FORA de ordem, e fora da ordem alfabética também: se a tela
 * deixar de ordenar, o que aparece é esta sequência, e não a certa por acaso.
 */
const DO_SERVIDOR = [
  config("medium", { response_time_hours: 8, resolve_time_hours: 48 }),
  config("low", { response_time_hours: 24, resolve_time_hours: 72 }),
  config("critical", { response_time_hours: 1, resolve_time_hours: 4 }),
  config("high", { response_time_hours: 6, resolve_time_hours: 28 }),
];

async function montar(configs: SLAConfig[] = DO_SERVIDOR) {
  vi.mocked(slaService.getSLAConfigs).mockResolvedValue(configs);
  render(<SecaoSla />);
  await waitFor(() =>
    expect(screen.getByText("Níveis de SLA")).toBeInTheDocument(),
  );
}

/** Os rótulos de prioridade, na ordem em que a tela os desenha. */
function rotulosNaTela(extras: string[] = []) {
  const nomes = ["Crítica", "Alta", "Média", "Baixa", ...extras];
  return screen
    .getAllByText(new RegExp(`^(${nomes.join("|")})$`))
    .map((el) => el.textContent);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SecaoSla", () => {
  it("a prioridade fala a língua do módulo, no feminino", async () => {
    // O mapa local dizia "Crítico/Alto/Médio/Baixo". A troca é de TEXTO
    // VISÍVEL: quem usa a tela vê palavra diferente depois desta fase.
    await montar();

    for (const rotulo of ["Crítica", "Alta", "Média", "Baixa"]) {
      expect(screen.getByText(rotulo)).toBeInTheDocument();
    }
    for (const antigo of ["Crítico", "Alto", "Médio", "Baixo"]) {
      expect(screen.queryByText(antigo)).not.toBeInTheDocument();
    }
  });

  it("a ordem é a do módulo, e não a que o servidor mandou", async () => {
    await montar();
    expect(rotulosNaTela()).toEqual(["Crítica", "Alta", "Média", "Baixa"]);
  });

  it("prioridade que o front não conhece não derruba a tela, e vai para o fim", async () => {
    // O dado vem da REDE. Um nível novo no backend não pode nem quebrar a
    // renderização nem — pior — aparecer no TOPO como se fosse o mais urgente,
    // que é o que `indexOf` devolvendo -1 faria.
    await montar([config("blocker"), ...DO_SERVIDOR]);

    expect(rotulosNaTela(["blocker"])).toEqual([
      "Crítica",
      "Alta",
      "Média",
      "Baixa",
      "blocker",
    ]);
  });

  it("cada botão de editar diz qual prioridade edita", async () => {
    // São quatro botões só de ícone, e o `Icon` do pacote é `aria-hidden`.
    // Sem a prioridade dentro do nome, o leitor de tela anuncia "Editar"
    // quatro vezes e a pessoa não tem como escolher a linha.
    await montar();

    for (const rotulo of ["Crítica", "Alta", "Média", "Baixa"]) {
      expect(
        screen.getByRole("button", {
          name: `Editar SLA da prioridade ${rotulo}`,
        }),
      ).toBeInTheDocument();
    }
  });

  it("editar abre o modal da linha escolhida", async () => {
    await montar();

    await userEvent.click(
      screen.getByRole("button", { name: "Editar SLA da prioridade Alta" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Editar SLA — Alta" }),
    ).toBeInTheDocument();
  });

  it("salvar manda o valor novo e a linha passa a mostrá-lo", async () => {
    await montar();
    vi.mocked(slaService.updateSLAConfig).mockResolvedValue(
      config("high", { response_time_hours: 9, resolve_time_hours: 28 }),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Editar SLA da prioridade Alta" }),
    );

    const dialogo = screen.getByRole("dialog", { name: "Editar SLA — Alta" });
    const resposta = within(dialogo).getByLabelText(/Resposta \(minutos úteis\)/);
    await userEvent.clear(resposta);
    await userEvent.type(resposta, "540");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(slaService.updateSLAConfig).toHaveBeenCalledWith(
        "sla-high",
        expect.objectContaining({ response_time_minutes: 540 }),
      ),
    );
    await waitFor(() => expect(screen.getByText("9h")).toBeInTheDocument());
  });

  it("as horas viram dias quando passam de um dia", async () => {
    // "28h" não é o que alguém escreve num contrato de SLA; "1d 4h" é.
    await montar();

    expect(screen.getByText("4h")).toBeInTheDocument(); // crítica, resolução
    expect(screen.getByText("1d 4h")).toBeInTheDocument(); // alta, resolução
    expect(screen.getByText("2d")).toBeInTheDocument(); // média, resolução
    expect(screen.getByText("3d")).toBeInTheDocument(); // baixa, resolução
  });

  it("falha ao carregar vira aviso, e o aviso interrompe", async () => {
    // `danger` é a única variante do `Alert` que fica em `role="alert"` —
    // região viva assertiva. Não conseguir carregar a configuração de SLA é
    // exatamente o caso que justifica cortar a fala do leitor de tela.
    vi.mocked(slaService.getSLAConfigs).mockRejectedValue(new Error("500"));
    render(<SecaoSla />);

    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(
      "Não foi possível carregar as configurações de SLA.",
    );
  });
});

/**
 * Achados em PRODUÇÃO, na /sla-config, em 10/09/2026.
 *
 * O primeiro é o mesmo defeito de sempre, na sua forma mais barata de cometer:
 * um tipo que MENTE. `SLAConfig.response_time_hours` era `number`, e o backend
 * manda `int | None` — o campo é derivado de `response_time_minutes` e vale
 * `None` quando o prazo não é hora cheia. A Crítica tem 30 min, então o campo
 * chega nulo POR DESENHO.
 *
 * `formatHours(null)` não explodia: `null < 24` é `true` (o `null` vira 0 na
 * comparação), e a interpolação escrevia `${null}h`. O usuário lia **"nullh"**
 * no lugar do prazo mais importante do sistema, e nem o TypeScript nem o
 * runtime deram um pio — porque o tipo dizia que aquilo não podia acontecer.
 *
 * Nenhum caso pegava porque toda a fixture deste arquivo usava hora cheia. Não
 * é régua errada: é conjunto de dados sem o ramo, que é o subtipo de mutação
 * fraca registrado no DECISOES.md.
 */
describe("prazo que não é hora cheia", () => {
  it("mostra o prazo exato, e nao o traco nem 'nullh'", async () => {
    // 30 min: o valor real da Critica em producao.
    //
    // Este caso ja pediu as tres coisas, em tres etapas, e a mudanca de cada
    // uma foi um conserto de verdade:
    //
    //   "nullh"  o campo derivado chegava nulo e a tela concatenava "h"
    //   "—"      certo enquanto a lista so tinha o derivado: sem valor,
    //            traco com nota e melhor que numero inventado
    //   "30min"  agora que a lista tem os minutos, o traco esconderia dado
    //            que existe
    //
    // O que NAO mudou nas tres foi a pergunta: a tela esta dizendo a verdade
    // sobre o que ela tem?
    await montar([config("critical", { response_time_hours: null, response_time_minutes: 30 })]);

    const cartao = screen.getByText("Resposta").closest("div")!.parentElement!;
    expect(cartao).not.toHaveTextContent("nullh");
    expect(within(cartao).getByText("30min")).toBeInTheDocument();
    expect(within(cartao).queryByText("—")).not.toBeInTheDocument();
  });

  it("a lista e o formulario dizem o MESMO prazo, com as mesmas palavras", async () => {
    // O formatador e um so (`descreveMinutos`), e este caso e o que prende
    // isso de fora: a linha e a dica de edicao do mesmo prazo tem de sair
    // iguais. Se alguem duplicar a divisao um dia, os dois textos divergem e
    // ninguem percebe ate comparar as duas telas lado a lado.
    await montar([config("critical", { response_time_hours: null, response_time_minutes: 90 })]);

    const cartao = screen.getByText("Resposta").closest("div")!.parentElement!;
    expect(within(cartao).getByText("1h 30min")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Editar SLA da prioridade Crítica" }),
    );
    const dialogo = screen.getByRole("dialog", { name: "Editar SLA — Crítica" });
    expect(within(dialogo).getByText("= 1h 30min")).toBeInTheDocument();
  });

  it("a nota do traco saiu junto com o traco", async () => {
    // Controle: a nota so fazia sentido ao lado do "—". Deixa-la para tras
    // seria um leitor de tela anunciando "nao representavel em horas" em cima
    // de um numero que esta escrito ali.
    await montar([config("critical", { response_time_hours: null, response_time_minutes: 30 })]);

    expect(
      screen.queryByText(/não representável em horas/i),
    ).not.toBeInTheDocument();
  });


  it("nao escreve NaN na barra nem com um divisor que o contrato proibe", async () => {
    // A PREMISSA DESTE CASO MUDOU, e o comentario antigo ficaria mentindo.
    //
    // Ele nasceu quando a barra dividia os campos DERIVADOS, que chegam nulos:
    // `null / null` e NaN, e o sintoma observado era o React nao escrever
    // largura NENHUMA -- o seletor devolvia `null` com o elemento existindo.
    //
    // Agora a barra divide os MINUTOS, que sao `int` NOT NULL com `ge=1` no
    // backend. Pelo contrato, NaN deixou de ser alcancavel. Entao o caso passa
    // a exercitar o unico divisor que ainda produziria lixo -- zero --, que o
    // contrato proibe mas a REDE pode entregar: "nao pode ser zero" e promessa
    // de outro processo, nao garantia deste.
    //
    // Afirma as duas coisas: que a barra ESTA la e que a largura e valor de
    // verdade. So a segunda passaria por engano se a barra sumisse.
    await montar([
      config("critical", {
        response_time_hours: null,
        response_time_minutes: 30,
        resolve_time_hours: null,
        resolve_time_minutes: 0,
      }),
    ]);

    const barra = document.querySelector<HTMLElement>("[aria-hidden='true'][style*='width']");
    expect(barra).not.toBeNull();

    // AFIRMA O VALOR, e não a ausência de lixo. Medido por mutação: tirar a
    // guarda do divisor zero NÃO produz NaN — `30 / 0` é `Infinity`, e
    // `Math.min(Infinity, 100)` dá **100**. A barra sai CHEIA, dizendo que a
    // resposta consome todo o prazo de resolução.
    //
    // Procurar "NaN" deixava isso passar: o defeito não é um valor impossível
    // de ler, é um valor plausível e errado. Sem prazo de resolução não há
    // proporção nenhuma a desenhar, e a única largura honesta é zero.
    expect(barra!.style.width).toBe("0%");
  });


  it("os 30 minutos vao e voltam pelo formulario sem virar outro numero", async () => {
    // O CASO QUE FALTAVA, e o defeito que ele fecha era perda de dado.
    //
    // Enquanto o formulario so falava em horas inteiras, os 30 min da Critica
    // — aplicados por script, porque a tela nao conseguia escrever aquilo —
    // NAO CABIAM no campo. Abrir "Editar SLA — Critica" e salvar trocava o
    // prazo por um numero redondo, calado, na prioridade mais urgente.
    //
    // A ida e a volta sao afirmadas as duas: o campo ABRE com 30, e salvar sem
    // tocar em nada manda 30 de volta. So a primeira passaria se o envio
    // convertesse; so a segunda passaria se a leitura arredondasse.
    await montar([config("critical", { response_time_hours: null, response_time_minutes: 30 })]);
    vi.mocked(slaService.updateSLAConfig).mockResolvedValue(
      config("critical", { response_time_hours: null, response_time_minutes: 30 }),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Editar SLA da prioridade Crítica" }),
    );
    const dialogo = screen.getByRole("dialog", { name: "Editar SLA — Crítica" });

    // Ida: o valor exato, sem fracao e sem arredondamento.
    expect(
      within(dialogo).getByLabelText(/Resposta \(minutos úteis\)/),
    ).toHaveValue(30);

    // E a conversao aparece, que e o que torna o numero legivel sem existir um
    // segundo campo capaz de discordar dele.
    expect(within(dialogo).getByText("= 30min")).toBeInTheDocument();

    // Volta: salvar sem tocar em nada preserva os 30.
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(slaService.updateSLAConfig).toHaveBeenCalledWith(
        "sla-critical",
        expect.objectContaining({ response_time_minutes: 30 }),
      ),
    );
    // E NAO manda a ponte em horas junto: o backend recusa os dois campos
    // preenchidos, com "nao ha como saber qual vale".
    const enviado = vi.mocked(slaService.updateSLAConfig).mock.calls[0][1];
    expect(enviado).not.toHaveProperty("response_time_hours");
    expect(enviado).not.toHaveProperty("resolve_time_hours");
  });

  it("segue formatando normalmente quando a hora é cheia", async () => {
    // Controle negativo: se eu tivesse trocado o `formatHours` por algo que
    // devolve "—" sempre, os três casos acima passariam igual.
    await montar([config("high", { response_time_hours: 6, resolve_time_hours: 28 })]);

    expect(screen.getByText("6h")).toBeInTheDocument();
    expect(screen.getByText("1d 4h")).toBeInTheDocument();
  });
});

/**
 * Segundo achado do mesmo dia: o subtítulo prometia uma jornada que não é a da
 * empresa. Dizia "08h–18h"; a real é **08h–17h**. Número em texto de tela é
 * promessa ao usuário, e esta estava calculando errado a expectativa de quem
 * abre um chamado às 17h30.
 */
describe("jornada no subtítulo", () => {
  it("diz a jornada real, 08h–17h", async () => {
    await montar();

    expect(
      screen.getByText(/seg–sex, 08h–17h/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/18h/)).not.toBeInTheDocument();
  });
});
