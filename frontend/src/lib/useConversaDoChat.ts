/**
 * O ciclo de vida do chat de UM chamado: histórico, socket, recuperação e
 * envio (F1-B-04b).
 *
 * ── Por que o socket abre ANTES da releitura ──────────────────────────
 *
 * Toda vez que o socket abre, a página mais recente é relida. A ordem importa:
 * com o socket já registrado na sala, o que for gravado depois da leitura chega
 * pelo frame, e o que foi gravado antes está na leitura. Ler antes de abrir
 * deixaria uma janela em que a mensagem não está em nenhum dos dois.
 *
 * O histórico também é pedido na montagem, sem esperar o socket, para a
 * conversa aparecer mesmo com o socket fora. Se o socket abrir com esse pedido
 * ainda no ar, a resposta dele é descartada: a releitura do `onopen` é mais
 * nova e é a que vale. São dois GET na abertura do chat, e é de propósito.
 *
 * ── A âncora ──────────────────────────────────────────────────────────
 *
 * `ancora` é a mensagem mais nova até onde a lista é SABIDAMENTE contínua.
 * Ela só avança quando uma releitura termina com o socket aberto — a partir
 * daí, os frames continuam a lista sem buraco — e é fixada no fechamento.
 * Uma conexão que cai antes da releitura terminar NÃO avança a âncora: os
 * frames que ela recebeu são mais novos que o buraco, e usá-los como âncora
 * esconderia o buraco. `integraPaginaRecente` usa a âncora para decidir entre
 * mesclar e descartar o trecho antigo.
 *
 * ── O que NÃO é garantido ─────────────────────────────────────────────
 *
 * O `created_at` é carimbado antes do commit. Uma mensagem que comita durante
 * a queda com o carimbo mais antigo que `MARGEM_DE_GRAVACAO_TARDIA_MS` antes
 * da âncora não é relida: o frame dela se perdeu e ela está atrás da janela.
 * O backend não tem teto para esse intervalo — ver o relatório da F1-B-04b.
 */
import { isAxiosError } from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getApiError } from "./apiError";
import {
  CONVERSA_VAZIA,
  integraPaginaAnterior,
  integraPaginaDeMargem,
  integraPaginaRecente,
  maisRecente,
  mesclaMensagens,
  novaChaveDeEnvio,
  precisaDescerMais,
  type EstadoDaConversa,
} from "./conversaDoChat";
import {
  WS_ACEITE_POLITICA_PENDENTE,
  avisaAceitePoliticaPendente,
} from "../services/aceitePolitica";
import {
  buildWsUrl,
  getChatMessages,
  normalizaMensagem,
  sendMessageWithLibraryFile,
  type ChatMessage,
} from "../services/chatService";

export type EstadoDoSocket = "connecting" | "connected" | "disconnected" | "encerrado";

/**
 * Por que o socket parou de tentar. Os três são recusas do servidor, não
 * quedas: reconectar só repetiria a recusa.
 */
export type MotivoDoEncerramento = "sessao" | "chamado" | "politica";

export interface EnvioPendente {
  /** A `client_message_id`. Reenviar o mesmo texto reusa a mesma chave. */
  chave: string;
  conteudo: string;
  /** Arquivo da biblioteca; com ele, o envio vai pelo REST. */
  arquivoId: string | null;
  /**
   * `enviando`: saiu e espera confirmação — o campo fica travado.
   * `nao_confirmado`: a confirmação não veio (queda, ou espera esgotada). O
   * texto continua no campo; mandar de novo reusa a chave e não duplica.
   */
  estado: "enviando" | "nao_confirmado";
}

/** O teto do backend por página, e o tamanho da primeira página. */
export const TAMANHO_DA_PAGINA = 100;

/**
 * Quanto esperar o `ack` antes de dar o envio por não confirmado.
 *
 * Quando o cliente escreve, o backend chama a Helô ANTES de transmitir a
 * mensagem e o `ack` (embedding até 10 s + LLM até 30 s, `config.py`). Uma
 * espera menor que isso destravaria o campo de quem a Helô ainda está
 * respondendo.
 */
export const ESPERA_DA_CONFIRMACAO_MS = 60_000;

/**
 * Quanto descer além da âncora na releitura, para pegar a mensagem que comitou
 * tarde com o carimbo atrás dela. Maior que os ~40 s do caminho da Helô.
 */
export const MARGEM_DE_GRAVACAO_TARDIA_MS = 90_000;

/** O teto de páginas a mais da descida de margem, além da página recente. */
export const PAGINAS_EXTRAS_NA_RECUPERACAO = 3;

/** 1 s, 2 s, 4 s… até 30 s. Sem sorteio, para o teste poder contar. */
export function esperaDaReconexao(tentativa: number): number {
  return Math.min(1000 * 2 ** tentativa, 30_000);
}

interface Opcoes {
  ticketId: string;
  currentUserId: string;
  onStatusChange?: (status: string) => void;
  /** O envio foi confirmado pelo servidor; é a hora de limpar o rascunho. */
  onConfirmado?: (envio: EnvioPendente) => void;
}

interface Sessao {
  viva: boolean;
  carregaAnteriores: () => Promise<boolean>;
  enviarTexto: (conteudo: string) => boolean;
  enviarComArquivo: (conteudo: string, arquivoId: string) => Promise<void>;
  recarrega: () => void;
}

interface Quadro {
  type?: string;
  detail?: string;
  client_message_id?: string;
  data?: ChatMessage & { status?: string };
}

export function useConversaDoChat({
  ticketId,
  currentUserId,
  onStatusChange,
  onConfirmado,
}: Opcoes) {
  const [conversa, setConversa] = useState<EstadoDaConversa>(CONVERSA_VAZIA);
  const [estadoDoSocket, setEstadoDoSocket] = useState<EstadoDoSocket>("connecting");
  const [encerramento, setEncerramento] = useState<MotivoDoEncerramento | null>(null);
  const [erroHistorico, setErroHistorico] = useState(false);
  const [recuperacaoFalhou, setRecuperacaoFalhou] = useState(false);
  const [carregandoAnteriores, setCarregandoAnteriores] = useState(false);
  const [pendente, setPendente] = useState<EnvioPendente | null>(null);

  const sessaoRef = useRef<Sessao | null>(null);

  // O callback MAIS RECENTE do pai, lido na hora de usar. O pai passa arrows
  // inline (TicketDetailPage), e pôr a prop nas deps do efeito fecharia e
  // reabriria o socket a cada render dele. A ref resolve as duas coisas: o
  // socket nasce uma vez por chamado, e o callback nunca é velho.
  const onStatusChangeRef = useRef(onStatusChange);
  const onConfirmadoRef = useRef(onConfirmado);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
    onConfirmadoRef.current = onConfirmado;
  });

  useEffect(() => {
    const sessao: Sessao = {
      viva: true,
      carregaAnteriores: async () => false,
      enviarTexto: () => false,
      enviarComArquivo: async () => {},
      recarrega: () => {},
    };
    sessaoRef.current = sessao;

    // A verdade fica nas variáveis desta sessão; o estado do React é o
    // espelho delas para desenhar. Ler o estado do React aqui dentro daria o
    // valor do último render, e não o da última atualização.
    let atual: EstadoDaConversa = CONVERSA_VAZIA;
    let envio: EnvioPendente | null = null;

    const atualiza = (fn: (c: EstadoDaConversa) => EstadoDaConversa) => {
      if (!sessao.viva) return;
      atual = fn(atual);
      setConversa(atual);
    };
    const definePendente = (p: EnvioPendente | null) => {
      if (!sessao.viva) return;
      envio = p;
      setPendente(p);
    };

    // Outro chamado começa do zero, mesmo sem remontar: nada do anterior —
    // mensagens, cursor, envio pendente, recusa — vale para este.
    setConversa(CONVERSA_VAZIA);
    setPendente(null);
    setEncerramento(null);
    setErroHistorico(false);
    setRecuperacaoFalhou(false);
    setCarregandoAnteriores(false);

    let ws: WebSocket | null = null;
    let aberto = false;
    let encerrado = false;
    let tentativas = 0;
    let renovouSessao = false;
    let sincronizacao = 0;
    let ancora: ChatMessage | null = null;
    let conexaoSincronizada = false;
    let buscandoAnteriores = false;
    let timerReconexao: ReturnType<typeof setTimeout> | undefined;
    let timerConfirmacao: ReturnType<typeof setTimeout> | undefined;

    function confirma(msg: ChatMessage) {
      const p = envio;
      if (!p || !msg.client_message_id || msg.client_message_id !== p.chave) return;
      // A chave só vale com o remetente dela (`_envio_anterior` no backend).
      if (msg.sender_id !== currentUserId) return;
      clearTimeout(timerConfirmacao);
      definePendente(null);
      onConfirmadoRef.current?.(p);
    }

    function recebe(msgs: ChatMessage[]) {
      // Frame de outro chamado não entra, mesmo que chegue por este socket.
      const doChamado = msgs.filter((m) => m.ticket_id === ticketId);
      if (doChamado.length === 0) return;
      atualiza((c) => ({ ...c, mensagens: mesclaMensagens(c.mensagens, doChamado) }));
      doChamado.forEach(confirma);
    }

    async function carregaRecente(): Promise<void> {
      const minha = ++sincronizacao;
      const socketDoPedido = aberto ? ws : null;
      const ancoraDoPedido = ancora;
      // Uma releitura mais nova invalida esta; e a sessão morta invalida tudo.
      const valendo = () => sessao.viva && minha === sincronizacao;
      try {
        let pagina = await getChatMessages(ticketId, { limit: TAMANHO_DA_PAGINA });
        if (!valendo()) return;
        let lacuna = false;
        atualiza((c) => {
          const r = integraPaginaRecente(c, pagina, ancoraDoPedido);
          lacuna = r.lacuna;
          return r.estado;
        });
        pagina.items.forEach(confirma);

        let extras = 0;
        while (
          !lacuna &&
          extras < PAGINAS_EXTRAS_NA_RECUPERACAO &&
          precisaDescerMais(pagina, ancoraDoPedido, MARGEM_DE_GRAVACAO_TARDIA_MS)
        ) {
          pagina = await getChatMessages(ticketId, {
            limit: TAMANHO_DA_PAGINA,
            before: pagina.next_before!,
          });
          if (!valendo()) return;
          const daMargem = pagina;
          atualiza((c) => integraPaginaDeMargem(c, daMargem));
          daMargem.items.forEach(confirma);
          extras += 1;
        }

        // A lista é contínua até a mais nova que ela tem agora. Se o socket
        // estava aberto desde antes do pedido, continua sendo pelos frames.
        ancora = maisRecente(atual.mensagens);
        conexaoSincronizada = socketDoPedido !== null && socketDoPedido === ws && aberto;
        setErroHistorico(false);
        setRecuperacaoFalhou(false);
      } catch {
        if (!valendo()) return;
        if (atual.carregado) setRecuperacaoFalhou(true);
        else setErroHistorico(true);
      }
    }

    function naoConfirmadoPeloSocket() {
      const p = envio;
      if (p && p.arquivoId === null && p.estado === "enviando") {
        clearTimeout(timerConfirmacao);
        definePendente({ ...p, estado: "nao_confirmado" });
      }
    }

    function encerra(motivo: MotivoDoEncerramento) {
      encerrado = true;
      setEncerramento(motivo);
      setEstadoDoSocket("encerrado");
    }

    function trataQuadro(bruto: unknown) {
      let q: Quadro;
      try {
        q = JSON.parse(bruto as string) as Quadro;
      } catch {
        return; // quadro malformado
      }
      if ((q.type === "message" || q.type === "ack") && q.data) {
        // O frame passa pela MESMA normalização do histórico: sem ela, a foto
        // de uma mensagem nova quebraria com a API em outro domínio.
        const msg = normalizaMensagem(q.data);
        recebe([{ ...msg, client_message_id: msg.client_message_id ?? q.client_message_id }]);
        return;
      }
      if (q.type === "status_update" && q.data?.status) {
        onStatusChangeRef.current?.(q.data.status);
        return;
      }
      if (q.type === "error") {
        // Erro com a chave do envio pendente: aquele envio foi recusado, e o
        // próximo nasce com chave nova (a recusa pode ser da própria chave).
        if (q.client_message_id && envio && q.client_message_id === envio.chave) {
          clearTimeout(timerConfirmacao);
          definePendente(null);
        }
        if (q.detail) toast.error(q.detail);
      }
    }

    function conecta() {
      if (!sessao.viva || encerrado) return;
      clearTimeout(timerReconexao);
      setEstadoDoSocket("connecting");
      const meu = new WebSocket(buildWsUrl(ticketId));
      ws = meu;
      const deste = () => sessao.viva && ws === meu;

      meu.onopen = () => {
        if (!deste()) return;
        aberto = true;
        tentativas = 0;
        renovouSessao = false;
        setEstadoDoSocket("connected");
        void carregaRecente();
      };
      meu.onmessage = (ev) => {
        if (deste()) trataQuadro(ev.data);
      };
      meu.onerror = () => {
        if (deste()) setEstadoDoSocket("disconnected");
      };
      meu.onclose = (ev) => {
        if (!deste()) return;
        ws = null;
        aberto = false;
        if (conexaoSincronizada) ancora = maisRecente(atual.mensagens);
        conexaoSincronizada = false;
        naoConfirmadoPeloSocket();

        // Os fechamentos de recusa chegam com código desde a F1-B-04a (o
        // backend aceita e fecha). Antes eram 1006 e a tela reconectava para
        // sempre.
        if (ev.code === WS_ACEITE_POLITICA_PENDENTE) {
          encerra("politica");
          avisaAceitePoliticaPendente();
          return;
        }
        // 4003 é o backend anterior ao #105; o significado é o mesmo.
        if (ev.code === 4004 || ev.code === 4003) {
          encerra("chamado");
          return;
        }
        if (ev.code === 4001) {
          // Uma vez: o access token pode só ter vencido. O GET passa pelo
          // interceptor, que renova num 401 (ou leva ao login), e o socket
          // seguinte já sai com o token novo. Um segundo 4001 é definitivo.
          if (renovouSessao) {
            encerra("sessao");
            return;
          }
          renovouSessao = true;
          setEstadoDoSocket("connecting");
          void carregaRecente().then(conecta);
          return;
        }
        setEstadoDoSocket("disconnected");
        timerReconexao = setTimeout(conecta, esperaDaReconexao(tentativas));
        tentativas += 1;
      };
    }

    sessao.carregaAnteriores = async () => {
      if (buscandoAnteriores || !atual.temAnteriores || !atual.cursor) return false;
      const cursor = atual.cursor;
      buscandoAnteriores = true;
      setCarregandoAnteriores(true);
      try {
        const pagina = await getChatMessages(ticketId, { limit: TAMANHO_DA_PAGINA, before: cursor });
        if (!sessao.viva) return false;
        const novo = integraPaginaAnterior(atual, pagina, cursor);
        if (novo === null) return false;
        atualiza(() => novo);
        return true;
      } catch (err) {
        if (sessao.viva) {
          toast.error(getApiError(err, "Não foi possível carregar as mensagens anteriores."));
        }
        return false;
      } finally {
        buscandoAnteriores = false;
        if (sessao.viva) setCarregandoAnteriores(false);
      }
    };

    sessao.enviarTexto = (conteudo) => {
      const p = envio;
      if (p?.estado === "enviando" || !aberto || !ws) return false;
      // O mesmo texto que ficou sem confirmação sai com a MESMA chave: se a
      // primeira tentativa foi gravada, o backend devolve a gravada (ack com
      // `duplicate`) em vez de gravar outra.
      const chave =
        p && p.arquivoId === null && p.conteudo === conteudo ? p.chave : novaChaveDeEnvio();
      try {
        ws.send(JSON.stringify({ content: conteudo, client_message_id: chave }));
      } catch {
        return false;
      }
      definePendente({ chave, conteudo, arquivoId: null, estado: "enviando" });
      clearTimeout(timerConfirmacao);
      timerConfirmacao = setTimeout(() => {
        if (envio?.chave === chave && envio.estado === "enviando") {
          definePendente({ ...envio, estado: "nao_confirmado" });
        }
      }, ESPERA_DA_CONFIRMACAO_MS);
      return true;
    };

    sessao.enviarComArquivo = async (conteudo, arquivoId) => {
      const p = envio;
      if (p?.estado === "enviando") return;
      const chave =
        p && p.arquivoId === arquivoId && p.conteudo === conteudo ? p.chave : novaChaveDeEnvio();
      const este: EnvioPendente = { chave, conteudo, arquivoId, estado: "enviando" };
      definePendente(este);
      try {
        const gravada = await sendMessageWithLibraryFile(ticketId, conteudo, arquivoId, chave);
        if (!sessao.viva) return;
        // Entra direto, sem esperar o frame: com o socket fora, o frame não
        // vem. Quando vier, a mescla por id não repete.
        recebe([{ ...gravada, client_message_id: gravada.client_message_id ?? chave }]);
        if (envio?.chave === chave) {
          // Backend que não ecoa a chave: a resposta 2xx já é a confirmação.
          definePendente(null);
          onConfirmadoRef.current?.(este);
        }
      } catch (err) {
        if (!sessao.viva) return;
        // Sem resposta, não se sabe se gravou: fica pendente com a chave, e o
        // reenvio não duplica. Com resposta, a recusa é definitiva.
        if (isAxiosError(err) && !err.response) {
          definePendente({ ...este, estado: "nao_confirmado" });
          return;
        }
        definePendente(null);
        throw err;
      }
    };

    sessao.recarrega = () => {
      void carregaRecente();
    };

    // A rede voltou: não espera o fim do backoff.
    const aoVoltarARede = () => {
      if (sessao.viva && !encerrado && ws === null) conecta();
    };
    window.addEventListener("online", aoVoltarARede);

    void carregaRecente();
    conecta();

    return () => {
      sessao.viva = false;
      clearTimeout(timerReconexao);
      clearTimeout(timerConfirmacao);
      window.removeEventListener("online", aoVoltarARede);
      const ultimo = ws;
      ws = null;
      ultimo?.close(1000);
    };
  }, [ticketId, currentUserId]);

  const carregaAnteriores = useCallback(
    () => sessaoRef.current?.carregaAnteriores() ?? Promise.resolve(false),
    [],
  );
  const enviarTexto = useCallback(
    (conteudo: string) => sessaoRef.current?.enviarTexto(conteudo) ?? false,
    [],
  );
  const enviarComArquivo = useCallback(
    (conteudo: string, arquivoId: string) =>
      sessaoRef.current?.enviarComArquivo(conteudo, arquivoId) ?? Promise.resolve(),
    [],
  );
  const recarrega = useCallback(() => sessaoRef.current?.recarrega(), []);

  return {
    mensagens: conversa.mensagens,
    temAnteriores: conversa.temAnteriores,
    carregado: conversa.carregado,
    carregandoAnteriores,
    erroHistorico,
    recuperacaoFalhou,
    estadoDoSocket,
    encerramento,
    pendente,
    carregaAnteriores,
    enviarTexto,
    enviarComArquivo,
    recarrega,
  };
}
