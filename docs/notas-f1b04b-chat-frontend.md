# Notas da F1-B-04b — frontend do chat (sessão de 04/11/2026)

Arquivo exclusivo desta sessão. **Não é documentação final:** as duas entradas
abaixo estão prontas para serem integradas ao `Changelog.md` e ao
`docs/decisoes-e-regras.md` por quem fizer a integração, sem conflito com as
outras frentes. O changelog do app (`frontend/src/data/changelog.ts`) também
não foi tocado: a versão é decisão da integração.

Base: `main` 6e9a55d (PR #105 mesclado, nada implantado).

---

## 1. Entrada para o `Changelog.md`, em *[Não publicado]*

> Colocar logo abaixo da entrada da F1-B-04a.

### Chat: histórico das mais recentes, reconexão com recuperação e envio confirmado — frontend (F1-B-04b, 04/11/2026)

Auditoria Geral: parte de frontend do FUN-30 e do FUN-32. **Sem migration,
sem variável nova, sem mudança no backend.** Depende da F1-B-04a no ar:
**backend antes do front** — com o backend anterior, o GET sem parâmetro
devolve as 50 MAIS ANTIGAS e o envio não tem `ack`.

⚠️ **Recuperação reduzida, não garantida.** Mensagem com `created_at` antigo
que comita durante uma queda é relida se estiver até 90 s antes da última
mensagem confirmada; mais antiga que isso e dentro do trecho já carregado, só
aparece recarregando a página. Ver "Lacuna conhecida" em
`decisoes-e-regras.md`.

- **O chat abre nas 100 mensagens mais recentes**, e o botão "Carregar
  mensagens anteriores" pede as de antes pelo cursor (`before`/`next_before`),
  sem repetir nem pular mensagem do mesmo instante. Antes, abria nas 100 mais
  antigas e as novas não apareciam em conversa longa.
- **O histórico não apaga mais o que chegou pelo socket.** A página entra
  mesclada por id na ordem `(created_at, id)` do backend, em microssegundos.
- **Reconexão com espera crescente** (1 s, 2 s, 4 s… até 30 s) e imediata
  quando a rede volta. A cada reabertura a página recente é relida e mesclada;
  uma queda que deixou passar mais de uma página troca a janela em vez de
  deixar um buraco no meio da conversa.
- **Recusas do servidor param de reconectar e dizem por quê:** 4004/4003
  ("chamado não disponível"), 4428 (aceite da Política, com a tela de aceite),
  4001 (renova a sessão uma vez pelo interceptor; no segundo, "sessão
  expirou"). Antes, a tela reconectava a cada 3 s para sempre.
- **O texto só sai do campo quando o servidor confirma** (`ack` ou eco com a
  `client_message_id`). Sem confirmação — queda, ou 60 s sem resposta —, o
  texto fica no campo com o aviso "Envio não confirmado", e enviar de novo
  reusa a chave: o backend devolve a gravada em vez de duplicar. O envio com
  arquivo da biblioteca (REST) segue a mesma regra.
- **A rolagem respeita quem está lendo:** só desce sozinha com a pessoa no fim
  ou na mensagem dela; lendo acima, aparece "Novas mensagens"; carregar
  anteriores mantém o que estava na tela.
- **Troca de chamado não carrega nada do anterior:** o painel remonta por
  chamado — rascunho, arquivo escolhido, resumo, envio pendente, socket e
  respostas atrasadas ficam no chamado de onde vieram.
- **Arquivo que virou interno aparece como "Arquivo indisponível"** para o
  cliente, também no tempo real (`library_file_unavailable`).

---

## 2. Seção para o `docs/decisoes-e-regras.md`

> Colocar depois de "Envio idempotente no chat".

## Chat no navegador: recuperação e envio (F1-B-04b, 04/11/2026)

Código: `frontend/src/lib/conversaDoChat.ts` (regras, funções puras) e
`frontend/src/lib/useConversaDoChat.ts` (ciclo de vida).

**Ordem.** A lista é ordenada por `(created_at, id)`, igual ao backend, com o
instante lido em microssegundos (o `Date` só guarda ms) e o `id` comparado como
texto, que é a ordem do `uuid` no Postgres. Mescla é sempre por id; a versão
mais nova de uma mensagem vence (foto renovada, arquivo que ficou
indisponível).

**Socket antes da releitura.** A cada `onopen`, a página recente é relida. Com
o socket já registrado na sala, o que comitar depois da leitura chega pelo
frame. O histórico também é pedido na montagem (para aparecer com o socket
fora): são dois GET na abertura, e o da montagem é descartado se chegar depois
do da abertura.

**Âncora de continuidade.** A tela guarda a mensagem mais nova até onde a lista
é sabidamente contínua. Ela só avança quando uma releitura termina com o
socket aberto; uma conexão que cai antes disso não a move (os frames dela são
mais novos que o buraco). Na releitura:
- a página alcança a âncora (ou não há página anterior): mescla, e o cursor das
  antigas fica;
- não alcança: lacuna maior que uma página. O trecho anterior à página sai da
  tela e volta pelo "carregar anteriores" — nunca um buraco invisível.

**Descida de margem.** Se a página recente não cobre 90 s antes da âncora, a
releitura desce mais até 3 páginas. 90 s cobre o caminho mais longo entre
carimbo e commit que o backend tem hoje (Helô: embedding até 10 s + LLM até
30 s).

**Lacuna conhecida.** Mensagem carimbada mais de 90 s antes da âncora, que
comita durante a queda, cai atrás da janela relida. Se o trecho dela já estava
na tela, ela só aparece num recarregamento. O teste
`LACUNA CONHECIDA` em `ChatPanel.recuperacao.test.tsx` prende esse limite.
Fechar exige ordem de commit no backend (ver o relatório da sessão).

**Envio.** Todo envio leva `client_message_id` (UUID v4 por
`crypto.getRandomValues`, que existe também fora de https). Confirma: `ack`,
frame da sala ou linha do histórico com a chave **e** o remetente igual ao
usuário. Não confirmado em 60 s ou na queda: o texto fica, o campo destrava;
reenviar o mesmo texto reusa a chave. Erro do servidor com a chave descarta a
chave. O campo esvazia na confirmação só se o texto não foi mexido.

**Fechamentos.** 4004 e 4003: encerra ("chamado não disponível"). 4428:
encerra e dispara o aviso do re-aceite. 4001: um GET para o interceptor
renovar o token e uma reconexão; o segundo 4001 seguido encerra ("sessão
expirou"). O direito à renovação volta depois de uma conexão que abriu.
Qualquer outro código: reconecta com 1 s, 2 s, 4 s… até 30 s, e na hora com o
evento `online`.

**Troca de chamado.** `ChatPanel` remonta por `key={ticketId}`. Além disso,
cada sessão do hook ignora resposta e evento depois de morta, e cada socket
ignora evento depois de substituído.

---

## 3. Fora do escopo desta sessão (relatado, não feito)

- **Anexo do chamado em tempo real:** os eventos "Anexo adicionado" vêm do
  histórico do chamado, carregado pela `TicketDetailPage`; anexo enviado por
  outra pessoa só aparece recarregando. É arquivo de outra frente.
- **Corrida latente no `ChatPanel.test.tsx`:** com `mockResolvedValue`
  atrasado 60 ms, 10 casos falham (na `main`, 14+): afirmam em `getBy` logo
  depois de um `act` vazio. Não é regressão; os casos novos não têm o
  problema.
- **Changelog do app** (`frontend/src/data/changelog.ts`): pede versão nova.

---

## 4. Conferência visual (04/11/2026)

Feita no navegador contra backend e banco locais (pgserver, Redis falso).
Viewport real: 844 px de largura. Celular: iframe de 390 px dentro da
mesma aba — **emulado**, sem toque nem densidade de pixel de aparelho.

- **D1 (corrigido, 5a205fe):** o aviso "Não foi possível atualizar a conversa
  depois da reconexão" ficava no topo da lista rolável, invisível para quem
  estava no fim. Agora é faixa acima da lista.
- O desenho da recuperação por sequência no servidor está em
  `docs/estudo-sequencia-do-chat.md` — desenho, não implementado.
