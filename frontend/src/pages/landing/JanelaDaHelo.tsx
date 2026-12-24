import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Icon } from "../../components/ui/Icon";
import { toqueEhOPrincipal } from "../../lib/toque";
import { cn } from "../../lib/utils";
import type { BotaoDaHelo, ParteDaFala } from "../../services/heloPublicaService";
import { LinkExterno } from "./LinkExterno";

/** Uma fala na lista: da Helô (à esquerda) ou da pessoa (à direita). */
export type FalaNaJanela = {
  id: number;
  autor: "helo" | "pessoa";
  partes: ParteDaFala[];
};

const TAMANHO_MAXIMO = 1000;

// Abaixo do `sm` do Tailwind a janelinha cobre a tela inteira.
const TELA_LARGA = "(min-width: 640px)";
const FOCAVEIS =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function cobreATela() {
  return typeof window.matchMedia === "function" && !window.matchMedia(TELA_LARGA).matches;
}

/**
 * O painel da Helô pública: as falas, os botões da última fala e a caixa de
 * texto. Não guarda a conversa — quem guarda é a `HeloPublica`, para que
 * fechar e abrir de novo não perca nada.
 */
export function JanelaDaHelo({
  id,
  painel,
  falas,
  botoes,
  depoisDosBotoes,
  esperando,
  texto,
  aoMudarTexto,
  aoTocar,
  aoEnviarTexto,
  aoFechar,
}: {
  id: string;
  painel: RefObject<HTMLDivElement | null>;
  falas: FalaNaJanela[];
  botoes: BotaoDaHelo[];
  depoisDosBotoes: string | null;
  esperando: boolean;
  texto: string;
  aoMudarTexto: (texto: string) => void;
  aoTocar: (botao: BotaoDaHelo) => void;
  aoEnviarTexto: (texto: string) => void;
  aoFechar: () => void;
}) {
  const idDoTitulo = useId();
  const idDaCaixa = useId();
  const lista = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLTextAreaElement>(null);
  const primeiroBotao = useRef<HTMLButtonElement>(null);
  const [enterPulaLinha] = useState(toqueEhOPrincipal);
  const [telaCheia, setTelaCheia] = useState(cobreATela);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(TELA_LARGA);
    const aoMudar = () => setTelaCheia(!consulta.matches);
    consulta.addEventListener?.("change", aoMudar);
    return () => consulta.removeEventListener?.("change", aoMudar);
  }, []);

  // Na tela cheia do celular, a janelinha é modal: o Tab dá a volta dentro
  // dela, porque a página por trás não se vê. No computador ela flutua num
  // canto, e o foco anda livre, como nos painéis do topo do sistema.
  function prendeOTab(e: KeyboardEvent<HTMLDivElement>) {
    if (!telaCheia || e.key !== "Tab") return;
    const focaveis = Array.from(painel.current?.querySelectorAll<HTMLElement>(FOCAVEIS) ?? []);
    if (focaveis.length === 0) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const atual = document.activeElement;
    if (e.shiftKey && (atual === primeiro || atual === painel.current)) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && atual === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }

  // De onde saiu o último envio, para devolver o foco ao lugar certo quando a
  // resposta chega: o botão tocado some, e o teclado não pode cair no vazio.
  const origem = useRef<"botao" | "caixa" | null>(null);
  const esperavaAntes = useRef(esperando);

  useEffect(() => {
    const respondeu = esperavaAntes.current && !esperando;
    esperavaAntes.current = esperando;
    if (!respondeu || origem.current === null) return;
    const deOnde = origem.current;
    origem.current = null;
    if (deOnde === "caixa") caixa.current?.focus();
    else if (primeiroBotao.current) primeiroBotao.current.focus();
    // Sem botões novos: no computador, a caixa; no celular, o painel, para o
    // teclado não subir e cobrir a resposta.
    else if (!enterPulaLinha) caixa.current?.focus();
    else painel.current?.focus();
  }, [esperando, enterPulaLinha, painel]);

  // Rola SÓ a caixa das falas até a última. `scrollIntoView` rolaria também a
  // página da landing atrás do painel.
  useEffect(() => {
    const caixa = lista.current;
    if (caixa) caixa.scrollTop = caixa.scrollHeight;
  }, [falas.length, botoes.length, esperando]);

  const vazio = texto.trim() === "";
  // As respostas à pergunta da Helô são os botões grandes, e o foco vai à
  // primeira. O atalho ("Trocar de aparelho") fica discreto embaixo e nunca
  // recebe o foco sozinho: um Enter de quem ia escrever trocaria o aparelho.
  const respostas = botoes.filter((b) => !b.secundario);
  const atalhos = botoes.filter((b) => b.secundario);

  function envia() {
    if (esperando || vazio) return;
    origem.current = "caixa";
    // Quem enviou pelo botão Enviar volta para a caixa: o botão se desliga.
    caixa.current?.focus();
    aoEnviarTexto(texto.trim());
  }

  function toca(botao: BotaoDaHelo) {
    if (esperando) return;
    origem.current = "botao";
    // O botão tocado some da tela: o foco espera a resposta no painel.
    painel.current?.focus();
    aoTocar(botao);
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // No celular não há Shift: Enter pula linha e só o botão envia.
    if (enterPulaLinha) return;
    e.preventDefault();
    envia();
  }

  return (
    <div
      ref={painel}
      id={id}
      role="dialog"
      aria-labelledby={idDoTitulo}
      aria-modal={telaCheia || undefined}
      tabIndex={-1}
      onKeyDown={prendeOTab}
      className={cn(
        "fixed inset-0 z-[60] flex flex-col overflow-hidden bg-white text-hs-ink focus:outline-none",
        // No computador, 360 × até 520, sem passar de 72% da altura: numa tela
        // baixa de notebook a de 380 × 600 cobria quase a página toda.
        // Decidido em 24/12/2026. No celular, tela cheia, como nos chats de
        // atendimento em geral.
        "sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(520px,72vh,calc(100vh-8rem))] sm:w-[360px] sm:rounded-2xl sm:shadow-[0_12px_40px_rgba(8,30,51,0.28)]"
      )}
    >
      <div className="flex items-center justify-between gap-3 bg-hs-navy px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hs-blue text-white">
            <Icon name="assistente" size={24} strokeWidth={2} />
          </span>
          <div>
            <h2 id={idDoTitulo} className="text-lg font-bold leading-tight text-white">
              Helô
            </h2>
            <p className="text-sm text-hs-haze">Assistente virtual da Health &amp; Safety</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Fechar conversa"
          onClick={aoFechar}
          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Icon name="close" size={24} strokeWidth={2} />
        </button>
      </div>

      <div ref={lista} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        {/* O registro anunciado leva só as falas. Os botões e o "escrevendo"
            ficam fora: o leitor de tela não relê os botões a cada troca, e o
            aviso tem o próprio role="status". */}
        <div role="log" aria-live="polite" className="space-y-3">
          {falas.map((fala) => (
            <div
              key={fala.id}
              className={cn("flex", fala.autor === "pessoa" ? "justify-end" : "justify-start")}
            >
              <p
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed",
                  fala.autor === "pessoa"
                    ? "rounded-br-md bg-hs-blue text-white"
                    : "rounded-bl-md bg-hs-mist text-hs-ink"
                )}
              >
                {fala.partes.map((parte, i) =>
                  parte.href ? (
                    <LinkExterno
                      key={i}
                      href={parte.href}
                      className="font-semibold text-hs-blue underline hover:text-hs-blue-dark"
                    >
                      {parte.texto}
                    </LinkExterno>
                  ) : (
                    <span key={i}>{parte.texto}</span>
                  )
                )}
              </p>
            </div>
          ))}
        </div>

        {respostas.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {respostas.map((botao, i) => (
              <button
                key={botao.acao}
                ref={i === 0 ? primeiroBotao : undefined}
                type="button"
                disabled={esperando}
                onClick={() => toca(botao)}
                className="rounded-full border border-hs-blue bg-white px-3.5 py-2 text-left text-sm font-semibold text-hs-blue hover:bg-hs-blue hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {botao.rotulo}
              </button>
            ))}
          </div>
        )}
        {atalhos.length > 0 && (
          <div className="flex flex-wrap gap-x-4">
            {atalhos.map((botao) => (
              <button
                key={botao.acao}
                type="button"
                disabled={esperando}
                onClick={() => toca(botao)}
                className="py-1 text-sm font-medium text-hs-blue underline underline-offset-2 hover:text-hs-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {botao.rotulo}
              </button>
            ))}
          </div>
        )}
        {depoisDosBotoes && <p className="text-sm text-hs-muted">{depoisDosBotoes}</p>}

        {esperando && (
          <p role="status" className="text-sm italic text-hs-muted">
            A Helô está escrevendo…
          </p>
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t border-hs-line px-3 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          envia();
        }}
      >
        <label htmlFor={idDaCaixa} className="sr-only">
          Sua mensagem para a Helô
        </label>
        {/* 16px (text-base): abaixo disso o iPhone dá zoom ao tocar na caixa. */}
        {/* Só leitura enquanto espera, e não desligada: desligar a caixa jogaria
            fora o foco do teclado de quem acabou de enviar por ela. */}
        <textarea
          ref={caixa}
          id={idDaCaixa}
          rows={2}
          maxLength={TAMANHO_MAXIMO}
          value={texto}
          readOnly={esperando}
          aria-disabled={esperando || undefined}
          placeholder="Escreva sua dúvida"
          onChange={(e) => aoMudarTexto(e.target.value)}
          onKeyDown={aoTeclar}
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-hs-line bg-white px-3 py-2 text-base text-hs-ink placeholder:text-hs-muted focus:border-hs-blue focus:outline-none focus:ring-2 focus:ring-hs-blue/30 aria-disabled:opacity-60"
        />
        {/* A setinha, como nos aplicativos de mensagem. O nome "Enviar" fica
            para o leitor de tela. O traçado é o mesmo do chat do chamado,
            virado para a direita. */}
        <button
          type="submit"
          aria-label="Enviar"
          disabled={esperando || vazio}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-hs-blue text-white hover:bg-hs-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <Icon name="send" size={20} strokeWidth={2} className="rotate-90" />
        </button>
      </form>
    </div>
  );
}
