import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import { Icon } from "./Icon";

/**
 * Seletor único, de `DS/components/forms/Select.jsx` e `SearchSelect.jsx`.
 *
 * Nasce da unificação de três componentes que faziam a mesma coisa com três
 * desenhos diferentes: `FilterSelect` (17 chamadas), `FormDropdown` (2) e
 * `SearchSelect` (1). Os três nomes continuam existindo como invólucros finos
 * `@deprecated`, com as props de hoje — **nenhuma página muda nesta fase**.
 *
 * ── Os dois eixos, e por que são dois ──────────────────────────────────
 *
 * `variant` decide **onde o painel é ancorado**, e isso não é estética:
 *
 * - `"filter"` monta o painel num **portal** com `position: fixed` e
 *   coordenadas calculadas do gatilho. É carga, não enfeite — os filtros vivem
 *   dentro de contêineres com `overflow`, e um painel `absolute` seria cortado.
 *   Fecha ao rolar e ao redimensionar, porque as coordenadas envelhecem.
 * - `"form"` também vai para o portal, com a largura do campo, rótulo em cima
 *   e erro embaixo. Era `absolute` sob o campo, e dentro de uma modal (que
 *   rola sozinha) a lista aberta empurrava o conteúdo e escondia os botões de
 *   baixo — o "Criar empresa e vincular" das Solicitações de vínculo sumia ao
 *   abrir a lista de grupos. Acompanha o campo ao rolar, em vez de fechar, e
 *   abre para cima quando não cabe embaixo.
 *
 * `searchable` decide **de onde vêm as opções**: `options` (lista pronta) ou
 * `onSearch` (busca no servidor, com debounce e guarda de corrida). Um seletor
 * de filtro pode ser buscável e um de formulário pode não ser; por isso são
 * eixos separados, e não um `variant` de três valores.
 *
 * ── O que a unificação conserta ────────────────────────────────────────
 *
 * 1. **Nenhum dos três usava um token do pacote.** Eram 45 cores `slate`
 *    cravadas. E a catraca não as via: ela casa `bg-*` com `text-*` na mesma
 *    string, e nestes componentes o fundo vinha do elemento pai.
 * 2. **O `FormDropdown` e o `SearchSelect` eram escritos só para o tema
 *    escuro** — `text-slate-300` no rótulo, sem um único `dark:`. No tema claro
 *    o rótulo ficava slate-300 sobre fundo claro.
 * 3. **`focus:outline-none` sem nada no lugar**, nos dois. É o mesmo defeito da
 *    emenda **E9**: o foco não estava fraco, estava ausente. Aqui o gatilho tem
 *    anel em `--action`.
 * 4. **Nenhum dos três tinha teclado.** O `SearchSelect` chegava a declarar
 *    `role="listbox"` e `role="option"` — prometendo um contrato de widget que
 *    não honrava, o que é pior que não declarar nada. Aqui as setas andam, o
 *    `Enter` escolhe, o `Escape` fecha, e `Home`/`End` vão às pontas.
 *
 * ── Uma coisa que NÃO foi unificada, de propósito ──────────────────────
 *
 * `dot` e `hint` continuam dois campos. O primeiro é uma amostra de cor, o
 * segundo é uma linha de texto secundária; juntá-los num "campo secundário"
 * seria unificação falsa — a mesma armadilha de "token certo, propósito
 * errado" que a E7 e as barras de SLA já custaram nesta migração.
 */

export interface SelectorOption {
  value: string;
  label: string;
  /** Amostra de cor à esquerda. Vem das telas como hex cru — ver a pendência. */
  dot?: string;
  /** Linha secundária — e-mail, empresa, o que desambigua homônimos. */
  hint?: string;
}

export interface SelectorProps {
  value: string | null;
  /** Recebe o valor e a opção inteira; os invólucros adaptam para as assinaturas de hoje. */
  onChange: (value: string | null, option: SelectorOption | null) => void;
  /** Lista pronta. Ignorada quando `searchable` e `onSearch` estão presentes. */
  options?: SelectorOption[];
  /** Busca no servidor. A tela monta a chamada; `ui/` continua apresentacional. */
  onSearch?: (term: string) => Promise<SelectorOption[]>;
  searchable?: boolean;
  variant?: "filter" | "form";
  label?: string;
  /** Texto do gatilho quando nada está escolhido. */
  placeholder?: string;
  /** Texto dentro do campo de busca. */
  searchPlaceholder?: string;
  /** Rótulo da opção que desfaz a escolha. */
  emptyLabel?: string;
  /** Rótulo do valor atual, quando a lista não o contém (modo busca). */
  selectedLabel?: string | null;
  /**
   * Aviso de busca sem resultado. Tem prop própria porque o texto de hoje
   * nomeia o domínio — "Nenhum cliente encontrado." — e um componente de `ui/`
   * não pode saber que a lista é de clientes. O invólucro preserva o texto.
   */
  emptyResultsLabel?: string;
  /**
   * Com `onSearch`: ao abrir, já busca com o termo em branco e mostra o que o
   * servidor devolver, em vez de um painel vazio esperando a primeira letra.
   * Serve para listas curtas, em que "abrir e ver" é o uso comum — a de
   * empresas, por exemplo. Desligado por padrão: numa lista longa, abrir não
   * deve disparar consulta.
   */
  searchOnOpen?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
  debounceMs?: number;
}

const LARGURA_MIN = 160;
/** Altura do painel de formulário com a busca e a lista cheia (`max-h-60`). */
const ALTURA_FORM = 300;

/**
 * Tira acento e caixa para comparar. Em portugues isto nao e refinamento:
 * sem ele, quem digita `tecnico` nao acha `Técnico`, e a busca parece
 * quebrada exatamente para quem digita rapido.
 */
function achatar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}
export function Selector({
  value,
  onChange,
  options,
  onSearch,
  searchable = false,
  variant = "form",
  label,
  placeholder,
  searchPlaceholder = "Buscar…",
  emptyLabel,
  selectedLabel,
  emptyResultsLabel = "Nenhum resultado encontrado.",
  searchOnOpen = false,
  disabled = false,
  error,
  className,
  debounceMs = 300,
}: SelectorProps) {
  const filtro = variant === "filter";
  const textoVazio = placeholder ?? (filtro ? "Todos" : "Selecione…");
  const rotuloLimpar = emptyLabel ?? textoVazio;

  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [achados, setAchados] = useState<SelectorOption[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [pos, setPos] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    width?: number;
  }>({
    top: 0,
    left: 0,
  });

  const raizRef = useRef<HTMLDivElement>(null);
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const buscaAtual = useRef(0);

  const idBase = useId();
  const idPainel = idBase + "-painel";
  // O erro era um `<p>` solto ao lado do gatilho: visualmente junto, e sem
  // relação nenhuma com ele para um leitor de tela.
  const idErro = idBase + "-erro";
  const idRotulo = idBase + "-rotulo";
  const idGatilho = idBase + "-gatilho";
  const idValor = idBase + "-valor";
  // O nome do gatilho é o RÓTULO MAIS O VALOR, nesta ordem — e por isso são
  // dois ids, e não um `aria-label`.
  //
  // Os dois ids apontam para ELEMENTOS FILHOS, e nenhum deles é o próprio
  // gatilho. O padrão do APG usa `aria-labelledby="rotulo gatilho"`, com o
  // segundo id apontando para o próprio botão — e medido aqui, isso dá
  // resultado DIFERENTE conforme exista ou não um `<label for>` associado:
  // "Situação Aberto" na variante de filtro e só "Situação" na de formulário.
  // A auto-referência é ambígua na especificação do nome acessível, e um padrão
  // que depende de como cada implementação a resolve não serve de garantia.
  // Apontar para o `<span>` do valor remove a ambiguidade.
  //
  // `aria-label` **não soma** ao conteúdo do elemento: substitui. A primeira
  // versão deste conserto punha `aria-label={label}` no gatilho do filtro, e
  // com isso o controle mostrava "Aberto" na tela e anunciava só "Situação" —
  // **a escolha atual, que é a única informação que o gatilho carrega,** sumia
  // do canal não visual. Apontar para o `<span>` do valor a traz de volta para
  // dentro do nome, e satisfaz o 2.5.3 (rótulo no nome): o nome acessível
  // contém o texto visível.
  //
  // Achado pela sessão do ChamadosHS, que tinha o mesmo defeito em onze telas.
  const rotulado = label ? idRotulo + " " + idValor : undefined;
  const idOpcao = (i: number) => idBase + "-op-" + String(i);

  // `""` e `null` são a mesma coisa aqui: o `FilterSelect` limpava com string
  // vazia e o `SearchSelect` com `null`.
  const vazio = value === null || value === undefined || value === "";
  // ── De onde vem a lista, e sao TRES casos, nao dois ─────────────────
  //
  // `searchable` com `onSearch` busca no servidor. `searchable` SEM
  // `onSearch` peneira as proprias `options` aqui — e este terceiro caso
  // faltava: sem ele, `searchable` sozinho devolvia lista vazia enquanto o
  // termo estivesse em branco, ou seja, **abrir o filtro nao mostrava nada**.
  //
  // Foi o que impediu a D9.2 de fechar: os tres filtros longos ficaram com
  // `variant="filter"` e sem busca, porque liga-la teria trocado "abre e ve
  // os tecnicos" por "abre e nao ve nada ate digitar".
  //
  // Termo em branco devolve a lista INTEIRA, de proposito: a busca peneira o
  // que ja estava visivel, nao substitui a navegacao por ele.
  const peneiraLocal = searchable && !onSearch;
  const lista = useMemo(() => {
    if (!searchable) return options ?? [];
    if (!peneiraLocal) return achados;
    const alvo = achatar(termo.trim());
    const todas = options ?? [];
    return alvo ? todas.filter((o) => achatar(o.label).includes(alvo)) : todas;
  }, [searchable, peneiraLocal, achados, options, termo]);
  const escolhida = (options ?? []).find((o) => o.value === value) ?? null;

  // A linha que limpa a escolha ocupa o índice 0; as opções vêm depois.
  const navegaveis = useMemo(
    () => [null as SelectorOption | null, ...lista],
    [lista],
  );

  useEffect(() => {
    function foraDoComponente(e: MouseEvent) {
      const alvo = e.target as Node;
      const naRaiz = raizRef.current?.contains(alvo);
      const noPainel = painelRef.current?.contains(alvo);
      if (!naRaiz && !noPainel) setAberto(false);
    }
    document.addEventListener("mousedown", foraDoComponente);
    return () => document.removeEventListener("mousedown", foraDoComponente);
  }, []);

  // As coordenadas do portal são calculadas na abertura e envelhecem com o
  // scroll. O filtro fecha; o formulário recalcula e acompanha o campo — num
  // formulário, a lista fechar sozinha enquanto se rola a modal seria perder o
  // que se estava escolhendo.
  useEffect(() => {
    if (!aberto) return;
    const reagir = filtro ? () => setAberto(false) : () => posicionar();
    window.addEventListener("scroll", reagir, true);
    window.addEventListener("resize", reagir);
    return () => {
      window.removeEventListener("scroll", reagir, true);
      window.removeEventListener("resize", reagir);
    };
    // `posicionar` só lê refs e o `filtro`; entrar nas dependências
    // reinscreveria os ouvintes a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, filtro]);

  useEffect(() => {
    if (!aberto) {
      setTermo("");
      setAtivo(0);
    }
  }, [aberto]);

  useEffect(() => {
    if (!searchable || !onSearch) return;
    if (!aberto || (!termo.trim() && !searchOnOpen)) {
      setAchados([]);
      setFalhou(false);
      return;
    }

    // Cada busca leva um número; só a mais recente escreve na lista. Sem isso,
    // a resposta lenta de um termo antigo chega depois e sobrescreve o que a
    // pessoa está vendo.
    const minha = ++buscaAtual.current;
    setBuscando(true);
    setFalhou(false);

    const timer = setTimeout(() => {
      onSearch(termo.trim())
        .then((r) => {
          if (minha !== buscaAtual.current) return;
          setAchados(r);
          setAtivo(0);
        })
        .catch(() => {
          if (minha !== buscaAtual.current) return;
          setFalhou(true);
          setAchados([]);
        })
        .finally(() => {
          if (minha === buscaAtual.current) setBuscando(false);
        });
    }, debounceMs);

    return () => clearTimeout(timer);
    // `onSearch` fica de fora de propósito: a tela costuma passar uma função
    // nova a cada render, e incluí-la dispararia uma busca por render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termo, aberto, debounceMs, searchable, searchOnOpen]);

  function posicionar() {
    if (!gatilhoRef.current) return;
    const r = gatilhoRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    if (!filtro) {
      // Mesma largura do campo. Abre para cima só quando embaixo não cabe e
      // em cima cabe mais — o campo perto do fim da modal ou da tela.
      const vh = window.innerHeight;
      const embaixo = vh - r.bottom;
      if (embaixo < ALTURA_FORM && r.top > embaixo) {
        setPos({ bottom: vh - r.top + 6, left: r.left, width: r.width });
      } else {
        setPos({ top: r.bottom + 6, left: r.left, width: r.width });
      }
      return;
    }
    // Se o painel estourasse a borda direita, ancora pela direita do gatilho.
    if (r.left + LARGURA_MIN > vw - 8) {
      setPos({ top: r.bottom + 6, right: vw - r.right });
    } else {
      setPos({ top: r.bottom + 6, left: r.left });
    }
  }

  function alternar() {
    if (disabled) return;
    if (!aberto) posicionar();
    setAberto((v) => !v);
  }

  function escolher(opcao: SelectorOption | null) {
    onChange(opcao?.value ?? null, opcao);
    setAberto(false);
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (disabled) return;

    if (!aberto) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        posicionar();
        setAberto(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      // Com a lista aberta, o Escape é dela: fecha a lista e para aqui. Sem
      // isto o evento chegava ao `document`, onde a Modal escuta o Escape, e
      // fechava a modal inteira junto com a lista.
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      setAberto(false);
      gatilhoRef.current?.focus();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAtivo((i) => Math.min(i + 1, navegaveis.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setAtivo((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      setAtivo(0);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      setAtivo(navegaveis.length - 1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      escolher(navegaveis[ativo] ?? null);
    }
  }

  const rotuloGatilho = searchable
    ? (vazio ? rotuloLimpar : (selectedLabel ?? "Selecionado"))
    : (escolhida?.label ?? textoVazio);

  const linhaBase =
    "flex w-full items-center gap-2.5 px-3 py-2.5 text-sm transition-colors cursor-pointer text-left";

  function classeLinha(selecionada: boolean, emFoco: boolean) {
    return cn(
      linhaBase,
      selecionada
        ? "bg-tint-primary text-on-tint-primary font-semibold"
        : "text-conteudo hover:bg-surface-elevated hover:text-conteudo-heading",
      // O realce do teclado é o mesmo do mouse: quem navega com setas vê onde
      // está sem que o cursor precise estar em cima.
      emFoco && !selecionada && "bg-surface-elevated text-conteudo-heading",
    );
  }

  const conteudoPainel = (
    <>
      {searchable && (
        <div className="p-2">
          <input
            autoFocus
            type="text"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            onKeyDown={aoTeclar}
            placeholder={searchPlaceholder}
            role="combobox"
            aria-expanded={aberto}
            aria-controls={idPainel}
            aria-activedescendant={idOpcao(ativo)}
            aria-label={label ?? searchPlaceholder}
            className="w-full rounded-lg border border-borda-control bg-surface-elevated px-3 py-2 text-sm text-conteudo placeholder:text-conteudo-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
        </div>
      )}

      <div
        id={idPainel}
        role="listbox"
        aria-label={label ?? textoVazio}
        className={cn(!filtro && "max-h-60 overflow-y-auto")}
      >
        <button
          type="button"
          role="option"
          id={idOpcao(0)}
          aria-selected={vazio}
          onClick={() => escolher(null)}
          className={classeLinha(vazio, ativo === 0)}
        >
          {!searchable && (
            <span className="h-2 w-2 shrink-0 rounded-full border border-borda-control bg-transparent" />
          )}
          <span className="flex-1">{rotuloLimpar}</span>
          {vazio && (
            <Icon name="check" size={14} strokeWidth={2.5} className="shrink-0" />
          )}
        </button>

        <div className="mx-2 h-px bg-borda-muted" />

        {searchable && buscando && (
          <p className="px-3 py-2.5 text-sm text-conteudo-muted">Buscando…</p>
        )}

        {searchable && !buscando && falhou && (
          <p className="px-3 py-2.5 text-sm text-on-tint-danger">
            Não foi possível buscar agora.
          </p>
        )}

        {searchable && !buscando && !falhou && (termo.trim() || searchOnOpen) && lista.length === 0 && (
          <p className="px-3 py-2.5 text-sm text-conteudo-muted">{emptyResultsLabel}</p>
        )}

        {(!searchable || !buscando) &&
          lista.map((opcao, i) => {
            const selecionada = !vazio && value === opcao.value;
            return (
              <button
                key={opcao.value}
                type="button"
                role="option"
                id={idOpcao(i + 1)}
                aria-selected={selecionada}
                onClick={() => escolher(opcao)}
                className={cn(
                  classeLinha(selecionada, ativo === i + 1),
                  opcao.hint && "flex-col items-start gap-0",
                )}
              >
                <span className={cn("flex w-full items-center gap-2.5")}>
                  {!searchable &&
                    (opcao.dot ? (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: opcao.dot }}
                      />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-transparent" />
                    ))}
                  <span className="flex-1 truncate">{opcao.label}</span>
                  {selecionada && (
                    <Icon name="check" size={14} strokeWidth={2.5} className="shrink-0" />
                  )}
                </span>
                {opcao.hint && (
                  <span className="truncate text-xs text-conteudo-muted">
                    {opcao.hint}
                  </span>
                )}
              </button>
            );
          })}
      </div>
    </>
  );

  const painel = !aberto ? null : filtro ? (
    createPortal(
      <div
        ref={painelRef}
        style={{
          position: "fixed",
          top: pos.top,
          left: pos.left,
          right: pos.right,
          minWidth: LARGURA_MIN,
          zIndex: 9999,
        }}
        className="overflow-hidden rounded-xl border border-borda bg-surface shadow-lg"
      >
        {conteudoPainel}
      </div>,
      document.body,
    )
  ) : (
    createPortal(
      <div
        ref={painelRef}
        style={{
          position: "fixed",
          top: pos.top,
          bottom: pos.bottom,
          left: pos.left,
          width: pos.width,
          zIndex: 9999,
        }}
        className="overflow-hidden rounded-xl border border-borda bg-surface shadow-xl"
      >
        {conteudoPainel}
      </div>,
      document.body,
    )
  );

  return (
    <div
      ref={raizRef}
      className={cn(filtro ? "relative" : "relative flex flex-col gap-1.5", className)}
    >
      {label &&
        (filtro ? (
          // No filtro nao ha espaco para rotulo visivel, mas o nome precisa
          // existir: numa barra com quatro filtros, os quatro se anunciariam
          // pelo valor escolhido sem dizer de que filtro sao.
          <span id={idRotulo} className="sr-only">
            {label}
          </span>
        ) : (
          <label
            id={idRotulo}
            htmlFor={idGatilho}
            className="text-sm font-medium text-conteudo"
          >
            {label}
          </label>
        ))}

      <button
        ref={gatilhoRef}
        id={idGatilho}
        type="button"
        disabled={disabled}
        onClick={alternar}
        onKeyDown={aoTeclar}
        aria-invalid={error ? true : undefined}
        // A condição é a MESMA que renderiza o `<p id={idErro}>` lá embaixo, e
        // isso não é zelo: ela era `error ? idErro : undefined`, incondicional,
        // enquanto o parágrafo só sai com `!filtro`. Um
        // `<Selector variant="filter" error="…" />` apontava para um `id` que
        // não existe no documento — e `aria-describedby` órfão não é erro de
        // JavaScript nem de HTML: o leitor de tela simplesmente não anuncia
        // nada, e a mensagem de erro some para quem depende dela.
        //
        // Não era alcançável quando foi achado: as quatro chamadas com
        // `variant="filter"` não passam `error`. Estava **armado**, esperando a
        // primeira que passasse. O caso que o prende passa exatamente essa
        // combinação, que é a única que expõe o defeito.
        //
        // O erro no filtro continua sem ser DESENHADO, e isso é outra decisão:
        // a barra de filtros não tem lugar para uma linha de mensagem. O que
        // este conserto garante é que o atributo não prometa um texto que a
        // tela não põe.
        aria-describedby={error && !filtro ? idErro : undefined}
        aria-labelledby={rotulado}
        // Duas correções moram neste atributo, e a segunda desfez a primeira.
        //
        // Antes não havia nome nenhum no filtro: o `<label>` só era renderizado
        // na variante de formulário, e numa barra com quatro filtros os quatro
        // se anunciavam pelo valor escolhido, sem dizer de que filtro eram.
        //
        // A primeira tentativa foi `aria-label={label}`, e ela trocou um defeito
        // por outro — ver o comentário do `rotulado` acima. Hoje o rótulo existe
        // nas duas variantes (`sr-only` no filtro, `<label htmlFor>` no
        // formulário) e o nome soma rótulo e valor.
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? idPainel : undefined}
        aria-activedescendant={aberto && !searchable ? idOpcao(ativo) : undefined}
        className={cn(
          "flex items-center border text-sm transition-all select-none",
          // O anel de foco existe porque antes não existia: os dois seletores
          // de formulário traziam `focus:outline-none` e nada no lugar.
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
          filtro
            ? "h-9 gap-2 rounded-lg px-3 font-medium bg-surface dark:bg-surface-elevated"
            : "w-full justify-between gap-2 rounded-lg px-3 py-2 bg-surface-elevated",
          disabled
            ? "cursor-not-allowed opacity-40"
            : "cursor-pointer hover:border-borda-strong",
          aberto
            ? "border-action ring-2 ring-action/20 text-conteudo-heading"
            : error
              ? "border-danger text-conteudo"
              : "border-borda-control text-conteudo",
          vazio && "text-conteudo-muted",
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {escolhida?.dot && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: escolhida.dot }}
            />
          )}
          <span id={idValor} className="truncate">
            {rotuloGatilho}
          </span>
        </span>
        <Icon
          name="chevronDown"
          size={filtro ? 14 : 16}
          strokeWidth={2}
          className={cn(
            "shrink-0 text-conteudo-muted transition-transform duration-150",
            filtro ? "" : "ml-2",
            aberto && "rotate-180",
          )}
        />
      </button>

      {error && !filtro && (
        <p id={idErro} className="text-xs text-on-tint-danger">
          {error}
        </p>
      )}

      {painel}
    </div>
  );
}
