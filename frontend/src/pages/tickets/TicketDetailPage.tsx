import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { toastApiError } from "../../lib/toastError";
import { readableTextColor } from "../../lib/colors";
import { rotuloDeCategoria } from "../../lib/categoria";
import {
  PRIORIDADE,
  PRIORIDADES,
  rotuloDePrioridade,
  type TicketPriority,
} from "../../lib/prioridade";
import { rotuloDeStatus } from "../../lib/status";
import {
  CAMPO_ANEXO_ADICIONADO,
  autoriaDoAnexo,
  dataHoraDoAnexo,
  eventosDeAnexo,
} from "../../lib/anexoNaConversa";
import { rotuloDePapel } from "../../lib/papel";
import { fusoDaConversa } from "../../lib/dataHoraDaConversa";
import { textoDoVencimento } from "../../lib/tempoUtil";
import { cn, plural } from "../../lib/utils";
import { Link, useParams } from "react-router-dom";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  ModalFooter,
  PriorityBadge,
  SelectMenu,
  SemPrioridade,
  SlaChip,
  Spinner,
  StatusBadge,
  TagBadge,
  Textarea,
} from "../../components/ui";
import { ChatPanel } from "../../components/chat/ChatPanel";
import { AttachmentPreviewModal } from "../../components/tickets/AttachmentPreviewModal";
import { KBSuggestionsPanel } from "../../components/kb/KBSuggestionsPanel";
import { useAuth } from "../../contexts/AuthContext";
import {
  canPreview,
  deleteAttachment,
  downloadAttachment,
  getAttachments,
  requestAttachmentsArchive,
  uploadAttachments,
  type Attachment,
  type AttachmentArchive,
} from "../../services/attachmentService";
import {
  assignTicket,
  toggleTicketAi,
  createTicketCall,
  createTicketNote,
  deleteTicketNote,
  getTicket,
  getTicketHistory,
  listTicketNotes,
  reopenTicket,
  resolveTicket,
  extendSla,
  previewSlaExtension,
  updateClientObservation,
  updateTicketPriority,
  type DiasDeExtensao,
  type SlaExtensionPreview,
  updateTicketStatus,
  type Ticket,
  type TicketRequester,
  type TicketHistory,
  type TicketNote,
} from "../../services/ticketService";
import { getTicketSurvey, submitSurvey, type Survey } from "../../services/surveyService";
import { getTechnicians, updateUser, type UserSummary } from "../../services/userService";
import {
  ERRO_TELEFONE,
  PLACEHOLDER_TELEFONE,
  formatPhone,
  isValidPhone,
  maskPhoneInput,
  toE164,
} from "../../lib/telefone";
import { getTags, setTicketTags, type Tag } from "../../services/tagService";
import { TICKET_TRANSITIONS } from "../../lib/ticketConstants";
import {
  CAMPO_JUSTIFICATIVA,
  LIMITE_JUSTIFICATIVA,
  avisoDePrazo,
  prazosDoErro,
  prazosPelasMarcas,
} from "../../lib/slaJustificativa";

// ── Constants ─────────────────────────────────────────────────

const FIELD_LABEL: Record<string, string> = {
  created: "Ticket aberto",
  status: "Status alterado",
  title: "Título alterado",
  description: "Descrição alterada",
  priority: "Prioridade alterada",
  sla_extension: "SLA de resolução estendido",
  category: "Categoria alterada",
  assignee_id: "Responsável alterado",
  product_id: "Produto alterado",
  equipment_id: "Equipamento alterado",
  technician_notes: "Notas internas atualizadas",
  // O backend grava `field="ligacao"` a cada TENTATIVA, antes de saber o
  // desfecho. O rótulo diz "tentativa de contato" e não "ligação feita"
  // porque a linha nasce quando o pedido sai, e o telefone pode nunca ter
  // tocado.
  ligacao: "Tentativa de contato por telefone",
  client_observation: "Observação atualizada",
  [CAMPO_ANEXO_ADICIONADO]: "Anexo adicionado",
  [CAMPO_JUSTIFICATIVA]: "Justificativa do SLA violado",
};

/*
 * Saíram daqui três mapas, e nenhum concordava com o resto do sistema:
 *
 *   STATUS_LABEL   duplicava `lib/status.ts`;
 *   PRIORITY_LABEL era o NONO mapa de prioridade — este dizia o feminino certo,
 *                  e foi ele que a emenda E17 citou como o lado correto da
 *                  divergência;
 *   PRIORITY_COLOR era o DÉCIMO, e um quarto esquema de cor: sky, yellow,
 *                  orange, red — nenhuma delas a variante do módulo;
 *   CATEGORY_LABEL era a terceira cópia das oito categorias.
 *
 * Agora saem de `lib/status.ts`, `lib/prioridade.ts` e `lib/categoria.ts`.
 */



// ── Activity entry ────────────────────────────────────────────

/**
 * `"+3 dias úteis"`, a partir dos dois prazos que o histórico guardou.
 *
 * A quantidade concedida é dado de verdade — ela vive em
 * `ticket_sla_extensions`, que é a fonte auditável. Aqui ela é reconstruída
 * para a timeline não precisar de uma segunda consulta, e a conta é exata:
 * um dia útil é a jornada de 9 h, e a diferença entre os dois prazos foi
 * produzida somando múltiplos dela.
 */
function rotuloDoAcrescimo(anterior: string, novo: string): string {
  const ms = new Date(novo).getTime() - new Date(anterior).getTime();
  // Entre os dois prazos pode haver noite e fim de semana; o que se conta é
  // quantas JORNADAS de 9 h foram concedidas, e o arredondamento resolve a
  // borda porque só múltiplos inteiros de dia são concedíveis.
  const dias = Math.max(1, Math.round(ms / (9 * 3_600_000)));
  return `+${dias} ${dias === 1 ? "dia útil" : "dias úteis"}`;
}

/** `"24/09/2026 às 12:11"` — sem o prefixo que o `textoDoVencimento` traz. */
function formataPrazoDaAtividade(quando: string): string {
  return textoDoVencimento(quando, "America/Sao_Paulo").replace("Vence em ", "");
}

function ActivityEntry({
  entry,
  anexo,
  fuso,
}: {
  entry: TicketHistory;
  /** Só para `attachment_added`: o anexo do evento, ou nulo se foi excluído. */
  anexo?: Attachment | null;
  /** O fuso da jornada do chamado, já resolvido. */
  fuso: string;
}) {
  const label = FIELD_LABEL[entry.field] ?? entry.field;
  const diff = Date.now() - new Date(entry.created_at).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  const relTime =
    days > 0
      ? `${days}d atrás`
      : hours > 0
        ? `${hours}h atrás`
        : mins > 0
          ? `${mins}m atrás`
          : "agora";

  const dotColor =
    entry.field === "created"
      // A cor do ponto distingue TIPO DE CAMPO, que é série categórica sem
      // significado próprio — então sai da paleta `--chart-*` da E16-b, e não
      // das rampas semânticas. Era sky/violet/emerald/orange cru.
      //
      // A cor é reforço: o rótulo do campo está ao lado, em texto.
      ? "bg-chart-1"
      : entry.field === "status"
        ? "bg-chart-2"
        : entry.field === "assignee_id"
          ? "bg-chart-3"
          : entry.field === "priority"
            ? "bg-chart-4"
            : "bg-borda-control";

  const isUnassign = entry.field === "assignee_id" && !entry.new_value;

  // O evento de anexo diz QUEM enviou, com o perfil, e QUANDO, com data e hora
  // — é o que o changelog da v1.20.0 promete para a Atividade, e o que a
  // conversa já mostrava. Os outros eventos seguem com o tempo relativo.
  const eAnexo = entry.field === CAMPO_ANEXO_ADICIONADO;
  const quandoDoAnexo = eAnexo ? dataHoraDoAnexo(entry.created_at, fuso) : "";
  const autor = entry.user_name ?? "Sistema";
  const papel = eAnexo && entry.user_name && entry.user_role ? ` (${rotuloDePapel(entry.user_role)})` : "";

  return (
    <div className="flex gap-3 group">
      <div className="flex flex-col items-center pt-1 shrink-0">
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
        <span className="w-px flex-1 bg-borda/40 mt-1.5" />
      </div>
      <div className="pb-4 min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-conteudo">
            {isUnassign ? "Responsável removido" : label}
          </p>
          {/* Anexo sem data válida não ganha um <time> vazio (TaskHS #2747). */}
          {(!eAnexo || quandoDoAnexo) && (
            <time dateTime={entry.created_at} className="text-[11px] text-conteudo-muted shrink-0">
              {eAnexo ? quandoDoAnexo : relTime}
            </time>
          )}
        </div>

        {/* Quem fez a ação — sem autor significa que foi o próprio sistema */}
        <p className="text-xs text-conteudo-muted mt-0.5">por {autor}{papel}</p>

        {/* Anexo: o nome do arquivo vem da lista de anexos, não do evento */}
        {entry.field === CAMPO_ANEXO_ADICIONADO && (
          <p className="mt-1 truncate text-xs text-conteudo">
            {anexo ? anexo.original_name : (
              <span className="italic text-conteudo-muted">arquivo removido depois</span>
            )}
          </p>
        )}

        {/* Status: de → para */}
        {entry.field === "status" && entry.new_value && (
          <div className="flex items-center gap-2 mt-1.5">
            {entry.old_value && (
              <>
                <StatusBadge status={entry.old_value as never} />
                <Icon
                  name="chevronDown"
                  size={12}
                  strokeWidth={2}
                  className="-rotate-90 text-conteudo-faint"
                />
              </>
            )}
            <StatusBadge status={entry.new_value as never} />
          </div>
        )}

        {/* Técnico atribuído */}
        {entry.field === "assignee_id" && entry.comment && !isUnassign && (
          <p className="mt-1 text-xs font-medium text-on-tint-success">{entry.comment}</p>
        )}

        {/* SLA estendido: quanto, até quando, e por quê */}
        {entry.field === "sla_extension" && (
          <div className="mt-1 space-y-0.5">
            {entry.old_value && entry.new_value && (
              <p className="text-xs font-semibold text-conteudo">
                {rotuloDoAcrescimo(entry.old_value, entry.new_value)}
              </p>
            )}
            {entry.new_value && (
              <p className="text-xs text-conteudo-muted">
                Novo prazo: {formataPrazoDaAtividade(entry.new_value)}
              </p>
            )}
            {entry.comment && (
              <p className="text-xs leading-snug text-conteudo">
                Justificativa: {entry.comment}
              </p>
            )}
          </div>
        )}

        {/* Prioridade: de → para */}
        {entry.field === "priority" && entry.new_value && (
          <div className="flex items-center gap-1.5 mt-1">
            {/* O selo, e não texto colorido: o `PRIORITY_COLOR` daqui era um
                quarto esquema (sky, yellow, orange, red) e nenhuma das quatro
                era a variante do módulo. E texto colorido sozinho é cor como
                único portador; o selo traz o rótulo junto. */}
            {entry.old_value && (
              <>
                <PriorityBadge priority={entry.old_value} />
                <Icon
                  name="chevronDown"
                  size={12}
                  strokeWidth={2}
                  className="-rotate-90 text-conteudo-faint"
                />
              </>
            )}
            <PriorityBadge priority={entry.new_value} />
          </div>
        )}

        {/* Categoria: de → para */}
        {entry.field === "category" && entry.new_value && (
          <div className="flex items-center gap-1.5 mt-1">
            {entry.old_value && (
              <>
                <span className="text-xs text-conteudo-muted">
                  {rotuloDeCategoria(entry.old_value)}
                </span>
                <Icon
                  name="chevronDown"
                  size={12}
                  strokeWidth={2}
                  className="-rotate-90 text-conteudo-faint"
                />
              </>
            )}
            <span className="text-xs text-conteudo">
              {rotuloDeCategoria(entry.new_value)}
            </span>
          </div>
        )}

        {/* Justificativa do SLA violado: o texto É a entrada. O comentário que o
            backend grava junto só repete o rótulo, e por isso não é desenhado. */}
        {entry.field === CAMPO_JUSTIFICATIVA && entry.new_value && (
          <p className="mt-1.5 whitespace-pre-line break-words text-xs text-conteudo-muted bg-surface-elevated/60 rounded-lg px-3 py-2 border border-borda/30">
            {entry.new_value}
          </p>
        )}

        {/* Comentário geral (status manual com observação, resolução, etc.) */}
        {entry.comment &&
          entry.field !== "assignee_id" &&
          entry.field !== "sla_extension" &&
          entry.field !== CAMPO_JUSTIFICATIVA && (
          <p className="mt-1.5 text-xs text-conteudo-muted italic bg-surface-elevated/60 rounded-lg px-3 py-2 border border-borda/30">
            "{entry.comment}"
          </p>
        )}
      </div>
    </div>
  );
}

// ── Attachment item ───────────────────────────────────────────

/**
 * Um anexo da lista.
 *
 * O nome abre o visualizador para QUALQUER formato: o que não tem prévia cai
 * na alternativa com "Baixar" dentro do próprio modal, e a pessoa não precisa
 * saber de antemão o que o navegador sabe mostrar. Baixar direto continua no
 * botão ao lado, pelo mesmo `downloadAttachment` do modal.
 */
function AttachmentItem({
  attachment,
  canDelete,
  onDelete,
  onAbrir,
  fuso,
}: {
  attachment: Attachment;
  canDelete: boolean;
  onDelete: (id: string) => void;
  onAbrir: (attachment: Attachment) => void;
  /** O fuso da jornada do chamado, já resolvido. */
  fuso: string;
}) {
  async function download() {
    try {
      await downloadAttachment(attachment.id);
    } catch (err) {
      toastApiError(err, "Não foi possível baixar o anexo.");
    }
  }
  const preview = () => onAbrir(attachment);
  const ext = attachment.original_name.split(".").pop()?.toUpperCase() ?? "FILE";
  const sizeMb = (attachment.size_bytes / 1024 / 1024).toFixed(1);
  const viewable = canPreview(attachment.original_name);

  return (
    <div className="group flex items-center gap-3 rounded-lg border border-borda/50 bg-surface-elevated/40 px-3 py-2.5 hover:border-primary/30 hover:bg-primary/5 transition-all">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[10px] font-bold text-primary">
        {ext.slice(0, 4)}
      </div>
      <div className="min-w-0 flex-1">
        <button
          onClick={preview}
          className="block w-full truncate text-left text-sm font-medium text-conteudo hover:text-primary transition-colors cursor-pointer"
        >
          {attachment.original_name}
        </button>
        <p className="flex items-center gap-1.5 text-xs text-conteudo-muted">
          {sizeMb} MB
          {/* O estado do antivírus, que até aqui era invisível. O backend
              devolve `virus_scanned` desde sempre e nenhuma tela o lia.

              São três estados, e só dois viram linha no banco:

              · verificado  — `virus_scanned = true`
              · NÃO verificado — o ClamAV estava fora, e `attachments.py` grava
                assim mesmo (`virus_scanned = false`). O arquivo está lá, e
                ninguém o examinou.
              · rejeitado — nunca chega aqui: o antivírus barra ANTES de
                persistir, e volta 422 com `detail: "File 'X' rejected: …"`.
                Quem mostra o motivo é o `toastApiError` do envio.

              O selo só aparece no estado que precisa de atenção. Carimbar
              "verificado" em todo anexo viraria ruído e ensinaria a ignorar. */}
          {!attachment.virus_scanned && (
            <Badge variant="warning" title="O antivírus estava indisponível quando este arquivo foi enviado, e ele foi gravado sem verificação.">
              não verificado
            </Badge>
          )}
        </p>
        {/* Quem enviou e quando. Nome e papel vêm do backend, lidos do
            cadastro na hora — conta anonimizada aparece anonimizada. */}
        {/* Quebra linha, e não `truncate`: cortado com reticências, era a
            HORA que sumia primeiro ("15:…"), vista no navegador a 842 px. */}
        <p className="break-words text-xs text-conteudo-muted">
          {autoriaDoAnexo(attachment, fuso)}
        </p>
      </div>
      {/* Visíveis no foco e no toque, e não só sob o mouse. Era
          `opacity-0 group-hover:opacity-100`: quem navega por Tab chegava a
          três botões invisíveis, e no celular não há hover — eles nunca
          apareciam. Abaixo de `sm` ficam sempre à vista. */}
      <div className="flex items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {viewable && (
          <button
            onClick={preview}
            aria-label={`Visualizar ${attachment.original_name}`}
            className="p-1.5 rounded-md text-conteudo-muted hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
            title="Visualizar"
          >
            <Icon name="eye" size={12} strokeWidth={2} />
          </button>
        )}
        <button
          onClick={download}
          aria-label={`Baixar ${attachment.original_name}`}
          className="p-1.5 rounded-md text-conteudo-muted hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
          title="Baixar"
        >
          <Icon name="download" size={12} strokeWidth={2} />
        </button>
        {canDelete && (
          <button
            onClick={() => onDelete(attachment.id)}
            aria-label={`Excluir ${attachment.original_name}`}
            className="p-1.5 rounded-md text-conteudo-muted hover:text-on-tint-danger hover:bg-tint-danger transition-colors cursor-pointer"
            title="Excluir"
          >
            <Icon name="close" size={12} strokeWidth={2.5} />
          </button>
        )}
      </div>
    </div>
  );
}

// ── Campo dos detalhes ────────────────────────────────────────

/** Campo do bloco de informações. Sem valor, deixa claro que não foi informado. */
function DetailField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="border-b border-borda/20 py-2.5 last:border-0 sm:[&:nth-last-child(-n+2)]:border-0">
      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-conteudo-muted">
        {label}
      </p>
      {value ? (
        <p className="text-sm text-conteudo break-words">{value}</p>
      ) : (
        <p className="text-sm italic text-conteudo-faint">Não informado</p>
      )}
    </div>
  );
}

// ── Sidebar prop row ──────────────────────────────────────────

function PropRow({
  icon,
  label,
  children,
}: {
  icon: React.JSX.Element;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-borda/30 last:border-0">
      <span className="mt-0.5 shrink-0 text-conteudo-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-conteudo-muted">
          {label}
        </p>
        <div className="text-sm font-medium text-conteudo">{children}</div>
      </div>
    </div>
  );
}

/**
 * Marca que, NESTA sessão do navegador, o técnico já foi orientado a preparar
 * o Webphone API4COM.
 *
 * ⚠️ O que esta chave significa e o que ela NÃO significa:
 *
 *   significa  → "o usuário confirmou que preparou o Webphone"
 *   NÃO significa → "o HelpHS detectou que o ramal está online"
 *
 * A distinção não é preciosismo. O HelpHS **não tem como saber** o estado do
 * Webphone: a API4COM não publica endpoint de presença nem campo de registro
 * no modelo `Extension`, e a extensão do Chrome não declara
 * `externally_connectable`, não tem `onMessageExternal` e não injeta nada em
 * `helphs.healthsafetytech.com` — tudo medido na auditoria da Fase 2C.6.
 * Qualquer nome que sugira detecção seria mentira no código.
 *
 * `sessionStorage`, e não `localStorage`: a orientação vale enquanto a pessoa
 * está trabalhando, atravessa a navegação entre chamados, e some quando ela
 * fecha o navegador — que é exatamente quando o Webphone também precisa ser
 * aberto de novo. Em `localStorage` viraria preferência permanente e a
 * orientação nunca mais apareceria, inclusive na primeira ligação de amanhã.
 *
 * O sufixo `-v1` existe para que mudar o significado da chave um dia não
 * herde a confirmação de quem leu o texto antigo.
 */
export const CHAVE_WEBPHONE_ORIENTADO = "helphs:webphone-api4com-ready-v1";

/** Leitura tolerante: navegador sem storage vale como "ainda não orientado". */
function jaOrientadoNestaSessao(): boolean {
  try {
    return sessionStorage.getItem(CHAVE_WEBPHONE_ORIENTADO) === "1";
  } catch {
    // Modo privado, storage desabilitado, cota estourada. Mostrar o aviso de
    // novo incomoda; deixar de mostrar esconderia a única orientação que
    // existe. Na dúvida, orientar.
    return false;
  }
}

function marcaOrientadoNestaSessao(): void {
  try {
    sessionStorage.setItem(CHAVE_WEBPHONE_ORIENTADO, "1");
  } catch {
    // Falhar aqui só faz o aviso reaparecer no próximo clique. Nada quebra, e
    // a ligação segue: por isso não vira erro na tela.
  }
}

// ── Solicitante ──────────────────────────────────────────────

/** Uma linha do bloco do solicitante: rótulo pequeno em cima, valor embaixo. */
function DadoDoSolicitante({
  label,
  valor,
  vazio,
  acao,
  antes,
}: {
  label: string;
  valor: string | null | undefined;
  /** O que dizer quando o dado não existe. Some silenciosamente seria pior:
   *  "sem telefone" é informação para quem vai atender. */
  vazio: string;
  acao?: React.ReactNode;
  /** O que vem antes do valor, na mesma linha — hoje, só a foto do nome. */
  antes?: React.ReactNode;
}) {
  const tem = Boolean(valor && valor.trim());
  return (
    <div className="py-2.5 border-b border-borda/30 last:border-0">
      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-conteudo-muted">
        {label}
      </p>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          {antes}
          <span
            className={cn(
              "text-sm break-words min-w-0",
              tem ? "font-medium text-conteudo" : "italic text-conteudo-muted",
            )}
          >
            {tem ? valor : vazio}
          </span>
        </span>
        {acao}
      </div>
    </div>
  );
}

// ── Collapsible sidebar section ──────────────────────────────

function SidebarSection({
  title,
  icon,
  action,
  accent,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon?: React.JSX.Element;
  action?: React.JSX.Element;
  accent?: "amber";
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isAmber = accent === "amber";
  return (
    <div
      className={`rounded-xl border ${isAmber ? "border-warning/25 bg-tint-warning" : "border-borda/40 bg-surface"}`}
    >
      <div
        className={`flex w-full items-center justify-between px-4 py-3 rounded-xl ${isAmber ? "hover:bg-tint-warning" : "hover:bg-surface-elevated/40"} transition-colors`}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1.5 cursor-pointer text-left"
        >
          <span
            className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 ${isAmber ? "text-on-tint-warning" : "text-conteudo-muted"}`}
          >
            {icon}
            {title}
          </span>
        </button>
        <div className="flex items-center gap-2">
          {action}
          <button type="button" onClick={() => setOpen((v) => !v)} className="cursor-pointer">
            <Icon
              name="chevronDown"
              size={12}
              strokeWidth={2}
              className={`transition-transform duration-200 ${open ? "rotate-180" : ""} ${isAmber ? "text-on-tint-warning" : "text-conteudo-faint"}`}
            />
          </button>
        </div>
      </div>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

// ── Sidebar action button ─────────────────────────────────────

function SidebarAction({
  icon,
  label,
  onClick,
  to,
  variant = "default",
  disabled = false,
  title,
}: {
  icon: React.JSX.Element;
  label: string;
  /** Ação. Use `to` quando for navegação — os dois são exclusivos. */
  onClick?: () => void;
  /** Destino. Vira um `<Link>` com aparência de botão. */
  to?: string;
  variant?: "primary" | "default" | "ghost";
  /** Só faz sentido com `onClick`: navegação não tem estado de espera. */
  disabled?: boolean;
  /** Dica do porquê da espera ou do bloqueio. */
  title?: string;
}) {
  const cls = {
    // `action-success` e `on-success` da emenda E2, e nao o verde cru: o
    // degrau 500 da rampa com texto branco por cima da 2,54:1.
    primary:
      "bg-action-success hover:bg-action-success-hover text-on-success border-action-success",
    default:
      "bg-surface-elevated hover:bg-surface-elevated/80 text-conteudo border-borda/50 hover:border-borda",
    ghost:
      "bg-transparent hover:bg-surface-elevated text-conteudo-muted hover:text-conteudo border-borda/30",
  }[variant];

  const classes = `flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${cls}`;

  // Navegação é link, ação é botão — a regra registrada no `DECISOES.md`. O
  // "Editar ticket" navegava por `onClick={navigate(...)}`, e o botão tirava
  // dele tudo o que um link tem: abrir em aba nova, menu de contexto, destino
  // na barra de status, e o anúncio certo no leitor de tela.
  if (to) {
    return (
      <Link to={to} className={classes}>
        {icon}
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-busy={disabled || undefined}
      className={`${classes} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {icon}
      {label}
    </button>
  );
}

// ── CSAT Survey ───────────────────────────────────────────────

function ScoreRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hovered, setHovered] = useState(0);
  return (
    <div className="flex flex-wrap gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
        const active = n <= (hovered || value);
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            onMouseEnter={() => setHovered(n)}
            onMouseLeave={() => setHovered(0)}
            aria-label={`Nota ${n}`}
            className={`h-9 w-9 rounded-lg text-sm font-bold transition-all border cursor-pointer ${
              active
                ? "bg-tint-warning border-warning text-on-tint-warning shadow-sm"
                : "border-borda/60 text-conteudo-muted hover:border-warning/60 hover:text-on-tint-warning"
            }`}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
}

const RATING_LABELS: Record<number, string> = {
  1: "Péssimo",
  2: "Muito ruim",
  3: "Ruim",
  4: "Abaixo do esperado",
  5: "Regular",
  6: "Satisfatório",
  7: "Bom",
  8: "Muito bom",
  9: "Ótimo",
  10: "Excelente",
};

const RECOMMEND_LABELS: Record<number, string> = {
  1: "De jeito nenhum",
  2: "Muito improvável",
  3: "Improvável",
  4: "Pouco provável",
  5: "Talvez",
  6: "Provável",
  7: "Bem provável",
  8: "Recomendaria",
  9: "Recomendaria com certeza",
  10: "Recomendaria a todos",
};

function SurveyPanel({ ticketId }: { ticketId: string }) {
  const [survey, setSurvey] = useState<Survey | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [recommend, setRecommend] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTicketSurvey(ticketId).then(setSurvey);
  }, [ticketId]);
  if (survey === undefined) return null;

  async function handleSubmit() {
    if (rating === 0 || recommend === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      setSurvey(
        await submitSurvey(ticketId, {
          rating,
          recommend_rating: recommend,
          comment: comment.trim() || undefined,
        })
      );
    } catch {
      setError("Não foi possível enviar a avaliação.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-borda/50 bg-surface">
      <div className="flex items-center gap-2 border-b border-borda/40 px-5 py-2.5">
        <span className="text-on-tint-warning"><Icon name="star" size={16} strokeWidth={2} /></span>
        <h2 className="text-sm font-semibold text-conteudo">Pesquisa de satisfação</h2>
      </div>
      <div className="px-5 py-4">
        {survey ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div>
                <p className="text-xs text-conteudo-muted">Atendimento</p>
                <div className="flex items-center gap-2">
                  <span className="text-3xl font-extrabold text-on-tint-warning">
                    {survey.rating}
                    <span className="text-base font-normal text-conteudo-muted">/10</span>
                  </span>
                  <span className="text-sm text-conteudo-muted">{RATING_LABELS[survey.rating]}</span>
                </div>
              </div>
              {survey.recommend_rating !== null && (
                <div>
                  <p className="text-xs text-conteudo-muted">Recomendaria a empresa</p>
                  <div className="flex items-center gap-2">
                    <span className="text-3xl font-extrabold text-on-tint-warning">
                      {survey.recommend_rating}
                      <span className="text-base font-normal text-conteudo-muted">/10</span>
                    </span>
                    <span className="text-sm text-conteudo-muted">
                      {RECOMMEND_LABELS[survey.recommend_rating]}
                    </span>
                  </div>
                </div>
              )}
            </div>
            {survey.comment && (
              <p className="text-sm italic text-conteudo-muted bg-surface-elevated/60 rounded-lg px-3 py-2">
                "{survey.comment}"
              </p>
            )}
            <p className="text-xs text-conteudo-faint">
              Enviado em {new Date(survey.created_at).toLocaleString("pt-BR")}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm text-conteudo-muted">Como você avalia o atendimento?</p>
              <ScoreRating value={rating} onChange={setRating} />
              {rating > 0 && (
                <p className="text-sm font-semibold text-on-tint-warning">{RATING_LABELS[rating]}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm text-conteudo-muted">O quanto você recomendaria nossa empresa?</p>
              <ScoreRating value={recommend} onChange={setRecommend} />
              {recommend > 0 && (
                <p className="text-sm font-semibold text-on-tint-warning">
                  {RECOMMEND_LABELS[recommend]}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Textarea
                  placeholder="Comentário opcional…"
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </div>
              <Button
                onClick={handleSubmit}
                loading={submitting}
                disabled={rating === 0 || recommend === 0}
                size="sm"
                className="shrink-0"
              >
                Enviar avaliação
              </Button>
            </div>
            {error && <Alert variant="danger">{error}</Alert>}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Tabs ──────────────────────────────────────────────────────

type Tab = "conversa" | "kb" | "detalhes" | "historico" | "anexos";

const TAB_ICONS: Record<string, React.JSX.Element> = {
  conversa: (
    <Icon name="chat" size={16} strokeWidth={2} />
  ),
  detalhes: (
    <Icon name="document" size={16} strokeWidth={2} />
  ),
  kb: (
    <Icon name="book" size={16} strokeWidth={2} />
  ),
  historico: (
    <Icon name="clock" size={16} strokeWidth={2} />
  ),
  anexos: (
    <Icon name="paperclip" size={16} strokeWidth={2} />
  ),
};

function TabBar({
  active,
  setActive,
  counts,
  showKb,
}: {
  active: Tab;
  setActive: (t: Tab) => void;
  counts: Partial<Record<Tab, number>>;
  showKb: boolean;
}) {
  const tabs: { id: Tab; label: string }[] = [
    { id: "conversa", label: "Conversa" },
    { id: "detalhes", label: "Detalhes" },
    ...(showKb ? [{ id: "kb" as Tab, label: "Base de Conhecimento" }] : []),
    { id: "historico", label: "Atividade" },
    { id: "anexos", label: "Anexos" },
  ];
  return (
    <div className="shrink-0">
      <div className="flex gap-0.5 rounded-xl bg-surface-elevated/50 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActive(tab.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-all cursor-pointer ${
              active === tab.id
                ? "bg-surface text-conteudo-heading shadow-sm"
                : "text-conteudo-muted hover:text-conteudo"
            }`}
          >
            <span className="sm:hidden">{TAB_ICONS[tab.id]}</span>
            <span className="hidden sm:inline">{tab.label}</span>
            {counts[tab.id] !== undefined && counts[tab.id]! > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  active === tab.id
                    ? "bg-primary/20 text-primary"
                    : "bg-surface-elevated text-conteudo-muted"
                }`}
              >
                {counts[tab.id]}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────

/**
 * Os cinco prazos que se pode conceder, do lado da tela.
 *
 * O backend recusa qualquer outro valor — a lista é fechada lá, num enum. Esta
 * aqui é só o que o menu oferece; se as duas divergirem, o servidor manda.
 */
const OPCOES_DE_EXTENSAO: { value: string; label: string }[] = [
  { value: "1", label: "1 dia útil" },
  { value: "3", label: "3 dias úteis" },
  { value: "5", label: "5 dias úteis" },
  { value: "15", label: "15 dias úteis" },
  { value: "30", label: "30 dias úteis" },
];

/** `1620` → `"+3 dias úteis"`. A jornada de 9 h é a do motor. */
function rotuloDaExtensao(minutos: number): string {
  const dias = Math.round(minutos / 540);
  return `+${dias} ${dias === 1 ? "dia útil" : "dias úteis"}`;
}

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("conversa");

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [history, setHistory] = useState<TicketHistory[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  // Os anexos enviados, como acontecimentos da conversa. Memorizado porque o
  // chat rola para o fim quando a lista muda de identidade.
  const eventosDaConversa = useMemo(
    () => eventosDeAnexo(history, attachments),
    [history, attachments],
  );
  const [technicians, setTechnicians] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusModal, setStatusModal] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [priorityModal, setPriorityModal] = useState(false);
  const [extensaoModal, setExtensaoModal] = useState(false);
  const [extensaoDias, setExtensaoDias] = useState("");
  const [extensaoJustificativa, setExtensaoJustificativa] = useState("");
  const [extensaoLoading, setExtensaoLoading] = useState(false);
  // O novo prazo vem do BACKEND, nunca calculado aqui.
  const [extensaoPreview, setExtensaoPreview] = useState<SlaExtensionPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [newPriority, setNewPriority] = useState("");
  const [priorityLoading, setPriorityLoading] = useState(false);
  /**
   * Quem abriu o chamado. Estado PRÓPRIO, e não um campo de `ticket`.
   *
   * A tela faz `setTicket(await mutacao())` em uma dúzia de lugares, e as
   * rotas de mutação devolvem o chamado SEM o solicitante — ele só vem no
   * `GET /tickets/{id}`. Se morasse dentro de `ticket`, o bloco da lateral
   * desapareceria a cada mudança de status, atribuição ou prioridade.
   *
   * Quem abriu um chamado também não muda, então guardar à parte não é
   * duplicação de estado: é dizer que o dado tem outro ciclo de vida.
   */
  const [solicitante, setSolicitante] = useState<TicketRequester | null>(null);
  /**
   * A foto do responsável, pelo mesmo motivo do `solicitante`: só o detalhe
   * a traz, e as mutações a apagariam. Guardada COM o id de quem ela é: depois
   * de uma reatribuição, a foto do técnico anterior não pode aparecer ao lado
   * do nome do novo — por isso a tela compara o id antes de usar o link.
   */
  const [fotoDoResponsavel, setFotoDoResponsavel] = useState<{
    id: string;
    url: string | null;
  } | null>(null);
  // Edição do telefone do solicitante, a partir do próprio chamado.
  const [telefoneModal, setTelefoneModal] = useState(false);
  const [telefoneValor, setTelefoneValor] = useState("");
  const [telefoneErro, setTelefoneErro] = useState<string | null>(null);
  const [telefoneSalvando, setTelefoneSalvando] = useState(false);
  /** A orientação do Webphone, só na primeira ligação da sessão. */
  const [webphoneModal, setWebphoneModal] = useState(false);
  /** Uma tentativa de ligação por vez, por chamado e por aba. */
  const [ligando, setLigando] = useState(false);
  /**
   * A trava de verdade do duplo clique.
   *
   * ⚠️ Estado NÃO serve aqui, e isto foi medido: três cliques no mesmo
   * lote de eventos leem todos o mesmo `ligando` do closure da render
   * anterior — ainda `false` —, e saíam TRÊS requisições. O `disabled` do
   * botão só entra em vigor depois que a tela repinta, então ele não
   * cobre a janela entre o primeiro clique e o repintar.
   *
   * O ref muda no mesmo instante e é o mesmo objeto em todos os closures.
   */
  const ligandoRef = useRef(false);
  const [uploadModal, setUploadModal] = useState(false);
  // O anexo aberto no visualizador — pela lista ou pelo evento da conversa.
  const [anexoAberto, setAnexoAberto] = useState<Attachment | null>(null);
  const [zipCarregando, setZipCarregando] = useState(false);
  // O lote já autorizado, esperando a pessoa confirmar os não verificados.
  const [zipAviso, setZipAviso] = useState<AttachmentArchive | null>(null);
  const [resolveModal, setResolveModal] = useState(false);

  const [resolveNote, setResolveNote] = useState("");
  const [resolveLoading, setResolveLoading] = useState(false);

  const [reopenModal, setReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenLoading, setReopenLoading] = useState(false);

  const [newStatus, setNewStatus] = useState("");
  const [statusComment, setStatusComment] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);

  // Justificativa de SLA violado (`105878d`). O campo aparece quando o
  // servidor tem certeza de que ela é exigida: marca de violação ligada, ou o
  // 422 dele, que chega com os prazos que passaram (lib/slaJustificativa).
  const [justificativa, setJustificativa] = useState("");
  const [prazosDo422, setPrazosDo422] = useState<string[] | null>(null);
  const campoJustificativa = useRef<HTMLTextAreaElement>(null);

  const prazosPorMarca = ticket ? prazosPelasMarcas(ticket) : [];
  // `prazosDo422` pode vir vazio — o servidor recusou sem dizer qual prazo —, e
  // o campo continua exigido. Por isso a pergunta é "veio o 422?", e não "há
  // prazo na lista?". A lista das MARCAS pode ser parcial: elas só se
  // recalculam em escrita, e o backend pode cobrar um prazo a mais. O aviso
  // diz a verdade, só não necessariamente toda.
  const exigeJustificativa = prazosDo422 !== null || prazosPorMarca.length > 0;
  const prazosVencidos = prazosDo422?.length ? prazosDo422 : prazosPorMarca;
  const faltaJustificativa = exigeJustificativa && !justificativa.trim();

  // A rota não tem `key`: trocar de chamado (pelo sino, por exemplo) reaproveita
  // esta instância. Sem isto, o motivo escrito num chamado iria no próximo — e
  // um chamado sem violação entraria no relatório de SLA violado.
  useEffect(() => {
    setJustificativa("");
    setPrazosDo422(null);
  }, [id]);

  const [newAssignee, setNewAssignee] = useState("");
  const [assignLoading, setAssignLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadLoading, setUploadLoading] = useState(false);

  const [ticketNotes, setTicketNotes] = useState<TicketNote[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [viewNote, setViewNote] = useState<TicketNote | null>(null);
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<TicketNote | null>(
    null,
  );
  const [newNoteContent, setNewNoteContent] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteDeleting, setNoteDeleting] = useState<string | null>(null);

  const [obsEdit, setObsEdit] = useState(false);
  const [obsValue, setObsValue] = useState("");
  const [obsSaving, setObsSaving] = useState(false);

  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [tagsEdit, setTagsEdit] = useState(false);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
  const [tagsSaving, setTagsSaving] = useState(false);

  const isStaff = user?.role === "admin" || user?.role === "technician";
  const isClosed =
    ticket?.status === "resolved" || ticket?.status === "closed" || ticket?.status === "cancelled";

  // Reabertura (RN-006). O prazo vem pronto do backend — a conta de dias úteis
  // mora num lugar só. A equipe reabre sem prazo; o cliente, dentro da janela.
  const reopenDeadline = ticket?.reopen_deadline ? new Date(ticket.reopen_deadline) : null;
  const withinReopenWindow = reopenDeadline !== null && reopenDeadline >= new Date();
  const canReopen =
    (ticket?.status === "resolved" || ticket?.status === "closed") &&
    (isStaff || (ticket?.creator_id === user?.id && withinReopenWindow));

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [t, h, a] = await Promise.all([
        getTicket(id),
        getTicketHistory(id),
        getAttachments(id),
      ]);
      setTicket(t);
      setSolicitante(t.requester ?? null);
      setFotoDoResponsavel(
        t.assignee_id ? { id: t.assignee_id, url: t.assignee_avatar_url ?? null } : null,
      );
      setObsValue(t.client_observation ?? "");
      setHistory(h.items);
      setAttachments(a.items);
      // Notas internas sao de admin e tecnico. Pedir como cliente devolve 403,
      // e o catch mudo transformava isso em duas manchas vermelhas no console
      // de toda tela de chamado — ruido que ja atrapalhou um diagnostico.
      if (isStaff) {
        listTicketNotes(id)
          .then(setTicketNotes)
          .catch(() => {});
      }
    } catch {
      setError("Não foi possível carregar o ticket.");
    } finally {
      setLoading(false);
    }
  }, [id, isStaff]);

  useEffect(() => {
    load();
  }, [load]);

  // Reatribuído nesta tela: a mutação devolve o novo `assignee_id`, mas não a
  // foto dele. Uma consulta ao detalhe traz o link atual — uma vez por troca de
  // responsável, e nunca em laço: o id fica registrado mesmo se a consulta
  // falhar, e aí a tela fica nas iniciais.
  const responsavelAtual = ticket?.assignee_id ?? null;
  useEffect(() => {
    if (!id || !responsavelAtual) return;
    if (fotoDoResponsavel?.id === responsavelAtual) return;
    let ativo = true;
    getTicket(id)
      .then((t) => {
        if (!ativo) return;
        setFotoDoResponsavel({
          id: responsavelAtual,
          url: t.assignee_id === responsavelAtual ? (t.assignee_avatar_url ?? null) : null,
        });
      })
      .catch(() => {
        if (ativo) setFotoDoResponsavel({ id: responsavelAtual, url: null });
      });
    return () => {
      ativo = false;
    };
  }, [id, responsavelAtual, fotoDoResponsavel?.id]);

  useEffect(() => {
    if (user?.role === "admin")
      getTechnicians()
        .then(setTechnicians)
        .catch(() => {});
  }, [user?.role]);

  useEffect(() => {
    if (isStaff)
      getTags()
        .then(setAllTags)
        .catch(() => {});
  }, [isStaff]);

  // Quando o 422 revela o campo, o foco vai para ele: a pessoa acabou de
  // clicar em confirmar, e o que falta está logo ali.
  useEffect(() => {
    if (prazosDo422 !== null) campoJustificativa.current?.focus();
  }, [prazosDo422]);

  function limparJustificativa() {
    setJustificativa("");
    setPrazosDo422(null);
  }

  /**
   * O 422 da justificativa não vira toast: vira o campo, no próprio modal.
   * Antes, o toast mostrava o nome técnico do campo por 4 s e o modal ficava
   * sem ter onde escrever — cada nova tentativa devolvia o mesmo 422.
   */
  function pedeJustificativa(err: unknown): boolean {
    const prazos = prazosDoErro(err);
    if (prazos === null) return false;
    setPrazosDo422(prazos);
    return true;
  }

  async function handleStatusChange() {
    if (!ticket || !newStatus) return;
    setStatusLoading(true);
    try {
      const updated = await updateTicketStatus(
        ticket.id,
        newStatus,
        statusComment || undefined,
        // Só vai o que está exigido na tela: resolver, com o campo à vista.
        // Texto que ficou no campo não vai de carona numa troca para outro
        // status.
        newStatus === "resolved" && exigeJustificativa
          ? justificativa.trim() || undefined
          : undefined,
      );
      setTicket(updated);
      setHistory((await getTicketHistory(ticket.id)).items);
      setStatusModal(false);
      setNewStatus("");
      setStatusComment("");
      limparJustificativa();
      toast.success("Status atualizado com sucesso.");
    } catch (err) {
      if (!pedeJustificativa(err)) toastApiError(err, "Não foi possível alterar o status.");
    } finally {
      setStatusLoading(false);
    }
  }

  async function handleResolve() {
    if (!ticket || !resolveNote.trim()) return;
    setResolveLoading(true);
    try {
      const updated = await resolveTicket(
        ticket.id,
        resolveNote.trim(),
        // Só vai o que está exigido na tela: texto que sobrou não sai no corpo.
        exigeJustificativa ? justificativa.trim() || undefined : undefined,
      );
      setTicket(updated);
      setHistory((await getTicketHistory(ticket.id)).items);
      setResolveModal(false);
      setResolveNote("");
      limparJustificativa();
      toast.success("Ticket concluído com sucesso.");
    } catch (err) {
      if (!pedeJustificativa(err)) toastApiError(err, "Não foi possível concluir o ticket.");
    } finally {
      setResolveLoading(false);
    }
  }

  async function handleReopen() {
    if (!ticket || reopenReason.trim().length < 5) return;
    setReopenLoading(true);
    try {
      const updated = await reopenTicket(ticket.id, reopenReason.trim());
      setTicket(updated);
      setHistory((await getTicketHistory(ticket.id)).items);
      setReopenModal(false);
      setReopenReason("");
      toast.success("Chamado reaberto. O atendimento voltou a ficar disponível.");
    } catch (err) {
      toastApiError(err, "Não foi possível reabrir o chamado.");
    } finally {
      setReopenLoading(false);
    }
  }

  async function handleAssign(assigneeId: string | null) {
    if (!ticket) return;
    setAssignLoading(true);
    try {
      setTicket(await assignTicket(ticket.id, assigneeId));
      setAssignModal(false);
      setNewAssignee("");
      toast.success(assigneeId ? "Ticket atribuído com sucesso." : "Atribuição removida.");
    } catch (err) {
      toastApiError(err, "Não foi possível atribuir o ticket.");
    } finally {
      setAssignLoading(false);
    }
  }

  async function handlePriorityChange() {
    if (!ticket || !newPriority) return;
    // Lido ANTES da resposta chegar: depois dela o chamado já tem prioridade,
    // e toda triagem diria "alterada".
    const eraSemPrioridade = ticket.priority === null;
    setPriorityLoading(true);
    try {
      setTicket(await updateTicketPriority(ticket.id, newPriority as TicketPriority));
      setHistory((await getTicketHistory(ticket.id)).items);
      setPriorityModal(false);
      setNewPriority("");
      toast.success(eraSemPrioridade ? "Prioridade definida." : "Prioridade alterada.");
    } catch (err) {
      toastApiError(err, "Não foi possível definir a prioridade.");
    } finally {
      setPriorityLoading(false);
    }
  }

  // O preview é uma ida ao servidor por escolha de prazo. Podia ser um
  // `add_business_days` aqui, e é exatamente isso que não pode: dia útil,
  // jornada e feriado moram no motor.
  async function carregaPreview(dias: string) {
    setExtensaoDias(dias);
    setExtensaoPreview(null);
    if (!ticket || !dias) return;
    setPreviewLoading(true);
    try {
      setExtensaoPreview(
        await previewSlaExtension(ticket.id, Number(dias) as DiasDeExtensao),
      );
    } catch (err) {
      toastApiError(err, "Não foi possível calcular o novo prazo.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleExtendSla() {
    if (!ticket || !extensaoDias || !extensaoJustificativa.trim()) return;
    setExtensaoLoading(true);
    try {
      setTicket(
        await extendSla(
          ticket.id,
          Number(extensaoDias) as DiasDeExtensao,
          extensaoJustificativa.trim(),
        ),
      );
      setHistory((await getTicketHistory(ticket.id)).items);
      setExtensaoModal(false);
      setExtensaoDias("");
      setExtensaoJustificativa("");
      setExtensaoPreview(null);
      toast.success("Prazo de resolução estendido.");
    } catch (err) {
      toastApiError(err, "Não foi possível estender o prazo.");
    } finally {
      setExtensaoLoading(false);
    }
  }

  /**
   * Situações em que o backend aceita registrar uma ligação.
   *
   * Copiada de `STATUS_QUE_PERMITEM_LIGACAO` do `services/ligacao.py`, e não
   * derivada de `isClosed`: aquele guarda inclui `resolved`, que a telefonia
   * PERMITE — alguém liga justamente para confirmar que o problema resolveu.
   * Reaproveitá-lo esconderia o botão numa situação válida.
   *
   * Em caso de divergência, o backend é a autoridade: ele responde 422 e o
   * motivo aparece no toast. Isto aqui é só para não oferecer o que já se
   * sabe que será recusado.
   */
  const situacaoAceitaLigacao =
    ticket?.status === "open" ||
    ticket?.status === "in_progress" ||
    ticket?.status === "awaiting_client" ||
    ticket?.status === "awaiting_technical" ||
    ticket?.status === "resolved";

  /**
   * O que o botão chama. **Não liga**: decide se antes disso cabe orientar.
   *
   * Na primeira ligação da sessão, abre o aviso e não faz requisição nenhuma
   * — quem dispara o `POST` é a confirmação dentro do modal. Nas seguintes,
   * vai direto, porque repetir a orientação a cada chamado seria ruído para
   * quem já preparou o Webphone.
   *
   * A trava do duplo clique é conferida aqui TAMBÉM, e não só no
   * `executaLigacao`: sem ela, clicar durante uma ligação em curso reabriria
   * o aviso por cima de uma requisição que já está viajando.
   */
  function handleLigarParaCliente() {
    if (!ticket || ligandoRef.current) return;
    if (!jaOrientadoNestaSessao()) {
      setWebphoneModal(true);
      return;
    }
    void executaLigacao();
  }

  /** Confirmou a orientação: marca a sessão e liga — uma vez. */
  function confirmaOrientacaoELiga() {
    marcaOrientadoNestaSessao();
    setWebphoneModal(false);
    void executaLigacao();
  }

  /**
   * Pede ao backend que ligue para o cliente do chamado.
   *
   * O corpo vai vazio: destinatário, telefone, ramal e origem são decididos
   * no servidor. Aqui só existe a intenção.
   *
   * **Sem repetição automática, em nenhum caminho.** Depois que o pedido
   * cruza a fronteira, "deu erro" não significa "nada aconteceu" — o telefone
   * do cliente pode ter tocado. Quem decide tentar de novo é a pessoa, lendo
   * o aviso.
   */
  async function executaLigacao() {
    // A trava do duplo clique, antes de qualquer coisa.
    if (!ticket || ligandoRef.current) return;
    ligandoRef.current = true;
    setLigando(true);
    try {
      const tentativa = await createTicketCall(ticket.id);
      if (tentativa.creation_status === "confirmed") {
        toast.success("Ligação iniciada com sucesso.");
      } else if (tentativa.creation_status === "rejected") {
        // O fornecedor recusou. Quando ele diz POR QUE, e o HelpHS sabe
        // traduzir num conselho acionável, a tela conta — senão, fica na
        // mensagem genérica.
        //
        // A comparação é com o motivo que ESTA versão conhece: um `reason`
        // desconhecido, vindo de um backend mais novo, cai no genérico em vez
        // de virar texto vazio ou o código cru na tela.
        if (tentativa.reason === "webphone_unavailable") {
          toast.error("Webphone API4COM não está conectado.", {
            description:
              "Abra a extensão Webphone API4COM, aguarde o ramal ficar online e tente novamente.",
          });
        } else {
          toast.error("Não foi possível iniciar a ligação.");
        }
      } else if (tentativa.creation_status === "unavailable") {
        toast.error("Serviço de telefonia indisponível no momento.");
      } else {
        // `indeterminate` — e qualquer estado que o backend passe a devolver.
        // O texto é deliberadamente alarmante: este é o único caso em que o
        // telefone pode ter tocado sem que ninguém saiba.
        toast.error("Não foi possível confirmar o resultado da ligação.", {
          description: "Não tente novamente imediatamente.",
        });
      }
      // A tentativa virou evento no histórico antes mesmo de sair para o
      // fornecedor. Recarrega só a aba Atividade — recarregar o chamado
      // inteiro perderia rolagem e rascunho por um evento de uma linha.
      try {
        setHistory((await getTicketHistory(ticket.id)).items);
      } catch {
        // A atividade desatualizar não é motivo para dizer que a ligação
        // falhou. Ela chega no próximo carregamento da tela.
      }
    } catch (err) {
      toastApiError(err, "Não foi possível iniciar a ligação.");
    } finally {
      ligandoRef.current = false;
      setLigando(false);
    }
  }

  function abreEdicaoDoTelefone() {
    setTelefoneValor(formatPhone(solicitante?.phone) || "");
    setTelefoneErro(null);
    setTelefoneModal(true);
  }

  /**
   * Corrige o telefone do solicitante sem sair do chamado.
   *
   * Manda **só `phone`**, e isso é desenho: o formulário completo de usuário
   * envia nome, papel e departamento juntos, e aqui nada disso está sendo
   * editado — mandar de volta valores que a tela nem mostrou seria escrever no
   * escuro. Um corpo de um campo também é o que torna a permissão do técnico
   * legível: ele não pode mudar papel, situação nem ramal, e o pedido que ele
   * emite não contém nenhum deles.
   *
   * A normalização é a mesma do resto da casa (`toE164`), e quem valida de
   * verdade é o backend.
   */
  async function salvaTelefoneDoSolicitante() {
    if (!solicitante) return;
    if (!isValidPhone(telefoneValor)) {
      setTelefoneErro(ERRO_TELEFONE);
      return;
    }
    setTelefoneSalvando(true);
    setTelefoneErro(null);
    try {
      const atualizado = await updateUser(solicitante.id, {
        phone: toE164(telefoneValor),
      });
      setSolicitante({ ...solicitante, phone: atualizado.phone ?? null });
      setTelefoneModal(false);
      toast.success("Telefone atualizado.");
    } catch (err) {
      toastApiError(err, "Não foi possível atualizar o telefone.");
    } finally {
      setTelefoneSalvando(false);
    }
  }

  async function handleToggleAi() {
    if (!ticket) return;
    const desligando = ticket.ai_enabled;
    try {
      setTicket(await toggleTicketAi(ticket.id, !ticket.ai_enabled));
      // Sem "a Helô parou": ela é uma das IAs do chamado, e o mesmo
      // interruptor cala a classificação automática e a sugestão de resposta.
      toast.success(desligando ? "IA desligada neste chamado." : "IA religada neste chamado.");
    } catch (err) {
      toastApiError(err, "Não foi possível mudar a IA deste chamado.");
    }
  }

  async function handleUpload() {
    if (!ticket || uploadFiles.length === 0) return;
    setUploadLoading(true);
    try {
      await uploadAttachments(ticket.id, uploadFiles);
    } catch (err) {
      toastApiError(err, "Falha no upload. Verifique os arquivos e tente novamente.");
      setUploadLoading(false);
      return;
    }
    setUploadModal(false);
    setUploadFiles([]);
    toast.success("Anexos enviados com sucesso.");
    // Anexos E histórico: o acontecimento que a conversa e a Atividade mostram
    // é a linha de histórico que o backend gravou junto com o anexo. Fora do
    // `try` do envio de propósito — o arquivo já foi aceito, e uma falha ao
    // recarregar não pode virar "Falha no upload".
    const [a, h] = await Promise.allSettled([
      getAttachments(ticket.id),
      getTicketHistory(ticket.id),
    ]);
    if (a.status === "fulfilled") setAttachments(a.value.items);
    if (h.status === "fulfilled") setHistory(h.value.items);
    setUploadLoading(false);
  }

  async function handleAddNote() {
    if (!ticket || !newNoteContent.trim()) return;
    setNoteSaving(true);
    try {
      const note = await createTicketNote(ticket.id, newNoteContent.trim());
      setTicketNotes((p) => [note, ...p]);
      setNewNoteContent("");
      setShowAddNote(false);
      toast.success("Nota adicionada.");
    } catch (err) {
      toastApiError(err, "Não foi possível adicionar a nota.");
    } finally {
      setNoteSaving(false);
    }
  }

  // O `confirm()` nativo saiu pela D9.3. Ele não nomeava a nota — "Deletar esta
  // nota?" servia para qualquer uma da coluna — e não dizia que não volta.
  async function handleDeleteNote(note: TicketNote) {
    if (!ticket) return;
    setNoteDeleting(note.id);
    try {
      await deleteTicketNote(ticket.id, note.id);
      setTicketNotes((p) => p.filter((n) => n.id !== note.id));
      setDeleteNoteTarget(null);
      toast.success("Nota removida.");
    } catch (err) {
      toastApiError(err, "Não foi possível remover a nota.");
    } finally {
      setNoteDeleting(null);
    }
  }

  async function handleSaveObs() {
    if (!ticket) return;
    setObsSaving(true);
    try {
      setTicket(await updateClientObservation(ticket.id, obsValue || null));
      setObsEdit(false);
      toast.success("Observação salva.");
    } catch (err) {
      toastApiError(err, "Não foi possível salvar a observação.");
    } finally {
      setObsSaving(false);
    }
  }

  function openTagsEdit() {
    setSelectedTagIds(new Set(ticket?.tags.map((t) => t.id) ?? []));
    setTagsEdit(true);
  }

  async function handleSaveTags() {
    if (!ticket) return;
    setTagsSaving(true);
    try {
      setTicket({ ...ticket, tags: await setTicketTags(ticket.id, [...selectedTagIds]) });
      setTagsEdit(false);
      toast.success("Etiquetas atualizadas.");
    } catch (err) {
      toastApiError(err, "Não foi possível atualizar as etiquetas.");
    } finally {
      setTagsSaving(false);
    }
  }

  /**
   * Baixar todos os anexos num ZIP.
   *
   * O backend confere o acesso e o disco e devolve o link de um lote
   * congelado. Com algum anexo "não verificado" no lote, a tela avisa ANTES —
   * a lista do aviso é a mesma do token, então o que foi avisado é o que vem.
   * Abre em aba nova pelo mesmo caminho do download individual.
   */
  async function handleBaixarZip() {
    if (!ticket || zipCarregando) return;
    setZipCarregando(true);
    try {
      const lote = await requestAttachmentsArchive(ticket.id);
      if (lote.nao_verificados.length > 0) {
        setZipAviso(lote);
      } else {
        window.open(lote.url, "_blank");
      }
    } catch (err) {
      toastApiError(err, "Não foi possível preparar o ZIP dos anexos.");
    } finally {
      setZipCarregando(false);
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    try {
      await deleteAttachment(attachmentId);
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      // O visualizador não fica mostrando um anexo que acabou de sair.
      setAnexoAberto((aberto) => (aberto?.id === attachmentId ? null : aberto));
      toast.success("Anexo removido.");
    } catch (err) {
      toastApiError(err, "Não foi possível remover o anexo.");
    }
  }

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }
  if (error || !ticket) {
    return <Alert variant="danger">{error ?? "Ticket não encontrado."}</Alert>;
  }

  const transitions = TICKET_TRANSITIONS[ticket.status] ?? [];
  const transitionOptions = transitions.map((s) => ({ value: s, label: rotuloDeStatus(s) }));
  const assignedTech = ticket.assignee_name ?? (ticket.assignee_id ? "Técnico" : null);
  const slaBreach = ticket.sla_response_breach || ticket.sla_resolve_breach;
  // O fuso da jornada do chamado, resolvido uma vez para a conversa, a aba
  // Anexos e o visualizador: o mesmo anexo não pode ter duas horas na tela.
  const fusoDoChamado = fusoDaConversa(ticket.expediente?.fuso);

  /** O aviso e o campo, iguais nos dois caminhos que resolvem o chamado. */
  const blocoJustificativa = (anunciar: boolean) => (
    <>
      {/* Região viva só quando o aviso CHEGA. Com o modal já aberto com ele,
          o aviso é conteúdo, e anunciá-lo leria a consequência fora de ordem
          (emenda E12, no `Alert`). */}
      <div id="aviso-justificativa-sla">
        <Alert variant="warning" live={anunciar}>
          {avisoDePrazo(prazosVencidos)}
        </Alert>
      </div>
      <Textarea
        ref={campoJustificativa}
        id="justificativa-sla"
        // O aviso entra na descrição do campo. No caminho do 422 o foco vem
        // direto para cá, e região viva inserida já preenchida não tem anúncio
        // garantido: quem chega pelo foco precisa ouvir o porquê. Este
        // `aria-describedby` substitui o do Textarea, então a dica é somada à mão.
        aria-describedby="aviso-justificativa-sla justificativa-sla-dica"
        label="Motivo do atraso *"
        hint="Fica registrada no histórico do chamado. Escreva como se o cliente fosse ler. Até 2.000 caracteres."
        rows={3}
        required
        maxLength={LIMITE_JUSTIFICATIVA}
        value={justificativa}
        onChange={(e) => setJustificativa(e.target.value)}
      />
    </>
  );

  // A extensão de prazo ENTRA na lista do cliente: ela é um compromisso
  // comunicado a ele, e a justificativa foi escrita para ele ler. Nenhum campo
  // interno do chamado vem junto — o que o cliente vê é o que já é dele.
  //
  // O anexo também entra: quem vê o chamado vê todos os anexos dele. Esta
  // lista é só apresentação — quem decide o que o cliente recebe é o backend
  // (`filtra_historico_para`).
  const visibleHistory =
    user?.role === "client"
      ? history.filter((e) =>
          ["created", "status", "sla_extension", CAMPO_ANEXO_ADICIONADO].includes(e.field),
        )
      : history;

  return (
    <div className="flex flex-col gap-4 lg:h-full">
      {/* ── Page Header ──────────────────────────────────────── */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 rounded-2xl border border-borda/40 bg-surface px-5 py-4">
        {/* Breadcrumb + title */}
        <div className="min-w-0">
          {/* Era um `<button onClick={navigate(-1)}>` com a linha inteira
              dentro, então o nome acessível do controle era "Tickets /
              HS-2026-0001" — a página de onde se vem E a página onde se está,
              num controle só. Mesma correção do `TicketFormPage`. */}
          <nav aria-label="Trilha" className="mb-2">
            <ol className="flex items-center gap-1.5 text-xs font-medium">
              <li>
                <Link
                  to="/tickets"
                  className="flex items-center gap-1.5 text-conteudo-muted transition-colors hover:text-conteudo-link"
                >
                  <Icon name="arrowLeft" size={12} strokeWidth={2.5} />
                  Tickets
                </Link>
              </li>
              <li aria-hidden="true" className="text-conteudo-faint">
                /
              </li>
              <li aria-current="page" className="font-mono text-conteudo-muted">
                {ticket.protocol}
              </li>
            </ol>
          </nav>
          <h1 className="text-xl font-extrabold leading-tight text-conteudo-heading">{ticket.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={ticket.status} />
            {ticket.priority ? (
              <PriorityBadge priority={ticket.priority} />
            ) : (
              <SemPrioridade />
            )}
            {ticket.tags.map((tag) => (
              <TagBadge key={tag.id} name={tag.name} color={tag.color} />
            ))}
            {slaBreach && (
              <span className="inline-flex items-center gap-1 rounded-full bg-tint-danger px-2.5 py-0.5 text-xs font-semibold text-on-tint-danger ring-1 ring-inset ring-danger/25">
                <Icon name="warning" size={12} strokeWidth={2} />
                SLA violado
              </span>
            )}
            <SlaChip
              label="Resposta"
              restanteMin={ticket.sla_response_restante_min}
              venceEm={ticket.sla_response_vence_em}
              expediente={ticket.expediente}
              breached={ticket.sla_response_breach}
              respondedAt={ticket.sla_first_response}
              onExpirou={load}
            />
            <SlaChip
              label="Resolução"
              restanteMin={ticket.sla_resolve_restante_min}
              venceEm={ticket.sla_resolve_vence_em}
              expediente={ticket.expediente}
              breached={ticket.sla_resolve_breach}
              onExpirou={load}
            />
          </div>
        </div>

        {/* Quick resolve button in header */}
        {isStaff && !isClosed && (
          <Button
            variant="success"
            onClick={() => setResolveModal(true)}
            icon={<Icon name="check" size={16} strokeWidth={2.5} />}
            className="w-full sm:w-auto"
          >
            Concluir ticket
          </Button>
        )}
      </div>

      {/* ── Body ─────────────────────────────────────────────── */}
      {/* TabBar acima do grid — ambas as colunas começam na mesma altura */}
      <TabBar
        active={activeTab}
        setActive={setActiveTab}
        counts={{ historico: visibleHistory.length, anexos: attachments.length }}
        showKb
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_256px] gap-5 lg:flex-1 lg:min-h-0">
        {/* ── Main column ───────────────────────────────────── */}
        <div className="flex flex-col lg:min-h-0 min-w-0">
          <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {/* ── TAB: Conversa ───────────────────────────────── */}
            {activeTab === "conversa" && (
              <div className="flex flex-col gap-4 lg:h-full">
                {/* Resolution note */}
                {ticket.resolution_note && (
                  <div className="shrink-0 rounded-xl border border-success/30 bg-tint-success">
                    <div className="flex items-center gap-2 border-b border-success/20 px-5 py-3.5">
                      <span className="text-on-tint-success">{<Icon name="check" size={16} strokeWidth={2.5} />}</span>
                      <h2 className="text-sm font-semibold text-on-tint-success">Resolução</h2>
                    </div>
                    <div className="px-5 py-4">
                      <p className="text-sm leading-relaxed text-conteudo whitespace-pre-wrap">
                        {ticket.resolution_note}
                      </p>
                    </div>
                  </div>
                )}

                {/* Janela de reabertura — o cliente precisa ver o prazo sem
                  procurar na lateral, já que o chat está bloqueado */}
                {reopenDeadline && (
                  <div className="shrink-0 flex flex-col gap-3 rounded-xl border border-borda/40 bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-conteudo-muted">
                      {ticket.auto_closed && (
                        <span className="text-conteudo-muted">
                          Fechado automaticamente por falta de manifestação.{" "}
                        </span>
                      )}
                      {withinReopenWindow ? (
                        <>
                          O problema voltou? Este chamado ainda pode ser reaberto até{" "}
                          <strong className="font-semibold text-conteudo">
                            {reopenDeadline.toLocaleDateString("pt-BR")}
                          </strong>
                          .
                        </>
                      ) : (
                        <>
                          O prazo para reabrir terminou em{" "}
                          {reopenDeadline.toLocaleDateString("pt-BR")}. Se o problema voltar, abra
                          um novo chamado.
                        </>
                      )}
                    </p>
                    {canReopen && (
                      <Button size="sm" variant="secondary" onClick={() => setReopenModal(true)}>
                        Reabrir chamado
                      </Button>
                    )}
                  </div>
                )}

                {/* Chat — cresce para preencher o espaço disponível, mas nunca
                  encolhe abaixo do que dá para ler. Com a pesquisa de
                  satisfação aberta, o flex-1 sozinho espremia a conversa a
                  ponto de caber uma única mensagem. */}
                <div className="lg:flex-1 lg:min-h-[340px]">
                  <ChatPanel
                    ticketId={ticket.id}
                    currentUserId={user?.id ?? ""}
                    currentUserRole={user?.role}
                    eventosDeAnexo={eventosDaConversa}
                    onAbrirAnexo={setAnexoAberto}
                    fuso={fusoDoChamado}
                    savedSummary={ticket.ai_conversation_summary}
                    locked={!!isClosed}
                    identificacao={
                      <>
                        <span className="font-mono text-xs text-conteudo-muted">
                          {ticket.protocol}
                        </span>
                        <StatusBadge status={ticket.status} />
                      </>
                    }
                    onStatusChange={(s) =>
                      setTicket((prev) =>
                        prev ? { ...prev, status: s as typeof prev.status } : prev
                      )
                    }
                  />
                </div>

                {/* CSAT */}
                {user?.role === "client" &&
                  (ticket.status === "resolved" || ticket.status === "closed") && (
                    <div className="shrink-0">
                      <SurveyPanel ticketId={ticket.id} />
                    </div>
                  )}
              </div>
            )}

            {/* ── TAB: Base de Conhecimento ───────────────────── */}
            {activeTab === "kb" && <KBSuggestionsPanel ticketId={ticket.id} />}

            {/* ── TAB: Detalhes ────────────────────────────────── */}
            {activeTab === "detalhes" && (
              <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-borda/40 bg-surface">
                  <div className="border-b border-borda/40 px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-conteudo">Informações do chamado</h2>
                  </div>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-1 px-5 py-3 sm:grid-cols-2">
                    <DetailField
                      label="Categoria"
                      value={rotuloDeCategoria(ticket.category)}
                    />
                    <DetailField
                      label="Prioridade"
                      value={
                        ticket.priority
                          ? rotuloDePrioridade(ticket.priority)
                          : "Sem prioridade"
                      }
                    />
                    <DetailField label="Produto" value={ticket.product_name} />
                    <DetailField
                      label={plural(ticket.equipments.length, "Equipamento", "Equipamentos")}
                      value={
                        ticket.equipments.length > 0
                          ? ticket.equipments
                              .map((e) =>
                                e.serial_number ? `${e.name} — ${e.serial_number}` : e.name
                              )
                              .join(", ")
                          : null
                      }
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-borda/40 bg-surface">
                  <div className="border-b border-borda/40 px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-conteudo">Descrição completa</h2>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-sm leading-relaxed text-conteudo whitespace-pre-wrap">
                      {ticket.description}
                    </p>
                  </div>
                </div>

                {/* Observações do solicitante */}
                {(ticket.client_observation || user?.role === "client") && (
                  <div className="rounded-xl border border-borda/40 bg-surface">
                    <div className="flex items-center justify-between border-b border-borda/40 px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-conteudo-muted"><Icon name="user" size={16} strokeWidth={2} /></span>
                        <h2 className="text-sm font-semibold text-conteudo">
                          Observações do solicitante
                        </h2>
                      </div>
                      {user?.role === "client" && !isClosed && !obsEdit && (
                        <button
                          onClick={() => setObsEdit(true)}
                          className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
                        >
                          <Icon name="edit" size={12} strokeWidth={2} />
                          {ticket.client_observation ? "Editar" : "Adicionar"}
                        </button>
                      )}
                    </div>
                    <div className="px-5 py-4">
                      {obsEdit ? (
                        <div className="space-y-3">
                          <Textarea
                            rows={4}
                            placeholder="Informações adicionais…"
                            value={obsValue}
                            onChange={(e) => setObsValue(e.target.value)}
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setObsEdit(false);
                                setObsValue(ticket.client_observation ?? "");
                              }}
                              disabled={obsSaving}
                            >
                              Cancelar
                            </Button>
                            <Button size="sm" onClick={handleSaveObs} loading={obsSaving}>
                              Salvar
                            </Button>
                          </div>
                        </div>
                      ) : ticket.client_observation ? (
                        <p className="text-sm leading-relaxed text-conteudo whitespace-pre-wrap">
                          {ticket.client_observation}
                        </p>
                      ) : (
                        <p className="text-xs italic text-conteudo-muted">
                          Nenhuma observação registrada.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB: Atividade ───────────────────────────────── */}
            {activeTab === "historico" && (
              <div className="rounded-xl border border-borda/40 bg-surface">
                <div className="flex items-center gap-2 border-b border-borda/40 px-5 py-3.5">
                  <span className="text-conteudo-muted"><Icon name="activity" size={16} strokeWidth={2} /></span>
                  <h2 className="text-sm font-semibold text-conteudo">Histórico de atividades</h2>
                </div>
                <div className="px-5 py-5">
                  {visibleHistory.length === 0 ? (
                    <div className="py-10 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-conteudo-muted">
                        <Icon name="activity" size={16} strokeWidth={2} />
                      </div>
                      <p className="text-sm text-conteudo-muted">Sem histórico de atividades.</p>
                    </div>
                  ) : (
                    <div>
                      {visibleHistory.map((entry) => (
                        <ActivityEntry
                          key={entry.id}
                          entry={entry}
                          anexo={attachments.find((a) => a.id === entry.new_value) ?? null}
                          fuso={fusoDoChamado}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── TAB: Anexos ──────────────────────────────────── */}
            {activeTab === "anexos" && (
              <div className="rounded-xl border border-borda/40 bg-surface">
                <div className="flex items-center justify-between border-b border-borda/40 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="text-conteudo-muted"><Icon name="paperclip" size={16} strokeWidth={2} /></span>
                    <h2 className="text-sm font-semibold text-conteudo">
                      Anexos ({attachments.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-4">
                    {/* Desabilitado sem anexo e durante o pedido: o clique
                        repetido pediria dois lotes e duas linhas de auditoria. */}
                    <button
                      onClick={handleBaixarZip}
                      disabled={attachments.length === 0 || zipCarregando}
                      className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:text-conteudo-muted"
                    >
                      <Icon name="download" size={12} strokeWidth={2.5} />
                      {zipCarregando ? "Preparando ZIP…" : "Baixar todos (ZIP)"}
                    </button>
                    {!isClosed && (
                      <button
                        onClick={() => setUploadModal(true)}
                        className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors cursor-pointer"
                      >
                        <Icon name="plus" size={12} strokeWidth={2.5} />
                        Adicionar
                      </button>
                    )}
                  </div>
                </div>
                <div className="p-5">
                  {attachments.length === 0 ? (
                    <div className="py-10 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-conteudo-muted">
                        <Icon name="paperclip" size={16} strokeWidth={2} />
                      </div>
                      <p className="text-sm text-conteudo-muted">Nenhum anexo adicionado.</p>
                      {!isClosed && (
                        <button
                          onClick={() => setUploadModal(true)}
                          className="mt-3 text-xs font-medium text-primary hover:text-primary/80 cursor-pointer transition-colors"
                        >
                          + Adicionar arquivo
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {attachments.map((a) => (
                        <AttachmentItem
                          key={a.id}
                          attachment={a}
                          canDelete={isStaff}
                          onDelete={handleDeleteAttachment}
                          onAbrir={setAnexoAberto}
                          fuso={fusoDoChamado}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {/* flex-1 tab wrapper */}
        </div>

        {/* ── Sidebar ───────────────────────────────────────── */}
        <div className="space-y-4 overflow-y-auto min-h-0 pr-1">
          {/* Ações — a equipe sempre vê; o cliente só quando pode reabrir */}
          {(isStaff || canReopen) && (
            <SidebarSection title="Ações">
              <div className="space-y-2">
                {isStaff && !isClosed && (
                  <SidebarAction
                    icon={<Icon name="check" size={16} strokeWidth={2.5} />}
                    label="Concluir ticket"
                    onClick={() => setResolveModal(true)}
                    variant="primary"
                  />
                )}
                {canReopen && (
                  <SidebarAction
                    icon=<Icon name="refresh" size={16} strokeWidth={2} />
                    label="Reabrir chamado"
                    onClick={() => setReopenModal(true)}
                    variant={isStaff ? "default" : "primary"}
                  />
                )}
                {isStaff && transitions.length > 0 && (
                  <SidebarAction
                    icon=<Icon name="refresh" size={16} strokeWidth={2} />
                    label="Alterar status"
                    onClick={() => setStatusModal(true)}
                    variant="default"
                  />
                )}
                {isStaff && (
                  <SidebarAction
                    icon=<Icon name="userPlus" size={16} strokeWidth={2} />
                    label={ticket.assignee_id ? "Reatribuir" : "Atribuir técnico"}
                    onClick={() => setAssignModal(true)}
                    variant="default"
                  />
                )}
                {/* Telefonia. Só a equipe vê — e o backend recusa cliente
                    com 403 de qualquer forma, porque esconder botão não é
                    autorização. Fica depois de "Atribuir técnico" porque é a
                    ação seguinte na mesma linha de raciocínio: peguei o
                    chamado, agora falo com quem abriu. */}
                {isStaff && situacaoAceitaLigacao && (
                  <SidebarAction
                    icon=<Icon name="phone" size={16} strokeWidth={2} />
                    label={ligando ? "Ligando..." : "Ligar para cliente"}
                    onClick={handleLigarParaCliente}
                    disabled={ligando}
                    title={ligando ? "Aguardando a resposta da telefonia." : undefined}
                    variant="default"
                  />
                )}
                {/* A triagem. Técnico e administrador têm a mesma permissão
                    aqui, e o cliente não vê este botão — quem abre o chamado
                    descreve o problema, quem classifica a urgência é quem
                    atende. */}
                {isStaff && (
                  <SidebarAction
                    icon=<Icon name="warning" size={12} strokeWidth={2} />
                    label={ticket.priority ? "Alterar prioridade" : "Definir prioridade"}
                    onClick={() => {
                      setNewPriority(ticket.priority ?? "");
                      setPriorityModal(true);
                    }}
                    variant="default"
                  />
                )}
                {isStaff && !isClosed && ticket.sla_resolve_due_at && (
                  <SidebarAction
                    icon=<Icon name="clock" size={16} strokeWidth={2} />
                    label="Estender SLA"
                    onClick={() => setExtensaoModal(true)}
                    variant="default"
                  />
                )}
                {isStaff && (
                  <SidebarAction
                    icon=<Icon name="warning" size={12} strokeWidth={2} />
                    label={
                      ticket.ai_enabled ? "Desligar IA neste chamado" : "Religar IA neste chamado"
                    }
                    onClick={handleToggleAi}
                    variant="ghost"
                  />
                )}
                {user?.role === "admin" && (
                  <SidebarAction
                    icon=<Icon name="edit" size={12} strokeWidth={2} />
                    label="Editar ticket"
                    to={`/tickets/${ticket.id}/edit`}
                    variant="ghost"
                  />
                )}
              </div>
            </SidebarSection>
          )}

          {/* Solicitante — antes de Propriedades porque é a primeira
              pergunta de quem abre um chamado alheio: com quem eu falo? */}
          {solicitante && (
            <SidebarSection title="Solicitante">
              <DadoDoSolicitante
                label="Nome"
                valor={solicitante.name}
                vazio="Não informado"
                antes={
                  <Avatar
                    name={solicitante.name}
                    src={solicitante.avatar_url ?? undefined}
                    size="xs"
                    className="shrink-0"
                  />
                }
              />
              <DadoDoSolicitante
                label="Empresa"
                valor={solicitante.company_name}
                vazio="Não informada"
              />
              <DadoDoSolicitante
                label="E-mail"
                valor={solicitante.email}
                vazio="Não informado"
              />
              <DadoDoSolicitante
                label="Telefone"
                valor={formatPhone(solicitante.phone)}
                vazio="Não informado"
                acao={
                  isStaff ? (
                    <button
                      type="button"
                      onClick={abreEdicaoDoTelefone}
                      className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-conteudo-muted hover:bg-surface-elevated hover:text-conteudo transition-colors cursor-pointer"
                    >
                      Editar
                    </button>
                  ) : undefined
                }
              />
            </SidebarSection>
          )}

          {/* Properties */}
          <SidebarSection title="Propriedades">
            <PropRow icon=<Icon name="activity" size={16} strokeWidth={2} /> label="Status">
              <StatusBadge status={ticket.status} />
            </PropRow>
            <PropRow icon=<Icon name="warning" size={12} strokeWidth={2} /> label="Prioridade">
              {ticket.priority ? (
                <PriorityBadge priority={ticket.priority} />
              ) : (
                <SemPrioridade />
              )}
            </PropRow>
            <PropRow icon=<Icon name="user" size={16} strokeWidth={2} /> label="Responsável">
              {assignedTech ? (
                <span className="flex items-center gap-2">
                  {/* O primitivo da casa, com foto quando há e iniciais quando
                      não há ou o link falha. A foto só vale se for DESTE
                      responsável — ver `fotoDoResponsavel`. */}
                  <Avatar
                    name={assignedTech}
                    src={
                      fotoDoResponsavel?.id === ticket.assignee_id
                        ? (fotoDoResponsavel.url ?? undefined)
                        : undefined
                    }
                    size="xs"
                    className="shrink-0"
                  />
                  {assignedTech}
                </span>
              ) : (
                <span className="text-conteudo-muted font-normal italic text-xs">Não atribuído</span>
              )}
            </PropRow>
            <PropRow icon=<Icon name="folder" size={16} strokeWidth={2} /> label="Categoria">
              {rotuloDeCategoria(ticket.category)}
            </PropRow>
            <PropRow icon=<Icon name="box" size={16} strokeWidth={1.75} /> label="Produto">
              {ticket.product_name ?? (
                <span className="text-conteudo-muted font-normal italic text-xs">Não informado</span>
              )}
            </PropRow>
            <PropRow
              icon=<Icon name="cpu" size={16} strokeWidth={1.75} />
              label={plural(ticket.equipments.length, "Equipamento", "Equipamentos")}
            >
              {ticket.equipments.length > 0 ? (
                <div className="space-y-1.5">
                  {ticket.equipments.map((e) => (
                    <div key={e.id}>
                      <span className="block break-words">{e.name}</span>
                      {e.serial_number && (
                        <span className="block font-mono text-xs text-conteudo-muted">
                          {e.serial_number}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-conteudo-muted font-normal italic text-xs">Não informado</span>
              )}
            </PropRow>
            <PropRow icon=<Icon name="calendar" size={16} strokeWidth={2} /> label="Criado em">
              {new Date(ticket.created_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </PropRow>
            {ticket.closed_at && (
              <PropRow icon={<Icon name="check" size={16} strokeWidth={2.5} />} label="Fechado em">
                {new Date(ticket.closed_at).toLocaleString("pt-BR")}
              </PropRow>
            )}
          </SidebarSection>

          {/* SLA status */}
          {(ticket.sla_response_due_at || ticket.sla_resolve_due_at) && (
            <SidebarSection title="SLA" defaultOpen={slaBreach}>
              <div className="space-y-2">
                {/* O indicativo é para TODO MUNDO, inclusive o cliente: ele
                    explica por que o prazo na tela não é o da prioridade. */}
                {ticket.sla_resolve_extension_total_min > 0 && (
                  <p className="text-[11px] font-semibold text-conteudo-muted">
                    SLA estendido ·{" "}
                    {rotuloDaExtensao(ticket.sla_resolve_extension_total_min)}
                  </p>
                )}
                {ticket.sla_response_due_at && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-conteudo-muted">Resposta</span>
                    <SlaChip
                      label=""
                      restanteMin={ticket.sla_response_restante_min}
                      venceEm={ticket.sla_response_vence_em}
                      expediente={ticket.expediente}
                      breached={ticket.sla_response_breach}
                      respondedAt={ticket.sla_first_response}
                    />
                  </div>
                )}
                {ticket.sla_resolve_due_at && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-conteudo-muted">Resolução</span>
                    <SlaChip
                      label=""
                      restanteMin={ticket.sla_resolve_restante_min}
                      venceEm={ticket.sla_resolve_vence_em}
                      expediente={ticket.expediente}
                      breached={ticket.sla_resolve_breach}
                    />
                  </div>
                )}
              </div>
            </SidebarSection>
          )}

          {/* Tags */}
          {(ticket.tags.length > 0 || isStaff) && (
            <SidebarSection
              title="Etiquetas"
              icon=<Icon name="tag" size={12} strokeWidth={2} />
              action={
                isStaff && !tagsEdit ? (
                  <button
                    onClick={openTagsEdit}
                    className="flex items-center gap-1 text-[10px] font-semibold text-primary hover:text-primary/80 cursor-pointer transition-colors"
                  >
                    <Icon name="edit" size={12} strokeWidth={2} />
                    {ticket.tags.length > 0 ? "Editar" : "Adicionar"}
                  </button>
                ) : undefined
              }
            >
              {tagsEdit ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.map((tag) => {
                      const sel = selectedTagIds.has(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          title={tag.name}
                          aria-pressed={sel}
                          onClick={() =>
                            setSelectedTagIds((prev) => {
                              const n = new Set(prev);
                              if (n.has(tag.id)) n.delete(tag.id);
                              else n.add(tag.id);
                              return n;
                            })
                          }
                          className={cn(
                            "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1",
                            "text-xs font-semibold transition-all cursor-pointer",
                            sel ? "shadow-sm" : "hover:brightness-125"
                          )}
                          // Selecionada usa a cor cheia; o texto acompanha o contraste
                          style={
                            sel
                              ? {
                                  backgroundColor: tag.color,
                                  borderColor: tag.color,
                                  color: readableTextColor(tag.color),
                                }
                              : {
                                  backgroundColor: `${tag.color}1a`,
                                  borderColor: `${tag.color}66`,
                                  color: tag.color,
                                }
                          }
                        >
                          {sel && (
                            <span aria-hidden="true" className="text-[10px] leading-none">
                              ✓
                            </span>
                          )}
                          <span className="truncate">{tag.name}</span>
                        </button>
                      );
                    })}
                    {allTags.length === 0 && (
                      <p className="text-xs text-conteudo-muted">Nenhuma etiqueta cadastrada.</p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setTagsEdit(false)}
                      disabled={tagsSaving}
                    >
                      Cancelar
                    </Button>
                    <Button size="sm" onClick={handleSaveTags} loading={tagsSaving}>
                      Salvar
                    </Button>
                  </div>
                </div>
              ) : ticket.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {ticket.tags.map((tag) => (
                    <TagBadge key={tag.id} name={tag.name} color={tag.color} />
                  ))}
                </div>
              ) : (
                <p className="text-xs italic text-conteudo-muted">Nenhuma etiqueta.</p>
              )}
            </SidebarSection>
          )}

          {/* Internal notes */}
          {isStaff && (
            <SidebarSection
              title="Notas internas"
              icon=<Icon name="lock" size={12} strokeWidth={2} />
              accent="amber"
              action={
                <button
                  onClick={() => setShowAddNote(true)}
                  className="flex items-center gap-1 text-[10px] font-semibold text-on-tint-warning hover:text-on-tint-warning cursor-pointer transition-colors"
                >
                  <Icon name="edit" size={12} strokeWidth={2} />
                  Adicionar
                </button>
              }
            >
              {ticketNotes.length === 0 ? (
                <p className="text-xs italic text-on-tint-warning">Nenhuma nota registrada.</p>
              ) : (
                <ul className="space-y-2">
                  {ticketNotes.map((n) => (
                    <li
                      key={n.id}
                      className="group relative rounded-lg border border-warning/20 bg-tint-warning p-3 cursor-pointer hover:border-warning/40 transition-colors"
                      onClick={() => setViewNote(n)}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-semibold text-on-tint-warning truncate">
                          {n.author_name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-on-tint-warning">
                            {new Date(n.created_at).toLocaleDateString("pt-BR", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "2-digit",
                            })}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteNoteTarget(n);
                            }}
                            disabled={noteDeleting === n.id}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-on-tint-warning hover:text-on-tint-danger transition-all cursor-pointer"
                          >
                            {noteDeleting === n.id ? (
                              <Spinner size="sm" />
                            ) : (
                              <Icon name="trash" size={14} strokeWidth={2} />
                            )}
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-on-tint-warning line-clamp-2 whitespace-pre-wrap">
                        {n.content}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </SidebarSection>
          )}
        </div>
      </div>

      {/* ── Modals ───────────────────────────────────────────── */}

      {/* Add note */}
      <Modal
        open={showAddNote}
        onClose={() => {
          setShowAddNote(false);
          setNewNoteContent("");
        }}
        title="Nova nota interna"
      >
        <div className="space-y-4">
          <Textarea
            rows={5}
            placeholder="Observações internas, diagnósticos, próximos passos…"
            value={newNoteContent}
            onChange={(e) => setNewNoteContent(e.target.value)}
          />
          <ModalFooter>
            <Button
              variant="secondary"
              onClick={() => {
                setShowAddNote(false);
                setNewNoteContent("");
              }}
            >
              Cancelar
            </Button>
            <Button onClick={handleAddNote} loading={noteSaving} disabled={!newNoteContent.trim()}>
              Salvar nota
            </Button>
          </ModalFooter>
        </div>
      </Modal>

      {/* View note */}
      {viewNote && (
        <Modal open onClose={() => setViewNote(null)} title="Nota interna" size="lg">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-on-tint-warning">
              <span className="font-semibold">{viewNote.author_name}</span>
              <span>{new Date(viewNote.created_at).toLocaleString("pt-BR")}</span>
            </div>
            <p className="text-sm text-on-tint-warning whitespace-pre-wrap leading-relaxed min-h-[80px]">
              {viewNote.content}
            </p>
            <ModalFooter>
              <Button
                variant="ghost"
                size="sm"
                className="text-on-tint-danger hover:bg-tint-danger"
                loading={noteDeleting === viewNote.id}
                onClick={() => {
                  setDeleteNoteTarget(viewNote);
                  setViewNote(null);
                }}
              >
                Deletar
              </Button>
              <Button onClick={() => setViewNote(null)}>Fechar</Button>
            </ModalFooter>
          </div>
        </Modal>
      )}

      {/* Confirmação de exclusão da nota — forma da frota (D9.3). */}
      {deleteNoteTarget && (
        <Modal
          open
          onClose={() => setDeleteNoteTarget(null)}
          size="sm"
          title="Excluir nota interna"
        >
          <p className="text-sm text-conteudo-muted">
            Tem certeza que deseja excluir a nota de{" "}
            <span className="font-medium text-conteudo">
              {deleteNoteTarget.author_name}
            </span>
            ? A nota será removida do chamado, e esta ação não pode ser desfeita.
          </p>
          <ModalFooter>
            <Button
              variant="secondary"
              onClick={() => setDeleteNoteTarget(null)}
              disabled={noteDeleting === deleteNoteTarget.id}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => handleDeleteNote(deleteNoteTarget)}
              loading={noteDeleting === deleteNoteTarget.id}
            >
              Excluir
            </Button>
          </ModalFooter>
        </Modal>
      )}

      <Modal
        open={statusModal}
        onClose={() => {
          // Fechar com a resposta a caminho engoliria um 422: ele chegaria com
          // o modal fechado, sem toast e sem campo. O Cancelar já trava no
          // loading; o X e o Esc passam a travar também. (O fundo também
          // travava até 15/09/2026 — hoje ele não fecha modal nenhuma.)
          if (statusLoading) return;
          setStatusModal(false);
          setNewStatus("");
          setStatusComment("");
          limparJustificativa();
        }}
        title="Alterar status"
      >
        <div className="space-y-4">
          <SelectMenu
            label="Novo status"
            options={transitionOptions}
            placeholder="Selecione"
            value={newStatus}
            onChange={(v) => setNewStatus(v)}
            disabled={statusLoading}
          />
          {newStatus === "resolved" && exigeJustificativa && blocoJustificativa(true)}
          <Textarea
            label="Comentário (opcional)"
            // Com o "Motivo do atraso" logo acima, "motivo" aqui induziria a
            // escrever a justificativa no lugar errado. E este comentário o
            // cliente VÊ no histórico dele; a justificativa, a tela dele não mostra.
            placeholder={
              newStatus === "resolved" && exigeJustificativa
                ? "Observação que o cliente verá no histórico…"
                : "Motivo da alteração…"
            }
            rows={3}
            value={statusComment}
            onChange={(e) => setStatusComment(e.target.value)}
          />
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => {
              setStatusModal(false);
              limparJustificativa();
            }}
            disabled={statusLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleStatusChange}
            loading={statusLoading}
            disabled={!newStatus || (newStatus === "resolved" && faltaJustificativa)}
          >
            Confirmar
          </Button>
        </ModalFooter>
      </Modal>

      {/* Prontidão do Webphone — orientação, não detecção.

          O HelpHS NÃO sabe se o ramal está online: a API4COM não publica
          endpoint de presença, e a extensão do Chrome não expõe API para a
          página (medido na Fase 2C.6). Por isso o texto pede uma ação e
          devolve a decisão para quem sabe — a pessoa que enxerga o círculo
          verde na extensão. Nada aqui afirma estado.

          Só na primeira ligação da sessão do navegador. */}
      <Modal
        open={webphoneModal}
        onClose={() => setWebphoneModal(false)}
        title="Antes de ligar"
        size="sm"
      >
        <div className="space-y-4">
          <Alert variant="info">
            Abra a extensão <strong>Webphone API4COM</strong> e aguarde o ramal
            ficar online. Depois, continue com a ligação.
          </Alert>
          <p className="text-sm text-conteudo-muted">
            A ligação toca primeiro no seu Webphone e só então disca para o
            cliente. Com o ramal desconectado, a tentativa costuma ser recusada
            pela operadora.
          </p>
          <p className="text-xs text-conteudo-muted">
            Este aviso aparece uma vez por sessão do navegador.
          </p>
        </div>
        <ModalFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setWebphoneModal(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={confirmaOrientacaoELiga}
            disabled={ligando}
          >
            Já está conectado — ligar
          </Button>
        </ModalFooter>
      </Modal>

      {/* Telefone do solicitante — modal próprio, e não o formulário de
          usuário inteiro.

          Reaproveitar aquele traria nome, papel, departamento e ramal para uma
          tela cujo assunto é o chamado, e o corpo salvo carregaria campos que
          ninguém editou. Aqui o pedido tem UM campo, que é também o que torna
          a permissão do técnico legível: ele não muda papel nem ramal, e a
          requisição que ele emite não contém nenhum dos dois. */}
      <Modal
        open={telefoneModal}
        onClose={() => setTelefoneModal(false)}
        title="Editar telefone do solicitante"
      >
        <div className="space-y-4">
          <Input
            label="Telefone"
            type="tel"
            autoFocus
            placeholder={PLACEHOLDER_TELEFONE}
            value={telefoneValor}
            error={telefoneErro ?? undefined}
            onChange={(e) => {
              setTelefoneValor(maskPhoneInput(e.target.value));
              setTelefoneErro(null);
            }}
          />
          <p className="text-xs text-conteudo-muted">
            Altera o cadastro de {solicitante?.name}. É este número que a
            telefonia usa para ligar.
          </p>
        </div>
        <ModalFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setTelefoneModal(false)}
            disabled={telefoneSalvando}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={salvaTelefoneDoSolicitante}
            loading={telefoneSalvando}
          >
            Salvar
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={extensaoModal}
        onClose={() => setExtensaoModal(false)}
        title="Estender SLA de resolução"
      >
        <div className="space-y-4">
          <SelectMenu
            label="Prazo adicional"
            options={OPCOES_DE_EXTENSAO}
            placeholder="Selecione o prazo"
            value={extensaoDias}
            onChange={(v) => carregaPreview(v)}
            disabled={extensaoLoading}
          />

          {/* De → para, com o novo prazo vindo do BACKEND. A tela não
              recalcula prazo: dia útil, jornada e feriado são do motor. */}
          {(extensaoPreview || previewLoading) && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-borda/40 bg-surface-elevated px-3 py-2.5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-conteudo-muted">
                  Prazo atual
                </p>
                <p className="text-sm text-conteudo">
                  {previewLoading || !extensaoPreview?.prazo_atual
                    ? "—"
                    : formataPrazoDaAtividade(extensaoPreview.prazo_atual)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-conteudo-muted">
                  Novo prazo
                </p>
                <p className="text-sm font-semibold text-conteudo">
                  {previewLoading || !extensaoPreview?.novo_prazo
                    ? "—"
                    : formataPrazoDaAtividade(extensaoPreview.novo_prazo)}
                </p>
              </div>
            </div>
          )}

          <Textarea
            label="Justificativa ao cliente *"
            hint="Esta justificativa ficará visível para o cliente. Até 2.000 caracteres."
            rows={3}
            required
            maxLength={LIMITE_JUSTIFICATIVA}
            value={extensaoJustificativa}
            onChange={(e) => setExtensaoJustificativa(e.target.value)}
          />
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => setExtensaoModal(false)}
            disabled={extensaoLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleExtendSla}
            loading={extensaoLoading}
            disabled={!extensaoDias || !extensaoJustificativa.trim()}
          >
            Estender prazo
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={priorityModal}
        onClose={() => {
          setPriorityModal(false);
        }}
        title={ticket.priority ? "Alterar prioridade" : "Definir prioridade"}
      >
        <div className="space-y-4">
          <SelectMenu
            label="Prioridade"
            options={PRIORIDADES.map((p) => ({
              value: p,
              label: PRIORIDADE[p].rotulo,
            }))}
            placeholder="Selecione a prioridade"
            value={newPriority}
            onChange={(v) => setNewPriority(v)}
            disabled={priorityLoading}
          />
          <p className="text-xs leading-snug text-conteudo-muted">
            O prazo de SLA é calculado a partir da abertura do chamado, não
            deste momento.
          </p>
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => setPriorityModal(false)}
            disabled={priorityLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handlePriorityChange}
            loading={priorityLoading}
            disabled={!newPriority || newPriority === ticket.priority}
          >
            Salvar
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={assignModal}
        onClose={() => {
          setAssignModal(false);
        }}
        title={ticket.assignee_id ? "Reatribuir ticket" : "Atribuir técnico"}
      >
        <div className="space-y-4">
          {user?.role === "admin" ? (
            <SelectMenu
              label="Técnico"
              options={technicians.map((t) => ({ value: t.id, label: t.name }))}
              placeholder="Selecione um técnico"
              value={newAssignee}
              onChange={(v) => setNewAssignee(v)}
            />
          ) : (
            <p className="text-sm text-conteudo">Deseja assumir este ticket para você?</p>
          )}
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => setAssignModal(false)}
            disabled={assignLoading}
          >
            Cancelar
          </Button>
          {user?.role === "admin" ? (
            <Button
              onClick={() => handleAssign(newAssignee || null)}
              loading={assignLoading}
              disabled={!newAssignee}
            >
              Atribuir
            </Button>
          ) : (
            <Button onClick={() => handleAssign(user!.id)} loading={assignLoading}>
              Assumir ticket
            </Button>
          )}
        </ModalFooter>
      </Modal>

      <AttachmentPreviewModal
        anexo={anexoAberto}
        onClose={() => setAnexoAberto(null)}
        fuso={fusoDoChamado}
      />

      <Modal
        open={zipAviso !== null}
        onClose={() => setZipAviso(null)}
        title="Baixar anexos não verificados?"
      >
        <p className="text-sm text-conteudo">
          {zipAviso && zipAviso.nao_verificados.length === 1
            ? "Um arquivo deste ZIP foi gravado com o antivírus indisponível e não foi examinado:"
            : "Estes arquivos do ZIP foram gravados com o antivírus indisponível e não foram examinados:"}
        </p>
        <ul className="mt-2 space-y-1 text-sm text-conteudo">
          {zipAviso?.nao_verificados.map((a) => (
            <li key={a.id} className="flex items-center gap-2">
              <Badge variant="warning">não verificado</Badge>
              <span className="truncate">{a.original_name}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-conteudo-muted">
          Dentro do ZIP o aviso não aparece. Abra esses arquivos com cuidado.
        </p>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setZipAviso(null)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (zipAviso) window.open(zipAviso.url, "_blank");
              setZipAviso(null);
            }}
            icon={<Icon name="download" size={14} strokeWidth={2} />}
          >
            Baixar mesmo assim
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={uploadModal}
        onClose={() => {
          setUploadModal(false);
          setUploadFiles([]);
        }}
        title="Adicionar anexos"
      >
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) setUploadFiles(Array.from(e.target.files));
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-borda/60 bg-surface-elevated/30 py-10 text-sm text-conteudo-muted hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-all cursor-pointer"
          >
            <Icon name="paperclip" size={16} strokeWidth={2} />
            <span>Clique para selecionar arquivos</span>
          </button>
          {uploadFiles.length > 0 && (
            <ul className="space-y-1">
              {uploadFiles.map((f, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 rounded-lg bg-surface-elevated px-3 py-2 text-sm text-conteudo"
                >
                  <span className="text-conteudo-muted"><Icon name="paperclip" size={16} strokeWidth={2} /></span>
                  {f.name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => setUploadModal(false)}
            disabled={uploadLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleUpload}
            loading={uploadLoading}
            disabled={uploadFiles.length === 0}
          >
            Enviar
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={reopenModal}
        onClose={() => {
          setReopenModal(false);
          setReopenReason("");
        }}
        title="Reabrir chamado"
      >
        <div className="space-y-4">
          <p className="text-sm text-conteudo-muted">
            O chamado volta para atendimento e o chat é liberado de novo. Conte o que continuou
            errado para o técnico saber por onde retomar.
          </p>
          <Textarea
            label="Motivo da reabertura"
            placeholder="Ex.: o aparelho voltou a travar depois de dois dias…"
            rows={4}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
          />
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => setReopenModal(false)}
            disabled={reopenLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleReopen}
            loading={reopenLoading}
            disabled={reopenReason.trim().length < 5}
          >
            Reabrir chamado
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={resolveModal}
        onClose={() => {
          // Mesma trava do Alterar status: sem ela, um 422 que chegasse com o
          // modal fechado sumiria sem toast e sem campo.
          if (resolveLoading) return;
          setResolveModal(false);
          setResolveNote("");
          limparJustificativa();
        }}
        title="Concluir ticket"
      >
        <div className="space-y-4">
          <p className="text-sm text-conteudo-muted">
            Descreva como o problema foi resolvido. O chat será bloqueado e o cliente receberá uma
            notificação para avaliar o atendimento. Se ninguém se manifestar, o chamado é fechado
            sozinho depois do prazo.
          </p>
          <Textarea
            label="Nota de resolução"
            placeholder="Descreva a solução aplicada…"
            rows={5}
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
          />
          {exigeJustificativa && blocoJustificativa(prazosDo422 !== null)}
        </div>
        <ModalFooter>
          <Button
            variant="secondary"
            onClick={() => {
              setResolveModal(false);
              limparJustificativa();
            }}
            disabled={resolveLoading}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleResolve}
            loading={resolveLoading}
            disabled={!resolveNote.trim() || faltaJustificativa}
          >
            Confirmar conclusão
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
