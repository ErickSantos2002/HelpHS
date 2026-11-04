# Recuperação confiável do chat — estudo de desenho (F1-B-04b)

Sessão 1, 04/11/2026. **Só desenho**: nenhuma linha de backend, nenhuma
migration. Base lida: `main` 6e9a55d (`backend/app/routers/chat.py`,
`app/services/helo.py`, `app/services/chat_backplane.py`). Cada afirmação
abaixo é marcada **[código]** (lida no código), **[medido]** (observada nesta
sessão, em ambiente local) ou **[hipótese]** (não verificada).

---

## 1. Diagnóstico da lacuna

### 1.1 O que acontece hoje

1. O carimbo `created_at = now` é feito **antes** de tudo o que demora
   **[código]**: REST `chat.py:725`, WS `chat.py:1139`. Depois vêm, na mesma
   transação:
   - a gravação idempotente (`_grava_uma_vez`, SAVEPOINT);
   - a Helô (embedding até 10 s + LLM até 30 s, quando o cliente escreve);
   - as notificações;
   - a transição de status;
   - só então `commit_e_notificar`.
2. A fala da Helô ganha `created_at` próprio, no meio da transação
   (`helo.py:551`) **[código]**.
3. A lista ordena por `(created_at, id)`, e o cursor `before` anda nessa ordem
   **[código]**.

**Consequência:** a ordem de `created_at` **não é** a ordem de commit. Um
exemplo em que a mensagem nunca aparece:

- T1 carimba às 10:00:00 e fica 40 s na Helô.
- T2 carimba às 10:00:05 e faz commit às 10:00:06.
- O cliente sincroniza às 10:00:10. A âncora dele fica em 10:00:05 (a mais
  nova que ele viu).
- T1 faz commit às 10:00:40, com carimbo de 10:00:00 — **atrás** da âncora.
- Se o frame de T1 se perder, nenhuma releitura "a partir da âncora" o traz.

### 1.2 O que o front da B-04b já cobre

Ao reconectar, o front relê a partir da âncora menos uma margem de 90 s, com
até 3 páginas extras.

- Cobre o orçamento normal da Helô (40 s).
- **Não** cobre:
  - atraso maior que 90 s (espera de lock, banco lento, Helô acima do teto);
  - uma conversa com mais de 400 mensagens dentro da margem.

Isso está documentado no teste **LACUNA CONHECIDA**
(`ChatPanel.recuperacao.test.tsx`). O teste continua lá, sem alteração.

### 1.3 Por onde um frame se perde

| Caminho | Situação |
|---|---|
| Processo cai entre o commit e o `broadcast` | **[código]** a mensagem fica no banco e o socket cai junto. A releitura no `onopen` cobre, salvo o caso 1.1. |
| `send_json` falha para um socket | **[código]** `entregar_local` (`chat.py:150-165`) tira o socket da sala **sem fechá-lo**. Se o laço de recepção continuar vivo, o cliente fica "ao vivo" e não recebe mais nada, até reconectar por outro motivo. Gatilho realista (falha transitória num socket vivo, ou payload que não serializa, o que derruba a sala inteira) **[hipótese — não observado]**. |
| Entre `accept()` e `manager.connect` | **[código]** não há `await` entre os dois (`chat.py:1028-1030`). Num processo asyncio, nenhum broadcast entra ali. **Não é janela.** A janela real fica entre o GET do histórico e o socket abrir, e o front a fecha relendo no `onopen` (o "GET duplicado" é isso, de propósito). |
| Backplane Redis fora do ar | **[código]** `publicar` engole a falha; a reassinatura leva `ESPERA_RECONEXAO`. Com um worker só (`start.sh`), não afeta. Com mais de um, frame de outro worker se perde sem o socket cair. |
| Frames fora de ordem | **[código]** cada transação faz broadcast depois do próprio commit, em corrotinas independentes. Dois commits próximos podem chegar trocados. O front já ordena e dedupe. |

---

## 2. Alternativas

| | Garantia real | Falhas | Custo / impacto no PG | Migration | Cliente antigo | Deploy / rollback |
|---|---|---|---|---|---|---|
| **A. Contador por chamado, atribuído no commit** (gatilho de restrição DEFERRED) | Ordem da `seq` = ordem de commit **por chamado**, sem buracos por rollback. | Buraco só por exclusão física de mensagem (o cliente tolera, ver §3). | Um `UPDATE tickets` por mensagem, no fim da transação. Lock da linha do chamado por milissegundos. Uma versão a mais da linha da mensagem. | Sim, aditiva. | Ignora o campo. | Gatilho no banco vale até para imagem antiga, mesmo em rollback de imagem. |
| **A'. O mesmo contador, atribuído pela aplicação** logo antes do `commit_e_notificar` | A mesma, **enquanto todo escritor chamar o helper**. | Escritor esquecido grava `seq` nula. Hoje são 4: REST, WS, saudação (`helo.py:301`), fala da Helô. | Igual a A, sem gatilho. | Sim, aditiva. | Ignora. | Imagem antiga em rollback grava nulas, invisíveis à sincronização depois de voltar. |
| **B. BIGSERIAL / SEQUENCE como `after_id`** | **Nenhuma** de ordem: o número é tirado na inserção, não no commit. | É exatamente a lacuna de hoje, com outro nome. Rollback deixa buraco. | Barato. | Sim. | Ignora. | Simples. **Rejeitada.** |
| **C. Marca de transação** (`xid8` por linha + `pg_snapshot_xmin` como cursor seguro) | Correta sem lock: toda linha com xid abaixo do xmin do snapshot já terminou. | Transação longa (Helô de 40 s) segura o xmin; cada releitura repete até ~40 s de mensagens (o dedupe absorve). | Coluna `xid8`; leitura com `pg_current_snapshot()`. | Sim. | Ignora. | Específica do PG13+, difícil de explicar e de testar. **Não recomendada.** |
| **D. Carimbar `created_at` logo antes do commit**, mantendo a margem | Nenhuma formal. O atraso cai de ~40 s para o tempo do `commit_e_notificar` (ms). | Concorrência ainda intercala `now()` e commit; só a margem cobre. | Zero. | Não. | Igual. | Trivial. **Muda o significado de `created_at`** (hora do commit, não do recebimento) e o instante do SLA de primeira resposta, se usar o mesmo `now`. Pede o desenho em 5 partes. |
| **E. Reconciliação periódica** (front relê os últimos N min a cada X s) | Nenhuma; só reduz a janela. | Custo proporcional a clientes × frequência. | Leituras constantes. | Não. | — | Simples. |
| **F. Buffer de replay no servidor** (anel por sala, em memória) | Só enquanto o processo vive. | Some no restart, que é quando mais se precisa; não atravessa workers. | Memória. | Não. | — | **Rejeitada.** |
| **G. Tabela de eventos (outbox) com `seq` por chamado** | A de A, e cobre também `status_update` e anexo. | — | Uma tabela a mais, que cresce. | Sim, maior. | Ignora. | Mais complexa. É o caminho **se** status e anexo também precisarem de recuperação (hoje não precisam: o status vem com o chamado). |

### Recomendação: **A** (gatilho DEFERRED), com D como decisão separada

O gatilho é o único desenho em que nenhum caminho de escrita consegue esquecer
a `seq`. Isso vale para os 4 escritores de hoje, para os scripts avulsos e
para uma imagem antiga durante um rollback. Além disso, ele atribui a `seq` no
commit, que é o que dá a garantia de ordem.

O custo de não ser "código Python visível" se paga com testes no PG real (a
suíte já roda em Postgres).

Se a Sessão 0 preferir lógica na aplicação, **A'** tem as mesmas garantias,
com a condição explícita de "todo escritor chama o helper". Essa condição
precisaria de um teste que varre os escritores (AST, como na Fase SEC).

---

## 3. Contrato recomendado

### 3.1 Banco

- `tickets.chat_seq BIGINT NOT NULL DEFAULT 0`. No PG 11+ o default é
  instantâneo, sem reescrever a tabela.
- `chat_messages.seq BIGINT NULL`.
- Índice único parcial `(ticket_id, seq) WHERE seq IS NOT NULL`.
- Gatilho `CONSTRAINT TRIGGER ... AFTER INSERT ON chat_messages DEFERRABLE
  INITIALLY DEFERRED FOR EACH ROW`. Ele faz:

  ```sql
  UPDATE tickets SET chat_seq = chat_seq + 1 WHERE id = NEW.ticket_id RETURNING chat_seq
  ```

  e depois `UPDATE chat_messages SET seq = <valor> WHERE id = NEW.id`.

### 3.2 Por que a ordem é a do commit (sem supor que SEQUENCE é)

1. O gatilho deferido roda **no COMMIT**. Ele trava a linha do chamado, e o
   lock só solta quando o commit termina.
2. T2, do mesmo chamado, espera esse lock. Em READ COMMITTED, o UPDATE de T2
   reavalia sobre a versão confirmada por T1 e obtém n+1.
3. Logo, T2 faz commit depois de T1, e `seq` cresce na ordem de commit.
4. Rollback (inclusive do SAVEPOINT da chave repetida) descarta o evento do
   gatilho **e** o incremento: **sem buraco**.
5. Quem lê `seq > k` e vê n+1 já veria n, porque o commit de n terminou antes
   de n+1 sequer obter o número.

### 3.3 Lock: quando entra, quando sai, por que não há deadlock

- **Entra:** no COMMIT, no último passo da transação, e é o último lock
  pedido.
- **Sai:** no fim do commit (ou no rollback).
- **Duração:** dois UPDATEs por linha inserida, em milissegundos. Nunca
  atravessa a Helô, porque ela já terminou.
- **Por que não há deadlock:** para haver ciclo, uma transação teria de
  segurar a linha do chamado e esperar algo que outra, também esperando o
  chamado, segura.
  - As transações do chat pedem, nesta ordem: a entrada do índice único da
    chave (no SAVEPOINT, primeiro passo de escrita) → [hipótese, abaixo]
    eventualmente a linha do chamado, pelo autoflush → a linha do chamado no
    COMMIT.
  - A única espera por terceiros antes disso é a da chave repetida. Ela só
    ocorre entre dois envios da **mesma** chave, e quem espera ainda não pediu
    o chamado.
  - Regra a manter (e testar): **nenhum caminho trava o chamado e depois
    insere mensagem com chave de outro**.
- **[hipótese — medir na implementação]:** a transação já faz UPDATE do
  chamado hoje (`register_first_response`, `_apply_chat_transition`). Com o
  autoflush, a escrita de `register_first_response` pode ir ao banco no
  primeiro SELECT da Helô e segurar a linha do chamado durante a chamada ao
  LLM. Isso **já** serializaria hoje, por até 40 s, os envios do mesmo
  chamado e o PATCH de status da equipe. A `seq` não piora isso, mas
  herdaria a espera.
  - Medir com `pg_locks` e uma Helô lenta simulada.
  - Se confirmar, mover `register_first_response` para depois da Helô é uma
    correção independente.

### 3.4 Idempotência

- Repetição detectada no SAVEPOINT: o evento do gatilho é descartado com o
  SAVEPOINT. A resposta devolve a linha existente, **com a `seq` dela**.
- O `ack` com `duplicate: true` passa a levar `seq`.

### 3.5 API (aditiva)

- Toda mensagem ganha `seq: int | null`, no REST, nos frames `message` e no
  `data` do `ack`.
- `GET /tickets/{id}/messages?after_seq=k&limit≤100`:
  - devolve `seq > k`, **em ordem de `seq`**, com `has_more`;
  - mutuamente exclusivo com `before`/`offset` (422 se vierem juntos);
  - `k` fica sempre ≥ 0.
- O GET "mais recentes", sem parâmetro, segue em `(created_at, id)`, como hoje.
  A exibição continua por `created_at`, o que mantém o histórico legado
  coerente.
- Mensagens legadas (`seq` nula) nunca voltam por `after_seq`. Não precisam:
  chegam pelo `before`.
- **Backfill: não** (regra "backfill nunca em migration").
  - Atribuir `seq` às antigas depois de ligar o contador colidiria com as
    novas.
  - Se a Sessão 0 quiser `seq` no legado, só por script avulso **antes** de
    ligar o gatilho, e com o contador inicializado no máximo.
  - Recomendação: deixar nulas.

### 3.6 Como o cliente acha o que falta

- **Âncora** = a maior `seq` **confirmada pelo servidor**, isto é, devolvida
  por uma resposta `after_seq` com `has_more=false`, ou alcançada por frames
  contíguos (k+1, k+2…).
- Frame com `seq > âncora + 1` → agenda um `after_seq=âncora`. A resposta
  pode não trazer a lacuna (mensagem apagada fisicamente). Mesmo assim a
  âncora avança para o máximo devolvido: buraco de exclusão não trava o
  cliente.
- **Queda longa:** página após página até `has_more=false`. Acima do teto
  (sugestão: 3 páginas), troca a janela pelas mais recentes, como a B-04b já
  faz.

---

## 4. Migration

**Upgrade (uma revisão):**

- duas colunas;
- o índice parcial;
- a função plpgsql;
- o constraint trigger.

`CREATE INDEX` numa tabela com `seq` toda nula: o índice nasce vazio, mas
varre a tabela. Antes de decidir por `CONCURRENTLY` (que exige
`autocommit_block` no alembic), medir o tamanho de `chat_messages` em
produção. **Não medido aqui** (produção fora do escopo).

**Downgrade:** `DROP TRIGGER`, `DROP FUNCTION`, `DROP INDEX`,
`DROP COLUMN` × 2. Não perde dado do usuário, só a numeração.

**Testes da implementação** (PG real):

1. Ordem de commit: duas transações concorrentes com commit invertido →
   `seq` na ordem do commit.
2. Rollback de transação e de SAVEPOINT → sem buraco.
3. Repetição da chave → mesma `seq`.
4. Helô: cliente n-1, Helô n.
5. Saudação da abertura recebe `seq = 1`.
6. `after_seq` com `has_more` e com 422 junto de `before`.
7. Ausência de deadlock: N envios concorrentes no mesmo chamado + PATCH de
   status, com `lock_timeout`.
8. Mutação: gatilho `INITIALLY IMMEDIATE` (insere cedo) → o teste 1 tem de
   morrer.

---

## 5. Deploy e rollback

Lembrete (memória, medido em 03/11): imagem anterior + banco no head novo =
o boot morre (`set -e` + revision desconhecida).

1. **Passo 1 — backend** (migration + `seq` nos payloads + `after_seq`).
   - Front atual continua funcionando: ignora `seq`, nunca manda `after_seq`.
2. **Passo 2 — front.** Usa `after_seq` **só quando** a página recebida trouxe
   `seq`; senão, o algoritmo de hoje (âncora por `created_at` + margem).
   - Assim a ordem dos dois deploys não importa, e o front novo sobrevive a
     um backend revertido.
3. **Rollback do backend:**
   - **descer** a migration antes de trocar a imagem; **ou**
   - reverter o código **mantendo o arquivo** da revisão.

   Com o gatilho no banco, a imagem antiga continua gerando `seq` (vantagem
   de A sobre A').

---

## 6. Integração no `useConversaDoChat` (NÃO implementada)

**Fica intacto:**

- paginação para trás (`before`, `integraPaginaAnterior`);
- dedupe por `id` (`mesclaMensagens`);
- ordenação de exibição por `created_at` em micros + `id`;
- confirmação por `client_message_id` (o `ack` só ganha `seq`), rascunho
  guardado e espera de 60 s;
- rolagem (`useLayoutEffect`, "Novas mensagens");
- reconexão com backoff, `online`, 4001/4004/4428;
- isolamento por chamado (`key={ticketId}`, guarda `viva`, guarda `deste()`
  do socket).

**Muda:**

- a sessão do hook ganha `ancoraSeq: number | null`;
- no `onopen`:
  - com `ancoraSeq` → laço `after_seq` até `has_more=false`, no máximo 3
    páginas;
  - acima disso → `integraPaginaRecente` com a lacuna, como hoje;
  - sem `ancoraSeq` (backend antigo ou só legado) → o caminho atual;
- `precisaDescerMais` / `integraPaginaDeMargem` só no caminho de
  compatibilidade;
- frame com `seq` não contígua → dispara a mesma releitura, protegida pelo
  contador `sincronizacao`, que já descarta resposta velha;
- **a âncora `seq` só avança por resposta confirmada ou frame contíguo**,
  nunca pelo maior número visto. É a mesma regra da âncora atual, que só anda
  numa sincronização com o socket aberto.

O teste **LACUNA CONHECIDA** vira, **nesse dia e de propósito**, "tardia além
da margem É recuperada quando o servidor manda `seq`". O caso sem `seq`
continua provando a lacuna do caminho de compatibilidade.
