import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

// A página lê DEPOIMENTOS_REAIS. O teste fixa a lista vazia para continuar
// valendo depois que os depoimentos reais entrarem. A regra com lista
// preenchida é provada em depoimentos.test.ts.
vi.mock("../../../pages/landing/conteudo", async (original) => ({
  ...(await original<typeof import("../../../pages/landing/conteudo")>()),
  DEPOIMENTOS_REAIS: [],
}));

import LandingPage from "../../../pages/landing/LandingPage";
import {
  APARELHOS,
  COMPARATIVO,
  FAQ,
  LOGOS,
  SEGMENTOS,
  SELOS,
  SITE_HS_URL,
  VIDEOS,
} from "../../../pages/landing/conteudo";
import { CONSULTA_CERTIFICADOS_URL } from "../../../lib/linksExternos";

const PRODUCAO = "helphs.healthsafetytech.com";
const HOMOLOGACAO = "homo-helphs.healthsafetytech.com";

function EspiaLogin() {
  const { state } = useLocation();
  return (
    <p>tela de login, volta para: {(state as { from?: string } | null)?.from ?? "(nenhuma)"}</p>
  );
}

function montar(host = PRODUCAO) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<LandingPage host={host} />} />
        <Route path="/login" element={<EspiaLogin />} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

/** Os `<h2>` das seções, na ordem do spec. */
const TITULOS_DAS_SECOES: string[] = [
  "Do chamado aberto ao aparelho funcionando",
  "Suporte com começo, meio e fim",
  "Suporte para toda a linha",
  "Além do chamado",
  "Veja os aparelhos em ação",
  "Na palavra de quem usa",
  "Perguntas frequentes",
  "Certificações da Health & Safety",
  "Precisa de suporte?",
];

describe("LandingPage — títulos", () => {
  it("tem um h1 só, com o título aprovado (P1)", () => {
    montar();
    const h1 = screen.getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]).toHaveTextContent("Aparelho parado é operação parada. O suporte começa aqui.");
  });

  it("as seções com título usam h2, na ordem do spec", () => {
    // Na homologação, para a seção dos depoimentos (de exemplo) entrar na conta.
    montar(HOMOLOGACAO);
    expect(screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      TITULOS_DAS_SECOES
    );
  });
});

describe("LandingPage — caminhos para o login", () => {
  it("os dois Entrar (topo e chamada final) levam ao login", () => {
    montar();
    const entrar = screen.getAllByRole("link", { name: "Entrar" });
    expect(entrar).toHaveLength(2);
    for (const link of entrar) expect(link).toHaveAttribute("href", "/login");
  });

  it("Abrir um chamado passa pelo login e volta para o chamado novo", async () => {
    montar();
    await userEvent.click(screen.getByRole("link", { name: "Abrir um chamado" }));
    expect(await screen.findByText("tela de login, volta para: /tickets/new")).toBeInTheDocument();
  });

  it("não oferece criar conta (P2)", () => {
    montar();
    expect(screen.queryByRole("link", { name: /criar conta|cadastr/i })).not.toBeInTheDocument();
  });
});

/** Os links para fora do Help, na ordem em que aparecem na página. */
const LINKS_DE_FORA: string[] = [
  CONSULTA_CERTIFICADOS_URL,
  SITE_HS_URL,
  CONSULTA_CERTIFICADOS_URL,
  CONSULTA_CERTIFICADOS_URL,
  SITE_HS_URL,
];

describe("LandingPage — links de fora", () => {
  it("os links de fora, na ordem da página", () => {
    const { container } = montar();
    const externos = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')];
    expect(externos.map((a) => a.getAttribute("href"))).toEqual(LINKS_DE_FORA);
  });

  it("todo link de fora abre em outra aba, com noopener, e avisa o leitor de tela", () => {
    const { container } = montar();
    for (const a of container.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')) {
      expect(a).toHaveAttribute("target", "_blank");
      expect(a.getAttribute("rel")).toContain("noopener");
      expect(a).toHaveTextContent("(abre em outra aba)");
    }
  });

  it("a consulta de certificados aparece 3 vezes: atalho, serviços e perguntas (P11)", () => {
    const { container } = montar();
    expect(container.querySelectorAll(`a[href="${CONSULTA_CERTIFICADOS_URL}"]`)).toHaveLength(3);
  });

  it("o atalho dos certificados fica logo abaixo do topo (P11)", () => {
    montar();
    const link = screen.getByRole("link", { name: /Consulte pelo CNPJ ou pelo número de série/ });
    expect(link).toHaveAttribute("href", CONSULTA_CERTIFICADOS_URL);
    expect(link.closest("div")?.textContent).toContain("Procurando o certificado de calibração?");
  });
});

describe("LandingPage — números", () => {
  it("os números da empresa e a nota dos clientes, com o rótulo de cada um (P3)", () => {
    montar();
    const regiao = screen.getByRole("region", { name: "A Health & Safety em números" });
    expect(
      within(regiao)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual([
      "23 milhões+ testes registrados",
      "200 mil+ colaboradores cadastrados",
      "12 meses de garantia nos aparelhos",
      "9,8 de 10 na avaliação dos clientes",
    ]);
  });

  it("os quatro números: um por linha no celular, dois no sm e lado a lado no lg", () => {
    montar();
    const regiao = screen.getByRole("region", { name: "A Health & Safety em números" });
    const lista = within(regiao).getByRole("list");
    expect(lista.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["grid", "sm:grid-cols-2", "lg:grid-cols-4"])
    );
    expect(lista.className).not.toContain("sm:grid-cols-3");
  });

  it("no lg, cada número cabe numa linha só da sua coluna", () => {
    // "23 milhões+" mede 261px a 46px e quebrava na coluna de 250px. A 40px,
    // com 16px entre as colunas, mede 227px e a coluna menor (tela de
    // 1024px) tem 232px. Medido no Chrome em 23/12/2026.
    montar();
    const regiao = screen.getByRole("region", { name: "A Health & Safety em números" });
    expect(within(regiao).getByRole("list").className.split(/\s+/)).toContain("lg:gap-4");
    for (const valor of regiao.querySelectorAll("strong")) {
      expect(valor.className.split(/\s+/)).toEqual(
        expect.arrayContaining(["md:text-[46px]", "lg:text-[40px]"])
      );
    }
  });
});

describe("LandingPage — clientes", () => {
  it("os 14 logos, cada um lido uma vez só, mesmo aparecendo duas vezes (P7)", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Empresas que confiam na Health & Safety" });
    expect(
      within(secao)
        .getAllByRole("img")
        .map((img) => img.getAttribute("alt"))
    ).toEqual(LOGOS.map((l) => l.nome));
    expect(screen.getAllByRole("img", { name: "Vale" })).toHaveLength(1);
  });
});

describe("LandingPage — como funciona", () => {
  it("Ver como funciona aponta para uma seção que existe", () => {
    const { container } = montar();
    expect(screen.getByRole("link", { name: /Ver como funciona/ })).toHaveAttribute(
      "href",
      "#como-funciona"
    );
    expect(container.querySelector("#como-funciona")).not.toBeNull();
  });

  it("os 4 passos, na ordem, numa lista ordenada", () => {
    const { container } = montar();
    const passos = container.querySelectorAll("#como-funciona ol > li h3");
    expect([...passos].map((h) => h.textContent)).toEqual([
      "Abra o chamado",
      "Um técnico assume",
      "Acompanhe pelo chat",
      "Avalie o atendimento",
    ]);
  });
});

describe("LandingPage — comparativo", () => {
  const tabela = () => screen.getByRole("table", { name: /WhatsApp ou e-mail.*Help/ });

  it("é uma tabela de verdade: o critério na linha, WhatsApp/e-mail e Help nas colunas", () => {
    montar();
    expect(
      within(tabela())
        .getAllByRole("columnheader")
        .map((c) => c.textContent)
    ).toEqual(["Critério", "WhatsApp / e-mail", "Help"]);
  });

  // No celular o cabeçalho quebrava no hífen: "E-" numa linha e "MAIL" na
  // outra (conferência na tela, Tarefa 12).
  it("no celular, 'e-mail' não quebra no hífen", () => {
    montar();
    const cabecalho = within(tabela()).getByRole("columnheader", { name: "WhatsApp / e-mail" });
    expect(within(cabecalho).getByText("e-mail")).toHaveClass("whitespace-nowrap");
    expect(
      within(tabela())
        .getAllByRole("rowheader")
        .map((c) => c.textContent)
    ).toEqual(COMPARATIVO.map((c) => c.criterio));
    const protocolo = within(tabela()).getByRole("row", { name: /Protocolo/ });
    expect(protocolo).toHaveTextContent("Não tem");
    expect(protocolo).toHaveTextContent("Todo chamado tem número");
  });

  it("no celular a tabela cabe na tela: largura fixa e nada de rolar de lado", () => {
    // Rolando de lado, a coluna do Help sumiria da tela.
    montar();
    expect(tabela().className).toContain("table-fixed");
    expect(tabela().parentElement?.className ?? "").not.toMatch(/overflow-x-(auto|scroll)/);
  });
});

describe("LandingPage — aparelhos", () => {
  it("os 8 aparelhos, cada um com o tipo e lido uma vez só (P4)", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Suporte para toda a linha" });
    expect(
      within(secao)
        .getAllByRole("img")
        .map((img) => img.getAttribute("alt"))
    ).toEqual(APARELHOS.map((a) => a.nome));
    expect(
      within(secao)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual(APARELHOS.map((a) => `${a.nome} ${a.tipo}`));
    expect(screen.getAllByRole("img", { name: "Phoebus" })).toHaveLength(1);
  });

  it("os cards não têm link: o caminho é o site da empresa, embaixo da faixa", () => {
    montar();
    const faixa = screen.getByRole("region", { name: /^Aparelhos atendidos/ });
    expect(within(faixa).queryAllByRole("link")).toEqual([]);
    expect(
      screen.getByRole("link", { name: /Conheça a linha completa no site da Health & Safety/ })
    ).toHaveAttribute("href", SITE_HS_URL);
  });
});

describe("LandingPage — serviços", () => {
  it("Calibração & Reparos em destaque, com a foto do módulo, e os três cards (P5)", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Além do chamado" });
    expect(
      within(secao)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent)
    ).toEqual(["Calibração & Reparos", "Cursos de Utilização", "App de Gestão", "Integração"]);
    expect(
      within(secao).getByRole("img", { name: "Módulo de medição trocável do Phoebus" })
    ).toHaveAttribute("src", "/landing/modulo-calibracao.jpg");
    expect(within(secao).getByRole("link", { name: /Consultar certificado/ })).toHaveAttribute(
      "href",
      CONSULTA_CERTIFICADOS_URL
    );
  });
});

describe("LandingPage — segmentos", () => {
  it("os 8 segmentos, só com ícone e nome, e o ícone é decorativo (P5)", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Segmentos atendidos" });
    const itens = within(secao).getAllByRole("listitem");
    expect(itens.map((li) => li.textContent)).toEqual(SEGMENTOS.map((s) => s.nome));
    for (const li of itens) {
      expect(li.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });
});

describe("LandingPage — vídeos", () => {
  it("as 4 miniaturas, na ordem aprovada (P6), e só o vídeo clicado vira player", async () => {
    const { container } = montar();
    const secao = screen.getByRole("region", { name: "Veja os aparelhos em ação" });
    const botoes = within(secao).getAllByRole("button", { name: /^Assistir: / });
    expect(botoes.map((b) => b.getAttribute("aria-label"))).toEqual(
      VIDEOS.map((v) => `Assistir: ${v.titulo}`)
    );
    await userEvent.click(botoes[1]);
    const players = container.querySelectorAll("iframe");
    expect(players).toHaveLength(1);
    expect(players[0].getAttribute("src")).toContain(`/embed/${VIDEOS[1].id}?`);
  });
});

describe("LandingPage — depoimentos", () => {
  it("na produção, sem depoimento real, a seção não existe (P8)", () => {
    montar(PRODUCAO);
    expect(
      screen.queryByRole("heading", { name: "Na palavra de quem usa" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Texto de exemplo/)).not.toBeInTheDocument();
  });

  it("na homologação, os exemplos aparecem com o selo de exemplo", () => {
    montar(HOMOLOGACAO);
    const secao = screen.getByRole("region", { name: "Na palavra de quem usa" });
    expect(within(secao).getByText("Exemplos: aparecem só na homologação")).toBeInTheDocument();
    expect(within(secao).getAllByText(/Texto de exemplo/)).toHaveLength(3);
  });
});

/** O texto de um elemento sem o que está escondido do leitor de tela. */
function textoParaOLeitor(el: Element) {
  const copia = el.cloneNode(true) as Element;
  copia.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  return copia.textContent?.trim();
}

describe("LandingPage — perguntas", () => {
  it("as 8 perguntas, na ordem do conteúdo, em <details> (P9)", () => {
    const { container } = montar();
    const resumos = [...container.querySelectorAll("details > summary")].map(textoParaOLeitor);
    expect(resumos).toEqual(FAQ.map((p) => p.pergunta));
  });

  // O "+"/"−" era `content` de um ::after, e leitor de tela pode ler esse
  // texto ("mais, recolhido"). Agora é um span com aria-hidden (revisão final).
  it("o + e o − são enfeite: ficam fora do que o leitor de tela lê", () => {
    const { container } = montar();
    for (const resumo of container.querySelectorAll("details > summary")) {
      expect(resumo.className).not.toMatch(/after:content-/);
      const sinal = resumo.querySelector('[aria-hidden="true"]');
      expect(sinal).toHaveTextContent("+");
      expect(sinal).toHaveTextContent("−");
    }
  });

  it("a resposta do certificado leva à consulta", () => {
    montar();
    expect(screen.getByRole("link", { name: /^consulta de certificados/ })).toHaveAttribute(
      "href",
      CONSULTA_CERTIFICADOS_URL
    );
  });
});

describe("LandingPage — selos", () => {
  it("os 3 selos, cada um com a imagem e a legenda", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Certificações da Health & Safety" });
    const figuras = within(secao).getAllByRole("figure");
    expect(figuras.map((f) => within(f).getByRole("img").getAttribute("alt"))).toEqual(
      SELOS.map((s) => s.alt)
    );
    expect(figuras.map((f) => f.querySelector("figcaption")?.textContent)).toEqual(
      SELOS.map((s) => s.nome)
    );
  });
});

describe("LandingPage — chamada final", () => {
  it("os três checks, antes do Entrar", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Precisa de suporte?" });
    expect(
      within(secao)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual([
      "Protocolo e prazo em todo chamado",
      "Conversa direta com o técnico",
      "Conta gratuita para clientes",
    ]);
    expect(within(secao).getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  });
});

describe("LandingPage — rodapé", () => {
  it("o ano do copyright sai do relógio", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-03-01T12:00:00-03:00"));
    montar();
    expect(screen.getByText(/© 2027 Health & Safety · HelpHS/)).toBeInTheDocument();
  });

  it("tem os contatos de atendimento e leva à política e aos termos", () => {
    montar();
    const rodape = screen.getByRole("contentinfo");
    expect(rodape).toHaveTextContent("WhatsApp (81) 9 9118-9612");
    // Dois e-mails: o do suporte para dúvidas e o do CS para agendar serviço,
    // mandar aparelho ou manutenção (pedido de 22/12/2026).
    expect(rodape).toHaveTextContent("Suporte e dúvidas: suporte@healthsafety.com.br");
    expect(rodape).toHaveTextContent("Serviços e manutenção: cs@healthsafety.com.br");
    expect(rodape).toHaveTextContent("Segunda a sexta, das 8h às 17h");
    expect(within(rodape).getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute(
      "href",
      "/privacidade"
    );
    expect(within(rodape).getByRole("link", { name: "Termos de Uso" })).toHaveAttribute(
      "href",
      "/termos"
    );
  });

  it("não mostra endereço: nenhum aparelho é enviado sem passar pelo técnico", () => {
    montar();
    expect(screen.getByRole("contentinfo").textContent).not.toMatch(
      /\bCEP\b|\bRua\b|\bAv\.|Recife/
    );
  });
});

/**
 * No celular, o que fica um embaixo do outro vem centralizado (pedido de
 * 22/12/2026, com prints). Cada seção volta à esquerda na largura em que a
 * grade abre colunas, para o computador ficar como estava.
 */
describe("LandingPage — no celular, o que fica empilhado vem centralizado", () => {
  const classes = (el: Element | null) => (el?.className ?? "").split(/\s+/);

  it("os passos de como funciona, até abrirem duas colunas (sm)", () => {
    const { container } = montar();
    const passos = container.querySelectorAll("#como-funciona li");
    expect(passos).toHaveLength(4);
    for (const passo of passos) {
      expect(classes(passo)).toEqual(expect.arrayContaining(["text-center", "sm:text-left"]));
      expect(classes(passo.firstElementChild)).toEqual(
        expect.arrayContaining(["mx-auto", "sm:mx-0"])
      );
    }
  });

  it("os cards de serviço, até abrirem três colunas (md)", () => {
    montar();
    const secao = screen.getByRole("region", { name: "Além do chamado" });
    const titulos = within(secao).getAllByRole("heading", { level: 3 });
    expect(titulos).toHaveLength(4);
    for (const titulo of titulos) {
      const icone = titulo.previousElementSibling;
      expect(classes(icone)).toEqual(expect.arrayContaining(["mx-auto", "md:mx-0"]));
      const card = titulo.closest('[class*="rounded-[14px]"]');
      expect(classes(card)).toEqual(expect.arrayContaining(["text-center", "md:text-left"]));
    }
  });

  it("os depoimentos, até abrirem três colunas (lg)", () => {
    montar(HOMOLOGACAO);
    const secao = screen.getByRole("region", { name: "Na palavra de quem usa" });
    const cards = within(secao).getAllByRole("listitem");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(classes(card)).toEqual(expect.arrayContaining(["text-center", "lg:text-left"]));
    }
  });

  it("o rodapé, até as colunas caberem lado a lado (md)", () => {
    montar();
    const rodape = screen.getByRole("contentinfo");
    const colunas = rodape.querySelector("div > div");
    expect(classes(colunas)).toEqual(
      expect.arrayContaining([
        "flex-col",
        "items-center",
        "text-center",
        "md:flex-row",
        "md:text-left",
      ])
    );
    expect(classes(within(rodape).getByRole("img"))).toEqual(
      expect.arrayContaining(["mx-auto", "md:mx-0"])
    );
    const linhaDeBaixo = within(rodape).getByText(/© \d{4} Health & Safety/).parentElement;
    expect(classes(linhaDeBaixo)).toEqual(
      expect.arrayContaining(["flex-col", "items-center", "text-center", "md:flex-row"])
    );
  });
});

describe("LandingPage — nada sai para o Google antes do clique", () => {
  it("sem iframe e sem endereço do YouTube ou do Google em nenhum src", () => {
    const { container } = montar();
    expect(container.querySelector("iframe")).toBeNull();
    const fontes = [...container.querySelectorAll("[src]")].map((e) => e.getAttribute("src") ?? "");
    expect(fontes.filter((s) => /youtube|ytimg|google|gstatic/i.test(s))).toEqual([]);
  });

  it("toda imagem é local e declara o tamanho, e só as do topo carregam sem lazy", () => {
    const { container } = montar();
    const imagens = [...container.querySelectorAll("img")];
    for (const img of imagens) {
      expect(img.getAttribute("src")).toMatch(/^\/landing\//);
      expect(img).toHaveAttribute("width");
      expect(img).toHaveAttribute("height");
    }
    expect(
      imagens.filter((i) => i.getAttribute("loading") !== "lazy").map((i) => i.getAttribute("src"))
    ).toEqual(["/landing/logo-hs-branco.png", "/landing/topo-phoebus.webp"]);
  });
});

describe("LandingPage — isolada do tema do sistema", () => {
  const DIR = resolve(process.cwd(), "src/pages/landing");
  const fontes = readdirSync(DIR)
    .filter((n) => /\.tsx?$/.test(n))
    .map((n) => [n, readFileSync(resolve(DIR, n), "utf-8")] as const);

  it.each(fontes)("%s não usa dark: nem token semântico do tema", (_nome, texto) => {
    expect(texto).not.toMatch(/\bdark:/);
    expect(texto).not.toMatch(
      /\b(?:bg|text|border|ring)-(?:surface|conteudo|borda|primary|action)\b/
    );
  });

  it("o invólucro fixa o esquema claro", () => {
    const { container } = montar();
    expect(container.firstElementChild?.className).toContain("[color-scheme:light]");
  });

  // O `base.css` põe 14px no `body` do sistema. A prévia aprovada não punha
  // tamanho no `body` e ficava com os 16px do navegador, então o texto sem
  // tamanho próprio (respostas das perguntas, depoimentos) saía 2px menor que
  // o aprovado (revisão final).
  it("o invólucro fixa o texto em 16px, como na prévia, sem perder a entrelinha", () => {
    const { container } = montar();
    const classes = (container.firstElementChild?.className ?? "").split(/\s+/);
    expect(classes).toContain("text-base");
    expect(classes).toContain("leading-relaxed");
    expect(classes.indexOf("text-base")).toBeLessThan(classes.indexOf("leading-relaxed"));
  });

  // O `base.css` do design system pinta `h1, h2, h3, h4` com a cor de título
  // do tema. Herdar a cor da seção não basta: a regra do título vence a
  // herança, e no tema escuro o título saía quase branco sobre o fundo branco.
  // Achado na conferência na tela da Tarefa 12, porque o happy-dom não carrega
  // o CSS global. Por isso cada título declara a própria cor.
  it("todo título declara a própria cor, da paleta da landing", () => {
    const { container } = montar(HOMOLOGACAO);
    const titulos = [...container.querySelectorAll("h1, h2, h3, h4")];
    expect(titulos.length).toBeGreaterThan(0);
    for (const titulo of titulos) {
      expect(titulo.className, titulo.textContent ?? "").toMatch(
        /(^|\s)text-(hs-[a-z0-9-]+|white)(\s|$)/
      );
    }
  });

  // O mesmo `base.css` pinta `a:hover` com a cor de link do tema e sublinha.
  // Uma classe solta como `text-white` perde para `a:hover`, que é mais
  // específico. Por isso cada link declara a cor do hover, e também se ganha
  // ou não o sublinhado, porque botão sublinhado no hover destoa da prévia.
  it("todo link declara a cor e o sublinhado do hover", () => {
    const { container } = montar(HOMOLOGACAO);
    const links = [...container.querySelectorAll("a")];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const nome = link.textContent ?? "";
      expect(link.className, nome).toMatch(/(^|\s)hover:text-(hs-[a-z0-9-]+|white)(\s|$)/);
      expect(link.className, nome).toMatch(
        /(^|\s)(underline|hover:underline|hover:no-underline)(\s|$)/
      );
    }
  });
});
