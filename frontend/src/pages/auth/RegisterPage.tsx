import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TextoDoAceite } from "../../components/lgpd/TextoDoAceite";
import { Alert, Button, Checkbox, Icon, Input } from "../../components/ui";
import { getApiError } from "../../lib/apiError";
import {
  ERRO_TELEFONE,
  PLACEHOLDER_TELEFONE,
  isValidPhone,
  maskPhoneInput,
  toE164,
} from "../../lib/telefone";
import { api } from "../../services/api";
import { AuthShell } from "./AuthShell";
import logoFull from "../../assets/Logo HelpHS.png";

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone: string | null;
  department: string | null;
  lgpd_consent: boolean;
}

/**
 * A resposta do cadastro é **neutra**: idêntica para e-mail novo e para e-mail
 * que já tem conta. Por isso ela não traz `id` nem `name` — se trouxesse, os
 * dois casos teriam como ser distinguidos e o cadastro voltaria a contar quem
 * é cliente.
 */
interface RegisterResponse {
  email: string;
  /** Falso quando a conta ainda depende do link de confirmação. */
  email_verified: boolean;
}

async function registerUser(payload: RegisterPayload): Promise<RegisterResponse> {
  const { data } = await api.post<RegisterResponse>("/auth/register", payload);
  return data;
}

const STEPS = [
  { num: 1, label: "Dados pessoais" },
  { num: 2, label: "Acesso" },
  { num: 3, label: "Confirmação" },
];

export default function RegisterPage() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [verConfirmacao, setVerConfirmacao] = useState(false);
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("");
  const [lgpd, setLgpd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Preenchido quando a conta foi criada e depende da confirmação por e-mail
  const [cadastradoEmail, setCadastradoEmail] = useState<string | null>(null);

  function validate(): string | null {
    if (!name.trim()) return "Nome é obrigatório.";
    if (!email.trim()) return "E-mail é obrigatório.";
    if (password.length < 8) return "A senha deve ter no mínimo 8 caracteres.";
    if (!/[A-Z]/.test(password)) return "A senha deve conter ao menos uma letra maiúscula.";
    if (!/[0-9]/.test(password)) return "A senha deve conter ao menos um número.";
    if (password !== confirm) return "As senhas não coincidem.";
    // O cadastro público cria cliente ativo, e cliente ativo precisa de
    // telefone — a barreira é o backend; isto só evita a viagem até o 422.
    if (!phone.trim()) return "Telefone é obrigatório.";
    if (!isValidPhone(phone)) return ERRO_TELEFONE;
    if (!lgpd) return "Você deve aceitar os termos de uso para criar uma conta.";
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const criado = await registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        // Vai em E.164: a pontuação é de tela, como no CNPJ.
        phone: toE164(phone),
        department: department.trim() || null,
        lgpd_consent: true,
      });

      // Quando a confirmação por e-mail está ativa, a conta nasce pendente:
      // mandar direto para o login só geraria uma tentativa frustrada
      if (criado?.email_verified === false) {
        setCadastradoEmail(email.trim());
        return;
      }

      navigate("/login", { state: { registered: true }, replace: true });
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        // Só chega aqui em ambiente SEM envio de e-mail. Com e-mail
        // configurado o backend responde 201 neutro e avisa o dono do
        // endereço por mensagem — ver #3.1 em app/routers/auth.py.
        setError("Este e-mail já está cadastrado. Tente fazer login.");
      } else {
        // O `detail` de um 422 do FastAPI é LISTA, não string: lê-lo como
        // string punha um array no estado e ele ia direto para o <Alert>.
        // O tradutor central já cobre os quatro formatos de resposta.
        setError(getApiError(err, "Erro ao criar conta. Tente novamente."));
      }
    } finally {
      setLoading(false);
    }
  }

  // Conta criada e aguardando o link — a próxima ação é abrir o e-mail, não o login
  if (cadastradoEmail) {
    return (
      <AuthShell
        title="Falta um passo"
        subtitle="Enviamos um link de confirmação para o seu e-mail."
        footer={
          <Link to="/login" className="text-primary hover:text-primary/80 transition-colors">
            Ir para o acesso
          </Link>
        }
      >
        <Alert variant="success">
          Confira a caixa de <span className="font-semibold">{cadastradoEmail}</span> e clique no
          link para ativar sua conta. Ele vale por 24 horas.
        </Alert>
        <p className="text-center text-xs text-conteudo-muted">
          Não chegou? Veja também a caixa de spam. Você pode pedir um novo link na tela de acesso,
          ao tentar entrar.
        </p>
      </AuthShell>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left panel 60% — branding ─────────────────────────
          Fundo escuro FIXO, então carrega `dark` (AUTH-UI-01). O painel do
          formulário, abaixo, usa `bg-surface-base` e acompanha o tema: não
          recebe o escopo. */}
      <div className="dark hidden lg:flex lg:w-3/5 relative flex-col justify-between overflow-hidden bg-[#080F1A] px-14 py-12">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-32 -right-32 w-[500px] h-[500px] rounded-full blur-[120px] bg-primary/[0.18]" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 w-[400px] h-[400px] rounded-full blur-[100px] bg-primary/[0.09]" />

        {/* Logo */}
        <div className="relative z-10">
          <img src={logoFull} alt="HelpHS" className="h-10 w-auto object-contain" />
        </div>

        {/* Main copy */}
        <div className="relative z-10 space-y-10">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-medium text-primary">Crie sua conta gratuitamente</span>
            </div>
            <h1 className="text-4xl font-bold text-white leading-tight">
              Comece a usar<br />
              em minutos
            </h1>
            <p className="text-base text-conteudo-muted leading-relaxed max-w-md">
              Junte-se à plataforma que simplifica o suporte em Saúde e Segurança do Trabalho para equipes de todos os tamanhos.
            </p>
          </div>

          {/* How it works */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-conteudo-muted">Como funciona</p>
            <div className="space-y-4">
              {STEPS.map((step, i) => (
                <div key={step.num} className="flex items-center gap-4">
                  <div className="relative shrink-0 flex items-center justify-center w-8 h-8 rounded-full border border-primary/30 bg-primary/[0.12]">
                    <span className="text-xs font-bold text-conteudo-link">{step.num}</span>
                    {i < STEPS.length - 1 && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 w-px h-4 bg-primary/20 mt-0.5" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{step.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Trust signals */}
          <div className="flex flex-wrap gap-4">
            {[
              {
                label: "Dados protegidos por LGPD",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                ),
              },
              {
                label: "Setup em menos de 2 min",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                ),
              },
              {
                label: "Ambiente seguro e criptografado",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                ),
              },
            ].map((t) => (
              <div key={t.label} className="flex items-center gap-2">
                <span className="text-primary">{t.icon}</span>
                <span className="text-xs text-conteudo-muted">{t.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10">
          <p className="text-xs text-conteudo-muted">
            © {new Date().getFullYear()} HelpHS — Health &amp; Safety Tech. Todos os direitos reservados.
          </p>
        </div>
      </div>

      {/* ── Right panel 40% — form ──────────────────────────── */}
      <div className="flex flex-1 lg:w-2/5 flex-col items-center justify-center bg-surface-base px-6 py-8 overflow-y-auto">
        <div className="w-full max-w-sm space-y-7">
          {/* Mobile logo */}
          <div className="flex lg:hidden items-center justify-center gap-2.5">
            <img src={logoFull} alt="HelpHS" className="h-8 w-auto object-contain" />
          </div>

          {/* Heading */}
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-conteudo-heading">Criar conta</h2>
            <p className="text-sm text-conteudo-muted">Preencha os dados abaixo para se registrar</p>
          </div>

          {/* Error alert */}
          {error && (
            <Alert variant="danger" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Nome completo"
              type="text"
              placeholder="Seu nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              autoFocus
              required
            />
            <Input
              label="E-mail"
              type="email"
              placeholder="email@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            {/* O olhinho segue o da tela de nova senha (ResetPasswordPage):
                nome fixo no botão, estado no `aria-pressed`, um por campo, e
                `bottom-0` ancorando o botão sobre o campo, que é o último
                elemento do bloco do Input. */}
            <div className="relative">
              <Input
                label="Senha"
                type={verSenha ? "text" : "password"}
                placeholder="Mín. 8 caracteres, 1 maiúscula, 1 número"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className="pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setVerSenha((v) => !v)}
                aria-pressed={verSenha}
                aria-label="Mostrar senha"
                title="Mostrar senha"
                className="absolute bottom-0 right-0 flex h-[38px] w-10 items-center justify-center rounded-r-lg text-conteudo-muted transition-colors hover:text-conteudo focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <Icon name={verSenha ? "eyeOff" : "eye"} size={16} strokeWidth={2} />
              </button>
            </div>
            <div className="relative">
              <Input
                label="Confirmar senha"
                type={verConfirmacao ? "text" : "password"}
                placeholder="••••••••"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className="pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setVerConfirmacao((v) => !v)}
                aria-pressed={verConfirmacao}
                aria-label="Mostrar confirmação de senha"
                title="Mostrar confirmação de senha"
                className="absolute bottom-0 right-0 flex h-[38px] w-10 items-center justify-center rounded-r-lg text-conteudo-muted transition-colors hover:text-conteudo focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <Icon name={verConfirmacao ? "eyeOff" : "eye"} size={16} strokeWidth={2} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Telefone"
                type="tel"
                required
                placeholder={PLACEHOLDER_TELEFONE}
                value={phone}
                onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
                autoComplete="tel"
              />
              <Input
                label="Departamento"
                type="text"
                placeholder="Ex: TI, RH"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>

            {/* LGPD */}
            <Checkbox
              checked={lgpd}
              onChange={setLgpd}
              className="gap-3"
              label={<TextoDoAceite />}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full"
            >
              Criar conta
            </Button>
          </form>

          {/* Footer */}
          <p className="text-center text-sm text-conteudo-muted">
            Já tem uma conta?{" "}
            <Link to="/login" className="text-conteudo-link hover:text-conteudo-link-hover transition-colors font-medium">
              Entrar
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
