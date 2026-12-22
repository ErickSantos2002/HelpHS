import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { QuickReplyPicker } from "./QuickReplyPicker";
import {
  listQuickReplies,
  matchQuickReplies,
  type QuickReply,
} from "../../services/quickReplyService";
import { getApiError } from "../../lib/apiError";
import { cn } from "../../lib/utils";
import { Avatar, Button, Icon, Input, Modal, Spinner } from "../ui";
import { rotuloDePapel, varianteDePapel } from "../../lib/papel";
import { nomeCurto } from "../../lib/nome";
import { ehDoLeitor, ladoDaMensagem, type LadoNaConversa } from "../../lib/ladoNaConversa";
import { TOM_STATUS, type VarianteStatus } from "../../lib/status";
import type { EventoDeAnexo } from "../../lib/anexoNaConversa";
import {
  comSeparadoresDeDia,
  dataHoraDaMensagem,
  fusoDaConversa,
  instanteParaOrdenar,
  type SeparadorDeDia,
} from "../../lib/dataHoraDaConversa";
import type { Attachment } from "../../services/attachmentService";
import {
  WS_ACEITE_POLITICA_PENDENTE,
  avisaAceitePoliticaPendente,
} from "../../services/aceitePolitica";
import {
  buildWsUrl,
  getChatMessages,
  improveMessage,
  normalizaMensagem,
  suggestReply,
  sendMessageWithLibraryFile,
  summarizeConversation,
  type ChatMessage,
} from "../../services/chatService";
import {
  getLibraryFileUrl,
  getLibraryFiles,
  type LibraryFile,
} from "../../services/libraryService";

/** Tamanho legível. Sem casa decimal em byte: "512 B", não "0,5 KB". */
function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

/**
 * O arquivo da biblioteca, dentro da bolha.
 *
 * ⚠️ O LINK NÃO VEM NA MENSAGEM, e por isso este componente busca um na hora
 * do clique em vez de desenhar um `<a href>`. O link tem validade, e o
 * `/library/{id}/download` **confere a visibilidade quando emite**: um item que
 * o admin fechou depois do envio para de abrir para o cliente, e é assim que
 * tem de ser. Um href gravado na bolha continuaria valendo para sempre.
 *
 * O 404 para o cliente é o mesmo de id inexistente, de propósito: ele não pode
 * aprender que o arquivo existe. Aqui isso vira uma frase honesta em vez de um
 * erro cru — o arquivo esteve ali, e deixou de estar disponível.
 */
function AnexoDaBiblioteca({ msg }: { msg: ChatMessage }) {
  const [baixando, setBaixando] = useState(false);

  if (!msg.library_file_id) return null;
  const nome = msg.library_file_name ?? "Arquivo da biblioteca";

  async function baixar() {
    if (!msg.library_file_id) return;
    setBaixando(true);
    try {
      const url = await getLibraryFileUrl(msg.library_file_id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      // Não distingue 404 de 403 na fala: a API não distingue de propósito.
      toast.error("Este arquivo não está mais disponível para você.");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-borda bg-surface px-2.5 py-2">
      <Icon name="paperclip" size={16} strokeWidth={2} className="shrink-0 text-conteudo-muted" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-conteudo">{nome}</p>
        {msg.library_file_size !== null && (
          <p className="text-xs text-conteudo-muted">{tamanhoLegivel(msg.library_file_size)}</p>
        )}
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0"
        loading={baixando}
        onClick={baixar}
        // O nome do arquivo entra no nome acessível: são vários anexos na mesma
        // conversa, e quatro botões dizendo só "Baixar" não deixam escolher.
        aria-label={`Baixar ${nome}`}
        icon={<Icon name="download" size={14} strokeWidth={2} />}
      >
        Baixar
      </Button>
    </div>
  );
}

// ── ChatBubble ────────────────────────────────────────────────

/**
 * O papel de quem fala saiu daqui.
 *
 * Havia um `ROLE_LABEL` e um `ROLE_COLOR` locais — a sétima e a oitava cópia da
 * mesma tabela. O rótulo divergia ("Admin" contra "Administrador", que é o que
 * as outras seis escrevem) e a cor era a cor CHEIA da rampa como texto:
 * `text-info` sobre a superfície branca dá 3,68:1, abaixo do piso de 4,5:1.
 * Agora vem de `lib/papel.ts`, e o tom vem do `TOM_STATUS` — o mesmo
 * vocabulário de variante em que o `varianteDePapel` fala.
 *
 * ── Como as três bolhas se distinguem ─────────────────────────────────
 *
 * Por LADO, por COR e por AUTOR ESCRITO. A cor sozinha não satisfaz a 1.4.1, e
 * é por isso que a bolha da IA mantém "Assistente IA" acima do texto e a de
 * outra pessoa mantém o nome.
 *
 * ⚠️ A bolha de quem está escrevendo (`isOwn`) **não tem autor escrito**, e
 * nunca teve: ela se distingue por ficar à direita e pintar a tinta primária —
 * cor e posição, exatamente o que a 1.4.1 não aceita sozinho. Desde o #2746 a
 * fala de um colega da equipe também fica à direita com a mesma tinta, e o que
 * separa as duas é a minha não ter nome nem foto. A lacuna é a mesma. O
 * conserto ("Você" no texto, ou em `sr-only`) muda o que a árvore de
 * acessibilidade fala, e essa decisão não é desta migração. Relatado, não
 * consertado aqui.
 *
 * ── Lado não é autoria (TaskHS #2746) ─────────────────────────────────
 *
 * O `lado` vem de `ladoDaMensagem`: pelo GRUPO de quem escreveu, e não pela
 * pessoa. Por isso a fala de um colega da equipe também fica à direita na
 * visão interna — mas continua sendo de OUTRA pessoa: mantém nome, papel e
 * foto, só espelhados. `isOwn` segue decidindo só o que é da autoria: a bolha
 * sem autor escrito. A Helô espelha do mesmo jeito e mantém a marca dela.
 *
 * `data-lado` não é estilo: é o lado dito em voz alta para o teste, que não
 * deveria adivinhá-lo pelas classes.
 */
function ChatBubble({
  msg,
  isOwn,
  lado,
  fuso,
}: {
  msg: ChatMessage;
  isOwn: boolean;
  lado: LadoNaConversa;
  /** O fuso da conversa, já resolvido (TaskHS #2747). */
  fuso: string;
}) {
  const aDireita = lado === "direita";
  // Dia e hora, e não só a hora: numa conversa de vários dias, "14:03"
  // sozinho não diz de quando. Sem data válida, não se escreve data nenhuma.
  const quando = dataHoraDaMensagem(msg.created_at, fuso);
  const time = quando && <time dateTime={msg.created_at}>{quando}</time>;

  if (msg.is_system) {
    return (
      <div className="flex justify-center" data-lado="centro">
        {/* `conteudo-muted` e não `conteudo-faint`: faint sobre a superfície
            elevada é o par de 2,34:1, e este aviso é texto que se lê. */}
        <span className="text-xs text-conteudo-muted bg-surface-elevated px-3 py-1 rounded-full italic">
          {msg.content}
          {time && <span className="not-italic"> · {time}</span>}
        </span>
      </div>
    );
  }

  if (msg.is_ai) {
    return (
      <div className={cn("flex gap-2", aDireita && "flex-row-reverse")} data-lado={lado}>
        {/* Não é `Avatar`: o primitivo deriva a cor do NOME de quem fala, e a
            IA não é uma pessoa entre outras — a marca dela é fixa, e "AI" não
            são iniciais de nome nenhum. */}
        <div className="w-8 h-8 rounded-full bg-tint-info border border-info/30 flex items-center justify-center shrink-0 text-xs font-bold text-on-tint-info">
          AI
        </div>
        <div className="max-w-[75%]">
          <p className={cn("text-xs mb-0.5", aDireita && "text-right")}>
            <span className="text-on-tint-info">Assistente IA</span>
            {time && <span className="ml-1.5 text-conteudo-muted">· {time}</span>}
          </p>
          <div
            className={cn(
              "rounded-xl bg-tint-info border border-info/30 px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap",
              aDireita ? "rounded-tr-none" : "rounded-tl-none"
            )}
          >
            {msg.content}
          </div>
        </div>
      </div>
    );
  }

  if (isOwn) {
    return (
      <div className="flex flex-col items-end" data-lado={lado}>
        <div className="max-w-[75%]">
          {time && (
            <p className="text-xs text-conteudo-muted mb-0.5 text-right">{time}</p>
          )}
          {/* `bg-tint-primary` e não `bg-primary/20`: a tinta já carrega os 15%
              no próprio token, e é o mesmo fundo que o `Badge` primário pinta.
              A borda continua com o modificador porque ela é a cor cheia da
              rampa a 30% — não é token com alfa (regra (a) do D8-a). */}
          <div className="rounded-xl rounded-tr-none bg-tint-primary border border-primary/30 px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap">
            {msg.content}
            <AnexoDaBiblioteca msg={msg} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex gap-2", aDireita && "flex-row-reverse")} data-lado={lado}>
      {/* A foto é a ATUAL da pessoa, e só vem quando o backend deixou: sem ela,
          ou se o link falhar, o próprio Avatar cai nas iniciais. */}
      <Avatar
        name={msg.sender_name}
        src={msg.sender_avatar_url ?? undefined}
        size="sm"
      />
      <div className="max-w-[75%]">
        <p className={cn("text-xs mb-0.5", aDireita && "text-right")}>
          {/* Primeiro e segundo nome: o nome inteiro ("Emanuele Stefane
              Rodrigues Sant'Ana") esticava a linha e, com ela, o balão. Inteiro
              ele continua no `title`. */}
          <span className="text-conteudo font-medium" title={msg.sender_name}>
            {nomeCurto(msg.sender_name)}
          </span>
          {msg.sender_role && (
            <span
              className={cn(
                "ml-1.5",
                TOM_STATUS[varianteDePapel(msg.sender_role)].texto,
              )}
            >
              {rotuloDePapel(msg.sender_role)}
            </span>
          )}
          {time && <span className="ml-1.5 text-conteudo-muted">· {time}</span>}
        </p>
        {/* À direita, a fala do colega pinta a mesma tinta da minha: o lado e a
            cor dizem "nossa equipe", e o nome acima diz QUEM da equipe. */}
        <div
          className={cn(
            "rounded-xl px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap",
            aDireita
              ? "rounded-tr-none bg-tint-primary border border-primary/30"
              : "rounded-tl-none bg-surface-elevated border border-borda"
          )}
        >
          {msg.content}
          <AnexoDaBiblioteca msg={msg} />
        </div>
      </div>
    </div>
  );
}

// ── Anexo adicionado ──────────────────────────────────────────

/**
 * O anexo enviado ao chamado, contado no meio da conversa.
 *
 * Não é bolha: não tem lado, não tem avatar e o nome não vira cabeçalho de
 * autor — é um acontecimento do chamado, e se apresenta como os avisos de
 * sistema, centrado. O que separa os dois é ESCRITO ("Anexo adicionado"), não
 * só o ícone (1.4.1).
 *
 * O nome do arquivo abre pelo `onAbrir` do pai, o mesmo caminho do item da aba
 * Anexos: visualizar ou baixar continuam sendo decididos lá, e o link continua
 * sendo emitido pelo backend na hora do clique.
 */
function EventoAnexo({
  evento,
  onAbrir,
  fuso,
}: {
  evento: EventoDeAnexo;
  onAbrir?: (anexo: Attachment) => void;
  fuso: string;
}) {
  const quando = dataHoraDaMensagem(evento.created_at, fuso);
  const quem = evento.autor
    ? ` por ${nomeCurto(evento.autor)}${evento.papel ? ` (${rotuloDePapel(evento.papel)})` : ""}`
    : "";
  return (
    <div className="flex justify-center" data-lado="centro">
      <p className="flex max-w-[90%] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full bg-surface-elevated px-3 py-1 text-center text-xs text-conteudo-muted">
        <Icon name="paperclip" size={12} strokeWidth={2} className="shrink-0" />
        <span>Anexo adicionado{quem}:</span>
        {evento.anexo ? (
          onAbrir ? (
            <button
              type="button"
              onClick={() => onAbrir(evento.anexo!)}
              aria-label={`Abrir ${evento.anexo.original_name}`}
              className="max-w-[16rem] truncate font-medium text-conteudo underline-offset-2 hover:underline cursor-pointer"
            >
              {evento.anexo.original_name}
            </button>
          ) : (
            <span className="max-w-[16rem] truncate font-medium text-conteudo">
              {evento.anexo.original_name}
            </span>
          )
        ) : (
          // O evento sobrevive à exclusão do anexo; o nome do arquivo, não —
          // ele vinha da lista de anexos, e o arquivo saiu dela.
          <span className="italic">arquivo removido depois</span>
        )}
        {quando && (
          <span>
            · <time dateTime={evento.created_at}>{quando}</time>
          </span>
        )}
      </p>
    </div>
  );
}

// ── Separador de dia ──────────────────────────────────────────

/**
 * "30 de novembro de 2026" entre os itens de dias diferentes (TaskHS #2747).
 *
 * Sempre a data por extenso, sem "Hoje" ou "Ontem": o rótulo relativo
 * envelhece com a tela aberta e muda de sentido para quem lê o print depois.
 * As linhas são decoração; o que se lê é a data.
 */
function SeparadorDoDia({ separador }: { separador: SeparadorDeDia }) {
  return (
    <div className="flex items-center gap-3 py-1" data-separador-dia={separador.chave}>
      <span aria-hidden="true" className="h-px flex-1 bg-borda" />
      <time dateTime={separador.chave} className="shrink-0 text-xs font-medium text-conteudo-muted">
        {separador.rotulo}
      </time>
      <span aria-hidden="true" className="h-px flex-1 bg-borda" />
    </div>
  );
}

// ── WS status indicator ───────────────────────────────────────

type WsStatus = "connecting" | "connected" | "disconnected";

/**
 * O ponto do socket, no vocabulário de variante do resto do sistema.
 *
 * `bg-yellow-500` não é token nenhum — amarelo não existe no pacote, e o degrau
 * de aviso que passa 3:1 contra as três superfícies é `--fill-warning`. As três
 * classes saem do `TOM_STATUS`, que é onde elas já estão escritas por extenso.
 *
 * A tabela é **local de propósito**: estado de WebSocket tem um consumidor só e
 * não é vocabulário compartilhado — é a mesma regra pela qual `lib/papel.ts`
 * existe e `lib/auditoria.ts` não. O que ela não faz é repetir as classes:
 * mapeia para a variante e deixa o tom no módulo.
 *
 * O ponto pode ser só cor porque o texto ao lado diz a mesma coisa; sem ele,
 * seria 1.4.1.
 */
const VARIANTE_DO_SOCKET: Record<WsStatus, VarianteStatus> = {
  connecting: "warning",
  connected: "primary",
  disconnected: "muted",
};

const TITULO_DO_SOCKET: Record<WsStatus, string> = {
  connecting: "Conectando…",
  connected: "Conectado",
  disconnected: "Desconectado",
};

function StatusDot({ status }: { status: WsStatus }) {
  return (
    <span
      className={cn(
        "inline-block w-2 h-2 rounded-full",
        TOM_STATUS[VARIANTE_DO_SOCKET[status]].ponto,
        status === "connecting" && "animate-pulse",
      )}
      title={TITULO_DO_SOCKET[status]}
    />
  );
}

// ── ChatPanel ─────────────────────────────────────────────────

interface ChatPanelProps {
  ticketId: string;
  currentUserId: string;
  currentUserRole?: string;
  savedSummary?: string | null;
  locked?: boolean;
  onStatusChange?: (status: string) => void;
  /**
   * Anexos enviados ao chamado, já ligados ao arquivo pelo pai. Vêm do
   * histórico do chamado e não do chat: não entram em `messages`, não passam
   * pelo socket e não contam como mensagem.
   */
  eventosDeAnexo?: EventoDeAnexo[];
  onAbrirAnexo?: (anexo: Attachment) => void;
  /**
   * O fuso da jornada do chamado (`ticket.expediente.fuso`). Sem ele, vale o
   * de quem olha. Decide a data de cada item e onde o dia vira.
   */
  fuso?: string | null;
  /**
   * O que identifica o chamado na barra da tela cheia (protocolo e status). Na
   * tela cheia a página some, e sem isto a conversa ficaria sem dono à vista.
   */
  identificacao?: ReactNode;
}

/**
 * Onde o toque é o jeito principal de apontar (celular, tablet) não existe
 * Shift: Enter pula linha e só o botão envia. Decidido em 22/12/2026.
 */
function toqueEhOPrincipal(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

/** O que a lista desenha: mensagem ou acontecimento, na ordem do tempo. */
type ItemDaConversa =
  | { tipo: "mensagem"; quando: number; msg: ChatMessage }
  | { tipo: "anexo"; quando: number; evento: EventoDeAnexo };

const SEM_EVENTOS: EventoDeAnexo[] = [];

export function ChatPanel({
  ticketId,
  currentUserId,
  currentUserRole,
  savedSummary,
  locked = false,
  onStatusChange,
  eventosDeAnexo = SEM_EVENTOS,
  onAbrirAnexo,
  fuso,
  identificacao,
}: ChatPanelProps) {
  const isStaff =
    currentUserRole === "admin" || currentUserRole === "technician";
  const leitor = { id: currentUserId, papel: currentUserRole };

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [wsStatus, setWsStatus] = useState<WsStatus>("connecting");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  // ── Anexo da biblioteca ─────────────────────────────────────
  //
  // O seletor pede à API só o que é ANEXÁVEL (`visibility: "client"`). Isso
  // não é a tela repetindo a regra: é o filtro da própria API, e quem define o
  // que "client" significa continua sendo o backend. A guarda de verdade
  // (`ensure_pode_anexar_no_chat`, 422) segue valendo no envio, e ela é que
  // pega o item que MUDOU de visibilidade entre a listagem e o clique.
  const [anexo, setAnexo] = useState<LibraryFile | null>(null);
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [buscaArquivo, setBuscaArquivo] = useState("");
  const [arquivos, setArquivos] = useState<LibraryFile[]>([]);
  const [carregandoArquivos, setCarregandoArquivos] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [improving, setImproving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(savedSummary ?? null);
  const [showSummary, setShowSummary] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [activeReply, setActiveReply] = useState(0);
  const [pickerDismissed, setPickerDismissed] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tela cheia: abaixo de `lg` a conversa é uma caixa de 320px dentro da
  // página, e no celular isso é pouco para o que o cliente mais faz ali.
  const [telaCheia, setTelaCheia] = useState(false);
  // Por `id` e não por ref: o `Button` do sistema não repassa ref.
  const idBotaoAbrir = useId();
  const idBotaoVoltar = useId();
  const telaCheiaAnterior = useRef(telaCheia);
  const [enterPulaLinha] = useState(toqueEhOPrincipal);

  // Leva a conversa até a última mensagem rolando SÓ a caixa dela. Era um
  // `scrollIntoView` no fim da lista, que rola todos os ancestrais que rolam:
  // no celular a página inteira descia ao abrir o chamado e a cada mensagem
  // nova, e o título e o status sumiam lá em cima.
  useEffect(() => {
    const lista = listaRef.current;
    if (!lista) return;
    lista.scrollTo({ top: lista.scrollHeight, behavior: "smooth" });
  }, [messages, eventosDeAnexo, telaCheia]);

  // O foco acompanha a troca: entra pelo "Voltar ao chamado" e, ao sair, volta
  // ao botão que abriu — o botão de onde se veio some da tela enquanto isso.
  // Só na troca de verdade: comparar com o valor anterior, e não "já montou",
  // porque o StrictMode roda o efeito duas vezes ao montar.
  useEffect(() => {
    if (telaCheiaAnterior.current === telaCheia) return;
    telaCheiaAnterior.current = telaCheia;
    document.getElementById(telaCheia ? idBotaoVoltar : idBotaoAbrir)?.focus();
  }, [telaCheia, idBotaoAbrir, idBotaoVoltar]);

  // Escape também fecha a tela cheia — menos com o seletor da biblioteca
  // aberto por cima, que tem o próprio Escape, ou quando o campo já usou a
  // tecla (o menu de respostas rápidas).
  useEffect(() => {
    if (!telaCheia) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || seletorAberto) return;
      setTelaCheia(false);
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [telaCheia, seletorAberto]);

  // Ordena por data e, no empate, mantém a ordem de chegada — `sort` é estável.
  // Sem data válida, o item vai para o fim (ver `instanteParaOrdenar`).
  const itens: ItemDaConversa[] = [
    ...messages.map((msg) => ({
      tipo: "mensagem" as const,
      quando: instanteParaOrdenar(msg.created_at),
      msg,
    })),
    ...eventosDeAnexo.map((evento) => ({
      tipo: "anexo" as const,
      quando: instanteParaOrdenar(evento.created_at),
      evento,
    })),
  ].sort((a, b) => a.quando - b.quando);

  // Um fuso só para a hora de cada item e para o dia do separador: com dois,
  // a fala das 23h30 cairia sob o separador do dia seguinte.
  const fusoResolvido = fusoDaConversa(fuso);
  const linhas = comSeparadoresDeDia(
    itens,
    (item) => (item.tipo === "mensagem" ? item.msg.created_at : item.evento.created_at),
    fusoResolvido
  );

  // Auto-resize textarea as content grows (max ~8 lines)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [input]);

  // Load initial history via REST
  useEffect(() => {
    // A rota não tem `key`: trocar de chamado reaproveita esta instância, e o
    // arquivo escolhido num chamado iria parar no próximo.
    setAnexo(null);
    setSeletorAberto(false);
    getChatMessages(ticketId, { limit: 100 })
      .then((res) => setMessages(res.items))
      .catch(() => setLoadError(true));
  }, [ticketId]);

  // Respostas rápidas — só a equipe usa o menu "/"
  useEffect(() => {
    if (!isStaff) return;
    listQuickReplies()
      .then(setQuickReplies)
      .catch(() => setQuickReplies([]));
  }, [isStaff]);

  // O menu abre quando a mensagem começa com "/" e ainda não foi dispensado
  const quickReplyQuery =
    isStaff && input.startsWith("/") && !pickerDismissed ? input.slice(1) : null;
  const filteredReplies =
    quickReplyQuery === null ? [] : matchQuickReplies(quickReplies, quickReplyQuery);
  const pickerOpen = filteredReplies.length > 0;

  // Volta para o topo da lista a cada tecla digitada
  useEffect(() => {
    setActiveReply(0);
  }, [input]);

  // Digitar "/" de novo reabre o menu depois de um Esc
  useEffect(() => {
    if (!input.startsWith("/")) setPickerDismissed(false);
  }, [input]);

  function applyQuickReply(reply: QuickReply) {
    setInput(reply.content);
    setActiveReply(0);
    setPickerDismissed(true);
    inputRef.current?.focus();
  }

  // WebSocket lifecycle
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    setWsStatus("connecting");
    const ws = new WebSocket(buildWsUrl(ticketId));
    wsRef.current = ws;

    ws.onopen = () => setWsStatus("connected");

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data as string) as {
          type: string;
          detail?: string;
          data?: ChatMessage & { status?: string };
        };
        if (payload.type === "error" && payload.detail) {
          toast.error(payload.detail);
          return;
        }
        if (payload.type === "status_update" && payload.data?.status) {
          onStatusChange?.(payload.data.status);
        }
        if (payload.type === "message" && payload.data) {
          // O frame passa pela MESMA normalização do histórico: sem ela, a foto
          // de uma mensagem nova quebraria com a API em outro domínio e só
          // apareceria depois de recarregar.
          const recebida = normalizaMensagem(payload.data);
          setMessages((prev) => {
            // Deduplicate by id
            if (prev.some((m) => m.id === recebida.id)) return prev;
            return [...prev, recebida];
          });
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = (ev) => {
      setWsStatus("disconnected");
      // Falta aceitar a Política vigente: reconectar só repetiria o 4428 a
      // cada 3 s, sem fim. O mesmo aviso do 428 leva à tela de aceite.
      if (ev.code === WS_ACEITE_POLITICA_PENDENTE) {
        avisaAceitePoliticaPendente();
        return;
      }
      // Auto-reconnect unless deliberately closed (code 1000) or auth error
      if (ev.code !== 1000 && ev.code !== 4001 && ev.code !== 4003) {
        reconnectTimer.current = setTimeout(connect, 3000);
      }
    };

    ws.onerror = () => {
      setWsStatus("disconnected");
    };
    // `onStatusChange` fica FORA das deps de propósito, e não por esquecimento.
    //
    // O pai (TicketDetailPage) passa uma arrow inline, então a prop ganha
    // identidade nova a cada render dele. Se ela entrar aqui, `connect` muda de
    // identidade junto, o efeito abaixo reexecuta, o cleanup fecha o socket e
    // ele reconecta: tempestade de reconexão no chat a cada tecla digitada na
    // página do chamado.
    //
    // A closure velha é inofensiva porque o único uso da prop é chamar
    // `setTicket` com atualização funcional: o setter do `useState` tem
    // identidade estável por garantia do React, e o updater recebe `prev`
    // fresco. Não há dado velho a capturar.
    //
    // ⚠️ Esta isenção vale enquanto essa condição valer. Se algum dia o
    // `onStatusChange` do pai passar a LER uma variável do render (props,
    // estado, contexto) em vez de só chamar um setter estável, a closure velha
    // passa a mentir e o certo aí é o padrão de ref para o callback mais
    // recente — não incluir a dep. `ChatPanel.test.tsx` prende as duas metades:
    // que o socket é construído uma vez só, e que a mudança de status ainda
    // chega ao pai depois de vários re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close(1000);
    };
  }, [connect]);

  // Busca ao abrir e a cada digitação. Sem debounce próprio: a lista é curta e
  // o `limit` de 20 é o teto do backend por página.
  useEffect(() => {
    if (!seletorAberto) return;
    let vivo = true;
    setCarregandoArquivos(true);
    getLibraryFiles({ search: buscaArquivo.trim() || undefined, visibility: "client", limit: 20 })
      .then((r) => {
        if (vivo) setArquivos(r.items);
      })
      .catch(() => {
        if (vivo) toast.error("Não foi possível carregar a biblioteca.");
      })
      .finally(() => {
        if (vivo) setCarregandoArquivos(false);
      });
    return () => {
      vivo = false;
    };
  }, [seletorAberto, buscaArquivo]);

  /**
   * Dois caminhos, e a escolha é do contrato, não de gosto.
   *
   * Texto puro sai pelo WebSocket, como sempre saiu. Mensagem COM anexo sai
   * pelo REST, porque o manipulador do WS lê **só** `content` e descarta o
   * resto do payload — um `library_file_id` mandado por lá sumiria em
   * silêncio, e a mensagem chegaria sem o anexo sem ninguém ver erro.
   *
   * Não reinsere a mensagem na lista: o próprio `POST` transmite pelo
   * WebSocket, então ela volta pelo mesmo caminho das outras.
   */
  async function send() {
    const content = input.trim();
    if (!content || wsStatus !== "connected" || sending) return;
    setSending(true);
    try {
      if (anexo) {
        await sendMessageWithLibraryFile(ticketId, content, anexo.id);
        setAnexo(null);
      } else {
        wsRef.current?.send(JSON.stringify({ content }));
      }
      setInput("");
      inputRef.current?.focus();
    } catch (err) {
      // O 422 do item interno traz a razão escrita, e ela é para o técnico
      // ler: é ele quem precisa entender por que aquele arquivo não pode ir.
      toast.error(getApiError(err, "Não foi possível enviar a mensagem."));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Com o menu aberto as teclas pertencem a ele — Enter insere em vez de enviar
    if (pickerOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveReply((i) => (i + 1) % filteredReplies.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveReply((i) => (i - 1 + filteredReplies.length) % filteredReplies.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        applyQuickReply(filteredReplies[activeReply]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setPickerDismissed(true);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey && !enterPulaLinha) {
      e.preventDefault();
      send();
    }
  }

  async function handleSuggest() {
    setSuggesting(true);
    try {
      const suggestion = await suggestReply(ticketId);
      setInput(suggestion);
      inputRef.current?.focus();
    } catch {
      // silently ignore — user can retry
    } finally {
      setSuggesting(false);
    }
  }

  async function handleImprove() {
    const draft = input.trim();
    if (!draft) return;
    setImproving(true);
    try {
      const improved = await improveMessage(ticketId, draft);
      setInput(improved);
      inputRef.current?.focus();
    } catch {
      // silently ignore — user keeps original draft
    } finally {
      setImproving(false);
    }
  }

  async function handleSummarize() {
    setSummarizing(true);
    try {
      const result = await summarizeConversation(ticketId);
      setSummary(result);
      setShowSummary(true);
    } catch {
      // silently ignore — user can retry
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <div
      className={cn(
        "bg-surface flex flex-col",
        telaCheia
          ? "fixed inset-0 z-[60] h-dvh"
          : "rounded-xl border border-borda lg:h-full",
      )}
      {...(telaCheia
        ? { role: "dialog", "aria-modal": true, "aria-label": "Conversa do chamado" }
        : {})}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-borda shrink-0">
        {telaCheia ? (
          <div className="flex min-w-0 items-center gap-2">
            <Button
              id={idBotaoVoltar}
              variant="ghost"
              size="sm"
              className="shrink-0"
              aria-label="Voltar ao chamado"
              title="Voltar ao chamado"
              onClick={() => setTelaCheia(false)}
              icon={<Icon name="arrowLeft" size={16} strokeWidth={2} />}
            />
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-conteudo-heading">
              {identificacao ?? <h2>Chat</h2>}
            </div>
          </div>
        ) : (
          <h2 className="text-sm font-semibold text-conteudo-heading">Chat</h2>
        )}
        <div className="flex shrink-0 items-center gap-3">
          {isStaff && (
            <Button
              variant="secondary"
              size="sm"
              onClick={
                summary ? () => setShowSummary((v) => !v) : handleSummarize
              }
              // O `Button` desabilita junto com o anel de carregando, então
              // `loading` sozinho faz o que o `disabled={summarizing}` fazia.
              loading={summarizing}
              icon={<Icon name="document" size={14} strokeWidth={2} />}
              title={
                summary
                  ? "Ver/ocultar resumo da conversa"
                  : "Gerar resumo da conversa com IA"
              }
            >
              {summarizing ? "Resumindo…" : summary ? "Resumo" : "Resumir"}
            </Button>
          )}
          <div className="flex items-center gap-1.5">
            <StatusDot status={wsStatus} />
            <span className="whitespace-nowrap text-xs text-conteudo-muted">
              {wsStatus === "connected"
                ? "ao vivo"
                : wsStatus === "connecting"
                  ? "conectando…"
                  : "desconectado"}
            </span>
          </div>
          {!telaCheia && (
            <Button
              id={idBotaoAbrir}
              variant="ghost"
              size="sm"
              className="lg:hidden"
              aria-label="Expandir a conversa"
              title="Expandir a conversa"
              onClick={() => setTelaCheia(true)}
              icon={<Icon name="expand" size={16} strokeWidth={2} />}
            />
          )}
        </div>
      </div>

      {/* Summary panel */}
      {isStaff && showSummary && summary && (
        <div className="border-b border-borda bg-surface-elevated/50 px-4 py-3 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1">
              <p className="text-xs font-medium text-conteudo-muted mb-1">
                Resumo da conversa (IA)
              </p>
              <p className="text-xs text-conteudo leading-relaxed">{summary}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Os dois só têm ícone, e o nome acessível vem do `title` — que
                  é o que a árvore de acessibilidade lê quando não há texto
                  dentro do controle. Já era assim antes da migração. */}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSummarize}
                loading={summarizing}
                icon={<Icon name="refresh" size={14} strokeWidth={2} />}
                title="Regenerar resumo"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowSummary(false)}
                icon={<Icon name="close" size={14} strokeWidth={2} />}
                title="Fechar resumo"
              />
            </div>
          </div>
        </div>
      )}

      {/* Message list */}
      {/*
        O espaço entre mensagens, avisos de anexo e separadores de dia é UM só e
        mora aqui. Era `space-y-0`, que no Tailwind zera a margem de cima E a de
        baixo de cada item — e por isso o `mb-3` das bolhas e o `my-2` dos
        avisos nunca valeram: os avisos de anexo saíam colados uns nos outros.
      */}
      <div
        ref={listaRef}
        data-testid="mensagens-do-chat"
        className={cn(
          "overflow-y-auto overscroll-contain px-4 py-3 space-y-3",
          telaCheia ? "flex-1 min-h-0" : "h-[320px] lg:h-auto lg:flex-1",
        )}
      >
        {loadError && (
          // `text-on-tint-danger` e não `text-danger`: o degrau cheio da rampa
          // como cor de TEXTO dá 3,76:1 sobre a superfície. O par da tinta dá
          // 6,5:1 no claro e 7,39:1 no escuro, e inverte sozinho por tema.
          <p className="text-xs text-on-tint-danger text-center py-4">
            Não foi possível carregar o histórico.
          </p>
        )}
        {!loadError && itens.length === 0 && (
          <p className="text-xs text-conteudo-muted text-center py-8">
            Nenhuma mensagem ainda. Seja o primeiro a escrever.
          </p>
        )}
        {linhas.map((item) =>
          item.tipo === "dia" ? (
            <SeparadorDoDia key={`dia-${item.chave}`} separador={item} />
          ) : item.tipo === "mensagem" ? (
            <ChatBubble
              key={item.msg.id}
              msg={item.msg}
              isOwn={ehDoLeitor(item.msg, leitor)}
              lado={ladoDaMensagem(item.msg, leitor)}
              fuso={fusoResolvido}
            />
          ) : (
            <EventoAnexo
              key={`anexo-${item.evento.id}`}
              evento={item.evento}
              onAbrir={onAbrirAnexo}
              fuso={fusoResolvido}
            />
          ),
        )}
      </div>

      {/* Input */}
      <div className="border-t border-borda px-3 py-2.5 shrink-0">
        {locked ? (
          <p className="text-xs text-conteudo-muted text-center py-2 italic">
            Este ticket foi encerrado — o chat está bloqueado.
          </p>
        ) : (
          <>
            {isStaff && (
              <div className="mb-2 flex flex-wrap gap-2">
                {/* As duas ações de IA eram ROXAS — `purple-*`, que não é do
                    pacote: não existe `--color-purple-*` nem `--color-pink-*`.
                    Não há tom de "isto é IA" no sistema, e inventar um é
                    emenda. As duas caíram no degrau secundário e, com isso,
                    perderam a cor que as separava do resto da barra. O ícone e
                    o rótulo continuam dizendo que é IA. Relatado ao operador. */}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSuggest}
                  loading={suggesting}
                  disabled={wsStatus === "disconnected"}
                  icon={<Icon name="lightbulb" size={14} strokeWidth={2} />}
                >
                  {suggesting ? "Gerando…" : "Sugerir resposta (IA)"}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleImprove}
                  loading={improving}
                  disabled={!input.trim() || wsStatus === "disconnected"}
                  icon={<Icon name="edit" size={14} strokeWidth={2} />}
                  title="Melhorar gramática e clareza do texto digitado"
                >
                  {improving ? "Melhorando…" : "Melhorar texto (IA)"}
                </Button>
              </div>
            )}
            {anexo && (
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-borda bg-surface-elevated px-2.5 py-1.5">
                <Icon name="paperclip" size={14} strokeWidth={2} className="shrink-0 text-conteudo-muted" />
                <p className="min-w-0 flex-1 truncate text-xs text-conteudo">{anexo.title}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0"
                  aria-label={`Remover o anexo ${anexo.title}`}
                  onClick={() => setAnexo(null)}
                  icon={<Icon name="close" size={14} strokeWidth={2} />}
                />
              </div>
            )}
            <div className="relative flex items-center gap-2">
              {pickerOpen && (
                <QuickReplyPicker
                  replies={filteredReplies}
                  activeIndex={activeReply}
                  onSelect={applyQuickReply}
                  onHover={setActiveReply}
                />
              )}
              <textarea
                ref={inputRef}
                rows={1}
                className={cn(
                  "flex-1 resize-none rounded-lg border bg-surface-elevated px-3 py-2 text-sm text-conteudo",
                  "placeholder:text-conteudo-muted focus:outline-none focus:ring-2 focus:ring-action focus:border-transparent",
                  // O hover da borda SAIU, pelo mesmo motivo pelo qual saiu do
                  // primitivo `Textarea`: a E7 levou a borda de repouso do
                  // controle a `--border-control`, que é slate-500 — exatamente
                  // onde o `hover:border-slate-500` chegava. O campo está sempre
                  // na força que antes dependia do ponteiro, e a 1.4.11 pede 3:1
                  // para o limite do componente, não 3:1 sob o mouse.
                  "border-borda-control transition-colors leading-relaxed",
                  "overflow-hidden",
                )}
                placeholder={
                  isStaff
                    ? "Escreva uma mensagem… (/ para respostas rápidas)"
                    : enterPulaLinha
                      ? "Escreva uma mensagem…"
                      : "Escreva uma mensagem… (Enter para enviar)"
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={wsStatus === "disconnected"}
              />
              {/* Era `bg-primary` com `text-white`: 3,83:1 nos DOIS temas,
                  porque o degrau 500 é absoluto e não inverte. O `Button`
                  primário usa o par `--action` / `--text-on-primary`, que é
                  branco no claro e navy no escuro.

                  O `aria-label` é acréscimo: o botão só tinha um `<svg>`
                  dentro, sem título nem rótulo, então o nome acessível era
                  VAZIO — um leitor de tela anunciava "botão" e mais nada. */}
              {/* Só staff: `GET /library` recusa cliente, e um botão que
                  abrisse uma lista vazia seria pior que botão nenhum. */}
              {isStaff && (
                <Button
                  variant="secondary"
                  className="shrink-0"
                  aria-label="Anexar arquivo da biblioteca"
                  title="Anexar arquivo da biblioteca"
                  onClick={() => setSeletorAberto(true)}
                  disabled={wsStatus === "disconnected"}
                  icon={<Icon name="paperclip" size={16} strokeWidth={2} />}
                />
              )}
              <Button
                variant="primary"
                className="shrink-0"
                aria-label="Enviar mensagem"
                onClick={send}
                disabled={!input.trim() || sending || wsStatus !== "connected"}
                icon={<Icon name="send" size={16} strokeWidth={2} />}
              />
            </div>
            {enterPulaLinha ? (
              anexo && (
                <p className="text-xs text-conteudo-muted mt-1 pl-1">
                  O anexo vai junto da mensagem, que não pode ir vazia
                </p>
              )
            ) : (
              <p className="text-xs text-conteudo-muted mt-1 pl-1">
                Enter para enviar · Shift+Enter para nova linha
                {anexo && " · o anexo vai junto da mensagem, que não pode ir vazia"}
              </p>
            )}
          </>
        )}
      </div>

      <Modal
        open={seletorAberto}
        onClose={() => setSeletorAberto(false)}
        title="Anexar da biblioteca"
        size="md"
      >
        <div className="space-y-3">
          <Input
            label="Buscar"
            hint="Procura no título e no nome do arquivo."
            value={buscaArquivo}
            onChange={(e) => setBuscaArquivo(e.target.value)}
            placeholder="Manual, ficha técnica…"
          />

          {/* A lista pede `visibility: "client"`: item interno não entra em
              conversa, e oferecê-lo só para a API recusar depois seria fazer a
              pessoa descobrir a regra pelo erro. */}
          <p className="text-xs text-conteudo-muted">
            Só itens abertos para cliente aparecem aqui — a conversa é lida por ele.
          </p>

          {carregandoArquivos ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : arquivos.length === 0 ? (
            <p className="py-6 text-center text-sm text-conteudo-muted">
              {buscaArquivo.trim()
                ? "Nenhum arquivo encontrado para esta busca."
                : "Nenhum arquivo aberto para cliente na biblioteca."}
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-borda overflow-y-auto">
              {arquivos.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-surface-elevated focus:outline-none focus:ring-2 focus:ring-action rounded-lg transition-colors"
                    onClick={() => {
                      setAnexo(a);
                      setSeletorAberto(false);
                      inputRef.current?.focus();
                    }}
                  >
                    <Icon
                      name="document"
                      size={18}
                      strokeWidth={2}
                      className="shrink-0 text-conteudo-muted"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-conteudo">
                        {a.title}
                      </span>
                      <span className="block truncate text-xs text-conteudo-muted">
                        {a.original_name} · {tamanhoLegivel(a.size_bytes)}
                        {a.product_name ? ` · ${a.product_name}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}
