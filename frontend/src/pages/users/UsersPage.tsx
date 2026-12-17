import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Modal,
  ModalFooter,
  Pagination,
  SelectMenu,
  Spinner,
  Textarea,
} from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import { getApiError } from "../../lib/apiError";
import { toastApiError } from "../../lib/toastError";
import {
  ERRO_TELEFONE,
  PLACEHOLDER_TELEFONE,
  isValidPhone,
  maskPhoneInput,
  toE164,
} from "../../lib/telefone";
import { cn } from "../../lib/utils";
import {
  OPCOES_DE_PAPEL,
  rotuloDePapel,
  varianteDePapel,
} from "../../lib/papel";
import {
  createUser,
  deleteUser,
  getUsers,
  removeUserAvatar,
  setUserStatus,
  updateUser,
  type UserStatus,
  type UserSummary,
  type UserUpdatePayload,
} from "../../services/userService";

// ── Constants ─────────────────────────────────────────────────

const PAGE_SIZE = 10;

/**
 * O papel do usuário: rótulo e variante do selo, numa tabela só.
 *
 * Aqui ele morava em **quatro** constantes do próprio arquivo — `ROLE_LABEL`,
 * `ROLE_BADGE`, `ROLE_OPTIONS` e `FILTER_ROLE_OPTIONS`, sendo as duas últimas
 * idênticas linha a linha. As quatro viram esta.
 *
 * ⚠️ **A casa dela não é aqui.** A mesma tabela existe em
 * `layout/Topbar.tsx`, `profile/ProfilePage.tsx` e `kb/KBArticlePage.tsx` — e
 * as quatro já divergem: a da KB diz "Admin" onde as outras dizem
 * "Administrador". É o mesmo defeito que `lib/status.ts` e `lib/prioridade.ts`
 * consertaram para chamado, e o conserto tem o mesmo formato: um `lib/papel.ts`
 * consumido pelos quatro. Criar esse módulo é escrita em `src/lib`, fora do
 * escopo da migração de UMA tela — então o que dá para fazer daqui é reduzir
 * quatro cópias locais a uma, e relatar. **Não** inventar um quinto mapa.
 *
 * O `as const` faz `variante` inferir os literais do `Badge` em vez de
 * `string`: acrescentar um papel com variante que não existe para de compilar.
 */
/* O módulo existe agora: `lib/papel.ts`. Este agente reduziu quatro cópias a
 * uma e relatou em vez de criar a quinta — e foi o relato dele que produziu o
 * módulo. A tabela, as opções e os dois acessores vêm de lá. */



/**
 * O estado da CONTA — que não é o status do chamado.
 *
 * Por isso ele não sai de `lib/status.ts`: aquele módulo é dos sete estados de
 * um chamado, e `active`/`inactive`/`anonymized` são outra coisa. Os valores
 * são os de `USER_STATUSES`, no `userService`, que o teste do serviço compara
 * com o enum do backend.
 *
 * As três colunas eram três mapas separados (`STATUS_LABEL`, `STATUS_DOT`,
 * `STATUS_PILL`) com trinta e uma classes de paleta crua e oito `dark:` para
 * inverter à mão o que o token inverte sozinho.
 *
 * **Classes por extenso, nunca por concatenação.** O Tailwind gera utilitário
 * varrendo o texto do arquivo: `"bg-tint-" + estado` some da varredura, a regra
 * não nasce, a pílula fica sem fundo, e não há erro nem aviso.
 *
 * O hover é de BORDA e não de fundo porque `--tint-*` já carrega alfa de 15% no
 * próprio token (regra (a) do D8-a): `hover:bg-tint-success/30` multiplicaria
 * 0,15 × 0,30 e daria um realce praticamente invisível.
 */
const ESTADO_DA_CONTA: Record<
  UserStatus,
  { rotulo: string; pilula: string; ponto: string }
> = {
  active: {
    rotulo: "Ativo",
    pilula:
      "border-success/30 bg-tint-success text-on-tint-success hover:border-success/60",
    ponto: "bg-fill-success",
  },
  inactive: {
    rotulo: "Inativo",
    pilula:
      "border-borda bg-tint-neutral text-on-tint-neutral hover:border-borda-strong",
    ponto: "bg-borda-control",
  },
  // Anonimizado pinta igual a inativo, e é deliberado: quem carrega a
  // diferença é a PALAVRA, não a cor. Duas faixas de cinza a distinguiriam
  // para quem enxerga e para mais ninguém — e o que o estado tem de próprio
  // (não dá para alternar) já está no botão desabilitado.
  anonymized: {
    rotulo: "Anonimizado",
    pilula: "border-borda bg-tint-neutral text-on-tint-neutral cursor-default",
    ponto: "bg-borda-control",
  },
};

/** Recuo para o neutro com o valor cru no rótulo — o dado vem da rede. */
function estadoDaConta(status: string) {
  return (
    ESTADO_DA_CONTA[status as UserStatus] ?? {
      ...ESTADO_DA_CONTA.inactive,
      rotulo: status,
    }
  );
}

/**
 * Subconjunto deliberado: filtrar por anonimizado não é uso de tela.
 *
 * E a lista curta tem história: "suspended" já morou no `userService` sem
 * nunca ter existido no banco, e a opção que ele gerava derrubava a lista com
 * 422 — o FastAPI recusa na validação do Query, antes do handler. Por isso os
 * valores saem de `UserStatus` e os rótulos da tabela acima: um estado
 * inventado não compila, e um rótulo divergente não tem onde nascer.
 */
const FILTER_STATUS_OPTIONS: { value: UserStatus; label: string }[] = [
  { value: "active", label: ESTADO_DA_CONTA.active.rotulo },
  { value: "inactive", label: ESTADO_DA_CONTA.inactive.rotulo },
];

// ── Validation ─────────────────────────────────────────────────

/**
 * Telefone preenchido precisa ser válido — em QUALQUER papel. Vazio é tratado
 * pela obrigatoriedade condicional abaixo, não aqui: recusar vazio no campo
 * impediria técnico e admin de ficarem sem telefone, que sempre foi permitido.
 */
function exigeFormatoDeTelefone(
  valor: string | undefined,
  ctx: z.RefinementCtx,
): void {
  if (valor && valor.trim() && !isValidPhone(valor)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: ERRO_TELEFONE });
  }
}

const createSchema = z
  .object({
    name: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
    email: z.string().email("E-mail inválido"),
    password: z
      .string()
      .min(8, "Senha deve ter ao menos 8 caracteres")
      .regex(/[A-Z]/, "Deve conter ao menos uma letra maiúscula")
      .regex(/[0-9]/, "Deve conter ao menos um número"),
    role: z.enum(["admin", "technician", "client"]),
    phone: z.string().optional(),
    department: z.string().optional(),
  })
  .superRefine((valores, ctx) => {
    exigeFormatoDeTelefone(valores.phone, ctx);
    // Conta criada aqui nasce ATIVA (o router fixa `status=active`), então
    // criar cliente é sempre a transição que exige telefone.
    if (valores.role === "client" && !valores.phone?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Telefone é obrigatório para cliente.",
      });
    }
  });

/**
 * O schema de edição depende do usuário que está sendo editado — por isso é
 * fábrica, e não constante.
 *
 * Ele espelha as DUAS proibições do backend, e só elas: não pode REMOVER o
 * telefone de um cliente ativo, e não pode VIRAR cliente sem telefone. Um
 * cliente legado que já estava sem telefone continua podendo salvar o nome —
 * eram 14 contas assim em produção em 18/09/2026, e uma exigência genérica
 * aqui as deixaria presas na própria tela.
 */
function criaEditSchema(user: UserSummary) {
  const tinhaTelefone = Boolean(user.phone && user.phone.trim());
  const eraCliente = user.role === "client";
  return z
    .object({
      name: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
      role: z.enum(["admin", "technician", "client"]),
      phone: z.string().optional(),
      department: z.string().optional(),
      // String, nunca número: o fornecedor declara o ramal como identificador
      // textual, e `0700` não pode virar 700. O limite espelha o
      // `String(20)` da coluna — validar formato aqui inventaria uma regra
      // que o backend não tem.
      api4com_extension: z.string().max(20, "No máximo 20 caracteres").optional(),
    })
    .superRefine((valores, ctx) => {
      exigeFormatoDeTelefone(valores.phone, ctx);
      if (valores.role !== "client" || valores.phone?.trim()) return;
      if (tinhaTelefone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: "Não é possível remover o telefone de um cliente ativo.",
        });
      } else if (!eraCliente) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: "Telefone é obrigatório para cliente.",
        });
      }
      // Sem telefone antes e já era cliente: legado intocado, passa.
    });
}

type CreateValues = z.infer<typeof createSchema>;
type EditValues = z.infer<ReturnType<typeof criaEditSchema>>;

// ── StatusPill ────────────────────────────────────────────────

function StatusPill({
  user,
  onToggled,
  podeGerir,
}: {
  user: UserSummary;
  onToggled: (u: UserSummary) => void;
  /** Falso quando quem vê a tela não gere esta conta (F1-A): a pílula só diz o estado. */
  podeGerir: boolean;
}) {
  const [loading, setLoading] = useState(false);

  async function toggle() {
    if (!canToggle) return;
    setLoading(true);
    try {
      const next = user.status === "active" ? "inactive" : "active";
      const updated = await setUserStatus(user.id, next);
      onToggled(updated);
    } catch (err) {
      // 403 da hierarquia ou 409 do último admin ativo: sem o aviso, a pílula
      // só voltava ao normal e parecia que nada tinha sido pedido.
      toastApiError(err, "Não foi possível alterar a situação da conta.");
    } finally {
      setLoading(false);
    }
  }

  const canToggle =
    podeGerir && (user.status === "active" || user.status === "inactive");
  const estado = estadoDaConta(user.status);

  return (
    <button
      // `type="button"` porque a pílula aparece dentro de blocos que um dia
      // podem virar formulário: o padrão do HTML dentro de `<form>` é
      // `submit`, e um clique aqui gravaria a página inteira.
      type="button"
      onClick={toggle}
      disabled={!canToggle || loading}
      title={
        canToggle
          ? user.status === "active"
            ? "Clique para desativar"
            : "Clique para ativar"
          : undefined
      }
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border",
        "text-xs font-medium transition-colors shrink-0",
        // O foco não estava fraco, estava ausente — o mesmo defeito da E9.
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
        estado.pilula,
        canToggle && "cursor-pointer",
      )}
    >
      {loading ? (
        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      ) : (
        <span
          className={cn("w-1.5 h-1.5 rounded-full shrink-0", estado.ponto)}
        />
      )}
      {estado.rotulo}
    </button>
  );
}

// ── UserPreviewCard ───────────────────────────────────────────

function UserPreviewCard({ user }: { user: UserSummary }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-borda bg-surface-elevated px-4 py-3">
      <Avatar name={user.name} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-conteudo-heading truncate">
          {user.name}
        </p>
        <p className="text-xs text-conteudo-muted truncate">{user.email}</p>
      </div>
      <Badge variant={varianteDePapel(user.role)} className="shrink-0">
        {rotuloDePapel(user.role)}
      </Badge>
    </div>
  );
}

// ── CreateModal ───────────────────────────────────────────────

function CreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (u: UserSummary) => void }) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { role: "client" },
  });
  // O asterisco acompanha o papel escolhido: o `createSchema` exige telefone
  // de cliente, e só de cliente. Sem ele, o campo parecia opcional e a recusa
  // só aparecia depois do clique em "Criar usuário".
  const telefoneObrigatorio = form.watch("role") === "client";

  async function handleSubmit(values: CreateValues) {
    setSubmitError(null);
    try {
      const user = await createUser({
        ...values,
        // Sem `lgpd_consent`: a conta nasce sem consentimento e só o próprio
        // titular o concede, pela ação do perfil ou pela tela de re-aceite
        // (#2751, opção B).
        phone: toE164(values.phone) ?? undefined,
        department: values.department || undefined,
      });
      onSaved(user);
    } catch (err: unknown) {
      // Antes só o e-mail duplicado tinha texto próprio e todo o resto virava
      // "Tente novamente" — inclusive o 422, que diz exatamente qual campo
      // está errado. O tradutor central já cobre os quatro formatos.
      setSubmitError(getApiError(err, "Erro ao criar usuário. Tente novamente."));
    }
  }

  return (
    <Modal open onClose={onClose} title="Novo usuário">
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        {submitError && <Alert variant="danger">{submitError}</Alert>}
        <Input
          label="Nome *"
          autoFocus
          error={form.formState.errors.name?.message}
          {...form.register("name")}
        />
        {/* E-mail e senha juntos parecem um login, e o gerenciador de senhas
            enchia o modal com a conta de quem está logado (AUTH-AUTOFILL-01).
            `new-password` diz que a senha é de uma conta nova; o e-mail é de
            outra pessoa. */}
        <Input
          label="E-mail *"
          type="email"
          autoComplete="off"
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <Input
          label="Senha *"
          type="password"
          autoComplete="new-password"
          placeholder="Mín. 8 caracteres, 1 maiúscula, 1 número"
          error={form.formState.errors.password?.message}
          {...form.register("password")}
        />
        {/* `Controller`, e não o espalhamento do `register`: o `SelectMenu`
            entrega o VALOR ao `onChange`, e o `register` devolve um punhado de
            props que só um campo nativo sabe receber. O `ref` precisa alcançar
            o gatilho — é por ele que o `shouldFocusError` foca o campo
            recusado. E o valor precisa chegar ao formulário porque o papel
            COMANDA a validação do telefone no `superRefine` acima: cliente
            sem telefone é recusado, admin sem telefone passa. */}
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <SelectMenu
              label="Perfil *"
              options={OPCOES_DE_PAPEL}
              error={form.formState.errors.role?.message}
              value={field.value ?? ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={telefoneObrigatorio ? "Telefone *" : "Telefone"}
            type="tel"
            placeholder={PLACEHOLDER_TELEFONE}
            error={form.formState.errors.phone?.message}
            {...form.register("phone", {
              onChange: (e) => {
                e.target.value = maskPhoneInput(e.target.value);
              },
            })}
          />
          <Input label="Departamento" {...form.register("department")} />
        </div>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={form.formState.isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            Criar usuário
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

// ── EditModal ─────────────────────────────────────────────────

function EditModal({
  user,
  onClose,
  onSaved,
  onRemoverFoto,
}: {
  user: UserSummary;
  onClose: () => void;
  onSaved: (u: UserSummary) => void;
  onRemoverFoto: (u: UserSummary) => void;
}) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  // A rota `/users` é de admin E técnico — o técnico chega até aqui. Quem
  // decide é o backend, mas mostrar um campo que ele vai recusar é desenhar a
  // tela para frustrar.
  const { user: atual } = useAuth();
  const souAdmin = atual?.role === "admin";
  // Só admin, só quando há foto, e nunca a própria — essa sai pelo perfil, e
  // o backend recusa com 400 pela rota do admin. A foto em si NÃO aparece:
  // ver a foto de terceiros é outra fase, e aqui só se sabe que ela existe.
  const podeRemoverFoto = souAdmin && !!user.avatar_url && atual?.id !== user.id;
  const form = useForm<EditValues>({
    resolver: zodResolver(criaEditSchema(user)),
    defaultValues: {
      name: user.name,
      role: user.role as "admin" | "technician" | "client",
      phone: user.phone ?? "",
      department: user.department ?? "",
      api4com_extension: user.api4com_extension ?? "",
    },
  });
  const papelSelecionado = form.watch("role");
  // A mesma regra do `criaEditSchema`: cliente precisa de telefone, salvo o
  // cliente legado que já estava sem — esse continua podendo salvar o nome.
  const telefoneObrigatorio =
    papelSelecionado === "client" && (Boolean(user.phone?.trim()) || user.role !== "client");

  async function handleSubmit(values: EditValues) {
    setSubmitError(null);
    try {
      const alteracoes: UserUpdatePayload = {
        name: values.name,
        phone: toE164(values.phone),
        department: values.department || null,
      };
      // ⚠️ `role` só entra no corpo quando quem edita é admin, pela mesma
      // razão do ramal logo abaixo — e por um defeito que isto conserta: o
      // formulário mandava `role` SEMPRE, inclusive igual ao que já estava, e
      // o backend tratava qualquer papel no corpo como tentativa de
      // atribuição. O efeito era que o técnico levava 403 ao salvar QUALQUER
      // campo, telefone incluído. O backend também passou a comparar com o
      // papel atual; aqui é a metade que não manda o que não pode mudar.
      if (souAdmin) {
        alteracoes.role = values.role;
      }
      // O campo só entra no corpo quando quem edita é admin: o backend
      // responde 403 para qualquer outro, mesmo que o valor não tenha mudado,
      // e um técnico salvando o nome de alguém não pode esbarrar nisso.
      //
      // E só quando o papel resultante é staff. Rebaixar a cliente alguém que
      // tem ramal é recusado pelo backend com 422 — de propósito: mandar
      // `null` junto apagaria o vínculo em silêncio, e quem rebaixa por engano
      // perderia o dado sem ver. Melhor o admin tirar o ramal de forma
      // explícita, numa edição que diz o que faz.
      if (souAdmin && values.role !== "client") {
        alteracoes.api4com_extension = values.api4com_extension?.trim() || null;
      }
      const updated = await updateUser(user.id, alteracoes);
      onSaved(updated);
    } catch (err: unknown) {
      // O `catch {}` seco engolia até o 403 de troca de papel, que o tradutor
      // já sabe explicar.
      setSubmitError(getApiError(err, "Erro ao salvar alterações. Tente novamente."));
    }
  }

  return (
    <Modal open onClose={onClose} title="Editar usuário">
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        {submitError && <Alert variant="danger">{submitError}</Alert>}
        <UserPreviewCard user={user} />
        <Input
          label="Nome *"
          autoFocus
          error={form.formState.errors.name?.message}
          {...form.register("name")}
        />
        {/* Mesmo motivo do modal de criação: o `SelectMenu` avisa com o valor,
            não com o evento de um campo nativo, e o `ref` precisa chegar ao
            gatilho para o `shouldFocusError` continuar focando o campo
            recusado. Aqui o papel manda ainda mais: é ele que decide, no
            `criaEditSchema`, se remover o telefone é proibido. */}
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <SelectMenu
              label="Perfil *"
              options={OPCOES_DE_PAPEL}
              error={form.formState.errors.role?.message}
              value={field.value ?? ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={telefoneObrigatorio ? "Telefone *" : "Telefone"}
            type="tel"
            placeholder={PLACEHOLDER_TELEFONE}
            error={form.formState.errors.phone?.message}
            {...form.register("phone", {
              onChange: (e) => {
                e.target.value = maskPhoneInput(e.target.value);
              },
            })}
          />
          <Input label="Departamento" {...form.register("department")} />
        </div>
        {/* Acompanha o papel SELECIONADO, não o salvo: promover alguém a
            técnico já abre o campo na mesma edição, e rebaixar a cliente o
            fecha. Cliente não origina ligação, logo não tem ramal. */}
        {souAdmin && papelSelecionado !== "client" && (
          <Input
            label="Ramal API4COM"
            placeholder="Sem ramal configurado"
            maxLength={20}
            error={form.formState.errors.api4com_extension?.message}
            {...form.register("api4com_extension")}
          />
        )}
        {podeRemoverFoto && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-borda px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-conteudo-heading">Foto de perfil</p>
              <p id="remover-foto-dica" className="text-xs text-conteudo-muted">
                {/* A remoção troca de diálogo: com o formulário alterado, sair
                    agora jogaria a edição fora sem aviso. */}
                {form.formState.isDirty
                  ? "Este usuário tem foto. Salve ou descarte as alterações antes de removê-la."
                  : "Este usuário tem uma foto de perfil."}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0"
              aria-describedby="remover-foto-dica"
              disabled={form.formState.isDirty || form.formState.isSubmitting}
              onClick={() => onRemoverFoto(user)}
            >
              Remover foto
            </Button>
          </div>
        )}
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={form.formState.isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            Salvar alterações
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

// ── RemoveAvatarModal ─────────────────────────────────────────

// Mesmo piso e teto do backend (`AvatarRemovalByAdmin`). O botão segue o piso
// para não mandar um pedido que vai voltar 422; o teto é o `maxLength`.
const JUSTIFICATIVA_MIN = 5;
const JUSTIFICATIVA_MAX = 2000;

function RemoveAvatarModal({
  user,
  onClose,
  onRemoved,
  onConflito,
}: {
  user: UserSummary;
  onClose: () => void;
  onRemoved: (u: UserSummary) => void;
  onConflito: (mensagem: string) => void;
}) {
  const [justificativa, setJustificativa] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const texto = justificativa.trim();
  const curta = texto.length < JUSTIFICATIVA_MIN;

  async function handleRemove() {
    if (curta || loading) return;
    setLoading(true);
    setError(null);
    try {
      // A versão da linha que a tela mostrava: se a conta mudou desde que a
      // lista carregou, o backend recusa com 409 em vez de apagar uma foto
      // que o admin não decidiu apagar.
      const atualizado = await removeUserAvatar(user.id, texto, user.updated_at);
      onRemoved(atualizado);
    } catch (err: unknown) {
      const mensagem = getApiError(err, "Erro ao remover a foto. Tente novamente.");
      // 409: a versão que este diálogo carrega ficou velha, e tentar de novo
      // daqui daria 409 para sempre. Quem resolve é a página, recarregando.
      if ((err as { response?: { status?: number } })?.response?.status === 409) {
        onConflito(mensagem);
        return;
      }
      // Os demais erros ficam no diálogo, com a justificativa preenchida.
      setError(mensagem);
      setLoading(false);
    }
  }

  return (
    // Escape e o X chamam o `onClose` direto: durante o envio ele não faz
    // nada, senão o diálogo some com o pedido ainda em voo.
    <Modal open onClose={loading ? () => {} : onClose} size="md" title="Remover foto de perfil">
      <div className="space-y-4">
        {error && <Alert variant="danger">{error}</Alert>}
        <UserPreviewCard user={user} />
        <p className="text-sm text-conteudo-muted">
          Remover a foto de perfil de{" "}
          <span className="font-medium text-conteudo-heading">{user.name}</span>?
          A pessoa volta a aparecer com as iniciais e pode enviar outra foto
          depois.
        </p>
        <Textarea
          label="Justificativa *"
          hint={`Obrigatória, de ${JUSTIFICATIVA_MIN} a ${JUSTIFICATIVA_MAX} caracteres. Fica registrada na auditoria com o seu nome.`}
          required
          rows={3}
          maxLength={JUSTIFICATIVA_MAX}
          value={justificativa}
          disabled={loading}
          onChange={(e) => setJustificativa(e.target.value)}
        />
      </div>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancelar
        </Button>
        <Button variant="danger" onClick={handleRemove} loading={loading} disabled={curta}>
          Remover foto
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// ── DeleteModal ───────────────────────────────────────────────

function DeleteModal({ user, onClose, onDeleted }: { user: UserSummary; onClose: () => void; onDeleted: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    try {
      await deleteUser(user.id);
      onDeleted();
    } catch (err: unknown) {
      setError(getApiError(err, "Erro ao excluir usuário."));
    } finally {
      setLoading(false);
    }
  }

  return (
    // `md`, e não `sm`, por UM motivo medido: o cartão de prévia põe
    // Avatar + (nome, e-mail) + Badge em três colunas, e em 384px sobram
    // ~150px para o bloco de texto. O nome e o e-mail são `truncate`, e o
    // e-mail é o ÚNICO dado do diálogo que não se repete na frase abaixo —
    // clipado, some justamente o que desambigua homônimos. As outras telas
    // ficam em `sm`: nelas o que a prévia clipa a frase repete inteiro.
    <Modal open onClose={onClose} size="md" title="Excluir usuário">
      <div className="space-y-4">
        {/* Este `Alert` NÃO é o aviso da D9.3, e por isso fica: ele reporta a
            falha de uma exclusão JÁ TENTADA. O que saiu foi o painel de aviso
            desenhado à mão — disco, lixeira e "Ação irreversível" —, que pela
            D9.3 vira PROSA: modal `sm` com a frase que nomeia quem some. */}
        {error && <Alert variant="danger">{error}</Alert>}
        <UserPreviewCard user={user} />
        <p className="text-sm text-conteudo-muted">
          Tem certeza que deseja excluir permanentemente{" "}
          <span className="font-medium text-conteudo-heading">{user.name}</span>?
          Esta ação não pode ser desfeita.
        </p>
        {/* Regra de produto, não aviso de severidade: diz QUANDO a exclusão é
            possível, e qual é a saída quando não é. */}
        <p className="text-sm text-conteudo-muted">
          Só é possível excluir usuários sem tickets. Se houver tickets
          vinculados, use "Anonimizar".
        </p>
      </div>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancelar
        </Button>
        <Button variant="danger" onClick={handleDelete} loading={loading}>
          Excluir
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// ── UsersPage ─────────────────────────────────────────────────

export default function UsersPage() {
  const { user: atual } = useAuth();
  // Espelho do guarda de hierarquia do backend (F1-A): admin gere todos;
  // técnico gere cliente e a própria conta. O backend continua sendo quem
  // barra — aqui só não se oferece o que vai voltar 403.
  const podeGerir = (u: UserSummary) =>
    atual?.role === "admin" || u.role === "client" || u.id === atual?.id;

  const [users, setUsers] = useState<UserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserSummary | null>(null);
  const [avatarTarget, setAvatarTarget] = useState<UserSummary | null>(null);

  function load(p = page) {
    setLoading(true);
    setError(null);
    getUsers({
      search: search || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      limit: PAGE_SIZE,
      offset: (p - 1) * PAGE_SIZE,
    })
      .then((res) => { setUsers(res.items); setTotal(res.total); })
      .catch(() => setError("Não foi possível carregar os usuários."))
      .finally(() => setLoading(false));
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [search, roleFilter, statusFilter, page]);

  function handleSaved(user: UserSummary) {
    const wasEditing = !!editTarget;
    setCreateOpen(false);
    setEditTarget(null);
    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === user.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = user; return next; }
      return [user, ...prev];
    });
    if (!wasEditing) setTotal((t) => t + 1);
  }

  function handleToggled(updated: UserSummary) {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
  }

  function handleAvatarRemoved(updated: UserSummary) {
    setAvatarTarget(null);
    // A linha recebe o usuário que o backend devolveu, já sem foto: reabrir a
    // edição não mostra mais a opção de remover.
    handleToggled(updated);
    toast.success(`Foto de perfil de ${updated.name} removida.`);
  }

  function handleAvatarConflito(mensagem: string) {
    // A conta mudou depois que a lista carregou: fecha, recarrega e explica.
    // O admin reabre a edição já com o estado atual e decide de novo.
    setAvatarTarget(null);
    load();
    toast.error(mensagem);
  }

  function handleDeleted() {
    const id = deleteTarget?.id;
    setDeleteTarget(null);
    setUsers((prev) => prev.filter((u) => u.id !== id));
    setTotal((t) => t - 1);
  }

  const hasFilters = !!(search || roleFilter || statusFilter);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-center sm:text-left">
          <h1 className="text-2xl font-bold text-conteudo-heading">Usuários</h1>
          <p className="text-conteudo-muted text-sm mt-0.5">
            {total} {total === 1 ? "usuário cadastrado" : "usuários cadastrados"}
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          className="w-full sm:w-auto"
          icon={<Icon name="plus" size={16} strokeWidth={2} />}
        >
          Novo usuário
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        <div className="relative md:flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 z-10 text-conteudo-muted pointer-events-none">
            <Icon name="search" size={16} strokeWidth={2} />
          </span>
          {/*
            Campo do primitivo, e não `<input>` à mão — e o `aria-label` é
            carga: o campo só tinha `placeholder`, que NÃO é nome acessível.
            Quem navega por leitor de tela chegava num campo de texto sem nome
            nenhum no meio da barra de filtros.
          */}
          <Input
            aria-label="Buscar usuários"
            className="pl-9"
            placeholder="Buscar por nome ou e-mail…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center justify-center sm:justify-start">
          {/* D9.2 — três papéis e dois estados, ambos fixos no código: listas
              curtas e conhecidas, logo o controle de lista fechada nos dois.
              O critério da D9.2 é quem escreve a lista, e ele não mudou; o que
              mudou foi o controle desse lado. Aqui a lista fechada era o campo
              nativo do navegador, que abria um painel desenhado pelo sistema
              operacional — fora do tema, diferente em cada navegador —, e
              passou a ser o `SelectMenu`, cujo painel é nosso. Lista que vem da
              rede e cresce com o cadastro continua sendo
              `Selector variant="filter"`, com busca.

              O rótulo `sr-only` é o conserto: o `FilterSelect` não repassava
              `label`, e os dois filtros lado a lado se anunciavam "Perfil" e
              "Status" só enquanto vazios — escolhido um valor, viravam
              "Técnico" e "Ativo", sem dizer de que filtro eram. */}
          <span id="rotulo-filtro-papel" className="sr-only">
            Perfil
          </span>
          <SelectMenu
            id="filtro-papel"
            aria-labelledby="rotulo-filtro-papel"
            options={OPCOES_DE_PAPEL}
            placeholder="Perfil"
            value={roleFilter}
            onChange={(v) => { setRoleFilter(v); setPage(1); }}
          />
          <span id="rotulo-filtro-status" className="sr-only">
            Status da conta
          </span>
          <SelectMenu
            id="filtro-status"
            aria-labelledby="rotulo-filtro-status"
            options={FILTER_STATUS_OPTIONS}
            placeholder="Status"
            value={statusFilter}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
          />
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setSearch(""); setRoleFilter(""); setStatusFilter(""); setPage(1); }}
              className="text-xs text-conteudo-muted hover:text-conteudo transition-colors px-2 py-1.5 rounded-lg hover:bg-surface-elevated cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {/* Card */}
      <Card padding="none">
        <div className="px-4 py-3 border-b border-borda flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-conteudo-heading">Lista de usuários</p>
            <p className="text-xs text-conteudo-muted mt-0.5">
              Gerencie acessos e perfis dos usuários.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Spinner size="lg" />
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-12 h-12 rounded-full bg-surface-elevated border border-borda flex items-center justify-center text-conteudo-muted mb-3">
              <Icon name="user" size={20} strokeWidth={2} />
            </div>
            <p className="text-sm text-conteudo-muted">
              {hasFilters ? "Nenhum usuário encontrado para esses filtros." : "Nenhum usuário cadastrado."}
            </p>
            {/* Só o vazio SEM filtro convida a criar: com filtro, o cadastro
                provavelmente existe e está escondido — oferecer "criar" ali
                empurra para o duplicado. */}
            {!hasFilters && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-2 text-sm text-conteudo-link hover:text-conteudo-link-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action rounded"
              >
                Criar o primeiro usuário
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-borda" style={{ minHeight: 520 }}>
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-surface-elevated/40 transition-colors"
                >
                  {/* Avatar */}
                  <Avatar name={u.name} />

                  {/* Name + email + dept */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-conteudo-heading truncate">{u.name}</p>
                    <p className="text-xs text-conteudo-muted truncate">{u.email}</p>
                    {u.department && (
                      <p className="text-xs text-conteudo-muted truncate">{u.department}</p>
                    )}
                  </div>

                  {/* Role badge */}
                  <Badge
                    variant={varianteDePapel(u.role)}
                    className="hidden sm:inline-flex shrink-0"
                  >
                    {rotuloDePapel(u.role)}
                  </Badge>

                  {/* Status pill */}
                  <div className="hidden md:block shrink-0">
                    <StatusPill user={u} onToggled={handleToggled} podeGerir={podeGerir(u)} />
                  </div>

                  {/* Created date */}
                  <span className="hidden xl:block shrink-0 text-xs text-conteudo-muted">
                    {new Date(u.created_at).toLocaleDateString("pt-BR")}
                  </span>

                  {/*
                    Ações. O nome do usuário entra no `aria-label` porque são N
                    botões por página: sem ele, uma lista de dez cadastros
                    anuncia dez controles chamados "Editar" e dez chamados
                    "Excluir", e quem não vê a linha não tem como saber qual é
                    qual. O `title` fica curto — é dica de mouse, e o mouse já
                    sabe em que linha está.
                  */}
                  {podeGerir(u) ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditTarget(u)}
                        title="Editar"
                        aria-label={`Editar ${u.name}`}
                        className="p-1.5 rounded-lg text-conteudo-muted hover:text-conteudo-link hover:bg-action-tint transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                      >
                        <Icon name="edit" size={16} strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        title="Excluir"
                        aria-label={`Excluir ${u.name}`}
                        className="p-1.5 rounded-lg text-conteudo-muted hover:text-on-tint-danger hover:bg-tint-danger transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                      >
                        <Icon name="trash" size={16} strokeWidth={2} />
                      </button>
                    </div>
                  ) : (
                    // Quem não gere a conta não recebe os controles (F1-A). A
                    // largura dos dois botões fica reservada para a coluna da
                    // data não andar entre uma linha e outra.
                    <div aria-hidden="true" className="w-[60px] shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <div className="px-4 py-2 border-t border-borda">
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                onPageChange={setPage}
                itemLabel="usuários"
              />
            </div>
          </>
        )}
      </Card>

      {/* Modals */}
      {createOpen && (
        <CreateModal onClose={() => setCreateOpen(false)} onSaved={handleSaved} />
      )}
      {editTarget && (
        <EditModal
          user={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={handleSaved}
          onRemoverFoto={(u) => {
            // Troca de diálogo em vez de empilhar: dois `Modal` abertos
            // disputariam a armadilha de foco.
            setEditTarget(null);
            setAvatarTarget(u);
          }}
        />
      )}
      {avatarTarget && (
        <RemoveAvatarModal
          user={avatarTarget}
          onClose={() => setAvatarTarget(null)}
          onRemoved={handleAvatarRemoved}
          onConflito={handleAvatarConflito}
        />
      )}
      {deleteTarget && (
        <DeleteModal user={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
