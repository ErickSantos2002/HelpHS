import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import {
  enviaParaAHelo,
  type BotaoDaHelo,
  type FalaDaHelo,
} from "../../services/heloPublicaService";
import { JanelaDaHelo, type FalaNaJanela } from "./JanelaDaHelo";

/**
 * A Helô pública: a bolinha no canto da landing e a conversa por trás dela.
 *
 * A conversa vive aqui, na memória da página: fechar e abrir de novo mantém
 * tudo, e recarregar a página começa do zero. Nada fica no navegador.
 *
 * Qualquer falha ao falar com o servidor (rede, 404 com a Helô desligada no
 * meio da conversa, 422, 429 do limite por IP) mostra a `reserva`, com os três
 * botões de novo, e a conversa seguinte começa do zero.
 */
export function HeloPublica({ abertura, reserva }: { abertura: FalaDaHelo; reserva: FalaDaHelo }) {
  const proximoId = useRef(0);
  const novasFalas = (autor: FalaNaJanela["autor"], fala: FalaDaHelo): FalaNaJanela[] =>
    fala.mensagens.map((partes) => ({ id: proximoId.current++, autor, partes }));

  const [aberta, setAberta] = useState(false);
  const [jaAbriu, setJaAbriu] = useState(false);
  const [falas, setFalas] = useState<FalaNaJanela[]>(() => novasFalas("helo", abertura));
  const [botoes, setBotoes] = useState<BotaoDaHelo[]>(abertura.botoes);
  const [depoisDosBotoes, setDepoisDosBotoes] = useState(abertura.depois_dos_botoes);
  const [esperando, setEsperando] = useState(false);
  const [texto, setTexto] = useState("");

  // Em ref, e não em estado: o segundo toque no mesmo instante tem que ver o
  // primeiro, antes de o React desenhar de novo.
  const esperandoAgora = useRef(false);
  const conversaId = useRef<string | null>(null);

  const bolinha = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const idDoPainel = useId();

  const fecha = () => {
    setAberta(false);
    bolinha.current?.focus();
  };

  // Ao abrir, o foco vai ao painel, e não à caixa de texto: no celular o
  // teclado subiria e cobriria os botões.
  useEffect(() => {
    if (aberta) painel.current?.focus();
  }, [aberta]);

  useEffect(() => {
    if (!aberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAberta(false);
      bolinha.current?.focus();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberta]);

  function mostra(fala: FalaDaHelo) {
    setFalas((atuais) => [...atuais, ...novasFalas("helo", fala)]);
    setBotoes(fala.botoes);
    setDepoisDosBotoes(fala.depois_dos_botoes);
  }

  async function envia(pedido: { acao: string } | { texto: string }, oQueAPessoaDisse: string) {
    if (esperandoAgora.current) return;
    esperandoAgora.current = true;
    setEsperando(true);
    setFalas((atuais) => [
      ...atuais,
      {
        id: proximoId.current++,
        autor: "pessoa",
        partes: [{ texto: oQueAPessoaDisse, href: null }],
      },
    ]);
    setBotoes([]);
    setDepoisDosBotoes(null);

    try {
      const resposta = await enviaParaAHelo({ conversa_id: conversaId.current, ...pedido });
      conversaId.current = resposta.conversa_id;
      mostra(resposta.fala);
    } catch {
      conversaId.current = null;
      mostra(reserva);
    } finally {
      esperandoAgora.current = false;
      setEsperando(false);
    }
  }

  return (
    <>
      {aberta && (
        <JanelaDaHelo
          id={idDoPainel}
          painel={painel}
          falas={falas}
          botoes={botoes}
          depoisDosBotoes={depoisDosBotoes}
          esperando={esperando}
          texto={texto}
          aoMudarTexto={setTexto}
          aoTocar={(botao) => void envia({ acao: botao.acao }, botao.rotulo)}
          aoEnviarTexto={(escrito) => {
            setTexto("");
            void envia({ texto: escrito }, escrito);
          }}
          aoFechar={fecha}
        />
      )}
      <button
        ref={bolinha}
        type="button"
        aria-label="Abrir conversa com a Helô"
        aria-expanded={aberta}
        aria-controls={idDoPainel}
        onClick={() => {
          if (aberta) {
            fecha();
            return;
          }
          setAberta(true);
          setJaAbriu(true);
        }}
        className="fixed bottom-5 right-5 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-hs-navy text-white shadow-[0_6px_20px_rgba(8,30,51,0.35)] hover:bg-hs-navy-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hs-blue focus-visible:ring-offset-2"
      >
        {/* O anel pulsa sem parar até a primeira abertura e não volta na mesma
            visita (decidido em 24/12/2026). Quem pediu menos movimento não vê. */}
        {!jaAbriu && (
          <span
            data-anel
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-hs-blue animate-anel-helo motion-reduce:hidden"
          />
        )}
        <span className="relative">
          <Icon name="assistente" size={30} strokeWidth={2} />
        </span>
      </button>
    </>
  );
}
