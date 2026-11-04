import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { TOM_STATUS, type VarianteStatus } from "../../lib/status";
import { dataHoraDoAnexo, type EventoDeAnexo } from "../../lib/anexoNaConversa";
import type { Attachment } from "../../services/attachmentService";
import {
  improveMessage,
  suggestReply,
  summarizeConversation,
  type ChatMessage,
} from "../../services/chatService";
import {
  useConversaDoChat,
  type EnvioPendente,
  type EstadoDoSocket,
  type MotivoDoEncerramento,
} from "../../lib/useConversaDoChat";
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

  // O arquivo existia e quem lê não pode mais vê-lo: o backend manda os quatro
  // campos nulos — nem o nome vaza — e só esta marca. Sem ela, a bolha ficava
  // sem rastro de que houve um anexo.
  if (!msg.library_file_id && msg.library_file_unavailable) {
    return (
      <div className="mt-2 flex items-center gap-2 rounded-lg border border-borda bg-surface px-2.5 py-2">
        <Icon name="paperclip" size={16} strokeWidth={2} className="shrink-0 text-conteudo-muted" />
        <p className="text-xs italic text-conteudo-muted">Arquivo indisponível</p>
      </div>
    );
  }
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
 * cor e posição, exatamente o que a 1.4.1 não aceita sozinho. O conserto ("Você"
 * no texto, ou em `sr-only`) muda o que a árvore de acessibilidade fala, e essa
 * decisão não é desta migração. Relatado, não consertado aqui.
 */
function ChatBubble({ msg, isOwn }: { msg: ChatMessage; isOwn: boolean }) {
  const time = new Date(msg.created_at).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (msg.is_system) {
    return (
      <div className="flex justify-center my-2">
        {/* `conteudo-muted` e não `conteudo-faint`: faint sobre a superfície
            elevada é o par de 2,34:1, e este aviso é texto que se lê. */}
        <span className="text-xs text-conteudo-muted bg-surface-elevated px-3 py-1 rounded-full italic">
          {msg.content}
        </span>
      </div>
    );
  }

  if (msg.is_ai) {
    return (
      <div className="flex gap-2 mb-3">
        {/* Não é `Avatar`: o primitivo deriva a cor do NOME de quem fala, e a
            IA não é uma pessoa entre outras — a marca dela é fixa, e "AI" não
            são iniciais de nome nenhum. */}
        <div className="w-8 h-8 rounded-full bg-tint-info border border-info/30 flex items-center justify-center shrink-0 text-xs font-bold text-on-tint-info">
          AI
        </div>
        <div className="max-w-[75%]">
          <p className="text-xs text-on-tint-info mb-0.5">Assistente IA</p>
          <div className="rounded-xl rounded-tl-none bg-tint-info border border-info/30 px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap">
            {msg.content}
          </div>
          <p className="text-xs text-conteudo-muted mt-0.5">{time}</p>
        </div>
      </div>
    );
  }

  if (isOwn) {
    return (
      <div className="flex flex-col items-end mb-3">
        <div className="max-w-[75%]">
          {/* `bg-tint-primary` e não `bg-primary/20`: a tinta já carrega os 15%
              no próprio token, e é o mesmo fundo que o `Badge` primário pinta.
              A borda continua com o modificador porque ela é a cor cheia da
              rampa a 30% — não é token com alfa (regra (a) do D8-a). */}
          <div className="rounded-xl rounded-tr-none bg-tint-primary border border-primary/30 px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap">
            {msg.content}
            <AnexoDaBiblioteca msg={msg} />
          </div>
          <p className="text-xs text-conteudo-muted mt-0.5 text-right">
            {time}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2 mb-3">
      {/* A foto é a ATUAL da pessoa, e só vem quando o backend deixou: sem ela,
          ou se o link falhar, o próprio Avatar cai nas iniciais. */}
      <Avatar
        name={msg.sender_name}
        src={msg.sender_avatar_url ?? undefined}
        size="sm"
      />
      <div className="max-w-[75%]">
        <p className="text-xs mb-0.5">
          <span className="text-conteudo font-medium">{msg.sender_name}</span>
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
        </p>
        <div className="rounded-xl rounded-tl-none bg-surface-elevated border border-borda px-3 py-2 text-sm text-conteudo leading-relaxed break-words whitespace-pre-wrap">
          {msg.content}
          <AnexoDaBiblioteca msg={msg} />
        </div>
        <p className="text-xs text-conteudo-muted mt-0.5">{time}</p>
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
}: {
  evento: EventoDeAnexo;
  onAbrir?: (anexo: Attachment) => void;
}) {
  const quem = evento.autor
    ? ` por ${evento.autor}${evento.papel ? ` (${rotuloDePapel(evento.papel)})` : ""}`
    : "";
  return (
    <div className="flex justify-center my-2">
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
        <span>· {dataHoraDoAnexo(evento.created_at)}</span>
      </p>
    </div>
  );
}

// ── WS status indicator ───────────────────────────────────────

type WsStatus = EstadoDoSocket;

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
  encerrado: "danger",
};

const TITULO_DO_SOCKET: Record<WsStatus, string> = {
  connecting: "Conectando…",
  connected: "Conectado",
  disconnected: "Desconectado",
  encerrado: "Encerrado",
};

/** O texto ao lado do ponto. Desconectado diz que está tentando de novo. */
const ROTULO_DO_SOCKET: Record<WsStatus, string> = {
  connecting: "conectando…",
  connected: "ao vivo",
  disconnected: "reconectando…",
  encerrado: "desconectado",
};

/**
 * Por que o chat parou de tentar, ESCRITO. São recusas do servidor e não
 * quedas: a pessoa precisa saber que esperar não resolve.
 */
const FALA_DO_ENCERRAMENTO: Record<MotivoDoEncerramento, string> = {
  sessao: "Sua sessão expirou. Entre de novo para continuar a conversa.",
  chamado: "Este chamado não está disponível para você.",
  politica: "Falta aceitar a Política de Privacidade vigente para usar o chat.",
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
}

/** Distância do fim da lista, em px, abaixo da qual a pessoa "está no fim". */
const FOLGA_DO_FIM = 64;

/** O que a lista desenha: mensagem ou acontecimento, na ordem do tempo. */
type ItemDaConversa =
  | { tipo: "mensagem"; quando: number; msg: ChatMessage }
  | { tipo: "anexo"; quando: number; evento: EventoDeAnexo };

const SEM_EVENTOS: EventoDeAnexo[] = [];

/** A identidade do item na lista — a mesma da `key` com que ele é desenhado. */
function chaveDoItem(item: ItemDaConversa | undefined): string | null {
  if (item === undefined) return null;
  return item.tipo === "mensagem" ? item.msg.id : `anexo-${item.evento.id}`;
}

/**
 * A rota do chamado não tem `key`: trocar de chamado reaproveitaria esta
 * instância, e o rascunho, o arquivo escolhido, o resumo e o envio pendente de
 * um chamado iriam parar no próximo — um texto escrito para o chamado A,
 * enviado no B. A `key` aqui faz cada chamado nascer com o painel próprio, e o
 * socket do anterior fecha no desmonte.
 */
export function ChatPanel(props: ChatPanelProps) {
  return <PainelDoChamado key={props.ticketId} {...props} />;
}

function PainelDoChamado({
  ticketId,
  currentUserId,
  currentUserRole,
  savedSummary,
  locked = false,
  onStatusChange,
  eventosDeAnexo = SEM_EVENTOS,
  onAbrirAnexo,
}: ChatPanelProps) {
  const isStaff =
    currentUserRole === "admin" || currentUserRole === "technician";

  const [input, setInput] = useState("");

  // O rascunho só sai do campo quando o servidor confirma. Se a pessoa mexeu
  // no texto depois (o campo destrava quando a confirmação não vem), o que ela
  // escreveu fica.
  function aoConfirmar(envio: EnvioPendente) {
    setInput((atual) => (atual.trim() === envio.conteudo ? "" : atual));
    if (envio.arquivoId) setAnexo((a) => (a?.id === envio.arquivoId ? null : a));
    inputRef.current?.focus();
  }

  const {
    mensagens: messages,
    temAnteriores,
    carregado,
    carregandoAnteriores,
    erroHistorico: loadError,
    recuperacaoFalhou,
    estadoDoSocket: wsStatus,
    encerramento,
    pendente,
    carregaAnteriores,
    enviarTexto,
    enviarComArquivo,
    recarrega,
  } = useConversaDoChat({
    ticketId,
    currentUserId,
    onStatusChange,
    onConfirmado: aoConfirmar,
  });
  const sending = pendente?.estado === "enviando";
  const semSocket = wsStatus === "disconnected" || wsStatus === "encerrado";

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
  const [suggesting, setSuggesting] = useState(false);
  const [improving, setImproving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(savedSummary ?? null);
  const [showSummary, setShowSummary] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [activeReply, setActiveReply] = useState(0);
  const [pickerDismissed, setPickerDismissed] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Ordena por data e, no empate, mantém a ordem de chegada — `sort` é estável.
  const itens: ItemDaConversa[] = [
    ...messages.map((msg) => ({
      tipo: "mensagem" as const,
      quando: new Date(msg.created_at).getTime(),
      msg,
    })),
    ...eventosDeAnexo.map((evento) => ({
      tipo: "anexo" as const,
      quando: new Date(evento.created_at).getTime(),
      evento,
    })),
  ].sort((a, b) => a.quando - b.quando);

  // ── Rolagem ─────────────────────────────────────────────────
  //
  // Antes, toda mudança na lista rolava até o fim — inclusive a foto renovada
  // de uma mensagem antiga, e inclusive enquanto a pessoa lia lá em cima.
  // Agora:
  //
  //   • chegou item no FIM e a pessoa estava no fim (ou é a primeira carga,
  //     ou a mensagem é dela): desce junto;
  //   • chegou item no fim e ela estava lendo acima: não mexe, e avisa;
  //   • entraram mensagens ANTIGAS no topo: mantém na tela o que ela via. Sem
  //     isso, o conteúdo empurrado para baixo tirava a leitura do lugar.
  const listaRef = useRef<HTMLDivElement>(null);
  const noFimRef = useRef(true);
  const restauraRef = useRef<{ altura: number; topo: number } | null>(null);
  const extremosRef = useRef<{ primeiro: string | null; ultimo: string | null }>({
    primeiro: null,
    ultimo: null,
  });
  const [novasAbaixo, setNovasAbaixo] = useState(false);

  const primeiroItem = chaveDoItem(itens[0]);
  const ultimo = itens[itens.length - 1];
  const ultimoItem = chaveDoItem(ultimo);
  const ultimoEhMeu = ultimo?.tipo === "mensagem" && ultimo.msg.sender_id === currentUserId;

  useLayoutEffect(() => {
    const el = listaRef.current;
    const antes = extremosRef.current;
    extremosRef.current = { primeiro: primeiroItem, ultimo: ultimoItem };
    if (!el) return;

    const restaura = restauraRef.current;
    if (restaura && primeiroItem !== antes.primeiro) {
      restauraRef.current = null;
      el.scrollTop = el.scrollHeight - restaura.altura + restaura.topo;
      return;
    }
    if (ultimoItem === antes.ultimo) return;
    if (noFimRef.current || antes.ultimo === null || ultimoEhMeu) {
      el.scrollTop = el.scrollHeight;
      noFimRef.current = true;
      setNovasAbaixo(false);
    } else {
      setNovasAbaixo(true);
    }
  }, [primeiroItem, ultimoItem, ultimoEhMeu]);

  function aoRolar() {
    const el = listaRef.current;
    if (!el) return;
    noFimRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= FOLGA_DO_FIM;
    if (noFimRef.current) setNovasAbaixo(false);
  }

  function irParaOFim() {
    const el = listaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    noFimRef.current = true;
    setNovasAbaixo(false);
  }

  async function carregarAnteriores() {
    const el = listaRef.current;
    // A medida é tirada ANTES de a página entrar: depois, a altura já é outra.
    restauraRef.current = el ? { altura: el.scrollHeight, topo: el.scrollTop } : null;
    const entrou = await carregaAnteriores();
    if (!entrou) restauraRef.current = null;
  }

  // Auto-resize textarea as content grows (max ~8 lines)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [input]);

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
   * Os dois saem com `client_message_id`, e o campo só esvazia quando o
   * servidor confirma (`aoConfirmar`): antes o texto sumia no clique, e uma
   * queda no meio levava a mensagem sem deixar rastro de que ela não foi.
   */
  async function send() {
    const content = input.trim();
    if (!content || wsStatus !== "connected" || sending) return;
    if (!anexo) {
      enviarTexto(content);
      return;
    }
    try {
      await enviarComArquivo(content, anexo.id);
    } catch (err) {
      // O 422 do item interno traz a razão escrita, e ela é para o técnico
      // ler: é ele quem precisa entender por que aquele arquivo não pode ir.
      toast.error(getApiError(err, "Não foi possível enviar a mensagem."));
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

    if (e.key === "Enter" && !e.shiftKey) {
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
    <div className="rounded-xl bg-surface border border-borda flex flex-col lg:h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-borda shrink-0">
        <h2 className="text-sm font-semibold text-conteudo-heading">Chat</h2>
        <div className="flex items-center gap-3">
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
            <span className="text-xs text-conteudo-muted">
              {ROTULO_DO_SOCKET[wsStatus]}
            </span>
          </div>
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

      {recuperacaoFalhou && (
        // Escrito, com saída, e FORA da lista rolável: a conversa na tela pode
        // estar incompleta, e quem lê está quase sempre no fim dela. Dentro da
        // lista, o aviso ficava no topo, fora da vista (conferência visual de
        // 04/11/2026).
        <div
          role="status"
          className="flex flex-wrap items-center justify-center gap-2 border-b border-borda bg-surface-elevated px-4 py-2 shrink-0"
        >
          <p className="text-xs text-on-tint-danger">
            Não foi possível atualizar a conversa depois da reconexão.
          </p>
          <Button variant="secondary" size="sm" onClick={recarrega}>
            Tentar de novo
          </Button>
        </div>
      )}

      {/* Message list */}
      <div
        ref={listaRef}
        onScroll={aoRolar}
        data-testid="lista-do-chat"
        className="relative h-[320px] overflow-y-auto lg:h-auto lg:flex-1 lg:overflow-y-auto px-4 py-3 space-y-0"
      >
        {temAnteriores && (
          <div className="flex justify-center pb-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={carregarAnteriores}
              loading={carregandoAnteriores}
            >
              Carregar mensagens anteriores
            </Button>
          </div>
        )}
        {loadError && (
          // `text-on-tint-danger` e não `text-danger`: o degrau cheio da rampa
          // como cor de TEXTO dá 3,76:1 sobre a superfície. O par da tinta dá
          // 6,5:1 no claro e 7,39:1 no escuro, e inverte sozinho por tema.
          <p className="text-xs text-on-tint-danger text-center py-4">
            Não foi possível carregar o histórico.
          </p>
        )}
        {!loadError && carregado && itens.length === 0 && (
          <p className="text-xs text-conteudo-muted text-center py-8">
            Nenhuma mensagem ainda. Seja o primeiro a escrever.
          </p>
        )}
        {itens.map((item) =>
          item.tipo === "mensagem" ? (
            <ChatBubble
              key={item.msg.id}
              msg={item.msg}
              isOwn={item.msg.sender_id === currentUserId}
            />
          ) : (
            <EventoAnexo
              key={`anexo-${item.evento.id}`}
              evento={item.evento}
              onAbrir={onAbrirAnexo}
            />
          ),
        )}
        {novasAbaixo && (
          <div className="sticky bottom-0 flex justify-center pt-2">
            <Button variant="secondary" size="sm" onClick={irParaOFim}>
              Novas mensagens
            </Button>
          </div>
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
                  disabled={semSocket}
                  icon={<Icon name="lightbulb" size={14} strokeWidth={2} />}
                >
                  {suggesting ? "Gerando…" : "Sugerir resposta (IA)"}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleImprove}
                  loading={improving}
                  disabled={!input.trim() || semSocket}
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
                    : "Escreva uma mensagem… (Enter para enviar)"
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={semSocket}
                // Travado, e não vazio, enquanto espera a confirmação: o texto
                // é o rascunho até o servidor dizer que gravou.
                readOnly={sending}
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
                  disabled={semSocket}
                  icon={<Icon name="paperclip" size={16} strokeWidth={2} />}
                />
              )}
              <Button
                variant="primary"
                className="shrink-0"
                aria-label="Enviar mensagem"
                onClick={send}
                loading={sending}
                disabled={!input.trim() || sending || wsStatus !== "connected"}
                icon={<Icon name="send" size={16} strokeWidth={2} />}
              />
            </div>
            {encerramento ? (
              <p className="text-xs text-on-tint-danger mt-1 pl-1">
                {FALA_DO_ENCERRAMENTO[encerramento]}
              </p>
            ) : pendente?.estado === "nao_confirmado" ? (
              <p className="text-xs text-on-tint-warning mt-1 pl-1">
                Envio não confirmado. A mensagem continua no campo — enviar de novo não a
                duplica.
              </p>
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
