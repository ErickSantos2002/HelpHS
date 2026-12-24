# Decisões e regras de negócio — HelpHS

Registro das regras que **não dá para deduzir lendo o código** e das decisões
tomadas junto ao cliente. Atualizado em 24/08/2026 (v1.8.0, ainda não publicada).

Para o histórico voltado ao usuário final, veja `frontend/src/data/changelog.ts`.
Para o detalhe de cada tabela, o `Documentação/Dicionario_Dados_HelpDesk_v1.docx`.
Para o registro do que mudou a cada dia de trabalho, `mudanças.md` e
`Changelog.md` na raiz.

---

## SLA

**Jornada: segunda a sexta, 08:00–17:00 (9 horas úteis por dia).**

O valor vive em `backend/app/utils/sla.py` (`_WORK_START` / `_WORK_END`). Havia
divergência entre as fontes: o docstring do módulo e o Dicionário de Dados diziam
18:00, enquanto a constante virou 17:00 no commit `5954d3b`. O documento de
Requisitos (RN-013) sempre disse 08h–17h, e o cliente confirmou 9h/dia em
05/08/2026. Documentação e testes foram alinhados ao código.

Feriados não são modelados nesta versão — só fins de semana.

### Quando o prazo é carimbado (22/09/2026)

**O chamado nasce sem prioridade e, portanto, sem prazo.** Quem carimba os dois
prazos é a triagem — técnico ou administrador, pelo
`PATCH /tickets/{id}/priority`. Até lá o chamado não tem `sla_response_due_at`
nem `sla_resolve_due_at`, não mostra relógio na tela e fica **fora do
denominador** da conformidade de SLA. Ele continua contando no total de
chamados, num balde próprio ("Sem prioridade").

**O prazo conta da ABERTURA, não da triagem.** `apply_sla_config` recebe
`ticket.created_at`, e não o instante do clique: o RN-013 diz que o SLA conta
da abertura até a resolução, e classificar não é recomeçar. A consequência foi
decidida com ela à vista — **triagem demorada entrega um chamado que já nasce
vencido**, e é assim que a demora aparece na conformidade em vez de sumir.

Duas exceções, as duas pelo mesmo princípio de não desfazer conclusão alheia:

- **Resposta já dada não vira violação retroativa.** `check_breaches` só olha o
  prazo de resposta enquanto `sla_first_response` é nulo. Quem respondeu antes
  de o prazo existir não passa a dever resposta.
- **Chamado encerrado não tem o prazo recalculado.** Corrigir a prioridade de
  um chamado resolvido, fechado ou cancelado grava o campo e o histórico, e
  deixa os prazos como estão — uma justificativa de violação já escrita se
  apoia neles.

**Na ordenação por prioridade, o não triado vem PRIMEIRO** — sem prioridade →
crítica → alta → média → baixa. Vale no `sort_by=priority` da API e no quadro
de chamados, com a mesma régua. O motivo é o prazo: ele corre desde a abertura,
então o chamado que espera triagem no fim da fila fica escondido justamente
enquanto o relógio anda. É ordem operacional — "sem prioridade" continua não
sendo um nível, e continua fora do denominador da conformidade. Prioridade
**desconhecida** (valor que o banco tenha e o código não conheça) vai para o
fim, não para o começo.

O desenho completo, com as cinco decisões aprovadas, está em
`docs/superpowers/specs/2026-09-22-prioridade-definida-na-triagem-design.md`.

### O contador da tela conta HORAS ÚTEIS (23/09/2026)

**O prazo mostrado no chip e na barra do cartão é tempo ÚTIL restante**, não a
diferença entre o relógio e o vencimento. Um prazo de 12h úteis carimbado às
09:11 mostra `12h 0m úteis`, e não as 27 horas corridas até 12:11 do dia
seguinte.

O contador **congela fora do expediente** — 17:00 às 08:00, fim de semana e
feriado — e volta a andar quando a jornada seguinte começa.

**O frontend não tem calendário.** O backend manda os minutos úteis restantes
(`business_minutes_between`), o prazo efetivo e o estado do expediente
(`estado_do_expediente`), e a tela só desconta o tempo que passa. Jornada, fim
de semana e feriado têm uma fonte só: `backend/app/utils/sla.py`. O fuso em que
o vencimento é exibido também viaja no contrato (`FUSO_DA_JORNADA`), para não
existir literal de fuso no frontend.

O prazo que a tela mostra é o **efetivo** (`prazo_efetivo` = carimbado + pausa
acumulada) — o mesmo que `check_breaches` compara. Antes o chip usava o prazo
cru e, num chamado pausado por três horas, escrevia "Vencido" três horas antes
de o motor concordar.

### Estender o prazo de resolução (23/09/2026)

**Técnico e administrador podem prorrogar o prazo de RESOLUÇÃO** em 1, 3, 5, 15
ou 30 **dias úteis**, com justificativa obrigatória que o cliente lê. O SLA de
**resposta** não é afetado.

Regras que valem a pena estar aqui:

- **O prazo original nunca é sobrescrito.** `sla_resolve_due_at` continua sendo
  o que a prioridade carimbou; o que cresce é `sla_resolve_extension_total_min`,
  um acumulador de minutos úteis. Guardar o acumulado — e não um prazo pronto —
  é o que faz +3 e depois +1 valerem exatamente +4, e o que faz a extensão
  sobreviver a uma troca de prioridade, que recarimba só a base.
- **Só antes de vencer.** A recusa compara `now` com o prazo efetivo do motor,
  e **não** com `sla_resolve_breach` — a flag só é recalculada em escrita, e um
  chamado vencido e intocado chega com ela falsa. A extensão serve para evitar
  o atraso, não para desfazê-lo.
- **Prorrogar não apaga violação já marcada.** O que aconteceu, aconteceu.
- **Reabrir zera a extensão do ciclo novo**, e não apaga os registros do ciclo
  anterior: o histórico continua mostrando que houve prorrogação antes.
- Cada concessão é uma linha em `ticket_sla_extensions`, **append-only pela
  regra de negócio**.

### ⚠️ O painel passou a medir o MESMO prazo do chamado (23/09/2026)

Até aqui o painel e os relatórios decidiam violação em SQL comparando a coluna
crua `sla_resolve_due_at` contra `now()`. Isso **ignorava a pausa acumulada**,
então um chamado pausado contava violação no painel que o chamado não contava
na tela. Ninguém tinha medido.

Passou a existir `sla_resolve_effective_due_at` — o prazo efetivo
**materializado**, escrito só por `atualiza_prazo_efetivo` e igual ao que
`prazo_efetivo_de_resolucao` devolve. O SQL compara essa coluna.

**A conformidade mudou no deploy por causa disso**, inclusive para chamados que
só tiveram pausa e nunca extensão. Foi decisão consciente: a alternativa era
manter duas definições de prazo, ou deixar um chamado prorrogado aparecer "no
prazo" na tela e "violado" no relatório.

A materialização é possível porque o prazo efetivo é função pura de três campos
**persistidos** — prazo base, pausa acumulada e extensão acumulada. A pausa
**em curso** (`sla_paused_at`) não participa, porque o motor nunca a
considerou. Se isso mudar um dia, a materialização deixa de ser possível — há
teste que falha se alguém tentar.

### ⚠️ Dívida conhecida: a pausa é tempo corrido num prazo útil

`sla_total_paused_ms` acumula tempo **corrido** e é somado a um prazo calculado
em horas **úteis**. Uma pausa das 16:00 às 09:00 acrescenta 17 horas a um prazo
que só perdeu 1 hora de atendimento — o chamado ganha folga muito maior do que
a pausa custou.

Registrado em 23/09/2026 e **deixado de propósito**: corrigir muda vencimento e
indicador de SLA, e por isso é frente própria, com desenho antes do código. Até
lá, tela, motor **e painel** usam a mesma conta — a de hoje, torta e igual nos
três.

### O que conta como primeira resposta

**A primeira resposta é a primeira fala dirigida ao cliente por alguém que não
é o autor do chamado.** Vale a primeira mensagem de chat de outra pessoa, e a
resolução como rede de segurança — a nota de resolução é texto que o cliente
lê, e sem ela o chamado resolvido sem conversa nenhuma ficaria eternamente sem
resposta registrada.

**A fala da Helô também carimba** — decisão do cliente em 28/08/2026,
revertendo o desenho de 11/08. O argumento: quando ela responde, o
atendimento começou de fato, e mostrar "aguardando primeira resposta" para
quem acabou de ser respondido é o indicador mentindo para o lado contrário. A
guarda de "não é o autor" passou a valer **só para gente** — a Helô fala com
remetente nulo, e sem uma saída explícita para ela a regra a recusaria
justamente no caso que o cliente pediu.

Mudança de status **não conta**, nem para "Aguardando cliente" — nem a
mensagem automática que a acompanha, que é o sistema narrando a si mesmo e não
alguém falando com o cliente. Se o atendimento aconteceu por telefone, a fala
precisa virar mensagem no chamado de qualquer forma — para o indicador e para
o próximo técnico que pegar o caso.

**A fala da Helô conta** — decisão do cliente em 28/08/2026. Quando ela
responde, o atendimento começou de fato, e dizer "aguardando primeira resposta"
a quem acabou de ser respondido é o indicador mentindo para o outro lado. A
saudação dela carimba `sla_first_response` no mesmo instante em que o chamado
nasce.

O desenho original dizia o contrário, e o motivo continua verdadeiro — está
registrado em `docs/superpowers/specs/2026-08-11-helo-atendimento-ia-design.md`
junto da reversão. Mensagem automática de sistema (`is_system`) segue sem
carimbar: mudança de status anunciada no chat não é alguém falando com o
cliente.

Até 20/08/2026 a regra era outra, e media coisa diferente do que o nome dizia:
o carimbo acontecia quando o chamado **saía de "Aberto"**. Como o mapa de
transições só permite `open → in_progress` e `open → cancelled`, "primeira
resposta" queria dizer, na prática, "alguém assumiu ou cancelou". Isso
distorcia o indicador nas duas direções ao mesmo tempo:

- técnico que respondia pelo chat sem mexer no status **não registrava nada** —
  e esse é o caminho mais usado;
- atribuir, assumir ou **cancelar** um chamado registrava resposta sem uma
  palavra ter sido dita, com poucos segundos de "tempo de resposta".

Havia ainda um efeito que apagava violação: o carimbo vinha **antes** da
avaliação de prazo, e `check_breaches` só olha o prazo enquanto
`sla_first_response` é nulo. Chamado atendido três dias depois do prazo saía
com `sla_response_breach = False`. Hoje `register_first_response`
(`app/utils/sla.py`) avalia a violação antes de carimbar, e é o único ponto do
sistema que grava esse campo.

> ⚠️ **Com a Helô ligada, este indicador tende a 100%.** Todo chamado passa a
> ter primeira resposta em segundos, porque ela responde na abertura. O número
> deixa de medir a equipe e passa a medir o robô, que é sempre rápido — a
> consequência foi dita antes da decisão e aceita com ela. Quem quiser saber
> quanto o cliente esperou por um **humano** precisa de uma coluna nova: não dá
> para extrair essa informação desta, porque o carimbo é um só e já foi usado.
> A flag `HELO_ENABLED` desliga a Helô, e com ela o indicador volta ao que era.

> ⚠️ **Os números de primeira resposta mudaram a partir da v1.8.0.** O card de
> violação sobe e o tempo médio sobe — não porque o atendimento piorou, mas
> porque o indicador deixou de contar clique como conversa e deixou de apagar
> violação atrasada. Comparações com relatórios anteriores a essa data não são
> justas. O levantamento dos treze caminhos que alimentavam a regra antiga está
> em `docs/superpowers/specs/2026-08-20-primeira-resposta-sla-design.md`.

> ⚠️ **E mudaram de novo, na direção oposta, quando a Helô passou a
> carimbar.** Com ela ligada todo chamado ganha primeira resposta em segundos:
> o indicador sobe para perto de 100% e o tempo médio despenca. Não é a equipe
> ficando mais rápida — é o indicador **deixando de medir a equipe e passando
> a medir o robô**, que é sempre rápido. Enquanto a Helô atender primeiro,
> este número não serve para avaliar gente, e comparação só é justa entre
> períodos do mesmo lado de 28/08/2026. O preço foi dito antes da decisão e
> aceito junto com ela.

## Ciclo de encerramento do chamado

Os dois prazos abaixo são contados em **dias úteis** a partir do momento em que
o chamado foi **resolvido** — não do fechamento. Em dias corridos, quem
resolvesse na sexta à tarde daria ao cliente praticamente nenhum dia de
trabalho para se manifestar.

| Evento | Prazo | Configuração |
|---|---|---|
| Resolvido → Fechado, sozinho | 3 dias úteis | `TICKET_AUTO_CLOSE_BUSINESS_DAYS` |
| Cliente ainda pode reabrir | 5 dias úteis | `TICKET_REOPEN_BUSINESS_DAYS` |

A janela de reabertura é **maior** que a de fechamento de propósito: o chamado
fecha sozinho no 3º dia, mas o cliente continua podendo reabrir por mais dois.
Sem essa folga, o fechamento automático tiraria dele a única saída.

Definido com o cliente em 07/08/2026. Os requisitos originais previam 5 e 7
dias; nenhum dos dois estava implementado até então.

### O que acontece em cada status

**Resolvido** — SLA parado, chat bloqueado, convite para avaliar enviado. É a
janela em que o cliente ainda pode se manifestar.

**Fechado** — arquivamento. Chegar aqui pela rotina automática marca
`auto_closed = true` no chamado, e a tela avisa que o fechamento não foi
decisão de ninguém.

### Reabertura

Quem reabre precisa **escrever o motivo** (mínimo 5 caracteres). Ele vai para o
histórico e é o que o técnico lê para saber por onde retomar — a nota de
resolução anterior continua no chamado.

O chamado volta para **Em andamento** quando tem responsável, e para **Aberto**
quando não tem, para ser distribuído como um chamado novo.

O prazo de 5 dias vale para o **cliente**. Admin e técnico reabrem a qualquer
momento: quando o encerramento foi engano da própria equipe, um prazo vencido
só obrigaria a abrir chamado novo e perder o histórico.

Reabrir **recalcula o prazo de resolução** e limpa a marca de SLA violado. Sem
isso o chamado voltaria já vencido, com o cronômetro parado no dia em que foi
resolvido. A violação original continua registrada no histórico.

### Relação com o SLA

Os dois relógios **não se cruzam**: o SLA conta da abertura até a resolução, e
os prazos acima só começam depois disso. `check_breaches` ignora os status
terminais, então nada continua vencendo depois de resolvido, e o fechamento
automático apenas troca um status terminal por outro.

Dois pontos onde a separação precisou ser feita à mão:

- **Tempo médio de resolução** passou a contar até `resolved_at`, não até
  `closed_at`. Como o fechamento automático reescreve o `closed_at` três dias
  úteis depois, a métrica passaria a medir a demora do cliente em responder e
  não o trabalho da equipe — todo chamado fechado pela rotina apareceria com
  ~27 h a mais.
- **Reabrir zera o `sla_total_paused_ms`.** Esse acumulado existe para esticar o
  prazo do ciclo em que a pausa aconteceu; como a reabertura já dá um prazo novo
  contado a partir do momento, mantê-lo daria ao ciclo novo horas de bônus que
  ninguém esperou.

A marca de **primeira resposta vencida** sobrevive à reabertura de propósito:
ela se refere ao primeiro atendimento, que de fato aconteceu (ou atrasou) uma
vez só.

**O prazo de resposta, porém, não é renovado — só o de resolução.** É preciso
dizer isso em voz alta porque o changelog da v1.4.0 anunciou mais do que o
código entrega: "reabrir um chamado devolve um prazo de atendimento novo, em
vez de trazê-lo de volta já vencido". Vale para a resolução; o
`sla_response_due_at` continua sendo o do ciclo original.

Até a v1.8.0 isso aparecia na tela como mentira: o chamado reaberto exibia
"Resposta: Vencido" para sempre, mesmo tendo sido respondido dentro do prazo no
ciclo anterior. O chip lia o relógio para escrever o texto e a flag do backend
para escolher a cor — daí o resultado contraditório de um selo âmbar (sem
violação) escrito "Vencido". Hoje o chamado que já teve resposta exibe
**"Respondido"**, sem contagem, porque aquele relógio não corre mais.

O conserto foi de **exibição**, e é honesto sobre o que não resolve: o ciclo
novo continua sem prazo de resposta próprio. Dar um exigiria decidir o destino
da primeira resposta do ciclo anterior, e apagá-la destruiria o único registro
que existe dela — o desenho provável é um campo por ciclo, não um por chamado.
Está na fila como melhoria futura, não como bug.

### Por que a rotina roda dentro da API

**É deliberado, não uma etapa que faltou.** O ambiente sobe um processo só — o
`start.sh` executa apenas o uvicorn — e uma rotina de hora em hora não paga o
custo de operar um segundo serviço: mais um container no EasyPanel, mais uma
fila para observar e mais um lugar de onde uma falha silenciosa pode vir.

Até 25/08/2026 o repositório tinha um pacote `app/worker/` com Celery e três
tarefas de exemplo que **nada executava** — nenhuma chamada `.delay()`, nenhum
worker, nenhum beat. Foi removido: um esqueleto que devolve `{"status":
"queued"}` sem fazer nada é pior que ausência, porque alguém acaba chamando
acreditando que funciona.

A rotina roda como task do próprio processo da API
(`backend/app/services/ticket_lifecycle.py`), a cada
`TICKET_AUTO_CLOSE_INTERVAL_SECONDS` (padrão 1 h). Como o uvicorn sobe com
`--workers 2`, um **lock no Redis** garante que só um processo trabalha por
rodada; sem Redis a rodada é pulada, porque fechar o mesmo chamado duas vezes
duplicaria histórico e notificação. Definir o intervalo como `0` desliga a
rotina.

O fechamento automático fica no histórico **sem autor** (`user_id` nulo,
exibido como "Sistema"). Apontá-lo para um administrador qualquer registraria
uma ação que ninguém praticou.

## Política de notificações

Registrado em **24/09/2026** (Fase 1 da frente de notificações).

Dois canais, e eles **não** são simétricos: o sininho é barato e chega a quem
está dentro do sistema; o e-mail alcança quem não está, e por isso é o que gera
ruído quando sobra. Toda a política abaixo é a consequência disso.

### Quem recebe o quê

| Evento | Cliente autor | Técnico atribuído | Equipe inteira | E-mail |
|---|---|---|---|---|
| **Chamado aberto** | 🔔 sininho | — | 🔔 **sininho** | ✉️ **autor e equipe** |
| Triagem / escalada da Helô | — | — | 🔔 sininho | ❌ |
| Nova mensagem no chat | 🔔 | 🔔 | — | ❌ |
| Atribuição | — | 🔔 | — | ❌ (staff) |
| Mudança de status | 🔔 | — | — | ✉️ cliente |
| Resolução | 🔔 | — | — | ✉️ cliente |
| Reabertura | 🔔 | 🔔 | — | ✉️ cliente · ❌ staff |
| Extensão de prazo | 🔔 | — | — | ✉️ cliente |
| Cancelamento | 🔔 | — | — | ✉️ cliente |
| Fechamento automático | 🔔 | — | — | ✉️ cliente |
| Pesquisa de satisfação | 🔔 | — | — | ❌ (só in-app) |

**Só o chamado novo mudou de audiência nesta fase.** Todos os outros eventos
continuam alcançando exatamente quem alcançavam.

### A audiência operacional tem uma definição só

`audiencia_operacional()` em `app/services/notifications.py`:

```
role IN (admin, technician) AND status == active
```

Ela nasceu inline no `_avisa_equipe_da_helo`, que era o único lugar do sistema
que respondia "quem é a equipe". Com o chamado novo avisando a equipe também,
aquela consulta viraria a segunda — e duas consultas com a mesma intenção
divergem no primeiro técnico desativado, sem nada avisando.

**`status == active`, e não `!= inactive`.** Existe um terceiro valor,
`anonymized`, que é conta apagada pela LGPD: o e-mail dela não é mais de
ninguém, e a comparação por desigualdade a deixaria entrar.

O filtro é uma cláusula `WHERE`, então ele é provado contra **PostgreSQL de
verdade** em `tests/test_audiencia_operacional_postgres.py`. Mock não executa
`WHERE` — a lição está registrada no cabeçalho de
`tests/test_helo_base_postgres.py`, e foi paga uma vez aqui.

### Dedup por usuário, e a confirmação do autor vence

Um técnico que abre chamado em nome de um cliente cai nas duas regras: é o autor
e é da equipe. Ele recebe **uma** notificação e **um** e-mail, e o que fica é a
confirmação do autor — `"Seu ticket foi registrado com o protocolo X"`.

Se a audiência vencesse, o autor-staff perderia a própria confirmação e
receberia no lugar um aviso escrito para outra pessoa. Deixar de mandar o aviso
operacional para quem acabou de abrir o chamado não perde informação nenhuma.

A exclusão é **explícita** (`exclude_user_ids`), e não efeito colateral da ordem
das chamadas: inverter as duas linhas do `create_ticket` dá o mesmo resultado.

### O e-mail para staff: o filtro de 04/09 continua valendo

Em 04/09/2026 a equipe pediu para desligar o e-mail de notificação para técnico
e administrador — quem passa o dia dentro do sistema já vê o sininho, e o e-mail
virava ruído. Esse filtro (`_SEM_EMAIL_POR_PAPEL`) **não foi revogado**.

O que entrou em 24/09 é uma exceção **por tipo**, nomeada e com um membro:

```python
_EMAIL_PARA_STAFF = frozenset({NotificationType.ticket_created})
```

Chamado novo é o único evento que dispara o atendimento e acontece **uma vez**
por chamado. O ruído que motivou o pedido de setembro vinha de eventos que se
repetem no mesmo chamado — atribuição e reabertura —, e esses continuam sem
e-mail para staff.

É o espelho do `_IN_APP_ONLY`: um conjunto de tipos que silencia o e-mail, outro
que o destrava.

Em 25/09/2026 a Fase 2A acrescentou o segundo membro, exatamente como estava
previsto — um nome no conjunto, não condição espalhada por router:

```python
_EMAIL_PARA_STAFF = frozenset({NotificationType.ticket_created, NotificationType.sla_warning})
```

E o critério de admissão foi honrado por **construção**, não por sorte: o aviso
de SLA só sai para quem consegue inserir a linha de `sla_alert_events`, sob
índice único. Sem essa garantia ele seria justamente o evento repetido que o
filtro de 04/09 existe para barrar — por isso a deduplicação e esta linha são o
mesmo assunto, e não dois.

`sla_breached` **não** entrou: ele continua sem produtor nenhum.

## Aviso de SLA próximo do vencimento (Fase 2A, 25/09/2026)

`SLAConfig.warning_threshold` está no schema desde a primeira migration, é
editável por prioridade, e a `SlaConfigPage` afirmava ao administrador que "o
alerta dispara quando o percentual do tempo já consumido atingir o limiar".
**Nada disparava.** Nenhum caminho de produção lia o campo. A Fase 2A não
acrescentou funcionalidade: ela cumpriu uma promessa que a interface já fazia.

### A semântica do limiar estava decidida — e em dois lugares

Percentual do tempo **consumido**, inteiro, de 1 a 100. Não é resto, não é
minutos, não é fração. Dois lugares independentes já afirmavam isso e
concordavam: o texto de ajuda da tela de SLA, e a fórmula da barra do cartão em
`TicketListPage`. O worker adotou a mesma, consumindo
`prazo_efetivo_de_resolucao` e `business_minutes_between` — sem espelho próprio.

⚠️ As fixtures de `frontend/src/test/services/slaService.test.ts` usam `0.8` e
`0.5`, como se fosse fração. É mock, não afeta produção, mas codifica a escala
errada. Há `CheckConstraint` no banco (`1..100`) e teste nomeado contra essa
confusão.

### O que a identidade do evento decide

```
(ticket_id, alert_kind, reopen_count, effective_due_at, warning_threshold)
```

`effective_due_at` carrega sozinho pausa acumulada e extensão, porque é a saída
de `prazo_efetivo_de_resolucao`. `reopen_count` entrou depois — ver a seção
própria mais abaixo, "`reopen_count` participa da identidade do alerta" — porque
dois ciclos distintos podem produzir o mesmo `effective_due_at`. `priority` e
`extension_total_min` continuam gravados só como **auditoria**, fora da chave:
incluir qualquer um deles criaria uma segunda resposta para "é o mesmo aviso?".

A consequência é deliberada: mesmo ciclo, mesmo prazo e mesmo limiar nunca
repetem; tudo o que **muda** o ciclo, o prazo — prorrogar, reabrir, retomar de
uma pausa, trocar a prioridade — ou o limiar habilita um aviso novo.

### Por que tabela, e não booleano, `notifications` ou Redis

Booleano no ticket responderia a primeira vez e mentiria nas outras: "já avisei"
não é pergunta de sim/não, é pergunta sobre qual prazo e qual limiar.

`notifications` guarda o **efeito**, uma linha por pessoa, com `CASCADE` para
`users` — excluir o último destinatário apagaria a prova e a rodada seguinte
reenviaria.

Redis é **lock**, nunca memória de evento: chave que expira não pode ser a prova
de que um aviso foi dado. O precedente da casa para "o worker já fez isto" é
estado persistido próprio, duas vezes: `helo_indexacoes` na indexação, e a
transição de status no fechamento automático.

### Pausado não avisa, e vencido não avisa

A pausa **em curso** não entra no prazo efetivo (dívida antiga, registrada
acima e não corrigida aqui), então um chamado parado continua se aproximando do
vencimento. Avisar a equipe sobre um chamado que ela não pode tocar porque
espera o cliente é o começo do ruído que derruba o canal.

Passado o prazo o assunto é violação, não aviso. `sla_warning` sobre algo que já
venceu diria "está chegando" sobre o que chegou.

### O intervalo é 300 s, e não os 3600 s do fechamento automático

O limiar é um **ponto** na linha do prazo, não uma condição que fica de pé
esperando ser notada. Com 3600 s, um prazo de resposta de 30 minutos do nível
crítico atravessaria 80% e venceria dentro da mesma janela, e o aviso nunca
sairia.

### De onde começa o percentual — o ciclo, não a abertura

O percentual de resolução conta do **início do ciclo vigente**, dado por
`inicio_do_ciclo_de_resolucao(ticket)` em `app/utils/sla.py`:

```
primeiro ciclo                        → ticket.created_at   (RN-013 intacto)
após reabertura                       → ticket.reopened_at
troca de prioridade no mesmo ciclo    → não reinicia
pausa / resume                        → não reinicia
extensão                              → não reinicia
SLA de PRIMEIRA RESPOSTA              → segue ancorado em created_at
```

A última linha não é exceção esquecida: `reopen_ticket` **não** recarimba
`sla_response_due_at`, então o prazo de resposta tem um ciclo só, e `created_at`
é o início dele. Ancorá-lo no ciclo introduziria um defeito onde não havia — há
teste de contraprova, e é a armadilha que quem "completar" esta correção vai
encontrar.

**Por que a regra existe.** Medido em 25/09/2026: chamado criado dez dias úteis
antes e reaberto naquele instante aparecia com **90% do prazo consumido**, porque
o prazo era do ciclo novo e o total partia da abertura original — 5400 minutos
úteis contra 540 de restante, inflação que cresce com a idade do chamado. O texto
se contradizia sozinho: *"90% do prazo consumido, restam 540 minutos úteis"* —
540 úteis **é** o ciclo inteiro.

Não foi preciso coluna nova: `reopened_at` já é gravado em `reopen_ticket`, na
mesma linha em que `reopen_count` incrementa, e é o único lugar do sistema que o
escreve. Um campo novo criaria uma segunda fonte para a mesma pergunta.

**A mesma função serve os dois consumidores** — o worker e o
`sla_resolve_total_min` de `routers/tickets.py`, que é o campo que a barra do
cartão divide. Com duas contas, o e-mail diria 0% e o cartão 90%; o defeito, aliás,
já estava na barra antes desta fase existir.

### `reopen_count` participa da identidade do alerta

Porque dois ciclos distintos **podem** produzir o mesmo `effective_due_at`:
`add_business_minutes` avança o instante para dentro do expediente antes de
somar, então duas reaberturas em momentos diferentes da mesma janela fechada
colapsam no mesmo início de jornada — sábado às 11:00 e domingo às 19:30,
32 horas de diferença, **prazo idêntico**. E a reabertura zera pausa e extensão,
então o prazo do ciclo novo é independente do anterior.

Sem `reopen_count` na chave, o segundo aviso ficava silenciado. `priority` e
`extension_total_min` seguem fora: nenhum muda o ciclo, e os dois já mudam o
prazo, que está na chave.

**O cliente nunca é filtrado**, em nenhum tipo. Há duas contraprovas de teste
justamente porque alargar o filtro silenciaria quem está do lado de fora.

### O assunto do e-mail não é o título do sininho

```
sininho:  Novo chamado
assunto:  [HelpHS] Novo chamado HS-2026-0042 — Impressora sem conexão
```

As duas coisas passaram a querer textos diferentes: o sininho já mostra o tipo
num selo e tem largura de dropdown; o assunto precisa dizer protocolo e título
para ser reconhecível numa lista de caixa de entrada. Quem tem um assunto melhor
a dizer passa `email_subject` ao `notify`; sem ele, o fallback é
`[HelpHS] <título> — <protocolo>`.

Todo assunto leva o prefixo **`[HelpHS]`**, e o separador é **travessão** — o
ponto médio some em fonte estreita de lista de caixa.

### Vocabulário misto, conhecido e aceito

O aviso da equipe diz "chamado"; a confirmação do autor continua dizendo
"ticket". O aviso é texto novo, a confirmação é texto existente, e renomear os
dez textos visíveis ao cliente é refatoração editorial que ficou **fora** desta
frente por decisão de 24/09/2026.

### ⚠️ Dívida: `ticket_updated` agrega mais de um evento

`NotificationType.ticket_updated` é usado pela **reabertura** e pela **mudança
de status**. Não dá para dar políticas de e-mail diferentes a esses dois eventos
olhando só o `NotificationType`.

Aceito nesta fase porque é o comportamento atual e a Fase 1 não muda a semântica
do enum. Se um dia a distinção fizer falta, o caminho a avaliar **primeiro** é um
discriminador explícito no `data` ou uma camada de evento mais específica — não
expandir o enum, que é nativo do Postgres e custa `ALTER TYPE` em migration que
roda sozinha no boot.

### ⚠️ A Fase 1 NÃO garante entrega

Não há retry, não há fila, não há outbox. O envio continua sendo
`asyncio.create_task` depois do commit, e `email_sent` continua nascendo `False`
e nunca sendo atualizado.

O que isso significa na prática: **SMTP fora do ar ou reinício da API entre o
commit e o envio perdem o e-mail**, e o único rastro é uma linha de log. A
notificação do sininho sobrevive, porque ela é transacional com o fato que a
gerou. Durabilidade é a Fase 3.

### Otimização futura: o peso da logo

A logo por `cid:` acrescenta ~100 KB por mensagem MIME (PNG de 75 KB em base64).
Com quinze técnicos, um chamado novo gera ~1,5 MB de tráfego SMTP. Não bloqueia
nada — e o corte de ~102 KB do Gmail **não** se aplica, porque o anexo é parte
MIME separada e não conta no tamanho do HTML.

Uma frente futura pode criar uma variante otimizada exclusivamente para e-mail.
Deliberadamente **não** feito aqui: redimensionar ou recomprimir a marca é
decisão de identidade visual, não de engenharia de entrega.

## Barra de SLA acompanha o warning_threshold (Fase 2B, 28/09/2026)

Até aqui, `TicketListPage` decidia a cor da barra de prazo com `pct >= 80` e
`pct >= 60` escritos no componente — ao lado do `warning_threshold`
configurável por prioridade que a Fase 2A já fazia o aviso por e-mail
respeitar. Um administrador que baixasse o limiar de um nível para 60 receberia
e-mail em 60% e veria a barra continuar ficando vermelha só em 80%: a tela
discordando do aviso que a própria equipe acabou de receber. A Fase 2B fecha
essa divergência.

### `warning_threshold`

Percentual de tempo **útil** consumido, inteiro, de 1 a 100, configurado por
**prioridade** (ver "A semântica do limiar estava decidida", acima). O
frontend passa a receber o mesmo valor que o worker usa: `TicketResponse` ganha
`sla_warning_threshold`, resolvido por `threshold_da_prioridade` — a MESMA
função da Fase 2A, não uma segunda cópia da regra.

Resolvido pela **prioridade atual** do chamado, não por `sla_config_id`:
aquela coluna é escrita só por `apply_sla_config` e pode ficar apontando para a
config de um nível anterior, o que faria a tela mostrar o limiar de uma
prioridade que o chamado já não tem.

Carregado em lote (`configs_por_nivel`, uma consulta por requisição) e passado
como parâmetro **obrigatório** de `_serialize_ticket` — sem default, para que
esquecê-lo em algum dos pontos de chamada quebre alto (`TypeError`) em vez de
devolver `null` em silêncio e cair no fallback sem ninguém perceber.

### A régua visual

```
vermelho   pct >= warning_threshold
âmbar      pct >= warning_threshold * 0,75   e   pct < warning_threshold
verde      abaixo disso
vencido    sempre vermelho, em qualquer percentual
```

Em `frontend/src/lib/slaVisual.ts`. A fração de atenção é 0,75 por construção:
com o `warning_threshold` no default de 80, ela reproduz **exatamente** o
visual anterior — âmbar em 60, vermelho em 80 —, então ligar a configuração não
muda nada para quem não a configurou. O limiar não é arredondado na decisão
(só a apresentação pode arredondar): com 70 o ponto de atenção é 52,5, e
arredondar para 53 pintaria de verde um chamado que já devia estar âmbar.

Sem `warning_threshold` do backend — chamado sem prioridade, ou sem
`SLAConfig` ativa para o nível —, a régua cai no `LIMIAR_PADRAO` de 80: o
default da COLUNA, não uma escolha nova. Verde esconderia urgência; vermelho
gritaria sem motivo.

`SlaChip` (usado no detalhe do chamado) **ficou fora** desta regra de
propósito: ele não usa percentual — três estados fixos, vencido/respondido/o
resto —, e não há limiar para ele acompanhar. Consequência aceita: a barra da
lista respeita o `warning_threshold` configurado e o chip do detalhe continua
âmbar desde o primeiro minuto de consumo. Não é regressão desta fase, mas fica
mais visível depois dela; alinhar os dois é frente própria.

### Resolução: de onde conta o percentual

Registrado em detalhe na seção "De onde começa o percentual — o ciclo, não a
abertura", acima. Resumo que vale para os dois consumidores (worker e barra,
pela mesma função `inicio_do_ciclo_de_resolucao`):

```
primeiro ciclo      → ticket.created_at    (RN-013 intacto)
após reabertura      → ticket.reopened_at
```

## Pesquisa de satisfação (CSAT)

**Escala de 1 a 10.**

A coleta sempre foi 1–10, mas relatórios, gráficos e o filtro da API assumiam
1–5. O efeito colateral era grave: a distribuição do relatório ia de 1 a 5, então
**toda avaliação de 6 a 10 desaparecia do gráfico**. Unificado na v1.1.0.

A meta exibida no gráfico de tendência é 8.0 (era 4.0 na escala antiga).

### O convite é só no sininho

Disparado automaticamente quando o chamado entra em **Resolvido** — pelos dois
caminhos, "Concluir ticket" e "Alterar status". Passar para Fechado não dispara
nada: o convite já foi feito.

**Não sai e-mail** (`_IN_APP_ONLY` em `app/services/notifications.py`). A
avaliação é respondida no painel abaixo do chat, dentro do chamado; o e-mail
apenas pedia que a pessoa entrasse no sistema. Decidido em 07/08/2026.

Até então o caminho do "Alterar status" mandava **dois** e-mails — o da
notificação e outro escrito à mão logo abaixo.

Quem avalia é só **o cliente que abriu o chamado**, uma vez por chamado, sem
prazo para responder e sem poder alterar depois. Admin e técnico não veem o
painel.

### Duas perguntas, um envio

| Pergunta | Campo | Escala |
|---|---|---|
| Como você avalia o atendimento? | `rating` | 1 a 10 |
| O quanto você recomendaria nossa empresa? | `recommend_rating` | 1 a 10 |

As duas são **obrigatórias no formulário** — são dois cliques e o dado só serve
se vier completo. Na API a segunda é opcional, para não invalidar integrações
que enviem apenas a nota do atendimento.

`recommend_rating` é **nulo nas avaliações enviadas antes da pergunta existir**,
e continua assim: não há como recuperar a resposta de quem já avaliou. As médias
usam `AVG`, que ignora nulos — tratá-los como zero derrubaria o número sem
ninguém ter dado zero.

A média aparece no relatório, no card **Recomendação**, ao lado da Média CSAT.

> Não é o NPS de mercado. O NPS usa escala 0–10 e um cálculo próprio
> (% promotores − % detratores); aqui a escala é 1–10 e o que se mostra é a
> média simples, como foi pedido. Se um dia o número precisar ser comparável
> com o de fora, a escala precisa começar em 0.

## Permissões

### Qual é a autoridade sobre "de qual empresa é este cliente"

> **`companies.id` é a única autoridade.** O vínculo vive em
> `users.company_id`, e é ele que vale para escopo, permissão e unicidade.
>
> **`users.cnpj` nunca serve para isso.** É dado de onboarding autodeclarado:
> serve para exibir, sugerir e casar candidatos a vínculo — nada além.

A regra existe porque o sistema tem **dois** campos que parecem responder à
mesma pergunta, e escolher o errado tem consequência de segurança. O
`users.cnpj` é digitado pelo próprio cliente; o servidor apenas conta 14
dígitos, e quem confere os dígitos verificadores é o **frontend** — ou seja, é
validação que o cliente controla. Elegê-lo como chave de escopo deixaria o
usuário escolher em qual grupo de dados ele cai.

Consequência prática já sentida: a unicidade de número de série nunca pôde ser
**por empresa** — foi por dono até 26/08 e hoje é por produto (ver
"Equipamentos do chamado"). Com esta regra escrita, aquilo deixa de parecer
contorno e passa a ser o que é — a decisão correta, dado que não existe chave
de empresa confiável hoje.

Duas coisas que decorrem disso e valem saber:

- **Cliente sem `company_id` é o caso comum, não a exceção.** Quem se
  autocadastrou e fez onboarding tem CNPJ preenchido e vínculo nulo. Qualquer
  regra futura "por empresa" precisa dizer, em voz alta, o que acontece com
  `company_id IS NULL` — provavelmente cair no escopo individual, nunca num
  balde comum.
- **Excluir uma empresa desvincula os clientes em silêncio** (`ON DELETE SET
  NULL`), sem aviso na tela e sem contagem do que será afetado.

O caminho para reconciliar os dois campos — normalizar as duas pontas, fechar o
laço das sugestões e só então criar regras por empresa — está levantado em
`docs/superpowers/specs/2026-08-24-duas-fontes-de-verdade-empresa.md`, com as
consultas de diagnóstico prontas.

### Entre técnicos — sem barreira

Qualquer técnico pode **atender, responder e concluir qualquer chamado**, mesmo
sem ser o responsável. Havia uma trava exigindo atribuição em três pontos
(concluir, chat REST e chat WebSocket), removida em 05/08/2026 a pedido do
cliente.

A trava não se sustentava: o mesmo técnico chegava a "Resolvido" pelo **Alterar
status**, que nunca exigiu atribuição. Bloqueava o caminho principal e deixava o
alternativo aberto.

> Se um dia isso virar problema de organização interna, o caminho do meio é a
> auto-atribuição: quem age num chamado sem responsável vira o responsável.

### Contas da equipe: só o administrador gere (F1-A, 27/10/2026)

> **Conta de técnico e de administrador só é alterada por administrador.**
> Técnico continua gerindo conta de **cliente** e editando a **própria** conta.
> E o sistema **nunca** fica sem administrador ativo.

Até aqui um técnico podia editar, desativar, excluir e anonimizar um
administrador — a decisão antiga, registrada num comentário de
`routers/users.py`, era deixar a trava só na troca de papel. A auditoria de
outubro mostrou o que isso permite: um técnico tirava todos os administradores
do sistema, e ninguém mais conseguiria promover ninguém.

**O guarda de hierarquia** (`_guarda_de_hierarquia`) roda em editar, mudar
situação, excluir e anonimizar. Passa quando quem age é admin, quando o alvo é
a própria conta ou quando o alvo é cliente; o resto é **403** com
"Apenas administradores podem alterar contas da equipe.". Promover continua
barrado pelo guarda de papel que já existia.

**O guarda do último administrador** (`_guarda_do_ultimo_admin`) roda quando o
alvo é admin ativo e a operação o tira do quadro: desativar, excluir,
anonimizar ou rebaixar. Se não sobra outro admin ativo, **409** com "O sistema
precisa de pelo menos um administrador ativo. Promova ou reative outro
administrador antes.". Vale também para o próprio admin: ele pode se rebaixar,
mas só se houver outro admin ativo (D2). Excluir um admin **inativo** passa —
ele já não contava.

#### Por que a contagem sozinha não basta, e o que trava

Contar "outros admins ativos" e decidir é verificar-e-agir: duas requisições
simultâneas — dois admins desativando um ao outro, ou um admin se rebaixando
enquanto outro é excluído — leem **as duas** "sobra 1", passam, e o sistema
termina com zero. Travar só a linha do alvo não fecha isso, porque os dois
pedidos travam linhas **diferentes**.

O que fecha: antes de travar o alvo, toda operação que pode tirar um admin do
quadro faz `SELECT id FROM users WHERE role = 'admin' AND status = 'active'
ORDER BY id FOR UPDATE` (`_trava_para_alterar_conta`). Com isso:

- quem chega em segundo **espera** o commit do primeiro na trava do quadro, e a
  contagem que vem depois já enxerga o estado gravado (READ COMMITTED: cada
  comando lê um retrato novo, e o Postgres reavalia o `WHERE` da linha travada
  depois da espera);
- a ordem é sempre a mesma — quadro de admins por id, depois o alvo —, então
  não há deadlock entre essas operações;
- o custo é serializar operações sobre contas **entre si**, num quadro de
  poucos admins. Operação sobre cliente também passa pela trava (o mesmo
  caminho para todos é mais simples de provar), e espera só se houver outra
  operação de conta em curso.

**Prova:** `backend/tests/test_hierarquia_de_usuarios_postgres.py`, em Postgres
de verdade, roda as 25 combinações de {desativar, excluir, anonimizar,
rebaixar outro, rebaixar a si} contra um quadro de **dois** admins, com a
primeira transação segurando o commit até a segunda chegar ao dela. Toda
combinação termina com exatamente **um** admin ativo, pelo menos uma operação
aceita e nenhum 5xx; um anel de três admins desativando-se em roda termina com
um. **Mutação:** sem o `FOR UPDATE` do quadro, 17 dos 26 casos de corrida
ficam vermelhos — a trava do alvo sozinha não segura.

#### Recusa vai para o log, não para o banco (D3)

Recusa de hierarquia e de último admin escreve **uma linha de aviso** no log da
aplicação com ação, motivo, id e papel de quem pediu e do alvo — **sem**
nome, e-mail, telefone ou corpo do pedido. Não grava nada em `audit_logs`: a
transação é desfeita, e uma tabela de auditoria que cresce a cada clique
recusado vira vetor de enchimento. O que é **aceito** continua auditado, agora
com antes/depois: `status`, `role` e `ai_enabled` mudados, e os nomes dos
campos editados (nunca os valores pessoais).

#### Atendimento por IA só em cliente (D4)

`PATCH /users/{id}/ai` devolve **422** quando o alvo não é cliente, sem gravar
nada. O campo nunca teve efeito em conta da equipe; aceitar era só deixar um
dado sem sentido no cadastro.

#### Na tela

A lista de usuários não mostra Editar nem Excluir, e mostra a situação só como
texto (pílula desabilitada), nas linhas de admin e técnico quando quem vê é
técnico — exceto a própria linha. O backend é quem barra; a tela só não oferece
o que vai voltar 403. Quando a recusa chega mesmo assim (lista desatualizada,
último admin), o motivo do servidor aparece: em aviso na troca de situação, no
diálogo na exclusão.

### A recusa não diz que o recurso existe

Quando um **cliente** pede um chamado, um equipamento ou um anexo que não é
dele, a resposta é **404 com o mesmo texto de um id que não existe** — nunca
403. O 403 é meia resposta a mais do que ele deveria conseguir: confirma que
aquele id existe no sistema, e quem só tem uma sequência de ids consegue mapear
o que há na base sem nunca ver o conteúdo.

Isso vale hoje em doze pontos — chamados, histórico, observação, reabertura,
anexos, chat (inclusive no código de fechamento do WebSocket) e avaliação — e
nos equipamentos. Há teste de paridade em cada arquivo comparando a recusa de
"alheio" com a de "inexistente": se alguém mudar a mensagem de um lado só, a
suíte fica vermelha.

**Para a equipe continua 403**, e é deliberado: admin e técnico já listam todos
os chamados, então esconder existência deles não fecharia nada — só mandaria um
administrador caçar um bug que não existe. Recusa de *papel* (o que
`authorize()` faz antes de buscar o recurso) também continua 403, porque
dispara antes de o id ser consultado e não diz nada sobre existência.

### Base de conhecimento

- **Admin e técnico** excluem qualquer comentário; cliente exclui só os próprios.
- **Cliente** vê a aba Base de Conhecimento dentro do próprio chamado. A API
  valida que ele só recebe sugestões de ticket que ele mesmo criou.
- O botão "Enviar ao cliente via chat" só aparece para a equipe.

## Base de conhecimento por produto

**Artigo sem nenhum produto vinculado vale para TODOS os produtos.**

Essa é a regra central. Ela existe para que artigos genéricos ("Como abrir um
chamado", "Política de garantia") não precisem apontar para um produto
arbitrário — e é o que manteve válidos, sem backfill, todos os artigos criados
antes da tabela `kb_article_products`.

No formulário isso aparece como a caixa **"Vale para todos os produtos"**. O
campo é obrigatório no sentido de que o técnico precisa decidir: ou marca a
caixa, ou escolhe pelo menos um produto.

### Como o artigo chega ao cliente no chamado

As sugestões buscam em camadas, da mais específica para a mais ampla, até
completar o limite (5 artigos):

| Ordem | Critério |
|---|---|
| 1 | produto do ticket **e** mesma categoria |
| 2 | produto do ticket, em qualquer categoria |
| 3 | mesma categoria, em qualquer produto (aqui entram os "todos os produtos") |
| 4 | palavra-chave do título do chamado |

Basta **produto OU categoria** casar. O produto vem do campo Produto do ticket;
se estiver vazio, do equipamento escolhido pelo cliente.

Na **listagem** da base (fora do chamado) não há restrição: todos veem a base
inteira, e produto e categoria são apenas filtros.

## Acesso: confirmação de e-mail e recuperação de senha

### A confirmação é adotada de propósito, não deduzida

**Exigir confirmação de e-mail depende de duas coisas ao mesmo tempo: a flag
`EMAIL_VERIFICATION_ENABLED` (padrão `false`) e SMTP configurado.** Preencher
as variáveis de SMTP sozinho não liga nada; ligar a flag sem SMTP **recusa o
boot** em produção, ao lado das validações de `CORS_ORIGINS` e `FRONTEND_URL`.

A regra anterior era inferência — bastava `SMTP_FROM_EMAIL` ou `SMTP_USER`
estarem preenchidos. A intenção era boa (publicar o código antes das
credenciais), mas ela quebrou a produção em 19/08/2026: o `.env.example` **vem
com as duas variáveis preenchidas**, com senha `CHANGE_ME`. Quem semeou o
painel a partir dele ligou a confirmação sem ter SMTP funcional — as contas
nasciam não verificadas, o e-mail nunca saía, e **ninguém conseguia entrar**,
lendo "Confirme seu e-mail para ativar a conta" sem nunca ter recebido e-mail
nenhum.

A lição que vale além deste caso: **configuração que muda comportamento
sensível precisa ser afirmada, nunca adivinhada a partir de outro campo estar
preenchido**. Uma variável preenchida diz que alguém digitou algo ali, não que
a funcionalidade está pronta para uso.

Quando o SMTP de produção entrar, ligar a confirmação é mudar a flag no painel
— e é o mesmo gatilho da resposta neutra no cadastro (ver "Pendências
conhecidas").

### O envio sai pelo Resend, não pelo Microsoft 365 da empresa

A empresa paga Microsoft 365 e a pergunta é inevitável: por que mais um
fornecedor para mandar e-mail? Porque **o destinatário destes e-mails é o
cliente, fora do tenant** — e o Exchange Online é feito para e-mail humano,
não para disparo de aplicação.

O que pesou, em ordem:

- **Visibilidade.** "O cliente diz que não recebeu o link" é a ocorrência
  número um em recuperação de senha. O Resend responde isso numa tela
  (`delivered`, `bounced`, `complained`); no Exchange, a investigação é pelo
  message trace, que dá bem mais trabalho e guarda menos tempo.
- **Bounce e supressão.** Exchange Online não entrega webhook de bounce nem
  mantém lista de supressão. Sem isso, endereço morto continua sendo tentado.
- **Reputação separada.** O disparo automático sai de
  `mail.healthsafetytech.com`, um subdomínio. Se um cliente marcar o e-mail
  automático como spam, quem sofre é o subdomínio — não o domínio que a
  empresa usa para falar com cliente todo dia.
- **Prazo do Basic Auth.** SMTP AUTH com usuário e senha no Exchange Online
  passa a vir desabilitado por padrão no fim de dez/2026. Funcionaria hoje,
  mas viraria manutenção com data marcada.

Duas alternativas foram descartadas por motivo concreto, e vale registrar para
não serem re-propostas: o **HVE (High Volume Email)** seria o produto certo —
conta de aplicação, sem consumir licença de caixa — mas **só envia para dentro
do tenant** desde jun/2025. E o **Azure Communication Services Email** é
tecnicamente equivalente ao Resend, inclusive com SMTP (`smtp.azurecomm.net`),
com a vantagem de cair na mesma fatura MCA da Microsoft; perdeu por exigir
subscription Azure, app registration e IAM para chegar no mesmo lugar. Se um
dia a exigência for "nada fora da Microsoft", é para ele que se muda — não
para o Exchange.

**O DNS do domínio não foi tocado.** Os registros do M365 (MX, SPF `-all`,
DKIM) continuam no domínio raiz exatamente como estavam; tudo do Resend
(DKIM, SPF e o MX de bounce) vive sob `mail.healthsafetytech.com`, que era
espaço vazio. Foi decisão de projeto, não acaso: mexer no SPF da raiz para
acomodar um segundo remetente é o tipo de edição que derruba o e-mail
corporativo inteiro se sair errada.

Para conferir a configuração sem subir a aplicação, existe
`backend/scripts/testa_smtp.py`.

### Fluxo

Cadastro completo → conta criada bloqueada → e-mail com link → clique → conta
ativa → login → onboarding da empresa.

Quem tenta entrar antes de confirmar recebe **o motivo real** ("Confirme seu
e-mail...") e um botão para reenviar o link — não o genérico "e-mail ou senha
incorretos", que deixaria a pessoa tentando a senha à toa.

### Links

São JWT assinados, sem tabela e sem limpeza periódica:

| Link | Validade | Observação |
|---|---|---|
| Confirmação de cadastro | 24 h | `EMAIL_VERIFICATION_TOKEN_HOURS` |
| Redefinição de senha | 1 h | **uso único** |

O **uso único** funciona sem guardar estado: o token carrega uma impressão
digital da senha vigente, conferida contra a senha atual do usuário. Trocada a
senha, o link morre — inclusive o que acabou de ser usado. Sem isso, um link
esquecido na caixa de e-mail abriria a conta meses depois.

Cada token tem um tipo (`email_verify` ou `password_reset`) e não serve para
outra finalidade — um token de login também não vira link de arquivo.

### Por que as mensagens são vagas de propósito

"Esqueci a senha" e "reenviar confirmação" **sempre** respondem *"Se este e-mail
estiver cadastrado, você receberá..."*, mesmo quando o e-mail não existe.

Parece ruim para o usuário, mas responder "e-mail não encontrado" permitiria
que qualquer pessoa descobrisse quais e-mails têm conta no sistema, testando
endereços um a um.

Uma exceção deliberada: **redefinir a senha confirma o e-mail junto**. Quem
abriu o link provou ser dono da caixa.

### "Pedi a redefinição e o e-mail não chegou": o que a tela diz e o que o log registra (RS-03 e RS-04, 23/11/2026)

A queixa foi auditada de ponta a ponta entre 19 e 23/11/2026, só em leitura
(Resend, health, `email_outbox` de produção). O envio **funciona**: na janela
de 21/10 a 19/11 a fila tinha exatamente as duas redefinições que o Resend
mostrava, ambas `sent` e `Delivered`, sem `pending`, `processing` ou `dead`.
Quem reclamou e não era aquele destinatário **não tinha linha nenhuma** — o
sistema não gerou e-mail para perder. A causa por usuário não ficou provada;
o que ficou provado é que duas coisas impediam de provar.

**RS-03 — a tela afirmava o que não sabia.** A API responde o mesmo 200 para
conta ativa, inativa, inexistente e para o e-mail que não é o do cadastro (é
a neutralidade da seção acima). A `ForgotPasswordPage` recebia esse 200 e
dizia "Enviamos as instruções para *fulano@…*. O link vale por 1 hora". Para
três dos quatro casos isso é falso, e a pessoa passava a procurar um e-mail
que nunca existiu. O texto agora é condicional, em aviso `info`:

> **Confira seu e-mail** — Se houver uma conta ativa associada ao e-mail
> informado, você receberá instruções para redefinir sua senha.
>
> Não recebeu? Verifique a pasta de spam e confirme que informou o e-mail
> utilizado no cadastro. Se precisar, entre em contato com o suporte.

Três regras que valem para qualquer mudança futura nessa tela:

- **Não afirmar envio.** Nem "enviamos", nem "em instantes".
- **Não citar prazo.** A validade do link é `PASSWORD_RESET_TOKEN_HOURS`, do
  servidor; a tela tinha "1 hora" fixo. O prazo certo vai escrito no e-mail.
- **Não repetir o endereço digitado como se fosse destinatário confirmado.**

A resposta HTTP não mudou. "Conta ativa" no texto não revela nada sobre o
endereço digitado: a frase é a mesma para todos.

O formulário, antes do pedido, segue a mesma regra: o subtítulo é "Informe o
e-mail associado à sua conta para solicitar a redefinição de senha." e o
botão é "Solicitar redefinição" — pedem, não prometem link.

Acessibilidade da tela depois do pedido (medido em navegador, 23/11/2026):

- **Texto de ajuda** em cor fixa (`#94a3b8`), 7,08:1 nos dois temas. A
  `AuthShell` é escura nos dois temas e as classes `text-slate-*` trocam de
  cor no tema claro; `text-slate-500` dava 3,82:1 ali.
- **"Tentar com outro e-mail"** com 44 px de altura e anel de foco próprio.

**RS-04 — o log dizia "enfileirado" antes de gravar, e calava na falha.**
`forgot_password` e `resend_verification` gravam na `email_outbox` por
`BackgroundTasks`, depois da resposta, para o tempo não denunciar quem tem
conta — isso **continua assim**. O defeito era de observabilidade:

| Momento | Antes | Agora |
|---|---|---|
| Conta elegível, tarefa agendada | `Password reset queued: user_id=…` | `Password reset scheduled: intent=…` |
| `commit` concluído | nada | `Outbox de e-mail: e-mail de conta gravado na fila — event=… intent=… outbox_id=…` |
| `INSERT`/`commit` falhou | exceção crua subia pela tarefa | `Outbox de e-mail: falha ao gravar e-mail de conta na fila — event=… intent=… error=<classe>` (nível ERROR) |

O reenvio de confirmação usa `Verification email scheduled (resend): intent=…`
e as mesmas duas linhas de desfecho.

- **`intent`** é o identificador do pedido, gerado no request; liga as três
  linhas. **`outbox_id`** liga a confirmação à linha da tabela. Quem precisar
  do usuário chega nele pelo banco.
- **Nenhuma das linhas leva `user_id`, e-mail, token, SQL ou `str(exc)`.** A
  exceção de banco que antes subia carregava `[SQL: …]` e `[parameters: …]`
  no traceback; agora fica só a classe (`_resumo_do_erro`).
- **A falha não sobe.** A resposta já saiu; não há a quem devolvê-la.
  `CancelledError` continua subindo — é o processo desligando.
- **Como ler:** um `scheduled` sem `gravado` nem `falha` com o mesmo `intent`
  é o processo morto entre a resposta e o `commit` — a janela de
  não-durabilidade que já era conhecida, agora visível.

O ramo neutro (conta inexistente, inativa, anonimizada) segue sem linha de
log nenhuma: registrar "pedido recusado" criaria no log o oráculo que a
resposta evita.

**Ficou de fora, de propósito:**

- **RS-02** — com `EMAIL_OUTBOX_INTERVAL_SECONDS=0` o pedido é aceito e a
  linha fica `pending` para sempre. Responder 503 nesse caso é decisão
  pendente.
- **Alternativa D** — contar as falhas de gravação e expor no
  `/api/v1/health`. Pendente; nesta rodada o health não mudou.
- **Gravar antes da resposta** (com piso de tempo igual nos dois ramos) —
  só se o log novo mostrar perda de verdade.
- **A `AuthShell` no tema claro** — o fundo é escuro fixo e o título, o
  rótulo do campo e os avisos trocam para cores de fundo claro (título
  1,02:1, aviso `info` 2,26:1, medido em 23/11). Vale para todas as telas que
  usam a moldura; corrigir é mexer nela, não nesta página.

Limite do que isto resolve: o log do EasyPanel não guarda histórico (medido
em 23/11: só um trecho curto e o ao vivo). As linhas novas servem a quem
olhar perto do evento; a prova durável continua sendo a `email_outbox`.

### O admin inicial não nasce de seed em produção

`start.sh` roda `python -m app.seeds` **a cada boot do container**, entre a
migration e o uvicorn — inclusive em produção. Enquanto a senha do admin esteve
escrita no código, todo deploy criava (ou recriava, se alguém apagasse a linha)
um administrador ativo com credencial publicada no repositório.

Duas defesas, independentes de propósito:

1. **`APP_ENV` de produção não cria a conta.**
2. **Sem `SEED_ADMIN_PASSWORD` não cria a conta** — não há literal para cair.

A segunda não é redundância: `app_env` tem default `development`, então a
primeira falha **aberta** se a variável faltar ou vier digitada errada. Senha
ausente é o que segura esse caso, e é por isso que ela é a correção — a guarda
de ambiente é só a defesa.

Nenhuma das duas levanta exceção. Isso separa esta regra da do módulo de seeds
do Playwright, que **deve** falhar ruidosamente em produção porque nada o chama
lá: `seed_admin` está no caminho do boot, sob `set -e`, e levantar trocaria um
vazamento de credencial por uma indisponibilidade. A recusa vai para o log e a
execução segue — produto e configuração de SLA continuam sendo semeados
normalmente, porque são catálogo, não credencial.

O seed continua idempotente, e isso protege quem já trocou a senha em produção:
com a linha presente, nada é tocado. Em contrapartida, **apagar o usuário não é
uma forma de reiniciá-lo**: sem a variável, ele simplesmente não volta.

### As telas de acesso têm fundo escuro fixo — e o texto precisa saber disso (AUTH-UI-01, 23/11/2026)

Login, cadastro, esqueci a senha, redefinir senha e confirmar e-mail pintam o
fundo com um escuro fixo (`#0D1623` no painel do formulário, `#080F1A` no de
apresentação), nos dois temas. O texto, porém, seguia o tema da aplicação, por
dois caminhos:

- **tokens** — o rótulo do `Input`, as tintas do `Alert` e `text-conteudo-link`
  leem variáveis que, sem a classe `dark`, valem as cores do tema claro;
- **`text-slate-*`** — o `index.css` inverte essas classes no tema claro
  (`html:not(.dark) .text-slate-100` e afins, decisão D5).

No tema claro isso dava texto de fundo claro sobre fundo escuro. Medido em
navegador, em ponto flutuante:

| Elemento | Antes (claro) | Antes (escuro) | Depois (os dois) |
|---|---|---|---|
| Título | 1,02:1 | 16,58:1 | 16,58:1 |
| Rótulo do campo | 1,24:1 | 14,73:1 | 14,73:1 |
| Aviso de erro | 2,45:1 | 8,35:1 | 8,35:1 |
| Texto de apoio (`text-slate-400`) | 2,40–2,53:1 | passava | 7,08:1 ou mais |
| Links de Política e Termos | 3,44:1 | passava | passa |
| Subtítulo (`text-slate-500`) | 3,82:1 | 3,82:1 | 7,08:1 |
| Rodapé (`text-slate-600`) | passava | 2,40–2,53:1 | 7,08:1 ou mais |
| Número do passo do cadastro | 4,41:1 | 4,41:1 | passa |

Duas regras, cobertas por `src/test/pages/AuthContraste.test.tsx`:

1. **Bloco de fundo escuro fixo carrega a classe `dark`.** Os tokens do tema
   escuro estão em `.dark { }`, então valem dali para dentro, seja qual for o
   tema do `<html>`. São quatro blocos: a raiz da `AuthShell`, os dois painéis
   do login e o painel de apresentação do cadastro. O painel do formulário do
   cadastro usa `bg-surface-base`, acompanha o tema, e **não** recebe o escopo.
2. **Essas telas não escrevem `text-slate-*`.** A inversão do `index.css` é
   pelo `<html>` e o escopo não a alcança. Título é `text-conteudo-heading`;
   subtítulo, apoio e rodapé são `text-conteudo-muted`.

Nada mudou em `index.css`, nos tokens, no `Input` nem no `Alert`.

Também entrou: `text-conteudo-link` no lugar de `text-primary` onde o texto
fica sobre 10–12% da cor de marca (botão "Reenviar e-mail de confirmação",
4,24:1, e o número do passo); e 24 px de altura nos links isolados ("Esqueci
minha senha", Política, Termos, e o link do rodapé da moldura). Link dentro de
frase ("Registre-se", "Entrar") fica como está.

Fica pendente, de propósito: a `ForgotPasswordPage` não foi tocada aqui (é do
PR #118). Na versão da `main`, o texto de ajuda depois do pedido segue em
`text-slate-500` (3,82:1); o #118 já o troca por cor fixa, que depois deve
virar `text-conteudo-muted`.

## Segundo fator (TOTP)

Vale **só para `admin` e `technician`**. Cliente não tem o recurso, e as rotas
respondem 403 para ele — não é uma tela escondida, é um caminho que não existe.
Adesão é individual e voluntária: ninguém é obrigado, e uma conta sem MFA
continua entrando exatamente como sempre entrou.

### O segredo é cifrado, não hasheado — e a diferença não é estilo

Conferir um código TOTP exige **recalculá-lo a partir do segredo** a cada
tentativa. Um hash tornaria a verificação impossível: não há o que comparar.

O que protege a coluna, então, é a chave da cifra morar **fora do banco**, em
`MFA_SECRET_ENCRYPTION_KEY`. Um dump da tabela, sozinho, não gera código nenhum.

**Não existe chave default, e não há nenhuma no repositório.** Uma chave
versionada cifraria e decifraria sem erro, o sistema pareceria funcionar, e o
segredo estaria protegido contra exatamente ninguém — o repositório é justamente
onde ela estaria. Sem a variável, o recurso se declara indisponível e o login
segue intocado; nenhum boot é derrubado por causa dela.

⚠️ **Trocar a chave torna ilegíveis os segredos já cadastrados.** Quem tiver MFA
ativo precisa cadastrar de novo — e, até lá, não entra. É o preço de a chave
morar fora do banco, e é consciente.

### Cadastrar não liga

São dois passos: `/auth/mfa/setup` gera o segredo e o guarda cifrado;
`/auth/mfa/activate` só liga depois que um código prova que o aplicativo pareou.

Ligar no cadastro trancaria quem lesse o QR errado — e a conta trancada é o
medo que faz as pessoas não ativarem o recurso.

O banco recusa o par impossível: `CHECK (mfa_enabled = false OR mfa_secret IS
NOT NULL)`. A regra caberia só no código, e caberia bem até o dia em que um
caminho de escrita novo esquecesse dela.

### O login vira dois tempos, e 2xx sempre significa sessão

Com o segundo fator ativo, `/auth/login` responde **403** com um desafio, e não
200 com campos vazios. A regra que isso preserva é: **qualquer 2xx no
`/auth/login` significa que a sessão existe**.

Não é preciosismo. Com um 200 de desafio, um consumidor que gravasse
`access_token`/`refresh_token` sem conferir gravaria `undefined` — que foi
exatamente o defeito corrigido no interceptor do front em 26/08. O status
diferente torna esse erro **impossível**, em vez de improvável.

O token do desafio é **opaco**, não um sexto tipo de JWT: um JWT novo
compartilharia a chave RS256 e o `iss` dos outros cinco, e a separação passaria
a depender de todo consumidor futuro de `decode_token` lembrar de conferir o
claim `type`.

### Ativar e desligar despejam as sessões abertas

`/auth/refresh` confere tipo, correspondência e status da conta — **nunca
`mfa_enabled`**. Sem apagar o refresh na ativação, quem já tivesse a senha e uma
sessão aberta seguiria renovando access tokens por até sete dias sem jamais ver
um código: o recurso falharia exatamente no caso em que alguém o liga por
desconfiar que foi comprometido.

⚠️ Isso **não** invalida os access tokens já emitidos — ver a dívida com gatilho
correspondente.

### 401 é sessão; credencial errada em rota logada é 400 (F1-B-01, 29/10/2026)

Para o front, **401 quer dizer "sessão vencida"**: o interceptor
(`frontend/src/services/api.ts`) renova a sessão e, sem refresh válido, manda
para `/login`. Por isso:

- **Rota que exige sessão não responde 401 por senha errada.** O
  `DELETE /auth/mfa` respondia 401 "Senha incorreta." e o front deslogava quem
  errou a senha. Agora é **400**. A recusa não desliga o fator, não despeja
  sessões e não grava auditoria. A troca de senha (`/users/me/change-password`)
  já usava 400.
- **As rotas de credencial ficam fora da renovação:** `POST /auth/login`,
  `POST /auth/mfa/verify` e `POST /auth/refresh`. Nelas o 401 é a credencial
  recusada e volta intocado para a tela. A lista fica no interceptor
  (`ROTAS_DE_CREDENCIAL`) e a comparação é **exata**: `/auth/mfa` é prefixo de
  `/auth/mfa/verify`, e casar por prefixo tiraria rotas logadas da renovação.
  Rota nova de credencial que responda 401 tem de entrar nessa lista.

### Nada falha para o lado de deixar entrar

Redis fora do ar, segredo ilegível, conta desativada entre a senha e o código:
tudo vira recusa. Um segundo fator que se desliga sozinho quando uma dependência
cai não é um segundo fator — e a dependência cai justamente quando alguém está
atacando.

### Perdeu o celular

**Não há códigos de recuperação**, por decisão de escopo: com cinco pessoas de
staff e o TI dentro de casa, um script operado por nós cobre o caso sem inventar
mais uma superfície de credencial.

A saída é `backend/scripts/desliga_mfa.py`, rodado à mão, com dry-run por padrão
e rastro em `audit_logs`. A API **não tem** esse caminho, e não deve ter:
`DELETE /auth/mfa` exige a senha *e* uma sessão — nenhuma das duas quem está
trancado fora possui — e um endpoint de admin para desligar o fator de terceiros
seria uma forma de remover a proteção de outra pessoa.

⚠️ **`redefine_senha.py` não resolve esse caso.** Com `mfa_enabled = true`, a
senha nova não destranca nada: o login segue pedindo o código depois dela. Para
"perdi o celular", é o `desliga_mfa`. Para "perdi os dois", os dois, nessa ordem.

## Histórico do chat (F1-B-04a, 30/10/2026)

`GET /tickets/{id}/messages` tem dois modos, e o corpo vem **sempre em ordem
cronológica**.

| Pedido | O que volta |
|---|---|
| sem `offset` (padrão) | as `limit` (100) mensagens **mais recentes** |
| `before=<cursor>` | as `limit` imediatamente anteriores ao cursor |
| `offset=N` (legado) | do começo da conversa, a partir de N, 50 por página |
| `offset` **e** `before` | 422 |

- **Ordem `(created_at, id)`.** O `id` desempata mensagens do mesmo instante;
  sem ele, a fronteira entre duas páginas podia repetir ou pular mensagem.
- **`has_more`** diz se há mensagens mais antigas que a primeira de `items`.
  **`next_before`** é o cursor para pedi-las: nulo quando não há, e sempre nulo
  no modo legado.
- **O cursor é opaco, mas não é segredo**: base64url de `{tk, t, id}` (chamado,
  `created_at` com fuso, id da mensagem), sem assinatura. Alterá-lo só desloca
  a janela dentro do chamado já autorizado, porque a consulta filtra pelo
  chamado da URL. O `tk` existe para que um cursor trocado de chamado dê 422,
  em vez de virar uma página silenciosa no lugar errado. Sem fuso, também 422.
- **A autorização vem antes do cursor.** Chamado alheio responde o mesmo 404 de
  inexistente com cursor válido, inválido ou sem cursor: um 422 confirmaria que
  o chamado existe.
- **Por que `offset` virou o modo legado, e não o contrário:** sem parâmetro, o
  endpoint lia do começo, e a tela pedia 100 e mostrava as 100 **mais
  antigas** (FUN-30). A única tela que consome o endpoint quer as mais
  recentes; quem depende da ordem antiga diz `offset` e continua tendo.

**Arquivo da biblioteca numa mensagem.** O relacionamento é carregado
explicitamente em toda consulta que serializa mensagem. Sem isso, numa sessão
assíncrona, tocar em `msg.library_file` levanta `MissingGreenlet`, e era esse o
500 do histórico. Se um caminho novo esquecer o carregamento, a mensagem sai com
o arquivo "indisponível" e um aviso no log: perde-se um arquivo na tela, não a
conversa.

| Quem lê | Arquivo aberto para cliente | Arquivo que voltou a ser interno |
|---|---|---|
| cliente | nome, tipo, tamanho e id | tudo nulo, `library_file_unavailable: true` |
| técnico / admin | tudo | tudo |

O quadro do WebSocket vai igual para a sala inteira, e na sala pode haver
cliente: ele é montado com o olhar do cliente. Na prática, isso não esconde
nada da equipe, porque só entra em conversa arquivo aberto para cliente
(`ensure_pode_anexar_no_chat`). Arquivo **excluído** não deixa rastro: a FK é
`SET NULL`, e a mensagem perde o vínculo inteiro. Não há como dizer que ali
houve um arquivo.

**Fechamentos do WebSocket.** Todo fechamento de recusa vem **depois** do
`accept()`. Fechado antes do handshake, o uvicorn responde HTTP 403 e o
navegador só vê 1006, sem código (medido em 28/10/2026).

| Código | Quando | O que a tela deve fazer |
|---|---|---|
| 4001 | token inválido, revogado ou conta inativa | renovar a sessão; não insistir |
| 4004 | chamado inexistente, alheio ou excluído com a sala aberta | parar de reconectar |
| 4428 | aceite da Política pendente | levar à tela de aceite |

A visibilidade do chamado no WebSocket é a mesma função do REST
(`_get_ticket_visivel`): equipe vê qualquer chamado existente; cliente, só o
que abriu. A revalidação da sessão durante a conexão aberta (SEC-14) continua
fora (D6).

**O limite que a paginação NÃO resolve.** `created_at` é carimbado **antes**
do commit. No POST, entre o carimbo e o commit ainda rodam a Helô (que pode
chamar o modelo de linguagem) e as notificações. Uma mensagem pode ficar visível
depois de outra mais "nova" e cair atrás de um cursor já usado: voltar com
`before` não a traz. O que a entrega é o WebSocket, se a tela já estava na sala
quando ela comitou, ou reler a página **mais recente**, enquanto ela couber
nessa página. Reler a página mais recente **não** recupera tudo quando, durante
uma queda, chegam mais mensagens do que o `limit`, ou quando uma gravação fora
de ordem fica além dessa página. A D4 tornou o REENVIO seguro, mas não muda
este limite: a proposta de recuperação para a B-04b, e a pendência que impede
garanti-la, estão em "Envio idempotente no chat", logo abaixo. Os testes
`test_commit_tardio_cai_atras_do_cursor_e_so_a_pagina_recente_o_recupera` e
`test_gravacoes_concorrentes_entram_todas_uma_vez` prendem esse comportamento.

## Envio idempotente no chat (D4, F1-B-04a, 03/11/2026)

Quem envia pode mandar um `client_message_id` (UUID gerado por ele, um por
mensagem). Reenviar a MESMA mensagem com a MESMA chave devolve a que já foi
gravada, em vez de gravar outra. É o que deixa a tela reenviar um rascunho
depois de uma queda sem duplicar a mensagem.

**Contrato REST** (`POST /tickets/{id}/messages`):

| Pedido | Resposta |
|---|---|
| sem chave | 201, mensagem nova, como sempre |
| chave nova | 201, mensagem nova, com a chave |
| mesma chave, mesmo conteúdo | 200, a mensagem já gravada; nada mais acontece |
| mesma chave, outro texto ou outro arquivo | 409 (sem devolver a original) |
| chamado alheio, com ou sem chave | o mesmo 404 de sempre |

**Contrato do WebSocket.** O quadro de entrada aceita
`{"content": ..., "client_message_id": "<uuid>"}`; a chave é opcional.

| Situação | Quem recebe | Quadro |
|---|---|---|
| criou, com chave | a sala | `message`, com `client_message_id` |
| | só quem enviou, depois da sala | `ack` com `duplicate: false` e a mensagem em `data` |
| reenvio (mesma chave e conteúdo) | só quem enviou | `ack` com `duplicate: true` e a mensagem em `data`; a sala não recebe nada |
| mesma chave, outro conteúdo | só quem enviou | `error` com `code: "client_message_id_conflict"` e a chave |
| chave que não é UUID em texto | só quem enviou | `error`; nada é gravado |
| sem chave | a sala | `message` com `client_message_id: null`; nenhum `ack` |

Os erros de quem mandou chave (anexo pelo socket, texto longo demais) passam a
trazer a chave, para a tela saber qual rascunho falhou. Toda resposta de
mensagem (histórico, POST, quadros) traz `client_message_id`: nulo para quem
não mandou e para toda mensagem anterior à D4.

**Chave reaproveitada.** A chave sozinha não faz duas mensagens iguais. Na
gravação fica também `client_message_fingerprint`: o SHA-256 do texto como é
gravado e do id do arquivo, que são o que muda a mensagem. Chamado e remetente
já estão na chave, e `is_ai`/`is_system` são sempre falsos para quem envia. A
comparação é com a impressão do PEDIDO, e não com a linha atual, porque a linha
muda: o arquivo excluído vira `NULL` (`SET NULL`), e o texto pode vir a ser
anonimizado. Nenhum dos dois pode transformar um reenvio legítimo em 409.

**A chave vale por (chamado, remetente).** A mesma chave em outro chamado, ou
de outra pessoa, é outra mensagem. A busca só acha mensagens de quem pergunta,
no chamado que já passou pela autorização: quem descobre a chave de outra
pessoa não descobre nada com ela.

**Concorrência: quem garante é o índice.** `uq_chat_messages_envio` é único em
`(ticket_id, sender_id, client_message_id)`, só onde há chave. O servidor faz,
nesta ordem:

1. autorização do chamado;
2. busca a chave: achou com a mesma impressão, devolve (200); com outra, 409;
3. confere o arquivo (o reenvio vem antes, para que o que já foi aceito não
   vire erro porque o arquivo mudou depois);
4. **grava a mensagem já**, num SAVEPOINT;
5. só então SLA, Helô, avisos e status; depois o commit e a transmissão.

Dois reenvios simultâneos passam os dois pelo passo 2, porque o primeiro ainda
não comitou. No passo 4, o PostgreSQL faz o segundo ESPERAR a transação do
primeiro: se ela comitar, o segundo recebe a violação do índice e devolve a
mensagem dela; se ela desfizer, ele segue e grava. O SAVEPOINT é para a
violação não abortar a transação inteira antes da busca da vencedora. Gravar
cedo não alonga a transação: o autoflush da primeira consulta da Helô, ou do
aviso, já mandava o INSERT antes.

**Por que nenhum efeito se repete.** Os efeitos que ficam no banco (mensagem,
avisos e a outbox de e-mail, histórico de status, SLA, auditoria) estão na
mesma transação, e quem perde a corrida não os produz: ele para no passo 4,
antes de todos. O único efeito externo antes do commit é a chamada da Helô ao
modelo de linguagem, e ela também fica depois do passo 4. A transmissão para a
sala sai depois do commit, e a repetição não transmite. Não foi preciso outbox
nem infraestrutura nova.

**O que continua podendo acontecer, e é aceito:**

- **Falha antes do commit:** nada fica gravado, e o reenvio com a mesma chave
  grava normalmente. Se a falha veio depois da Helô, o modelo foi chamado e
  será chamado de novo. É custo, não estado: a fala dela não foi gravada.
- **Commit feito e resposta perdida:** o reenvio devolve 200 com a mensagem.
  Se o processo caiu entre o commit e a transmissão, a sala não recebeu a
  mensagem pelo tempo real, e o reenvio não a transmite. Os outros a veem ao
  recarregar ou reconectar (ver a recuperação abaixo).
- **Espera:** o reenvio simultâneo espera a transação do primeiro, que pode
  incluir a chamada da Helô, até o tempo limite dela.

**Migration `m9h0i1j2k3l4`, aditiva.** Duas colunas nulas, sem default (o
PostgreSQL só altera o catálogo), uma regra (`chave` e `impressão` nascem e
morrem juntas) e o índice parcial, que nasce vazio. Sem `CREATE INDEX
CONCURRENTLY`, avaliado e recusado:
- o `env.py` roda todas as revisions numa transação, e o `CONCURRENTLY` não
  roda dentro dela;
- uma falha deixaria um índice inválido que derruba o boot seguinte;
- a montagem é uma leitura que não acha nenhuma linha com chave;
- o `ADD COLUMN` já pede o bloqueio exclusivo de qualquer jeito.

O repositório já criava índice único parcial assim.

**Rollback (decisão de 03/11/2026).** ⚠️ **Uma imagem antiga pode não subir
depois desta migration:** o `start.sh` roda `alembic upgrade head` com `set -e`,
e uma imagem sem o arquivo da revision falha com "Can't locate revision
identified by 'm9h0i1j2k3l4'" (medido).
- **O rollback preferencial preserva esquema e dados.** A imagem de reversão
  leva o código anterior **e** todas as revisions Alembic que o banco já
  conhece, inclusive `m9h0i1j2k3l4`. As colunas ficam, nulas, e o código
  anterior grava as duas nulas, o que a regra aceita (medido no teste da
  migration).
- **Downgrade não é a estratégia padrão** e depende de autorização específica.
  Se autorizado, `alembic downgrade l8g9h0i1j2k3` apaga índice, regra e
  colunas e perde só as chaves, nenhuma mensagem.
- **Backup e restauração são planejados antes do deploy.**

**Recuperação na B-04b: proposta, não implementada.**

1. *Envio.* Cada rascunho ganha a chave ao nascer e a guarda junto. Depois de
   uma queda, a tela reenvia os pendentes com a MESMA chave. Um rascunho sai da
   lista ao chegar o `ack` dele, ou ao aparecer uma mensagem com a chave dele
   na sala ou no histórico. Isso a D4 resolve inteiro.
2. *Recebimento depois de uma queda.*
   1. Reconectar o socket primeiro e guardar o que chegar.
   2. Reler a página mais recente e juntar tudo por `id`, ordenando por
      `(created_at, id)`.
   3. Se essa página não alcança a última mensagem que a tela já tinha, voltar
      com `before` até alcançar.
3. *Gravação fora de ordem.* Mesmo depois de alcançar, continuar voltando
   enquanto o `created_at` for mais novo que o da última mensagem vista antes
   da queda, menos uma margem. Essa margem cobre o maior intervalo entre o
   carimbo e o commit, cujo grosso é a chamada da Helô ao modelo de linguagem.

⚠️ **Pendência técnica (decisão de 03/11/2026): a entrega de todas as mensagens
NÃO é garantida.**
- `created_at` pode anteceder o commit.
- A paginação por cursor não garante encontrar uma mensagem gravada depois
  com horário antigo.
- Reler a página recente e juntar por `id` reduz o risco, mas não garante a
  recuperação completa. O código e a configuração do repositório não definem
  `statement_timeout` nem tempo limite de transação (o servidor de produção
  não foi consultado), então nenhuma margem cobre todos os casos.
- **A B-04b testa este cenário e apresenta uma recomendação antes de qualquer
  deploy do chat.**

Uma sequência persistente por chamado, atribuída sob o bloqueio da linha do
chamado logo antes do commit, daria a ordem de commit sem margem. Ela fica
registrada como opção e **não será implementada agora**.

## Chat em mais de um worker

O `ConnectionManager` guarda as salas na memória **do processo**: um dicionário
de `ticket_id` para os WebSockets abertos ali. Isso é rápido e simples, e tem uma
consequência que não aparece sozinha.

### Por que a falha sem backplane era silenciosa

Com dois workers, duas pessoas no mesmo chamado caem em processos diferentes com
probabilidade alta. Nenhuma das duas recebe erro: as conexões ficam abertas, as
mensagens continuam sendo **gravadas corretamente no banco**, e só o tempo real
some. Elas descobrem ao recarregar a página, e o sintoma se confunde com problema
de rede do usuário.

É o pior formato de falha que este sistema tem: invisível para o monitoramento,
visível só para o cliente, e difícil de reproduzir.

### O desenho

Cada worker assina o canal `helphs:chat` no Redis e reemite o que chega para os
sockets que tem em memória. O `broadcast` entrega **local primeiro** e publica
depois.

Quatro decisões, e cada uma tem um teste que a sustenta:

**A origem é atributo de instância, não global de módulo.** É o carimbo que
impede o worker de entregar duas vezes a própria mensagem — o Redis devolve a
publicação a todos os inscritos, inclusive a quem publicou. Com a origem em
variável de módulo, dois `ConnectionManager` do mesmo processo dividiriam o
carimbo, a supressão de eco descartaria a mensagem que deveria atravessar, e **o
teste de entrega entre processos não teria como ser escrito**. Um desenho
intestável exatamente na propriedade que o justifica.

**Entrega local antes do publish.** Publicar primeiro faria a latência do Redis
atrasar o socket que está no mesmo processo — o caso mais comum, ainda mais com
um worker só. O teste afirma a ordem, não só o resultado.

**`publicar` nunca levanta.** A régua é que o chat hoje não usa Redis nenhum:
uma dependência nova não pode piorar a disponibilidade do que já funciona. Com o
Redis fora, a entrega local acontece igual e o chat fica exatamente como é hoje.

**Canal único, com o chamado dentro do envelope.** Canal por chamado obrigaria
`SUBSCRIBE`/`UNSUBSCRIBE` dentro do `connect`/`disconnect` — que são síncronos —,
metendo chamada de rede no aperto de mão do WebSocket, que hoje não depende do
Redis. O custo do canal único é cada worker decodificar um JSON pequeno e
descartar o que não é seu.

**Log só na transição.** Um aviso quando a assinatura cai, um quando volta. Uma
linha por tentativa, a cada poucos segundos, transformaria uma queda de Redis
numa inundação — e o log que deveria denunciar o problema viraria o problema.

### Por que o `--workers 1` continua

Não é mais impedimento técnico, é **estágio**. Com um worker o assinante já sobe,
publica e recebe as próprias mensagens de volta, descartando-as pelo carimbo: ele
fica exercitado em produção sem risco nenhum. O readiness reporta
`chat_backplane.assinado` — reportado, não usado para derrubar, mesma regra do
carimbo do auto-close.

Depois de alguns dias com a assinatura de pé, subir para dois vira trocar um
número no `start.sh`, com evidência atrás em vez de esperança.

⚠️ **O que o backplane não resolve** está na tabela de dívidas com gatilho: o
pub/sub não guarda nada, então mensagem publicada durante uma reassinatura se
perde para aquele worker.

## Equipamentos do chamado

**Um chamado aceita vários equipamentos** (teto de 20). Antes era um só, e o
cliente com três aparelhos do mesmo produto com o mesmo defeito precisava abrir
três chamados ou citar os números de série na descrição — onde a busca não
alcança.

A coluna `tickets.equipment_id` **deixou de existir**; o vínculo vive na tabela
`ticket_equipments`. Manter as duas criaria duas verdades sobre a mesma
informação.

Regras que vieram junto:

- **O cliente só vincula equipamento que é dele.** Sem essa checagem, mandar
  ids aleatórios para a API devolveria na resposta o nome e o número de série
  de aparelhos de outras empresas.
- **Trocar o produto no formulário limpa a seleção** — a lista mostra os
  aparelhos daquele produto, e manter os antigos deixaria no chamado
  equipamento que sumiu da tela.
- **A busca acha o chamado por qualquer um dos seriais**, não só pelo primeiro.
- **As sugestões da base consideram todos os produtos envolvidos.** Um chamado
  com aparelhos de produtos diferentes recebe artigos de todos; filtrar por um
  só esconderia o artigo do segundo produto.
- Sem produto informado, o chamado herda o do **primeiro equipamento** — é o
  que o cliente responderia se perguntassem de qual produto é o chamado.

Na edição, omitir `equipment_ids` mantém os equipamentos atuais; mandar lista
vazia desvincula todos.

### Quem enxerga qual equipamento

**O cliente vê apenas os equipamentos que são dele** — na listagem por produto
e na consulta por id. Equipamento **sem dono também é negado** a ele (*fail
closed*), pelo mesmo critério de "Meus equipamentos", que só devolve o que é
seu. A equipe (admin e técnico) continua vendo o parque inteiro, porque precisa
para dar suporte.

Antes disso, qualquer pessoa autenticada lia o **número de série** de qualquer
cliente — dado de cliente exposto entre empresas concorrentes.

### O dono do equipamento

Equipamento cadastrado pela tela de Produtos nascia **órfão**: o formulário não
tinha o campo, e nenhuma API permitia atribuir dono depois. O resultado era um
aparelho permanentemente invisível para o cliente real — que não conseguia nem
recadastrá-lo, porque o número de série já estava tomado.

Hoje o cadastro e a edição têm o seletor de dono, com busca pelo nome do
cliente, e a listagem tem um **filtro de equipamentos sem dono** para achar os
órfãos que ficaram. O campo existe só nos endpoints da equipe: nos
`/equipment/my*` ele não é aceito, senão o cliente escolheria de quem é o
aparelho.

### Número de série é único por produto

**O par `(produto, número de série)` identifica um aparelho, de quem quer que
seja.** A mesma série pode se repetir entre produtos diferentes, nunca dentro
do mesmo. No banco é um índice só, `uq_equipments_product_serial`; série vazia
não conflita.

A chave mudou duas vezes:

- **Antes da v1.8.0 era global.** O cliente era impedido de cadastrar o
  próprio aparelho porque outra empresa tinha aquele número em outro produto.
- **Da v1.8.0 (21/08) a 26/08 foi por dono** (`(owner_id, serial_number)` mais um
  índice parcial para os sem dono). Duas pessoas que cadastravam o mesmo
  aparelho criavam duas linhas, cada uma se achando dona.
- **Desde 26/08 é por produto** (migration `x4s5t6u7v8w9`), decidido com o
  cliente: a mesma série do mesmo produto é o mesmo aparelho físico.

**A comparação ignora caixa e separadores** (desde 17/12/2026): "WATFR01-12453",
"watfr01 12453" e "WATFR0112453" são a mesma série. Antes era exata, e na
homologação "homo-teste-0001" passou ao lado de "HOMO-TESTE-0001". A checagem
do router (`_recusa_serie_do_produto`) normaliza; a série gravada continua como
foi digitada, e o índice do banco segue exato — ele é a rede de segurança, não a
regra.

**O cliente é obrigado a informar a série** (desde 17/12/2026), no onboarding e
em "Meus equipamentos": sem série a regra acima não alcança o aparelho, e o
cliente conseguia cadastrar de novo um equipamento que a empresa já tinha. Na
edição ele não pode apagá-la; aparelho antigo sem série continua editável. A
equipe segue podendo cadastrar sem série (inventário antigo, aparelho sem
etiqueta).

### O cliente não se associa a aparelho que já existe

Cadastrar pelo `POST /equipment/my` uma série que já existe naquele produto é
recusado com **`409` "Este número de série já está cadastrado em outro
equipamento."** — o mesmo status e o mesmo texto quando o aparelho é do próprio
cliente, de outro cliente ou não tem responsável. A recusa não devolve dado
nenhum do aparelho existente e não cria vínculo nenhum.

Aparelho já cadastrado é assunto da **equipe**: admin e técnico atribuem ou
trocam o responsável pela tela de Produtos (campo `owner_id`, ver "O dono do
equipamento"). Estar na mesma empresa não dá acesso ao aparelho de outro
cliente — o escopo do equipamento é o responsável, não `company_id`.

Por que é assim (09/10/2026): de 26/08 até essa data, a série existente
**anexava** o cliente ao aparelho (tabela `equipment_users`) e respondia `201`
com o próprio aparelho existente — o responsável, o nome, o modelo, a descrição
e a localização que outra empresa cadastrou. Acertar a série bastava para ler o
cadastro alheio. O `201` também não escondia nada: o aparelho "cadastrado" não
aparecia em `GET /equipment/my`, que filtra pelo responsável, e o vínculo em
`equipment_users` não era lido por consulta nenhuma.

**O preço aceito:** o `409` confirma que aquela série existe naquele produto.
Não diz de quem é — há teste comparando as três recusas byte a byte. E quem
tem o aparelho de verdade, mas não é o responsável cadastrado, precisa da
equipe para acertar o cadastro.

O que ficou de pé: o cadastro novo continua gravando o cadastrante em
`equipment_users`, e os vínculos que a anexação gravou antes de 09/10 seguem no
banco, sem efeito — nada os lê. Aparelho compartilhado entre clientes, se
voltar, volta como regra própria, decidindo antes quem pode se anexar.

Escopo por empresa depende de uma chave de empresa confiável, que hoje não
existe: `users.cnpj` é autodeclarado e não serve para escopo (ver
"Permissões"), e `users.company_id` está preenchido só para quem um admin
vinculou à mão pela tela de Grupos — caminho levantado em
`docs/superpowers/specs/2026-08-24-duas-fontes-de-verdade-empresa.md`.

## Consultas da equipe: Equipamentos e Empresas

Duas telas de **consulta**, só para **admin e técnico**: `/equipamentos` e
`/empresas`, no grupo Gestão do menu. Antes delas, achar o aparelho de um
cliente exigia abrir produto por produto na tela de Produtos, e achar uma
empresa exigia saber em que grupo ela estava.

**São só leitura.** A manutenção continua onde já estava: equipamento se cria,
edita e ativa na tela de **Produtos**; empresa se cria, edita, exclui, recebe
cliente vinculado e notas na tela de **Grupos**. As telas novas não repetem
nenhum desses fluxos — o detalhe da empresa é o mesmo modal da tela de Grupos,
num modo que esconde todas as ações e aponta para "Gerenciar em Grupos". Não
houve migration: tudo sai de colunas que já existiam.

### Quem pode

- `GET /equipments` e `GET /companies` / `GET /companies/{id}` recusam
  **cliente com 403** de papel, antes de qualquer consulta e com qualquer
  parâmetro. As rotas do front ficam sob o mesmo `RoleGuard` de admin e técnico,
  mas são a segunda tranca, não a primeira.
- O cliente **não lista empresas** — nem a própria — e não vê os colegas
  vinculados a ela. Estar na mesma empresa não dá a ele acesso a equipamento,
  chamado ou cadastro de ninguém.
- O cliente também **não recebe o vínculo oficial** em lugar nenhum: os campos
  novos de empresa vinculada saem nulos para ele, inclusive no
  `GET /equipments/{id}` e na listagem por produto, que ele já usava.

### "Responsável", e não "cadastrado por"

`owner_id` é o **responsável atual** pelo equipamento, e a equipe pode trocá-lo
na tela de Produtos. O sistema não guarda quem fez o cadastro original, e as
telas não afirmam isso: o rótulo é sempre "Responsável", e o equipamento sem
`owner_id` aparece como "Sem responsável".

### Empresa oficial e empresa declarada

São duas informações diferentes, e as telas mostram as duas **separadas**:

- **Empresa vinculada** (oficial): o vínculo que um admin fez na tela de Grupos
  (`users.company_id` → `companies`). O equipamento não tem empresa própria; a
  dele é a do responsável. Sem vínculo, a tela diz "Sem empresa vinculada".
- **Empresa declarada**: o que o cliente digitou no cadastro
  (`users.company_name` e `users.cnpj`). Aparece marcada como declarada
  ("Declarada: …", "Informada pelo responsável no cadastro; não é vínculo") e
  nunca no lugar da vinculada.

**Só o vínculo oficial filtra.** O `company_id` de `GET /equipments` casa o
`users.company_id` do responsável; o nome declarado não entra em filtro, busca
nem contagem, e não vira opção no seletor de empresa — as opções vêm de
`GET /companies`. Nada aqui associa empresa automaticamente.

### Solicitações de vínculo

O CNPJ declarado é autodeclarado: digitar o CNPJ de uma empresa cadastrada
**não** dá ao cliente acesso aos dados dela. Quem decide é a equipe — admin
**ou técnico** —, mas a tela encurta o caminho:

- Ao concluir o onboarding sem empresa vinculada, a equipe operacional (admin e
  técnico ativos) recebe uma notificação no sino ("Cliente aguardando vínculo de
  empresa"), só in-app, sem e-mail. O clique leva a `/grupos?solicitacoes=1`.
- "Grupos" no menu mostra o número de clientes esperando vínculo
  (`GET /companies/suggestions/count`). Atualiza a cada 30 s, ao voltar para a
  aba e na hora em que a própria tela vincula alguém — não precisa recarregar.
- Em Grupos › Solicitações, cada empresa declarada mostra se já existe empresa
  cadastrada com o mesmo CNPJ ("Empresa já cadastrada: X (grupo Y)").
  - Existe: "Vincular" liga os clientes a ela
    (`POST /groups/{g}/companies/{c}/link-suggested`). O servidor recusa (409)
    cliente que declarou outro CNPJ, que já tem empresa ou que não é cliente
    ativo — a tela não pode ser usada para vincular qualquer um a qualquer
    empresa.
  - Não existe (ou a equipe prefere): escolhe o grupo e cria a empresa com os
    dados declarados (`from-suggestion`).
- Nos dois casos a pessoa vê a lista de clientes antes de confirmar, e o vínculo
  fica na auditoria como qualquer outro.

### Contagens e busca

- "Clientes vinculados" e "Equipamentos" da tela de Empresas contam o vínculo
  oficial. A contagem de equipamentos inclui os inativos e é o mesmo conjunto de
  `GET /equipments?company_id=` — as duas telas não podem discordar, e há teste
  comparando as duas.
- As contagens saem em consultas fixas por página (agrupadas), não uma por
  linha.
- A busca de empresas casa nome e CNPJ. O CNPJ é comparado **sem pontuação dos
  dois lados**, porque a normalização do CNPJ das empresas antigas nunca rodou
  em produção. Só termo feito de dígitos e pontuação vira busca por CNPJ: "Filial
  2" é busca por nome, senão casaria com qualquer CNPJ que tivesse um 2.
- `GET /companies/{id}` fica registrado **depois** de `/companies/suggestions`:
  o FastAPI casa rota na ordem, e antes dela "suggestions" seria lido como id.

### O filtro `company_id` com a ECE-01 (decisão de 25/11/2026)

A ECE-01 deu ao equipamento uma empresa própria (`equipments.company_id`), que
pode diferir da empresa do responsável (`users.company_id`). O que cada parte
da tela usa depende de `EQUIPAMENTO_POR_EMPRESA`:

| | Flag desligada | Flag ligada |
|---|---|---|
| Filtro "Empresa" (`GET /equipments?company_id=`) | empresa do **responsável** | empresa do **equipamento** |
| Contador "Equipamentos" da tela de Empresas | empresa do **responsável** | empresa do **equipamento** |
| Coluna "Empresa" da consulta | empresa do **equipamento** | empresa do **equipamento** |
| Recusa da exclusão de empresa (HTTP 409) | empresa do **equipamento** | empresa do **equipamento** |

Com a flag desligada, filtro e contador ficam como sempre foram — a regra "as
duas telas não podem discordar" continua valendo e continua presa por teste.
A tela avisa quando o filtro trouxe linhas pela empresa do responsável.

**Consequência conhecida e aceita, só com a flag desligada.** Um equipamento
classificado pela equipe na empresa X não aparece no filtro X se o responsável
não for de X; e a exclusão de X pode ser recusada por equipamento enquanto o
contador mostra zero. A mensagem do 409 diz que a contagem é pela empresa do
equipamento. A coerência completa chega com a flag ligada.

**O que não foi feito, de propósito:** nenhum segundo filtro, nenhuma mudança
na semântica do parâmetro `company_id`, nenhuma mudança no contador.

**O que esta decisão não autoriza:** ligar `EQUIPAMENTO_POR_EMPRESA`. A
divergência é aceita enquanto a flag estiver desligada; ligá-la depende de
decisão própria, do preenchimento do histórico
(`preenche_empresa_do_equipamento.py`) e do ensaio das migrations.

**Possibilidade futura:** um parâmetro próprio para a empresa do equipamento,
ao lado do atual, mediante nova decisão.

## Cadastro do cliente

**CNPJ e CEP são obrigatórios** no onboarding e ao salvar os dados da empresa no
perfil. O CNPJ é validado pelos dois dígitos verificadores, tanto no frontend
(`frontend/src/lib/documents.ts`) quanto no backend (`OnboardingUpdate`) — a
regra não é contornável pela API.

As colunas seguem `nullable` no banco de propósito: **clientes cadastrados antes
da regra não são bloqueados**. Eles veem um aviso no perfil pedindo para
completar o cadastro.

## Telefone do cliente

### `users.phone` é a fonte canônica — e `companies.phone` não é alternativa

> **Quem o sistema liga é a pessoa, não a empresa.** O telefone do atendimento
> é `users.phone`. `companies.phone` **não** é usado como reserva.

Existem duas colunas gêmeas, ambas `String(20)` e anuláveis: `users.phone`
(`models.py:209`) e `companies.phone` (`models.py:177`). Elegê-las as duas
criaria duas fontes de verdade para a mesma pergunta — o erro que o par
`users.cnpj` / `companies.cnpj` já custou caro (ver "Qual é a autoridade sobre
'de qual empresa é este cliente'").

Não existe precedência do tipo `users.phone ?? companies.phone`. Três medições
de 18/09/2026 sustentam a escolha:

- o caminho majoritário de criação de empresa **nasce sem telefone** — a
  sugestão montada do onboarding não tem o campo, e o front não o envia;
- `users.phone` é dado pessoal declarado na política de privacidade, e a
  anonimização o apaga; `companies.phone` é dado de empresa;
- desvincular um cliente da empresa é `ON DELETE SET NULL`, então uma regra
  apoiada na empresa perderia efeito no instante em que alguém clicasse em
  Desvincular.

### E.164 é a representação interna

O telefone é guardado em **E.164** (`+5581999999999`), normalizado por
`app/utils/telefone.py`, que é a autoridade; `frontend/src/lib/telefone.ts`
espelha a mesma regra para o usuário saber o que errou antes de enviar.

**E.164 é a forma canônica interna do HelpHS e não depende de fornecedor
nenhum.** A conversão para o formato que a telefonia espera no momento de
discar é responsabilidade isolada do adapter da integração — não está
implementada, e a grafia exata segue em aberto com o fornecedor.

A máscara é coisa de tela, como no CNPJ. Entradas brasileiras razoáveis são
aceitas e normalizadas (`81999999999`, `5581999999999`, `+5581999999999`,
`(81) 99999-9999`); número de fora do Brasil exige o `+` explícito, porque sem
ele não há como saber onde termina o código do país — e chutar `+55` produz
número indiscável gravado com cara de telefone bom.

### A regra é prospectiva: proíbe a PERDA, não a ausência

> **Novo cliente ativo precisa de telefone. Cliente ativo que já tem telefone
> não pode ficar sem. Cliente legado sem telefone continua editando o resto do
> cadastro normalmente.**

São exatamente duas proibições, implementadas em `_guarda_telefone_do_cliente`
(`app/routers/users.py`) e cobradas em `tests/test_telefone.py`:

| | O que é proibido |
|---|---|
| **P1 — remoção** | tinha telefone e a requisição o esvazia, sendo cliente ativo |
| **P2 — transição** | virar `client`, ou voltar a `active`, sem telefone |

O que **não** é proibido: um cliente ativo que já estava sem telefone salvar o
nome, o departamento ou a foto. Medido em produção em 18/09/2026: **18 contas
`role=client` + `status=active`, das quais 14 sem telefone**. O responsável
informou que essa população é composta por contas **fictícias/de teste** — ou
seja, o número não descreve qualidade cadastral de clientes reais, e sim
**legado técnico**. Mas elas existem fisicamente, e uma exigência genérica
("cliente ativo sempre precisa de telefone", cobrada em todo `PATCH`) as
deixaria incapazes de editar o próprio nome. Regra nova é prospectiva; dado
histórico se corrige em script avulso.

A obrigatoriedade **não** mora no `UserUpdate`: esse schema é compartilhado por
`PATCH /users/me` e `PATCH /users/{id}` e não conhece o usuário alvo, o estado
atual dele nem o resultante. Ele só valida e normaliza quando o campo vem, e o
`exclude_unset` do router é o que distingue "não enviou" de "enviou vazio" —
distinção da qual a regra depende inteiramente. Quem decide é o router.

O `RegisterRequest` é a exceção: o cadastro público grava `role=client` e
`status=active` como literais, então não há estado a descobrir e a exigência
cabe no próprio schema.

**A anonimização continua podendo zerar o telefone.** O direito ao esquecimento
é mais forte que esta regra: `anonymize_user` escreve `phone = None` direto no
objeto, sem passar pelos guards, e há teste dedicado para que ninguém
"conserte" isso depois.

**Até a Fase 1B não havia constraint no banco**, e o caminho até ela mudou
depois de um experimento — ver a seção seguinte. A Fase 1C criou o `CHECK`
validado de presença; tudo o que está descrito acima continua valendo como o
que a **aplicação** faz.

### Por que não usamos CHECK NOT VALID para telefone

> **`CHECK ... NOT VALID` é incompatível com a regra prospectiva acima.** A
> constraint de banco só pode nascer quando **nenhuma** linha a violar.

O desenho anterior previa criar o `CHECK` como `NOT VALID`, no entendimento de
que isso deixaria as linhas legadas isentas. **Não deixa**, e a diferença foi
medida em PostgreSQL 16.2 descartável, com uma linha por cenário para que um
caso não contaminasse o outro:

| Cenário | Regra da Fase 1A | `CHECK NOT VALID` |
|---|---|---|
| legado: `UPDATE` só o `name` | permite | **recusa** |
| legado: `UPDATE` só o `department` | permite | **recusa** |
| legado: `UPDATE name` + `phone=NULL` (formulário completo) | permite | **recusa** |
| legado: acrescentar telefone válido | permite | permite |
| legado: mudar situação para `inactive` | permite | permite |
| remover telefone de cliente ativo (P1) | recusa | recusa |
| `inactive` → `active` sem telefone (P2) | recusa | recusa |
| novo cliente ativo sem telefone (P2) | recusa | recusa |

**Três divergências em onze**, todas sobre o legado.

O motivo é simples depois de visto: `NOT VALID` pula **apenas o escaneamento
inicial**. Dali em diante o PostgreSQL avalia o `CHECK` sobre a **nova versão
da linha** em todo `UPDATE` — e não existe, para `CHECK`, a otimização de
"pular quando as colunas da constraint não mudaram" que existe para chave
estrangeira. Trocar só o nome de uma linha legada produz uma versão que
continua violando, e o `UPDATE` falha.

`ALTER TABLE ... VALIDATE CONSTRAINT` com linha legada presente também foi
medido: **recusa**. Só dá para validar depois que o legado zera.

**Um gatilho foi testado e rejeitado.** Um `BEFORE INSERT OR UPDATE` enxerga
`OLD` e `NEW`, então reproduz P1 e P2 com **zero divergências** — medido. Mas
ele cria uma **segunda fonte de verdade** para a regra: ela passaria a viver
em PL/pgSQL e em Python ao mesmo tempo, e o lado do banco não tem teste de
mutação, nem `mypy`, nem o guard de fonte que hoje cobra a versão da
aplicação. O ganho não paga a deriva.

**A condição para a constraint é `LEGADO_INVALIDO = 0`.** Quem mede é
`backend/scripts/diagnostico_telefone.py`, que imprime a linha
`LEGADO_INVALIDO=<N>` e sai com 0 (pronto), 1 (há legado) ou 2 (falha
operacional — banco fora do ar não pode ser lido como "ainda há legado").

Quando esse número chegar a zero, a constraint pode ser criada **validada**,
sem `NOT VALID`. O PostgreSQL ainda verifica as linhas existentes nesse
momento, mas com o volume atual da tabela esse custo é operacionalmente
pequeno — e, com zero linhas violando, não há divergência possível.

O fatiamento ficou assim:

| Fase | O que faz |
|---|---|
| **1A** | ✅ regra na aplicação, normalização E.164, front. Em `main`. |
| **1B** | ✅ readiness oficial. **Sem migration.** Em `main`. |
| **1C** | ✅ `CHECK` validado de presença — `ck_users_cliente_ativo_tem_telefone`. |

**O portão foi aberto por saneamento, não por exceção.** O readiness mediu
`LEGADO_INVALIDO=14` em produção. As contas eram exemplos e foram
**inativadas administrativamente** — sem telefone inventado, sem exclusão de
histórico, sem `UPDATE` de saneamento dentro de migration. A medição seguinte
deu `LEGADO_INVALIDO=0`, e só então a constraint passou a poder existir.

A constraint é **validada**, sem `NOT VALID`. O PostgreSQL verifica as linhas
existentes ao criá-la, mas com o volume atual da tabela esse custo é
operacionalmente pequeno — e, com zero linhas violando, não há divergência
possível com a regra da aplicação.

**A aplicação não foi simplificada por causa dela.** Os guards da Fase 1A
continuam onde estavam: o banco recusa o estado impossível, a aplicação
explica o porquê em português e devolve 422 no campo certo. Defesa em
profundidade só vale com as duas camadas vivas.

⚠️ **A anonimização e a constraint, um detalhe que morde.** Medido em
PostgreSQL real: gravar `phone = NULL` e `status = anonymized` **na mesma
instrução** passa — que é exatamente o que `anonymize_user` faz, num `commit`
só. Mas limpar o telefone **antes** de mudar a situação é recusado, e o
resultado é pior que um erro visível: a conta terminaria `anonymized` **com o
telefone intacto**. Vale para qualquer script avulso de anonimização escrito
no futuro; há teste cobrindo os dois caminhos.

⚠️ **Não cite valor de enum acrescentado por `ALTER TYPE` numa migration.**
Descoberto ao mutar esta constraint: o projeto não usa
`transaction_per_migration`, então `alembic upgrade head` roda a cadeia
inteira numa transação só. Como `anonymized` entrou em `userstatus` por
`ALTER TYPE ... ADD VALUE`, mencioná-lo em DDL estoura com `unsafe use of new
value "anonymized" of enum type userstatus` ao subir do zero. O predicado
escolhido isenta o anonimizado **sem nomeá-lo**, e por isso não esbarra nisso.

`companies.phone` segue fora de tudo isto: não é fonte da telefonia, e nenhuma
constraint foi criada para ela.

### Telefone só chega ao front quando alguém vai ligar

O contrato do chamado **não** carrega telefone. Ele expõe apenas se a ação de
ligar está disponível e, quando não está, o motivo. O número é buscado por
endpoint próprio e autorizado, no momento em que a confirmação da ligação
abre — e o backend **rebusca o telefone no banco** ao disparar a chamada, sem
aceitar número vindo do navegador.

Minimização de dado pessoal: sem isso, o telefone de todo cliente trafegaria em
cada abertura de chamado, inclusive para quem nunca vai ligar.

## Respostas rápidas do chat

Lista **única para toda a equipe** — não há respostas por técnico. Admin e
técnico gerenciam em Gestão › Respostas Rápidas.

No chat, `/` abre o menu; continuar digitando filtra por atalho ou título,
ignorando acentos. Resposta inativa continua cadastrada mas some do menu.

Fora de escopo por ora: variáveis dinâmicas (`{{nome_do_cliente}}`), anexos e
categorias de resposta.

## Armazenamento de arquivos

**Anexos de chamado e fotos de perfil ficam em disco**, no caminho de
`UPLOAD_DIR` (padrão `/app/uploads`). Antes iam para MinIO/S3; a troca foi feita
em 05/08/2026 porque o ambiente de produção não tem serviço de storage e a
hospedagem oferece volume.

**No deploy, esse caminho precisa ser um volume.** Sem volume, o Docker descarta
o conteúdo a cada redeploy e todos os anexos somem. No EasyPanel:
serviço `helphs-api` › Armazenamento › **Adicionar Montagem de Volume**, com
`/app/uploads` como caminho no container.

O `Dockerfile` cria `/app/uploads` já pertencente ao `appuser` antes de trocar
de usuário. Isso é necessário: o container não roda como root, e um volume
montado sobre um diretório de root ficaria sem permissão de escrita.

### Como o arquivo chega ao navegador

Por **link temporário assinado**, não pela sessão do usuário — a foto de perfil e
a pré-visualização de anexo são carregadas pelo `<img src>`, que não envia
cabeçalho de autenticação.

1. A API devolve `/api/v1/files/<token>`, com validade de `FILE_URL_EXPIRES_SECONDS`
2. O frontend prefixa com o host da API (`resolveFileUrl`), porque em produção
   frontend e API ficam em domínios diferentes
3. O endpoint valida a assinatura e o tipo do token antes de servir o arquivo

O token é do tipo `file`: um token de login **não** serve para baixar arquivo, e
vice-versa. A key é validada contra path traversal — nenhum caminho sai de
`UPLOAD_DIR`.

### O custo de assinar, e o link estável por janela

Medido em 13/10/2026 (fora de produção, chave RS256 de 2048 bits): cada link
custava **~60 ms**, e quase nada disso era assinatura — o `jose` recebia o
**texto** da chave PEM e a reinterpretava e validava a cada chamada. Com a
chave já carregada, a assinatura custa ~1 ms. Cem fotos numa lista seriam
seis segundos de CPU; esse era o bloqueio para mostrar foto de terceiros.

**A chave interpretada fica em cache por processo** (`storage._chave_jwt`),
indexada pelo conteúdo do PEM e pelo algoritmo — privada para emitir, pública
para verificar. Não há recarga de segredo em tempo de execução no HelpHS: a
chave vem do ambiente (ou de arquivo, em desenvolvimento) e só muda com
reinício. Se a configuração apontar para outra chave, é outra entrada no
cache; a velha nunca serve para o PEM novo. RS256, a chave e o
`algorithms=[...]` de todo `decode` continuam iguais — o portão contra
confusão de algoritmo (`test_jwt_confusao_de_algoritmo.py`) não mudou.

**O link de arquivo é estável dentro de uma janela de 300 s.** O `iat` é
alinhado ao início da janela e o `exp` é `iat + ttl`, então:

- mesmo arquivo, mesma versão, mesma janela → **o mesmo token** (RS256 PKCS#1
  v1.5 é determinístico), e a assinatura fica memorizada;
- a validade **nunca passa** de `agora + ttl` — a janela só tira, no máximo,
  300 s da validade restante;
- abaixo de duas janelas de TTL não há alinhamento: vale o relógio puro, como
  antes (inclusive o link já vencido de teste continua vencido);
- arquivos e tipos diferentes nunca compartilham token, e o token de lote
  (ZIP) não tem janela — é emitido uma vez por pedido.

**O token leva a versão do arquivo** (`v` = `st_mtime_ns`, ou 0 se ele não
existe). Sem isso, a troca da própria foto com a **mesma** extensão — que
sobrescreve a mesma chave — devolveria a mesma URL dentro da janela, e a tela
continuaria mostrando a foto antiga. Conteúdo novo, URL nova.

**`/files` responde `Cache-Control: private, max-age=N`**, com `N` = o menor
entre a validade restante do link e `FILE_URL_EXPIRES_SECONDS`. `private`
porque o arquivo é de quem tem o link, e nenhum proxy deve guardá-lo; nunca
`public` nem `immutable`. O teto existe por causa da própria foto, cujo link
vale 7 dias: guardar a imagem esse tempo no disco de um computador
compartilhado não poupa nada que uma hora não poupe. `nosniff`, `no-referrer`
e a CSP `sandbox` continuam em toda resposta.

Nada disso muda tela, permissão ou quem pode baixar o quê: o `/files` segue
autorizando por **posse do token**.

### Por que quase tudo desce como download

Os arquivos vêm de upload de cliente. Servi-los inline no domínio da API é o
mesmo que deixar terceiros publicarem conteúdo naquela origem: um `.html` ou um
`.svg` com script rodaria **como se fosse do sistema** (XSS armazenado).

Por isso o endpoint `/files`:

- só exibe inline **png, jpeg, gif, webp, pdf e txt** — o necessário para foto
  de perfil e para o visualizador de anexos; PDF e texto puro não executam
  nada sob a CSP abaixo (até 13/10/2026 esta lista dizia só imagens, mas o
  código já servia PDF e TXT inline);
- **SVG fica de fora de propósito**: é imagem, mas aceita `<script>` dentro;
- qualquer outro tipo vira `application/octet-stream` com
  `Content-Disposition: attachment`;
- toda resposta leva `X-Content-Type-Options: nosniff` e
  `Content-Security-Policy: default-src 'none'; sandbox`.

Hoje a allowlist de upload (`UPLOAD_ALLOWED_EXTENSIONS`) não aceita `.html` nem
`.svg`, mas ela é configurável por variável de ambiente — a proteção no download
existe para que mudar essa variável não abra um buraco.

Como o arquivo em disco tem nome interno (uuid), o backend acrescenta
`?filename=` na URL do anexo para o download sair com o nome original.

### A foto de perfil só muda pelo upload

`users.avatar_url` guarda uma **chave**, nunca uma URL, e só existe um formato
dela desde que o upload nasceu (`de2aa09`, 18/05/2026):
`avatars/{id-do-usuário}{.jpg|.png|.gif|.webp}`. Quem grava é
`POST /users/me/avatar`, que monta a chave a partir do id de quem envia.

**Não há outro caminho de escrita.** Até 09/10/2026 o campo estava no
`UserUpdate`, e os dois PATCH de usuário gravavam qualquer texto — URL externa
ou a chave da foto de outra conta. Saiu do schema; mandar `avatar_url` num
PATCH hoje dá 200 e o campo não é persistido: campos extras são ignorados
pelo comportamento padrão do Pydantic, herdado por `UserUpdate` (o
`AppBaseModel` não configura `extra`). É o mesmo tratamento de `status`,
`email` e `password`. Nada é recusado com erro, de propósito: é o padrão do
projeto para campo que o perfil não edita.

**A leitura não confia no que está gravado.** O que entrou antes da correção
continua no banco — dado histórico não se corrige em migration nem em massa
no deploy. Por isso `_to_response`, por onde passam todas as respostas de
usuário, só devolve a chave quando ela é **igual** a uma das quatro que o
upload geraria para aquele id; o resto vira `null`, e o front mostra as
iniciais. O `GET /users/me` só assina o que sobreviveu a esse filtro: o link
`/files/{token}` autoriza por posse do token, não por dono, então assinar a
chave errada entregaria a foto de outra pessoa.

Fora do `/me`, a chave legítima continua saindo **crua** (não é URL
utilizável). Mostrar foto de terceiros é decisão de produto ainda em aberto.

### A própria foto: opcional, removível, sem arquivo órfão

A foto **continua opcional**. Sem ela — ou com uma imagem que não carrega —
aparecem as iniciais, tanto no `Avatar` compartilhado quanto no retrato da
tela de perfil. O componente guarda **qual** endereço falhou: a mesma URL
quebrada não é tentada de novo, e uma URL nova (outra foto, link renovado) é.

**A pessoa remove a própria foto** por `DELETE /users/me/avatar`, com
confirmação na tela. O endpoint não recebe chave nenhuma — tudo sai do usuário
autenticado — e responde 204 também quando já não havia foto (sem gravar nem
auditar nada). Havendo, zera `avatar_url`, audita como `update` e apaga o
arquivo. Uma referência indevida gravada antes do PR #85 é zerada, porque é a
linha de quem pediu, mas **nunca** vira exclusão de arquivo: ela pode apontar
para a foto de outra conta.

**O arquivo só sai do disco depois que o banco confirmou.** Vale para os três
caminhos que apagam foto:

| Caminho | O que sai do disco |
|---|---|
| `DELETE /users/me/avatar` | a chave legítima atual |
| `POST /users/me/avatar` com extensão diferente (`.png` → `.jpg`) | a chave legítima anterior |
| `POST /users/{id}/anonymize` | a chave legítima da conta anonimizada |

Se o commit falhar, a linha continua apontando para um arquivo que continua
lá. O contrário — apagar antes — deixaria a pessoa sem foto por uma falha do
banco. É o oposto da ordem de `DELETE /attachments/{id}`, que apaga o arquivo
antes da linha; lá a linha some junto, então não sobra referência quebrada.
O `delete_file` não levanta: arquivo já ausente é sucesso, e erro de disco vira
aviso no log. Por isso a remoção não trava num volume que perdeu o arquivo.

Troca com a **mesma** extensão é a mesma chave: o arquivo é sobrescrito, e
nada é apagado. Para isso não truncar a foto anterior numa falha de escrita
(disco cheio), o `storage.upload_file` grava num temporário do mesmo
diretório e só então substitui o destino (`os.replace`) — o que vale também
para anexos e biblioteca.

A anonimização apaga o arquivo da foto porque zerar a referência e deixar o
arquivo no volume não anonimiza nada. Ela só faz isso depois das guardas: a
recusa (técnico anonimizando admin, conta já anonimizada) não toca no disco.

**Ver a foto de terceiros continua fora.** Nenhuma tela além do perfil e do
Topbar mostra foto. A remoção pelo admin entrou depois, na seção seguinte.
Arquivos órfãos que já existem no volume (trocas de extensão e anonimizações
anteriores) **não** foram limpos: isso seria um script avulso, com decisão
própria.

### A foto removida pelo administrador (15/10/2026)

**Só o admin** tira a foto de perfil de outra conta, por
`POST /users/{id}/avatar/remove` com
`{"justification": "...", "expected_updated_at": "..."}`. A justificativa tem
de 5 a 2000 caracteres, sem contar os espaços das pontas; a versão é o
`updated_at` da linha que a tela mostrava, com fuso. Técnico e cliente recebem
403.
`POST` e não `DELETE` porque a justificativa precisa de corpo, e corpo em
`DELETE` não tem semântica garantida; na query string ela iria parar nos logs
de acesso.

| Caso | Resposta |
|---|---|
| sucesso | 200 com o usuário, `avatar_url: null` |
| alvo sem foto (inclusive anonimizado) | 200, sem gravar nem auditar nada |
| o próprio admin como alvo | 400 — a própria foto sai pelo perfil |
| usuário inexistente | 404 |
| justificativa ou versão ausente/inválida, ou campo a mais no corpo | 422 |
| a conta do alvo mudou desde que a tela carregou | 409, nada muda |

**Nada da requisição escolhe o arquivo.** O corpo aceita só a justificativa e
a versão (`extra="forbid"`: `key`, `avatar_url` ou `user_id` a mais dão 422);
a versão é um carimbo de tempo, não aponta para arquivo nenhum. A chave
sai da linha do alvo e só vale se for a legítima dele, pela mesma igualdade de
"A foto de perfil só muda pelo upload". Referência indevida é zerada sem tocar
em disco nenhum, e o valor dela não vai para a auditoria nem para a resposta —
pode ser URL de terceiro.

**Não há upload em nome de terceiros.** Não existe rota que receba arquivo
para `/users/{id}/avatar`; o admin só remove.

**Auditoria.** Uma linha em `audit_logs`, na mesma transação da mudança:
`action=update`, `user_id` = o admin, `entity_id` = o alvo, `ip_address` e
`user_agent` (cortado em 500), `old_data = {"tinha_foto": true}` e
`new_data = {"operacao": "remocao_de_foto_pelo_admin", "justificativa", "referencia_indevida", "arquivo_encontrado"}`.
Sem chave, URL ou token. `update` e não um valor novo no enum: um valor novo
exigiria migration (`ALTER TYPE`) e um rótulo novo na tela de auditoria, que
já mostra o `new_data` como está. A justificativa é texto livre do admin e
pode conter dado pessoal; só admin lê `audit_logs`.

**Sem notificação** ao dono nesta versão.

#### A corrida com o upload do próprio dono

O dono pode trocar a foto enquanto o admin escreve a justificativa, ou
exatamente enquanto o pedido dele é processado. Apagar a foto nova por uma
decisão tomada antes dela **não** é aceito. Três peças, sem migration e sem
mudar o contrato do upload:

1. **Trava da linha.** A remoção e o `POST /users/me/avatar` leem o usuário
   com `SELECT … FOR UPDATE`. O upload trava **antes** de gravar o arquivo e
   solta no commit (a leitura do corpo fica fora, para um upload lento não
   segurar a linha). As duas operações nunca se cruzam no meio.
2. **Versão da tela → 409.** O pedido leva o `updated_at` da linha que o
   admin via (`expected_updated_at`). Com a trava na mão, se o `updated_at`
   atual é **diferente**, a conta mudou desde que a tela carregou — um upload
   enquanto ele escrevia, ou um que terminou enquanto o pedido esperava a
   trava. A remoção devolve 409 sem tocar em nada; a tela fecha o diálogo,
   recarrega a lista e explica, e o admin decide de novo com o estado atual.
   Igualdade, e não "mais novo que": é token de versão, e nenhum relógio
   entra na conta. Qualquer escrita na conta (o `updated_at` tem `onupdate`)
   também dá 409 — falso positivo inofensivo: recarregar e confirmar de novo.
3. **Isolar antes, apagar depois.** Com a trava, o arquivo é renomeado para um
   nome reservado no mesmo diretório (`avatars/.{id}.{ext}.{hex}.removendo`,
   `storage.isola_arquivo`) — `rename` no mesmo volume é atômico. Depois do
   commit, apaga-se **só o nome isolado**. Um upload que entre logo após o
   commit grava a chave pública de novo, e nada da remoção a alcança.

Se o commit falhar (ou o pedido for cancelado no meio dele), o arquivo volta
para a chave com `storage.devolve_arquivo`, que usa `os.link` e **não
sobrescreve**: se um upload já gravou a chave, a foto nova fica e o isolado é
descartado. Em volume sem link físico (SMB, alguns FUSE), a devolução copia
para a chave com criação exclusiva (`O_CREAT | O_EXCL`), a mesma garantia do
`link` — nunca "conferir e renomear", porque no Linux o `rename` sobrescreve.
Se a cópia falhar no meio, só o arquivo que ela mesma criou é apagado
(conferido por `st_dev`/`st_ino`); o isolado continua inteiro.

O isolamento é o último passo antes do commit, dentro do mesmo `try`: nada
que possa falhar fica entre o arquivo sair da chave e o caminho que o devolve. Se a exclusão física falhar depois do
commit, sobra um órfão `.removendo` fora da chave pública, com aviso no log —
nunca uma linha apontando para o vazio, nem a foto ainda servida.

Provas: `tests/test_remocao_de_foto_pelo_admin.py` encena cada ordem com a
sessão falsa; `tests/test_remocao_de_foto_concorrencia_postgres.py` cruza duas
transações reais no PostgreSQL, esperando o bloqueio aparecer em
`pg_stat_activity` antes de soltar a primeira.

**O upload reconfere a situação da conta com a trava na mão.** O
`get_current_user` olha a conta antes da leitura do corpo; se ela foi
anonimizada ou desativada nesse meio-tempo, o upload recusa com 403 em vez de
devolver uma foto a uma conta anonimizada.

**O que fica de fora, de propósito:** a remoção da própria foto
(`DELETE /users/me/avatar`) continua sem trava (a remoção do admin espera
por ela na trava da linha, mas não o contrário) — a anonimização passou a
travar a linha na Fase 3B (ver "A anonimização encerra a autorização"); quem já
carregou a imagem pode vê-la até o `max-age` do link vencer; e uma referência
indevida antiga não aparece na tela de usuários (a listagem já a esconde), então
não há botão para ela — o backend a trata se o pedido chegar.

### A foto dos participantes do chamado (Fase 3B, 20/10/2026)

> **Implementada na branch `feat/avatar-participantes-chamados`, NÃO
> publicada.** A publicação depende da decisão sobre a Política de Privacidade
> registrada no fim desta seção.

A foto de perfil deixa de aparecer só para o próprio dono. Dentro de um
chamado que o ator **já** pode ver, ela aparece em três lugares, e em nenhum
outro:

| Onde | Campo | Quem aparece |
|---|---|---|
| conversa (histórico, `POST` e WebSocket) | `ChatMessage.sender_avatar_url` | quem escreveu |
| detalhe — "Responsável" | `TicketDetailResponse.assignee_avatar_url` | o técnico atribuído |
| detalhe — bloco "Solicitante" | `TicketRequesterBrief.avatar_url` | quem abriu o chamado |

Fora: lista de chamados, lista e detalhe de usuários, seletores, comentários
da base de conhecimento, autoria de anexos, histórico/Atividade,
notificações, agenda, auditoria e relatórios. A tela de remoção pelo
administrador (Fase 3A) continua **sem** mostrar a foto.

**Tudo abaixo vale só para quem AUTORIZOU** a própria foto para outras
pessoas — ver "A foto para outras pessoas: autorização individual", logo
depois desta seção. Sem autorização, a matriz não chega a ser consultada: a
foto de terceiro não é assinada em lugar nenhum.

**Quem vê a foto de quem** (`app/utils/avatar.py`):

| Ator | Vê a foto de |
|---|---|
| técnico ou admin | qualquer participante do chamado — o acesso da equipe a chamados não foi estreitado |
| cliente | a própria e a de quem é da equipe (técnico ou admin) |
| cliente | **nunca** a de outro cliente, nem por dado antigo ou troca de papel |

A visibilidade do **chamado** não mudou e continua nos call sites
(`ensure_ticket_visible`; sala do WebSocket só para equipe e criador). A regra
da foto só roda depois dela, e o link só é emitido depois da regra: esconder
na tela não protegeria nada. Não há endpoint de foto por id.

**Na conversa, a regra não olha quem recebe.** O WebSocket manda o MESMO
payload a toda a sala — e, pelo backplane, a todos os processos —, e a sala
tem a equipe e o criador. A regra é a do pior destinatário: foto só de quem é
da equipe ou do próprio criador (`foto_visivel_na_conversa`). O histórico e o
`POST` usam exatamente a mesma regra, para recarregar a tela não mostrar algo
diferente do tempo real. Helô (`is_ai`) e avisos do sistema (`is_system`) nunca
levam foto, mesmo quando a mensagem carrega o id de alguém.

Consequência aceita da regra conservadora: na conversa, a foto de um
remetente cliente que não é o dono (dado antigo, papel trocado) fica de fora
**também para a equipe**, que no detalhe veria a foto de um responsável
nessa situação. O papel considerado é o **atual**, lido na hora: técnico
rebaixado a cliente perde a foto nas mensagens antigas. O status da conta
também é o atual: conta inativa ou anonimizada não emite foto para terceiros
(ver "Conta não ativa", na autorização individual abaixo).

**O link.** Só a chave que o upload produz para AQUELA conta é assinada —
a mesma igualdade de "A foto de perfil só muda pelo upload", agora em
`chave_legitima_do_avatar`. Chave de outra conta, URL externa ou caminho
torto viram `null`. O link é o de qualquer arquivo
(`storage.get_presigned_url`) com o TTL dos arquivos, **`FILE_URL_EXPIRES_SECONDS`
(3600 s)**, e não os 7 dias da própria foto: é a foto de outra pessoa, que
pode ser trocada ou removida. A janela de 300 s, o cache da chave e o
`Cache-Control` do `/files` são os da Fase 3.0, sem mudança.

- **Foto atual, não retrato histórico.** Nada é gravado na mensagem nem no
  chamado; o link sai na montagem da resposta.
- **Uma assinatura por pessoa** (`links_das_fotos`): 50 mensagens de 3
  pessoas assinam 3 vezes. O remetente já vem no `selectinload` do histórico,
  então a foto não acrescenta consulta; o detalhe usa os dois `db.get` que já
  fazia.
- **Falha ao assinar não derruba nada:** o chamado abre e a mensagem é lida
  sem a foto. O log não leva chave nem link.
- **`TicketRequesterBrief.avatar_url` tem `validation_alias` com um nome que o
  `User` não tem**, e o detalhe monta o resumo campo a campo. As duas travas
  impedem que a leitura automática de atributos copie a chave crua de
  `users.avatar_url` para a resposta.

**Na tela.** O `Avatar` da casa, com o fallback que já existia (iniciais, e a
mesma URL quebrada não é tentada de novo; URL nova é). O link passa por
`resolveFileUrl` no histórico, no envio com anexo, no `getTicket` **e no frame
do WebSocket** (`normalizaMensagem`), para funcionar com a API em outro
domínio. A foto do responsável é estado próprio, guardado com o id de quem
ela é: as mutações devolvem `TicketResponse` sem ela, e depois de uma
reatribuição a foto antiga nunca fica ao lado do nome novo — a tela mostra
iniciais e consulta o detalhe uma vez para buscar a foto atual. O avatar do
responsável passou de 20 px (bolinha com a inicial) para 24 px (`size="xs"`
do primitivo).

**Não há revogação instantânea:** quem já carregou a imagem pode vê-la até o
link vencer ou o cache do navegador expirar. Foto removida ou trocada aparece
certa na próxima consulta ao servidor.

Provas: `tests/test_fotos_dos_participantes.py` (regra, chave, TTL real,
deduplicação, detalhe, histórico e o WebSocket de verdade, com o frame
atravessando a sala); no front, `ChatPanel`, `TicketDetailPage`, `chatService`
e `ticketService`. Mutações nas guardas — chave de outra conta, regra do
detalhe, regra da conversa, deduplicação, TTL, falha de assinatura, leitura
crua no resumo, normalização do frame e foto antiga após reatribuição —
detectadas.

#### A foto para outras pessoas: autorização individual (21/10/2026)

> **Implementada localmente na mesma branch, NÃO publicada.** Aprovada pelo
> Rickelme em 21/10/2026 como ampliação da Fase 3B.

A foto só aparece para OUTRA pessoa se o dono autorizou. É uma condição a
mais sobre a matriz acima — nunca a substitui: autorizar não mostra a foto de
um cliente a outro cliente, nem fora do chamado.

| | |
|---|---|
| Estado | `users.avatar_visivel_a_terceiros`, `NOT NULL`, `server_default false` |
| Prova | `avatar_visibility_events`: `autorizacao`/`revogacao`, `versao_aviso`, `origem` (`alteracao_propria`), `registrado_em`, `ip` |
| Rota | `GET` e `PUT /api/v1/users/me/avatar/exibicao` — só a própria conta |
| Migration | `l8g9h0i1j2k3`, sobre `0a17fd87823c`; aditiva, sem backfill |
| Texto | `app/services/exibicao_da_foto.py`, por versão; vigente em `AVATAR_AVISO_EXIBICAO_VERSAO` |

**Começa desligado para todo mundo**, conta antiga e nova, cliente, técnico e
admin. A migration não converte upload nem `lgpd_consent` em autorização: as
fotos antigas foram enviadas quando só o dono as via. Ter foto, aceitar a
Política, enviar ou trocar a foto, mudar de papel ou editar o nome não mexem
na escolha. O campo não existe em `UserUpdate`, `UserCreate`,
`OnboardingUpdate` nem `RegisterRequest`, e não sai em `UserResponse` — nem a
terceiros, nem o histórico.

**A própria foto não depende da escolha:** `/users/me`, o Topbar e o bloco do
próprio chamado (`foto_visivel_no_chamado` com pessoa = ator) continuam iguais,
e upload, troca e remoção seguem funcionando. **Na conversa, sem autorização a
mensagem sai sem foto para todos, o autor incluído** — o payload é um só para
a sala, e a sala tem terceiros.

**O texto viaja com a versão.** A tela recebe rótulo e explicação do servidor
(por papel, descrevendo a matriz real). No `PUT`, ela devolve a versão que
mostrou; o servidor só COMPARA com a vigente e grava a DELE. Versão diferente,
ausente ou inventada: 409, e nenhum evento. Sem versão configurada — o padrão
—, com versão que não existe no catálogo, ou, **em produção, com texto não
aprovado**, ninguém autoriza (409) e `disponivel` vem falso.

**Em produção só vale texto marcado como aprovado.** Cada texto do catálogo
tem `aprovado` explícito; o nome não decide ("não começa com MINUTA" não prova
nada), e pôr a versão no painel não transforma um rascunho em texto aprovado.
**O único texto existente é `MINUTA-2026-10-21`, com `aprovado=False`**: em
produção a opção fica indisponível mesmo que alguém configure esse nome. Fora
de produção a minuta e os textos de teste servem para exercitar o fluxo.

**Staging aceita a minuta, e isso não vira consentimento de produção.** A
separação é `aviso_vigente`: com `is_production` (`APP_ENV` = `production` ou
`prod`, normalizado), texto sem `aprovado=True` não autoriza — minuta, texto de
teste e versão inexistente dão 409. Staging é outro `APP_ENV` e outro banco:
uma autorização registrada lá não existe em produção. **Premissa:** o padrão de
`APP_ENV` é `development`; a produção precisa declarar `APP_ENV=production`,
como já exigem as outras guardas de produção (documentação da API fechada,
segredos obrigatórios). O
texto aprovado entra com OUTRO nome (o nome é o que os eventos gravam) e é
decisão do responsável pela Política — nenhum foi aprovado.

**O alcance real da variável.** `AVATAR_AVISO_EXIBICAO_VERSAO` controla SÓ se
dá para autorizar agora. **Ela não é um interruptor da exibição:** quem já
autorizou continua aparecendo com a variável vazia, porque `foto_visivel_*`
olha apenas a escolha gravada. Com a opção indisponível, quem já autorizou vê
a escolha como está e continua podendo revogar; nada é desligado em silêncio.

Revogar não depende do texto: sem texto vigente, ou com a tela mostrando um
texto antigo, a revogação passa e é gravada com `versao_aviso` nulo — o
registro não afirma um texto que talvez não tenha sido mostrado. (Como toda
rota logada, ela exige conta ativa — ver "Conta não ativa".) O banco recusa
autorização sem versão (`ck_avatar_visibility_events_autorizacao_tem_aviso`).

**O corpo não escolhe nada além da escolha:** `extra="forbid"` recusa
`user_id`, `ip`, data, chave de arquivo com 422; `StrictBool` recusa `"true"`
e `1`.

**Conta não ativa.** O `get_current_user` recusa com 403 toda conta que não
está ativa, antes de qualquer rota: conta inativa ou anonimizada **não lê nem
muda** a escolha (`GET` e `PUT` dão 403) — revogar também não. A conferência
de status dentro do `PUT` só cobre a corrida de a conta ser desativada entre o
login e a trava, e aí barra autorizar. Para que isso não deixe a foto de quem
foi desativado à mostra sem saída, **o dono precisa estar ativo para a foto
dele sair para terceiros** (`titular_ativo`, em `foto_visivel_no_chamado` e
`foto_visivel_na_conversa`): detalhe, histórico, `POST` e WebSocket. São duas
coisas diferentes:

- **revogação** é a manifestação do titular: muda a escolha e grava evento;
- **suspensão por status** só impede novos links enquanto a conta não está
  ativa: não muda a escolha, não grava evento e não atribui nada ao titular.

A desativação não apaga a foto nem a escolha. Reativar uma conta volta a
respeitar a escolha gravada — quem tinha autorizado volta a aparecer, quem não
tinha continua com as iniciais. Links já entregues e imagens já recebidas
seguem os limites de sempre (abaixo). (Isso vale para a conta só INATIVA: a
anonimizada perde a autorização — ver abaixo.)

**Estado e evento no mesmo commit, sob a trava da linha.** O `PUT` trava
`users` com `FOR UPDATE` (`_trava_usuario`, o mesmo do upload) antes de ler o
estado. Repetir a escolha não grava evento (e solta a trava na hora); pedidos
simultâneos se enfileiram, e o segundo vê o que o primeiro gravou — o
histórico alterna e o último evento é sempre o estado. Se o evento não entra,
o estado também não fica. `updated_at` **não** muda: ele é o token de versão da
remoção da foto pelo admin, e uma troca de preferência faria aquela tela
acusar "pode ser uma foto nova". O `onupdate` do model continua (PATCH de nome,
upload e as demais escritas renovam a coluna); só o UPDATE da preferência leva
`updated_at = users.updated_at`, o valor da própria linha travada, lido pelo
banco no UPDATE — nunca um horário guardado antes da trava, nem um valor da
tela. O momento da escolha mora no evento.

**Revogação e desativação com o WebSocket aberto.** A conexão guarda o
`User` que autenticou ao abrir, e esse objeto não decide nada — nem a
escolha, nem o status: a cada fala, o remetente é relido do banco (`_mensagem_com_remetente_atual`, com `populate_existing`, a
mesma consulta que já existia). O `POST` usa a mesma releitura. O histórico e
o detalhe leem a coluna junto do remetente — nenhuma consulta a mais por
mensagem. O cache de assinatura da Fase 3.0 só é consultado DEPOIS da
conferência, então não a substitui.

**Limites que continuam:** link já entregue vale até vencer (até 1 h), o
navegador pode manter a imagem em cache, e uma imagem já vista, salva ou
capturada não some. Não há revogação global de tokens nem limpeza remota.

**Exclusão e anonimização:** `user_id` é `SET NULL`, como `lgpd_consents` —
excluir a conta desvincula os eventos sem apagá-los, e o `DELETE /users/{id}`
não ganhou bloqueio (a tabela não entra em `_REFERENCIAS_QUE_BLOQUEIAM`). O
`SET NULL` **não anonimiza os eventos**: data, versão, origem e **IP**
continuam na linha. Não há prazo de guarda nem limpeza automática dos
eventos — decisão do responsável pela Política.

**A anonimização encerra a autorização (decidido em 26/10/2026).** Ao
anonimizar, `avatar_visivel_a_terceiros` vira `false` na MESMA transação que
apaga os dados pessoais (`exibicao_da_foto.encerra_por_anonimizacao`). O único
caminho que deixa uma conta `anonymized` é o `POST /users/{id}/anonymize` (apaga
nome, e-mail, telefone e foto). O `PATCH /users/{id}/status` também aceitava
`anonymized` — e aí só mudava o status —, mas isso foi fechado na ANON-01 (ver
"A situação da conta", na seção LGPD).

Não é revogação do titular: **nenhum `AvatarVisibilityEvent` é gravado** —
aquele registro é a manifestação da pessoa, e quem anonimiza é outra. O efeito
fica no AuditLog que a operação já grava, com o ator verdadeiro:
`old_data`/`new_data` com `avatar_visivel_a_terceiros`, junto do
`anonymized_at`.
Os eventos antigos não são apagados nem reescritos: continuam ligados ao
`user_id` anonimizado, com data, versão, origem e IP — anonimizar a conta
**não** anonimiza esses registros.

A anonimização passou a travar a linha (`_trava_usuario`, que desde a F1-A é o
último passo de `_trava_para_alterar_conta`, depois da trava do quadro de
admins ativos): sem a trava, um `PUT` do titular que comitasse entre a leitura
e o UPDATE deixaria `true`
gravado (o ORM só manda a coluna que viu mudar). Com ela, ou o `PUT` espera e
encontra a conta anonimizada (e recusa), ou a anonimização espera e relê.

A conta anonimizada não é reutilizada: o `PATCH /status` a recusa (409), e não
há fluxo de recuperação de conta — nenhum foi criado. **A conta só inativa não
muda**: ir para `inactive` guarda a escolha, e reativar volta a respeitá-la.

Contas anonimizadas antes desta regra não precisam de correção de dados: a
coluna nasceu `false` com a migration da Fase 3B, e conta não ativa não chega
ao `PUT` que a liga.

**Ressalvas que continuam.** A versão identifica o texto por convenção: não
há prova automática contra editar o conteúdo sob o mesmo nome. Os testes de
pedidos simultâneos detectam a retirada da trava de forma estatística (o de
pedidos opostos; o de pedidos iguais não detecta) — não são garantia
determinística.

**Na tela.** Seção "Foto para outras pessoas" no perfil, logo abaixo da foto:
o `Switch` da casa, com o estado vindo do servidor (nada é desenhado antes da
resposta), movendo-se só depois da confirmação, `aria-disabled` enquanto salva
(sem perder o foco do teclado), erro com nova leitura do estado verdadeiro, e
confirmação em `Alert` de sucesso. Aviso de lançamento no topo do conteúdo
(`AvisoDaFotoParaTerceiros`): `Alert` informativo com link para o perfil, só
quando há escolha a fazer; fechar guarda em `localStorage` (por pessoa e por
versão) que o aviso foi visto e NÃO autoriza nada. Não bloqueia rota, não
dispara e-mail, não usa notificações.

Provas: `test_exibicao_da_foto_postgres.py` (padrão, cada papel, corpo,
versão, revogação, repetição, concorrência, atomicidade, PATCH/onboarding/admin,
upload e aceite, exclusão, anonimização (o `PATCH /status` recusando
`anonymized` e a saída dela, e a corrida com o `PUT`), a releitura do WebSocket, `updated_at`
contra a remoção pelo admin, login real com conta não ativa, desativação e
reativação, e a minuta em produção),
`test_exibicao_da_foto_migracao_postgres.py`, `test_exibicao_da_foto.py`,
`test_fotos_dos_participantes.py` (seção "A autorização individual", com o
WebSocket aberto antes e depois da revogação); no front, `ProfilePage`,
`AvisoDaFotoParaTerceiros` e `userService`. Mutações detectadas: autorização
ignorada, padrão ligado (model e migration), campo no `UserUpdate`, WebSocket
com o `User` da conexão, releitura sem `populate_existing`, estado sem evento,
evento sem estado, commits separados, versão do navegador aceita, repetição
gravando evento e `PUT` sem trava; e, na correção de 22/10, UPDATE da preferência
sem preservar `updated_at`, status do titular ignorado (nos dois pontos e em
cada um), produção aceitando texto não aprovado, produção decidindo pelo nome
e o perfil sem a guarda do salvamento.

#### Pendente para publicar: a Política

A Política vigente (`frontend/src/content/politica-privacidade.md`, PGS-TI-031,
Revisão 00, vigência 05/10/2026) declara para a imagem de perfil a finalidade
"Personalizar a identificação visual do usuário na plataforma", com base no
consentimento manifestado pelo envio facultativo (seção 8). A exibição a
outras pessoas, agora condicionada à autorização individual, ainda não está
descrita nela. O pacote está em `docs/proposta-politica-foto-para-outras-pessoas.md`,
e a candidata completa da Revisão 01, em `docs/candidata-pgs-ti-031-revisao-01.md`
(28/10/2026), fora do bundle.

- **Novo aceite geral: DEFINIDO** pela Decisão 2 (27/10/2026). É obrigatório
  para os três papéis, `criado_por_terceiro` não vale, e o aviso prévio é de no
  mínimo 15 dias. O enforcement está na `main` (#97), inerte. Isso não aprova
  nem publica a Revisão 01.
- **Candidatos, pendentes de aprovação formal:**
  - a redação da Revisão 01, que é elaborada pela Qualidade/SGI e aprovada pela
    Diretoria;
  - a base legal das fotos da equipe (Decisão 3: consentimento específico);
  - o prazo de guarda dos eventos (Decisão 4: 5 anos). Não há expurgo
    automático no código, e ele é requisito futuro;
  - o aviso final `FOTO-PARTICIPANTES-2026-01`, que NÃO está no catálogo.

Nenhum texto da Política publicada foi alterado, e nenhum consentimento ou
autorização foi registrado para usuários reais.

## Anexos do chamado (13/10/2026)

Anexo é só o que está na tabela `attachments`, enviado por
`POST /tickets/{id}/attachments`. Arquivo da biblioteca mandado no chat é outro
recurso (`library_files`) e fica fora de tudo abaixo. **Nada aqui precisou de
migration.**

### Quem pode o quê

O acesso ao anexo é o acesso ao chamado, decidido no backend: o cliente só
alcança o chamado que criou; técnico e admin, todos. Para o cliente, anexo de
chamado alheio e anexo inexistente recebem **o mesmo 404** — em listar, abrir,
baixar, histórico e ZIP (ver "A recusa não diz que o recurso existe"). Só
técnico e admin excluem. Esconder botão na tela é apresentação, não proteção.

### O anexo vira acontecimento do chamado

Cada arquivo aceito grava **uma** linha `attachment_added` em `ticket_history`,
na mesma transação do anexo. Se um arquivo do lote for recusado (extensão,
antivírus, tamanho), o commit não acontece e não sobra evento de arquivo que
não existe.

- **O texto não guarda nome de pessoa.** `new_value` é o id do anexo e nada
  mais; quem enviou é o `user_id` da linha. Nome e perfil são lidos do
  cadastro na hora de mostrar — a conta anonimizada aparece anonimizada, sem
  o nome antigo voltar.
- **Não é mensagem de chat.** Não entra em `chat_messages`, não passa pelo
  socket, não conta como primeira resposta, não mexe em SLA, status, Helô nem
  em mensagens não lidas, e não gera e-mail nem sininho. A conversa só
  intercala essas linhas na hora de desenhar, com apresentação de aviso de
  sistema e "Anexo adicionado" escrito por extenso.
- **Não é interno.** Quem vê o chamado vê todos os anexos, então vê o evento:
  ele não está em `CAMPOS_INTERNOS`, e o cliente o recebe no histórico.
- **Sem evento retroativo.** Anexo enviado antes de esta versão entrar no ar
  não tem linha de histórico e não ganha uma — nem por migration, nem por
  script. Regra nova é prospectiva.
- **Sem evento de exclusão.** Excluir um anexo não grava nada no histórico; o
  evento de quando ele entrou continua, e a tela diz "arquivo removido depois",
  sem botão de abrir.

### Quem enviou cada anexo

A resposta dos anexos traz `uploaded_by_name` e `uploaded_by_role`, e a do
histórico traz `user_role`, todos lidos do cadastro na hora. A tela escreve uma
frase só, na lista e no visualizador: "Enviado por Nome (Perfil) · data/hora".

### O visualizador

Clicar no anexo — na aba Anexos ou no evento da conversa — abre um modal na
própria tela do chamado. O link é pedido a `GET /attachments/{id}` **a cada
abertura**: o backend confere o acesso de novo e não há URL pública nova.

| Formato | No modal |
|---|---|
| png, jpg, jpeg, gif, webp | imagem |
| pdf, txt | quadro (`<iframe>`) com o visualizador do navegador |
| qualquer outro | "não tem visualização no navegador", com o botão Baixar |

O conjunto é o mesmo que `/files` serve inline (ver "Por que quase tudo desce
como download"). O PDF abre no quadro mesmo com a CSP `sandbox` do `/files`:
**medido no Chrome 154 em 09/10/2026**. Firefox e Safari **não** foram medidos.
O quadro não leva atributo `sandbox` próprio, que bloquearia o visualizador de
PDF; quem isola o conteúdo é a CSP da resposta.

Sem navegação anterior/próximo nesta versão. O modal usa o maior tamanho que o
`Modal` tem (`2xl`); um tamanho novo seria emenda ao pacote do design system.

### Arquivo removido

- **Excluído pela tela:** some da lista; o evento na conversa fica, com
  "arquivo removido depois".
- **Sumiu do disco com a linha ainda no banco** (volume trocado, limpeza
  manual): `GET /attachments/{id}` responde **o mesmo 404** do anexo
  inexistente, em vez de emitir um link que leva a outro 404. Antes disso o
  quadro do PDF mostrava o JSON cru do erro — um `<iframe>` não avisa erro
  HTTP. O modal mostra "não está mais disponível" e desabilita o Baixar.

### Download individual

Um caminho só para a lista e o modal: o link é pedido ao backend na hora, com
`download=true`, e abre em aba nova, como sempre abriu. Se o arquivo sumir
entre o pedido do link e o clique, essa aba mostra o JSON do erro — corrida
rara, aceita nesta versão.

### Baixar todos os anexos (ZIP)

Dois passos:

1. **`POST /tickets/{id}/attachments/archive`** confere o acesso ao chamado,
   recusa chamado sem anexos (422), confere que cada arquivo está em disco
   (409 com os nomes que faltam), registra o pedido na auditoria e devolve um
   link com os ids **congelados** num token assinado de tipo próprio
   (`attachments_archive`), mais a lista dos não verificados.
2. **`GET /files/archive/{token}`** confere de novo cada id e cada arquivo. Se
   algo sumiu desde o pedido: 409, e **nenhum ZIP parcial**. Monta o ZIP num
   temporário (em thread, sem compressão, lendo do disco aos poucos), entrega
   com os cabeçalhos de segurança do `/files` e apaga o temporário depois.
   Nada de ZIP guardado no servidor: cada pedido monta o seu.

O token de arquivo único não abre ZIP, e o do ZIP não abre arquivo nenhum. O
lote leva só os ids congelados — anexo que chega depois do pedido não entra.

**Nomes dentro do ZIP.** O `original_name` é gravado cru no upload, então pode
trazer caminho ou caractere invisível. Dentro do ZIP fica só o nome do
arquivo, sem caracteres de controle nem de formatação (inclui o que inverte a
direção do texto), com `<>:"|?*` trocados por `_` e prefixo nos nomes
reservados do Windows. Repetidos ganham " (2)", " (3)", comparando sem
diferenciar maiúscula. Sem nome que preste, vale o nome interno do anexo. O
arquivo se chama `chamado-<protocolo>-anexos.zip`.

**Não verificados entram, com aviso antes** (decisão de 09/10/2026). É a mesma
regra do download individual, que já entrega esses arquivos com selo. A lista
do aviso sai do mesmo token, então o que foi avisado é exatamente o que vem no
ZIP. Dentro do ZIP o selo não existe — o aviso diz isso.

**Auditoria.** O pedido grava `AuditAction.export` (valor do enum desde o
schema inicial, nunca usado antes), com `entity_type="ticket"` e só ids e
contagens em `new_data` — nome de arquivo pode ser dado pessoal. Pedido
recusado (acesso, sem anexos, arquivo sumido, limite) não grava nada. O
download individual continua sem auditoria: o lote expõe mais.

**Limite.** O pedido tem rate limit por usuário (ver "Limite de tentativas").
A entrega não tem limite próprio: o token é curto, assinado, de tipo próprio e
a entrega confere tudo de novo.

### Sem tempo real nesta versão

Não há WebSocket novo: quem está com o chamado aberto só vê um anexo novo ou
excluído ao recarregar a tela. Depois do próprio envio, a tela recarrega
anexos e histórico.

## LGPD

A anonimização de usuário existe no backend e foi **removida da interface de
propósito**. Manter o endpoint para uso futuro.

### A situação da conta: `anonymized` é terminal (ANON-01, 26/10/2026)

- **`active` e `inactive` são estados operacionais, reversíveis.** É só entre
  eles que o `PATCH /users/{id}/status` alterna — o que a tela de usuários faz.
  `inactive → active` continua permitido.
- **A anonimização só ocorre pelo endpoint dedicado**, `POST
  /users/{id}/anonymize`, com as guardas dele (técnico não anonimiza admin;
  segunda vez é 409). O schema do PATCH (`UserStatusUpdate`, tipo
  `SituacaoOperacional`) só aceita `active` e `inactive`: `anonymized` e
  qualquer outro valor dão **422** antes do handler. Até aqui o PATCH aceitava
  o enum inteiro, e `anonymized` por ele **só trocava o status**: a conta
  passava a constar como anonimizada com nome, e-mail, telefone, foto, arquivo
  e ramal intactos (medido em PostgreSQL descartável na auditoria da ANON-01).
- **`anonymized` é terminal no PATCH genérico.** Conta anonimizada recebe
  **409** para `active` e para `inactive`, e nada na linha muda. Voltar a ativa
  reabriria uma conta cujos dados foram apagados (a sessão antiga, se o refresh
  ainda vivesse, voltava a valer — ver ANON-03); ir para inativa apagaria a
  marca de que ela foi anonimizada. A recusa vem antes da guarda do telefone: a
  anonimizada não tem telefone, e o motivo é ser anonimizada.
- **Não existe fluxo de recuperação de conta anonimizada.** Se um dia for
  preciso, é operação própria, desenhada à parte — não uma volta pelo PATCH.
- **O PATCH segue travando a linha.** Agora pela recusa: ela precisa ver o
  status comitado. Sem a trava, uma anonimização que comitasse entre a leitura
  e o UPDATE seria desfeita — o PATCH leria `active` e gravaria `inactive` por
  cima de `anonymized`.
- **O `status_change` registra o status anterior e o novo**
  (`old_data={"status": ...}`, `new_data={"status": ...}`). Antes não levava
  dado nenhum, e o registro não dizia para onde a conta tinha ido. A
  anonimização continua sendo o registro `anonymize`, nunca `status_change`.
- **O filtro `GET /users?status=` é outro contrato** e continua aceitando
  `anonymized`.

Nenhum consumidor dependia do valor removido: o frontend (`setUserStatus`) já
era tipado como `"active" | "inactive"`, e testes, scripts, seeds, e2e e k6 não
mandam `anonymized` por essa rota (auditado em 26/10/2026).

Provas: `test_situacao_da_conta_postgres.py` (schema, PATCH com login real,
409 sem mudança na linha, a corrida com a anonimização, o POST e o filtro) e
`test_exibicao_da_foto_postgres.py` (a autorização da foto nesses caminhos).

⚠️ **Pendente e bloqueante: a gravação de ligações.** O ramal usado em
produção **já grava** hoje (`gravar_audio = 1`, medido em 30/09/2026), o áudio
contém **os dois lados** da conversa e o link do fornecedor é estático e **sem
prazo de expiração definido**. Nenhuma reprodução ou transcrição pode ser
oferecida a pessoas antes de decisão sobre finalidade, base legal, aviso,
quem ouve, retenção, exclusão e auditoria de acesso. A lista completa e as
evidências estão em **Fases 2D.1 e 2D.2**, em *Pendências conhecidas*.

### Aceite obrigatório da Política no backend (Decisão 2, 27/10/2026)

Decisão registrada sob autorização expressa do responsável pela Política/LGPD
(alternativa mais conservadora). Implementada **inerte**: só vale com
`LGPD_EXIGE_REACEITE=true`, que nasce e continua `false`. Ligar NÃO faz parte
do código — ver "Antes de ligar", abaixo.

**Política × Termos.**

- A **Política** vigente pode bloquear o backend. Fica pendente quando não
  existe NENHUM aceite aberto, de origem própria, com
  `revisao_politica == LGPD_REVISAO_POLITICA`. É "existe algum", não "o
  último". Os Termos não entram nessa conta.
- Os **Termos** NÃO bloqueiam o backend nesta fase. A Decisão 2 não autoriza
  bloquear a API por mudança só em `LGPD_REVISAO_TERMOS`. Continua valendo a
  regra de 24/09/2026: só clientes, só a tela de re-aceite no front.
- O resultado é `SituacaoDoAceite(politica_pendente, termos_pendentes)`
  (`services/consentimento.py`). Só `politica_pendente` decide bloqueio. O
  `GET /users/me/lgpd-consent` devolve os dois e mantém `precisa_reaceitar`
  (`politica_pendente or termos_pendentes`) só para o bundle anterior do front.
- Nenhuma flag nova. Se um dia os Termos tiverem de bloquear, é decisão nova.

**Quem.** Cliente, técnico e admin aceitam a Política.

**`criado_por_terceiro` não satisfaz.** Valem `auto_cadastro` e
`alteracao_propria`. A linha da equipe continua existindo, como registro da
criação da conta. `users.lgpd_consent` sozinho também não vale: não prova
revisão nenhuma.

**Onde é cobrado.**

- Dentro do `get_current_user`, depois de token, revogação, usuário e conta
  ativa. Por isso conta inativa ou anonimizada continua 403, sessão inválida
  continua 401, e o `authorize` herda o bloqueio.
- Erro na verificação sobe como erro (500), nunca como acesso liberado.

**Rotas que passam sem o aceite** (`get_current_user_sem_exigir_aceite`):

- `GET /users/me`
- `GET /users/me/lgpd-consent`
- `PATCH /users/me/lgpd-consent`
- `POST /auth/logout`

Nada além disso sem justificativa. Para auditar:
`grep -rn get_current_user_sem_exigir_aceite backend/app/routers`. Login, MFA
verify e refresh não usam o `get_current_user` e continuam acessíveis. O
`/privacidade` é do front.

**Contrato REST: HTTP 428**, corpo plano:

```json
{"detail": "Para continuar, aceite a revisão vigente da Política de Privacidade.",
 "code": "aceite_politica_pendente", "revisao_politica_vigente": "01"}
```

- O contrato é o `code`. O front não lê o texto.
- Sem revisão dos Termos no corpo.
- Exceção e tratador próprios (`AceitePoliticaPendenteError`): um
  `HTTPException` com dicionário sairia aninhado em `detail`.
- Por que 428: 401 dispararia o refresh do front, 403 já é conta inativa e
  falta de permissão, 409 é conflito.

**Contrato WebSocket: 4428**, motivo `aceite_politica_pendente`.

- O backend chama `accept()` e só então `close(4428)`, sem mensagem antes.
- Fechar antes do handshake não serve: o uvicorn responde HTTP 403 e o
  navegador vê 1006, sem código. Isso foi medido em 28/10/2026 no Edge 156,
  com uvicorn 0.34.0 e starlette 0.51.0.
- O aceite é conferido na conexão e a cada mensagem recebida.
- O `ChatPanel` não reconecta com 4428 e leva à tela de aceite.

**Front.**

- O `api.ts` transforma o 428 com o `code` num aviso. O `ChatPanel` faz o
  mesmo com o 4428. A `ReaceiteGuard` escuta o aviso e troca qualquer tela
  pela de aceite.
- A consulta inicial do guard é **fail-open**: se `GET /users/me/lgpd-consent`
  falhar, o sistema abre, como antes da Decisão 2. Isso não enfraquece a
  obrigatoriedade: a autoridade é o backend. Com a Política pendente, o
  primeiro pedido protegido responde 428 e o aviso traz a tela de aceite de
  volta. Bloquear no front só criaria indisponibilidade nova com
  `LGPD_EXIGE_REACEITE` desligado.
- A exceção é a consulta disparada pelo aviso do 428/4428: o backend já disse
  que a Política está pendente, então, se ela falhar, a tela de aceite aparece
  mesmo assim (sem isso, sistema → 428 → sistema, sem fim).
- Os Termos continuam só no front, só para clientes, e a falha da consulta
  também não os cobra — como na main.
- A tela de aceite vem ANTES do onboarding (login → aceite → onboarding →
  sistema). Assim as rotas do onboarding não precisam ser liberadas.

**Aceite idempotente.**

- O `PATCH` trava a linha do usuário (`_trava_usuario`, `FOR UPDATE`) e só
  então lê os aceites abertos. Aceitar e revogar usam a mesma trava.
- Já existe aceite próprio, aberto, com as mesmas revisões de Política e de
  Termos (`None == None` conta como igual)? Então devolve 200 sem linha nova,
  sem auditoria e sem mexer em `lgpd_consent_at`.
- Pedidos simultâneos da mesma pessoa não duplicam a linha.
- Sem migration e sem constraint.

**Revogar bloqueia de novo, na hora.** É consequência aceita do Cenário B:

- as rotas fora da lista passam a responder 428;
- os chats abertos da pessoa são fechados com 4428, depois do commit
  (`fecha_chats_do_usuario`);
- para voltar, ela aceita de novo.

⚠️ O fechamento vale só para os sockets **deste processo**. Hoje há um worker
(`start.sh`). Com vários, precisará de uma mensagem de controle pelo backplane,
que não foi implementada.

**Antes de ligar** (nada disto está no código):

1. #94 integrado e publicado.
2. Revisão 01 formalmente elaborada e aprovada.
3. Texto correto publicado no front.
4. Comunicação formal feita.
5. Pelo menos 15 dias transcorridos.
6. `LGPD_REVISAO_POLITICA=01`.
7. Conferido em ambiente adequado que o proxy repassa o 4428.
8. Só então `LGPD_EXIGE_REACEITE=true`.

Os dois valores ficam em cache (`get_settings`): mudar qualquer um exige
reiniciar a API.

---

## E-mail sem distinção de maiúsculas

`Fulano@x.com` e `fulano@x.com` são a mesma caixa postal no mundo real — e
até 15/09 eram duas contas possíveis no sistema (o `EmailStr` só baixa o
domínio, e as buscas comparavam igualdade exata). Produção foi conferida no
mesmo dia: zero duplicatas; a porta fechou limpa. Três camadas:

- **Regra prospectiva**: toda entrada de e-mail (cadastro, login,
  esqueci-a-senha, criação por admin) usa o tipo `EmailNormalizado`
  (`app/utils/email_normalizado.py`) — minúsculas no tipo, no padrão do CNPJ.
  Guard de fonte em `tests/test_email_normalizado.py` pega schema novo que
  declare `EmailStr` cru.
- **Passado**: `scripts/normaliza_emails.py` (avulso, dry-run por padrão)
  baixa linhas antigas; colisão por caixa é relatada e NUNCA fundida — a
  decisão é humana.
- **Trava de banco**: índice único em `lower(email)` (revision
  `e1z2a3b4c5d6`). Roda no boot e FALHA se houver duplicata — por isso o
  script roda ANTES do deploy que leva a migration.

## Limite de tentativas (rate limiting)

Aplicado com slowapi (`app/core/rate_limit.py`), contadores no Redis — valem
entre os workers e sobrevivem a restart do backend. Desligado sob
`APP_ENV=testing`. Três limites, todos por IP e por janela de 15 minutos:

| Variável | Default | Endpoints |
|---|---|---|
| `RATE_LIMIT_LOGIN` | 5/15min | login e verificação do segundo fator (tentativa de credencial) |
| `RATE_LIMIT_ACCOUNT` | 5/15min | registro, reenviar confirmação, esqueci minha senha (disparam e-mail) |
| `RATE_LIMIT_TOKEN` | 10/15min | confirmar e-mail, redefinir senha (quem chega já tem token assinado) |

Fora da tabela, porque a chave é o **usuário** e não o IP
(`chave_por_usuario`, para endpoint autenticado):

| Variável | Default | Endpoints |
|---|---|---|
| `RATE_LIMIT_ZIP_ANEXOS` | 5/15min | pedido do ZIP com todos os anexos do chamado (13/10/2026) |

O pedido do ZIP é barato; o que custa é o que ele autoriza — um ZIP de até
250 MB num temporário. O teto corta a rajada sem tocar o uso real (um pedido é
um clique). O 429 sai antes de qualquer consulta ao chamado: sem token, sem
auditoria, sem temporário. Chamado próprio, alheio e inexistente gastam o
mesmo balde, então o 429 não revela nada sobre o chamado. Listar, abrir,
baixar um anexo, enviar e a entrega do ZIP pelo link não têm esse limite.

Decisões:

- **Por IP real** — exige `FORWARDED_ALLOW_IPS=*` no serviço do backend, o que
  só é seguro com a porta do backend **despublicada** (feito em 26/08, depois
  do incidente em que o contador virou um balde único no IP interno do proxy
  e bloqueou o login de todos os usuários de uma vez).
- O bloqueio **passa sozinho** ao fim da janela; tentar de novo durante o
  bloqueio não zera nada. Destravar na mão: console do Redis →
  `KEYS *LIMITER*` → `DEL` nas chaves listadas.
- O 429 responde `Retry-After` com o tempo real que falta na janela, e o front
  converte em "aguarde X minutos" (`src/lib/apiError.ts`). **Não** mostramos
  "restam X tentativas" de propósito: esse contador ajuda quem está
  adivinhando senha a saber quando parar.
- "Por IP" significa por conexão de internet: um escritório atrás do mesmo
  roteador divide o contador. Se algum cliente sentir o limite, o ajuste é a
  env var no painel — não é mudança de código.

## Contrato de erros da API (F1-B-02, 29/10/2026)

O front lia `item.msg` e o backend manda `message`: todo 422 caía na mensagem
genérica, e as telas que desenhavam `detail` cru recebiam uma lista dentro de
um `<Alert>` e derrubavam a aplicação. O contrato, para não voltar a divergir:

| Situação | Corpo |
|---|---|
| Validação (422 do FastAPI/pydantic) | `{"detail": [{"field": "...", "message": "..."}]}` |
| `HTTPException` | `{"detail": "texto"}` |
| Aceite da Política pendente (428) | `{"detail", "code", "revisao_politica_vigente"}` em corpo plano |

- **O item do 422 tem SÓ `field` e `message`.** Nunca `input`, `ctx`, `type`
  ou `url`: o valor enviado (que pode ser uma senha) não volta. Preso por
  `test_422_nao_ecoa_o_valor_enviado_nem_campos_internos`.
- **`field`** é o caminho do campo sem `body`/`query`/`path`
  (`backend/app/core/exceptions.py`). É nome de schema, não rótulo de tela: o
  front não o mostra.
- **`message` em português.** Os tipos comuns do pydantic são traduzidos em
  `_PYDANTIC_MSG`. O `ValueError` de um validador próprio sai com o texto do
  validador, tirado de `ctx["error"]`: o pydantic v2 acrescenta
  `"Value error, "` na frente do `msg`, e esse prefixo não chega à tela. Não se
  corta a string às cegas — um texto do validador que comece igual fica
  inteiro. O `EmailStr` inválido vira "E-mail inválido" (o motivo vem em
  inglês). Tipo sem tradução cai no `msg` do pydantic, em inglês: ao
  encontrar um, traduzir em `_PYDANTIC_MSG`.
- **No front, erro da API só passa por `getApiError` / `getApiErrorParts`**
  (`frontend/src/lib/apiError.ts`). Ele lê `message` e, por compatibilidade,
  `msg`; junta as mensagens sem repetir; aceita `detail` em texto, lista ou
  objeto; e devolve SEMPRE texto. **Nenhuma tela lê `response.data.detail`
  para mostrar.** Quem precisa decidir pelo conteúdo (o `prazosDoErro` da
  justificativa de SLA) lê e confere o tipo antes.
- **Traceback não vai para a tela**: um `detail` com `Traceback (most recent
  call last)` cai na mensagem do status.
- **ErrorBoundary na raiz** (`ProtecaoDaRaiz`, em `main.tsx`): última rede para
  erro de renderização, não para erro HTTP. Mostra uma mensagem e três saídas
  (tentar de novo, ir para o início, recarregar); a mensagem do erro e a pilha
  vão só para o console do navegador. Trocar de rota limpa o erro.

## Contrato dos períodos dos relatórios (F1-B-03a, 29/10/2026)

Os relatórios só conheciam "N dias contados de agora para trás", em UTC. A tela
chamava isso de "Ontem" (eram 48 h) e "Mês passado" (eram 60 dias), o gráfico
punha o chamado das 22:00 de Recife no dia seguinte, e os relatórios por técnico
exigiam `period >= 7` — "Hoje" e "Ontem" respondiam 422. O código do contrato é
`backend/app/utils/periodo_relatorio.py`.

**Onde vale:** `GET /dashboard/reports`, `/reports/technicians`,
`/reports/technician`, `/reports/export/csv` e `/reports/export/pdf`. Os cinco
aceitam os mesmos parâmetros de período. Permissões não mudaram.
`/dashboard/stats` não tem período: é o acumulado (decisão D4).

| Parâmetro | Regra |
|---|---|
| `start_date`, `end_date` | `AAAA-MM-DD`, **dias do calendário em `America/Recife`** |
| as duas ou nenhuma | uma só → 422 |
| início ≤ fim | invertido → 422 |
| fim não futuro | "hoje" é o dia de Recife, não o de UTC → 422 se passar |
| até 366 dias | contando os dois extremos → 422 se passar |
| formato | fora de `AAAA-MM-DD` → 422 em português |
| `period` (legado) | 1 a 365 em TODOS os relatórios; vale só sem datas |

- **Janela `[início, fim)`.** Início = 00:00 de `start_date` em Recife,
  incluído; fim = 00:00 do dia seguinte a `end_date`, EXCLUÍDO. Meia-noite
  pertence ao dia que começa: nenhum chamado conta em dois períodos vizinhos. O
  `23:59:59` antigo perdia o último segundo do dia.
- **O banco continua em UTC.** A conversão acontece no backend; o banco recebe
  instantes `timestamptz`.
- **Datas mandam sobre `period`.** Sem datas, `period` mantém o significado de
  sempre (N dias até agora, sem limite superior), para o front que já está no ar
  receber os mesmos números.
- **Agrupamento em Recife.** Dia, dia da semana e hora dos gráficos usam o
  relógio de Recife. No SQL vai `timezone(INTERVAL '-03:00', coluna)`, e não o
  nome do fuso: o nome exige a base de fusos instalada no Postgres, e o
  Postgres embutido do desenvolvimento local (pgserver no Windows) não tem
  nenhuma. O intervalo fixo só é correto porque Recife não tem horário de verão
  — há teste cobrando a premissa.
- **Uma barra por dia.** O gráfico diário tem exatamente os dias da janela; a
  barra extra (sempre zerada) do intervalo personalizado saiu.
- **Comparação.** Um mês civil completo (dia 1º ao último) compara com o mês
  civil anterior inteiro (D6); qualquer outro intervalo, com a mesma quantidade
  de dias imediatamente antes. `period` legado: os N dias anteriores, como antes.
- **A resposta diz o que foi aplicado:** `start_date`, `end_date` e `timezone`
  em `ReportData`, `TechnicianListReport` e `TechnicianDetailReport`;
  `comparison.start_date`/`end_date` no período de comparação. Com `period`,
  são os dias locais que a janela toca. `period_days` continua.

Corrigido junto, porque a janela errada escondia:

- **500 na comparação** quando o período anterior tinha chamado sem prioridade:
  faltava a guarda que o período atual já tinha (D2). Com a triagem, todo
  chamado nasce sem prioridade — "Hoje" comparado com ontem caía nisso.
- **Justificativas de SLA** filtravam só o início do período.
- **Média 0,0 virava "sem dado"** (`if valor` em vez de `is not None`) na
  resolução, primeira resposta, resumo de técnico e CSAT.

**Fica para a tela (B-03b), por decisão:** conformidade de SLA de prioridade
sem chamados continua `100.0` com `total = 0` na resposta — mudar o tipo
quebraria o front no ar. Quem desenha mostra **"sem dados"** quando `total` é
zero (D3). A taxa de reabertura segue dividindo reaberturas no período por
chamados abertos no período: mudar isso é mudar o indicador, e não foi
aprovado.

## Períodos e indicadores na tela (F1-B-03b, 30/10/2026)

A tela que consome o contrato acima: o dashboard do admin, o do técnico e os
Relatórios. O código é `frontend/src/lib/periodoRelatorio.ts` (as datas),
`lib/useCarga.ts` (o estado de cada bloco) e
`components/relatorios/SeletorDePeriodo.tsx` (o seletor, um só para as três
telas).

**As opções (D1), todas como `start_date`/`end_date`:**

| Opção | Dias |
|---|---|
| Hoje | hoje |
| Ontem | ontem |
| Últimos 7 dias | hoje − 6 até hoje (D2) |
| Últimos 30 dias | hoje − 29 até hoje — é a opção com que as telas abrem |
| Este mês | dia 1º até hoje |
| Mês passado | o mês civil anterior inteiro (a API compara com o mês antes dele, D6) |
| Personalizado | as datas escolhidas, sem conversão em quantidade de dias |

- **"Hoje" é o dia de Recife.** A tela acha o dia com `Intl` e o fuso
  `America/Recife` explícito, nunca com `toISOString()` (o dia em UTC, que às
  21:00 de Recife já é amanhã e a API recusaria como futuro) nem com
  `getDate()` (o fuso da máquina de quem olha). O `max` dos campos de data
  segue a mesma regra.
- **Personalizado é validado antes de pedir**, com as frases da API: as duas
  datas, início ≤ fim, fim não futuro, até 366 dias. Inválido, a tela não pede
  nada, mostra o motivo no seletor e tira o relatório anterior da tela.
- **O mesmo intervalo vai para todos os blocos** — relatório geral, lista de
  técnicos, detalhe do técnico e exportação. Antes o personalizado mandava as
  datas só à visão geral.
- **O seletor sempre à vista** mostra os dias que o período cobre ("24/10 –
  30/10 · horário de Recife").
- **Os Relatórios perderam "Últimos 14 dias" e "Últimos 90 dias"**: as três
  telas passaram a ter a mesma lista (D1). Os dois intervalos seguem possíveis
  pelo "Personalizado".

**Cada bloco carrega, falha e se recupera sozinho.** Os painéis eram um
`Promise.all` único; agora cada chamada tem estado próprio (carregando, pronto
ou falha):

- uma falha mostra um aviso com o título do bloco, o texto do `getApiError` e
  "Tentar de novo"; o resto da tela continua;
- **falha nunca vira número**: o bloco fica "Indisponível", nunca 0 nem 100%.
  O dashboard do técnico fabricava um relatório zerado com SLA de 100% quando a
  chamada falhava;
- trocar de período ou tentar de novo limpa o aviso;
- **resposta atrasada é descartada**: a do período anterior, chegando depois,
  não toma o lugar da atual;
- enquanto o período novo carrega, os números do anterior saem da tela;
- **intervalo inválido não é carregamento**: sem intervalo válido a carga fica
  ociosa (nada é pedido), e o bloco diz "Aguardando um período válido — corrija
  as datas acima." (o subtítulo de indicador diz "Período inválido"). Antes, o
  estado ocioso era desenhado como carregando, e o anel girava para sempre.

**O filtro de técnico do dashboard do admin fica sempre à vista.** Ele só
existia com a lista do período pronta, e sumia ao carregar, ao falhar, com o
intervalo inválido e a cada troca de período. Agora fica desabilitado enquanto
a lista não está pronta (com `title` dizendo por quê) e guarda o técnico
escolhido — id e nome —, que continua valendo quando o intervalo volta a ser
válido.

**Indicadores:**

- **Contagem** pode ser 0; **média sem amostra** é "—"; **conformidade de SLA
  sem chamado** (prioridade com `total = 0`, ou técnico com `total_assigned =
  0`) é "—", sem barra — nunca 100% (D3). A API continua mandando `100.0`.
- **Os indicadores do topo do dashboard do admin são acumulados** desde o
  início do sistema (`/dashboard/stats`, D4) e a tela diz isso por escrito. Não
  recarregam ao trocar de período. Na lista do técnico, as listas de chamados e
  a fila geral são o estado de agora e também não dependem do período.
- **Taxa de reabertura:** a fórmula não mudou.

**Comparação.** A tela não calcula comparação; mostra a da API e diz com que
dias ela foi feita ("Variações comparadas com 01/09 – 30/09."). Em **Hoje**, a
nota é "Hoje, até agora, comparado com o dia de ontem inteiro.": o dia parcial
contra o dia inteiro tende a parecer queda.

## Formato do código

### O formatador do backend é o `black`. O `ruff` é linter, nunca formatador.

O CI roda os dois (`.github/workflows/ci.yml`): `ruff check .` e
`black --check .`. Eles **discordam** de formatação, e quem manda é o `black`,
rodado de dentro de `backend/`.

**Nunca rode `ruff format` num arquivo do backend.** Ele reformata o arquivo
inteiro no estilo dele, inclusive linhas que você não escreveu, e o
`black --check` reprova o resultado. Em 08/09/2026 isso derrubou o CI de um
commit de migration por causa de um `assert` de outra pessoa, num arquivo de
teste que só tinha sido tocado numa fixture.

No frontend a regra é diferente e igualmente contraintuitiva — ver o Prettier
em `mudanças.md`: os arquivos estão em 80 colunas, o `.prettierrc` diz 100, e
o CI não checa formato. Lá, rodar `--write` polui o commit.

## Base da Helô

### A base da Helô é a Base de Conhecimento (desde 10/09/2026)

A fonte deixou de ser uma pasta de manuais e passou a ser `kb_articles` com
`status = published` e `helo_pode_ler = true`. Artigo publicado alimenta as
respostas da Helô **sem ninguém rodar nada**: uma varredura periódica
(`app/services/helo_indexacao.py`, a cada 5 min) indexa o que é novo ou
editado, e a busca filtra publicação, marcação e produto AO VIVO — despublicar
tira o texto das respostas no mesmo instante.

⚠️ **Publicar artigo passa a mudar o que a Helô diz para o cliente.** O suporte
não tinha esse poder e não foi avisado de que passou a ter. Passo a passo
errado num artigo publicado vira procedimento errado ditado ao cliente, com a
fonte citada — o que faz parecer conferido.

**Duas regras de vínculo de produto, em dois lugares, de propósito:**

| Onde | Vínculo ausente | Por quê |
|---|---|---|
| Base de Conhecimento (tela) | vale para TODOS os aparelhos | é escolha de quem escreveu |
| Importação dos manuais (script) | ERRO FATAL | quem cria é máquina; ninguém escolheu nada |

Quem unificar as duas achando que achou inconsistência reabre o caminho para o
passo a passo do Phoebus chegar a quem tem um Titan.

**Chamado SEM produto não recebe nada — nem o artigo universal.** Decidido em
10/09/2026; até ali era só o comportamento herdado de antes da mudança de
fonte, e está escrito aqui para não parecer esquecimento amanhã. Chamado sem
produto é chamado em que não sabemos qual aparelho está na mão do cliente, e
citar procedimento é mais arriscado justamente aí: todos os aparelhos não é o
mesmo que nenhum. É a mesma assimetria do teto de distância — escalar custa um
turno de humano; procedimento errado num instrumento de medição legal custa
mais.

**O filtro de tipo morreu**, e com ele uma proteção: se alguém publicar uma
ficha com preço na Base, ela vira fonte da Helô. A proteção passou a ser a
marcação `helo_pode_ler`, que alguém precisa desligar.

### O modo da Helô: triagem até os sete manuais (desde 15/09/2026)

`HELO_MODO` diz o que ela faz quando está ligada. **`triagem`** é a
recepcionista da Fase 1 — saudação, encerramento e escalada, nada de
embedding, nada de LLM, teto de duas falas. **`completa`** é a Fase 2, que
busca na Base de Conhecimento e responde com o modelo. O padrão é `triagem`, e
valor ausente ou não reconhecido também é `triagem`: o modo seguro é o que o
sistema assume quando não sabe. Caixa e espaço não importam; um valor
preenchido e desconhecido (o erro provável é `completo`) deixa aviso no log.

**Por que existe.** Os manuais técnicos dos sete aparelhos estão sendo
reescritos pela assistência técnica, em cerca de quinze dias. Até lá a base
não tem manual técnico publicado (os três importados em 10/09 continuam
rascunho), e a Fase 2 sem manual devolve escalada em toda pergunta técnica — o
cliente responderia às três perguntas e seria transferido para um atendente
em vez de ler "registrei tudo aqui". A Fase 2 **dorme, não foi removida**:
nenhuma lógica dela saiu (o diff só acrescenta o desvio da triagem e o teto
por modo), e ela acorda virando o modo.

**O modo é ortogonal ao `HELO_ENABLED`.** Desligada é desligada em qualquer
modo. As quatro guardas valem igual nos dois, e cada uma tem teste nos dois
modos: os três interruptores (nada religa num nível mais específico), o
humano já na conversa, o pedido de humano antes do encerramento e antes de
qualquer peça da Fase 2, e a saída gravando `helo_saiu` — com o pedido
explícito de humano derrubando também o `ai_enabled`. A ordem: interruptores,
humano na conversa, saudação que nunca aconteceu, teto de falas, pedido de
humano.

**O pedido de humano passa por cima do teto, nos dois modos** — decidido em
15/09/2026, e diverge da Fase 1 **de propósito**. Na Fase 1, passadas as duas
falas, "quero falar com um atendente" recebia silêncio. O teto de duas existia
porque ela só tinha duas coisas a dizer, não como recusa a um pedido: silêncio
depois de um pedido explícito o cliente lê como sistema ignorando, e o custo de
atender é uma escalada a mais num chamado que já ia para a fila. A exceção é só
do pedido — resposta comum passado o teto continua em silêncio — e não passa
por cima dos interruptores nem da guarda de humano na conversa. Fidelidade à
Fase 1 não é argumento para desfazer; há teste que prende isto.

**Recusado: usar a ausência da `DEEPSEEK_API_KEY` como standby.** O
`_chamar_deepseek` devolve `None` antes de montar a URL quando a chave falta,
então ligar sem chave não vaza nada — mas a segurança passaria a depender de
faltar uma configuração. No dia em que alguém preenchesse a chave para testar
outra coisa, ela acordaria sozinha, com a base vazia, falando com cliente, sem
ninguém ter decidido. Chave ausente continua sendo falha de infraestrutura,
com o destino que já tinha. Em triagem, nem com chave e URL preenchidas um
cliente HTTP é construído — há teste disso, com um controle no modo completo
provando que a armadilha dispara.

**Duas escolhas que o modo trouxe junto:**

- **O encerramento grava `helo_saiu`**, com histórico, e o `ai_enabled` fica
  onde está. Sem isso, o chamado triado continuaria com duas falas e crédito
  até sete no modo completo: no dia do gatilho ela voltaria a falar num chamado
  em que já disse "um atendente já vai assumir".
- **O encerramento chama a equipe com "Triagem concluída"**, o aviso da Fase 1
  (`db88a34`). O `f2421ac` o tinha tirado porque o encerramento deixara de
  existir; sem ele, o chamado triado e sem dono ficaria sem ninguém avisado.

**O que continua rodando em triagem, por decisão (15/09/2026):** a varredura
de indexação (`helo_indexacao.py`). Ela manda texto de artigo — não de
cliente — ao serviço de embedding, e deixar a base pronta durante os quinze
dias é exatamente o que se quer. Desligá-la seria
`HELO_INDEXACAO_INTERVALO_SEGUNDOS=0`.

**Limitação conhecida, não consertada: voltar de `completa` para `triagem`
com conversa em andamento.** Nesses chamados ela fica calada para resposta
comum, sem aviso à equipe — eles já passaram das duas falas. (O pedido de
humano continua sendo atendido, porque passa por cima do teto.) Só importa com
`HELO_ENABLED=true`, e nesse cenário quem vira o modo sabe o que está fazendo.
Em 15/09/2026 o `HELO_ENABLED` estava `false` no painel de produção — medido
pelo Rickelme —, então não havia conversa em modo completo para esta mudança
calar.

#### O gatilho para virar para `completa`

**Os sete manuais publicados na Base de Conhecimento.** Não "os manuais
chegaram": publicados, vinculados ao produto e marcados para a Helô, e
indexados. Antes de virar, conferir:

1. Os sete artigos publicados, com vínculo de produto e `helo_pode_ler`, e
   trechos indexados para cada um (`helo_chunks` por `article_id`).
2. O teto de distância remedido — é gatilho da dívida "O teto de 0,25 depende
   do acervo": entra manual de produto que hoje não tem.
3. O serviço de embedding respondendo e a `DEEPSEEK_API_KEY` configurada.
4. **Os chamados triados antes de o `helo_saiu` existir.** Se a Helô chegou a
   ficar ligada com o código anterior à Fase 2 — não medido: o `HELO_ENABLED`
   nasce `false` desde o `8e9286c`, e o encerramento só entrou numa versão a
   partir da v1.11.0 (`db88a34`) —, esses chamados têm duas falas dela e o
   campo em `false`. No modo completo eles ganham crédito para mais cinco, e
   ela voltaria a falar em quem não tiver responsável nem mensagem da equipe.
   A consulta não depende de data; contar antes de virar:

   ```sql
   SELECT t.status, count(*)
   FROM tickets t
   WHERE t.helo_saiu = false
     AND t.ai_enabled = true
     AND t.assignee_id IS NULL
     AND (SELECT count(*) FROM chat_messages m
          WHERE m.ticket_id = t.id AND m.is_ai) >= 2
     AND NOT EXISTS (
       SELECT 1 FROM chat_messages m JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = t.id AND u.role IN ('admin', 'technician'))
   GROUP BY t.status;
   ```

   Havendo algum, a correção é script avulso que grava `helo_saiu` — nunca
   migration (dado histórico se corrige fora dela).
5. O documento de LGPD: a Fase 2 manda conteúdo de chamado para a DeepSeek.

### O interruptor da Helô é dela; o `ai_enabled` é de gente

Decidido em 10/09/2026, corrigindo uma escolha de dois dias antes.

`tickets.ai_enabled` sempre significou "alguém quer a IA fora deste chamado" —
é o botão que o técnico aperta na tela, e ele fecha a Helô, a sugestão de
resposta e o resumo. Quando a escalada passou a gravar nesse campo, ele ganhou
um segundo significado: "a Helô já saiu daqui". Enquanto ela falava uma vez por
chamado os dois davam no mesmo. Com ela conversando, deixaram: escalar por
decisão do modelo, por teto de trocas ou por a IA estar fora do ar tirava a
ferramenta do técnico **nos chamados em que a IA já tinha falhado**.

`tickets.helo_saiu` é o campo dela, e ela escreve nos **quatro** motivos — e,
desde 15/09, também no encerramento do modo triagem.

**A exceção é deliberada e tem teste só para ela:** no pedido explícito de
humano os dois campos caem. Ali quem quis sair da IA foi o cliente, e a vontade
dele vale para as ferramentas todas. Sem prender isso, a assimetria com os
outros três motivos pareceria esquecimento, e alguém "consertaria" tirando a
linha.

**A saída dela grava histórico**, como o botão da tela já gravava, com o motivo
no comentário — o texto que o próprio modelo escreveu na linha `ESCALAR:`. Sem
isso o técnico abre o chamado, vê a IA calada e não tem onde ler por quê. Foi
o que forçou o gravador de histórico a sair de `routers/tickets.py` para
`utils/history.py`: `tickets.py` importa `services.helo`, então a Helô
importando de volta seria ciclo, e a alternativa era uma segunda cópia da
regra.

### O teto de distância da busca foi medido, não escolhido

Ordenar não é filtrar: sem teto, `busca_trechos` sempre devolve os quatro
trechos mais próximos, por mais longe que estejam — e o modelo os recebe num
bloco que o prompt chama de "sua única fonte de verdade técnica".

Medido em 09/09/2026 com 40 perguntas rotuladas contra o corpus real:

| grupo | n | mediana do 1º | extremo |
|---|---|---|---|
| tem resposta na base | 27 | 0,2185 | máximo 0,2850 |
| não tem resposta na base | 13 | 0,2789 | **mínimo 0,2590** |

`TETO_DE_DISTANCIA = 0.25` é o maior corte que ainda barra **100%** das
perguntas sem resposta, preservando 22 das 27 com resposta. De quebra, corta o
enchimento das que passam: nessas 40 perguntas chegavam 160 trechos ao modelo,
passam a chegar 25 — e em 74% das que têm resposta sobra exatamente UM trecho,
o certo, no lugar de um mais três de ruído.

**Remedido em 10/09/2026, depois da mudança de fonte**, com as mesmas 40
perguntas contra os três manuais vindos da Base de Conhecimento: sem resposta,
13 de 13 barradas (mínimo 0,2570); com resposta, 21 de 27 ainda recebendo
trecho (eram 22). O texto dos trechos mudou de forma e a distância mexeu em até
oito milésimos. O corte continua valendo, e ficou mais apertado: a margem
abaixo, de 0,009, hoje é de 0,007.

⚠️ **A margem é de 0,007** (0,25 contra 0,2570; na medição de 09/09 era 0,009,
contra 0,2590). É um ajuste a 40 pontos, não uma lei, e vale para o **bge-m3
com estes textos**: trocar o modelo de embedding invalida a medição sem que
nada quebre visivelmente. Quando remedir está na dívida "O teto de 0,25
depende do acervo", em Pendências conhecidas; como remedir, logo abaixo.

⚠️ **A população "tem resposta" está enviesada para o fácil, e isso é limite
conhecido da medição.** As 27 perguntas foram escritas por quem já tinha lido
os manuais, e por isso usam as palavras do manual. Cliente escreve *"não sai
nada no visor"*, não *"como interpreto os resultados"* — e a distância só
cresce com essa diferença. Os 81% de acertos preservados são o **melhor caso**,
não a expectativa: em produção o número é menor, e quanto menor só se descobre
medindo com pergunta de cliente de verdade, quando houver conversa gravada para
isso. Quem for revisitar o 0,25 começa por refazer a medição com perguntas
reais — não por mexer no número.

⚠️ **E o "barra 100%" é do conjunto de perguntas, não do mundo.** As perguntas
foram escritas por quem já sabia a resposta, e saíram mais gentis que as de um
cliente. A prova está no `test_helo_pooling_postgres.py`, com embedding real:
*"como coloco o aparelho em português"* casa a seção certa a **0,2533** — um
acerto DENTRO da faixa que a medição tratou como território de quem não tem
resposta. Ou seja: as duas populações se sobrepõem entre 0,25 e 0,26, e o corte
não separa duas nuvens, ele **escolhe um lado da sobreposição**.

A escolha é de apetite de risco, e é a do desenho: passar trecho errado faz a
Helô ditar procedimento de instrumento de medição legal a partir dele; cortar
acerto faz um humano responder. Os dois erros terminam em escalada; só um deles
pode terminar em instrução errada. Por isso o corte fica no lado apertado.

**Quando o teto corta tudo, o resultado é o mesmo `NADA ENCONTRADO` de quando a
busca não devolve nada.** Não existe estado novo para "achei, mas está longe":
seria só mais uma coisa para o modelo interpretar errado.

#### Como remedir

O método das duas medições (09/09 e 10/09), para quem for refazer. Ele não
está em script no repositório: está aqui, e as 40 perguntas vão junto.

1. Com a base indexada como produção a veria (artigos publicados e marcados
   para a Helô), embutir cada pergunta pelo mesmo serviço de embedding dela.
2. Para cada pergunta, rodar a consulta de `busca_trechos` com os mesmos
   filtros — publicação, marcação e o **produto da pergunta** — mas SEM o
   teto, e guardar a distância e a seção do 1º colocado.
3. Separar pelo rótulo: com resposta (a seção esperada existe na base; casa
   se o rótulo aparece no título da seção, sem diferenciar maiúsculas) e sem
   resposta (preço, certificado, dano físico, entrega, nota fiscal, função
   que o aparelho não tem — nada disso está em manual).
4. O teto é o maior corte que ainda barra **100%** do grupo sem resposta.
   Anotar quantas com resposta ele preserva e a margem até a sem resposta
   mais próxima — é a margem que diz se o número ainda se sustenta.

⚠️ **O viés vem junto com o método.** As 27 perguntas com resposta foram
escritas por quem já tinha lido os manuais, e usam as palavras deles: os
acertos preservados são o **melhor caso**. Refazer com as mesmas 40 mede o
quanto o acervo andou, não o cliente — medir o cliente pede pergunta de
conversa gravada.

As perguntas estão como foram embutidas, **sem acento**. Reescrever uma é
trocar de pergunta: a distância muda, e a comparação com as medições
anteriores deixa de valer para ela.

<details><summary>As 40 perguntas rotuladas</summary>

| Produto | Pergunta | Seção esperada (trecho do título) |
|---|---|---|
| Titan | como ajusto a data e a hora do aparelho | 8.1 |
| Titan | como mudo o idioma para portugues | 8.2 |
| Titan | onde vejo quantos testes ja foram feitos | 8.3 |
| Titan | como apago os testes da memoria | 8.4 |
| Titan | o titan precisa de bocal descartavel | FAQ |
| Titan | de quanto em quanto tempo preciso calibrar | Calibra |
| Titan | como ligo o aparelho | Passo a Passo |
| Titan | o que significa resultado acima do limite | Interpreta |
| Titan | posso deixar o aparelho guardado no sol | Cuidados |
| Titan | como conecto o titan no aplicativo do celular | Aplicativo |
| Titan | quanto custa a calibracao do titan | — (sem resposta) |
| Titan | quero o certificado de calibracao rbc | — (sem resposta) |
| Titan | o aparelho caiu e a tela quebrou | — (sem resposta) |
| Titan | qual o prazo de entrega de um aparelho novo | — (sem resposta) |
| Titan | como conecto na impressora | — (sem resposta) |
| Titan | quero cancelar a compra e devolver o aparelho | — (sem resposta) |
| Titan | como troco a celula de combustivel eu mesmo | — (sem resposta) |
| Phoebus | como ajusto data hora e fuso horario | DATA, HORA |
| Phoebus | como mudo o idioma do dispositivo | IDIOMA |
| Phoebus | como conecto o phoebus na internet por cabo de rede | INTERNET |
| Phoebus | como faco para ocultar o resultado na tela | RESULTADO EXIBIDO |
| Phoebus | como ajusto o volume da voz e do bip | UDIO E BIP |
| Phoebus | o reconhecimento facial esta aceitando a pessoa errada | FACIAL |
| Phoebus | o phoebus tem impressora | Impressora |
| Phoebus | quais formas de identificacao ele aceita | Autentica |
| Phoebus | para que serve a plataforma web | Plataforma |
| Phoebus | quanto custa uma calibracao | — (sem resposta) |
| Phoebus | o aparelho molhou na chuva | — (sem resposta) |
| Phoebus | quero trocar o phoebus por outro modelo | — (sem resposta) |
| iBlow 10 Pro | como conecto no bluetooth do celular | Bluetooth |
| iBlow 10 Pro | como carrego a bateria do aparelho | Carregamento |
| iBlow 10 Pro | o que fazer quando aparece calibracao requerida | Erros |
| iBlow 10 Pro | qual a diferenca entre o modo normal e o outro modo | Modos |
| iBlow 10 Pro | o que significa led vermelho com bipes curtos | Interpreta |
| iBlow 10 Pro | o protetor de saliva pode ser lavado | Composi |
| iBlow 10 Pro | qual a capacidade da bateria em mah | Especifica |
| iBlow 10 Pro | como vejo o historico dos ultimos testes | Avan |
| iBlow 10 Pro | quanto custa o iblow | — (sem resposta) |
| iBlow 10 Pro | quero a nota fiscal do aparelho | — (sem resposta) |
| iBlow 10 Pro | o aparelho queimou depois de uma queda | — (sem resposta) |

</details>

### As duas hipóteses foram medidas: a A caiu, a B se confirmou

Levantadas em 09/09/2026 a partir de UMA observação — *"como coloco o aparelho
em português"* num Titan devolvia `6. Passo a Passo` (0,2420) à frente de
`8.2 Alterar Idioma` (0,2592). As duas leituras pediam consertos opostos, e por
isso ficaram separadas em vez de virar conserto na hora.

Medidas no mesmo dia, com 40 perguntas rotuladas à mão contra o corpus real —
27 com resposta conhecida no manual do produto e 13 sem resposta nenhuma.

**Hipótese A — "trecho curto perde por ter menos sinal" — CAIU.** É o oposto:
os trechos mais curtos da base são os que mais acertam. As quatro subseções
`8.x` do Titan têm de 104 a 137 caracteres, e são os melhores resultados do
corpus inteiro — `8.1 Ajustar Data e Hora` a 0,1527, `8.3` a 0,1753, `8.2` a
0,2028, `8.4` a 0,2184. O que a observação original pegou foi sensibilidade à
FORMA da pergunta, não ao tamanho do trecho: *"como mudo o idioma para
português"* traz o `8.2` em primeiro, *"como coloco o aparelho em português"*
não. **Não juntar subseção curta com a vizinha** — seria estragar o que está
melhor.

**Hipótese B — "o `6. Passo a Passo` é um aspirador" — CONFIRMOU.** Ele ficou
em primeiro lugar em 4 de 8 perguntas de assuntos diferentes num sondagem
livre, incluindo *"como conecto na impressora"* num aparelho que não tem
impressora. O equivalente do iBlow (`5. Passo a Passo`) fez o mesmo em 3 de 8.
Virou dívida com gatilho — ver a tabela de dívidas.

**O teto de distância tira a maior parte do dano, e agrava um caso.** Com
0,25, as duas perguntas em que o aspirador vencia sem concorrência (0,2789 e
0,2710) passam a não devolver nada, que é o certo. Mas a pergunta original
desta seção fica PIOR: `6. Passo a Passo` (0,2420) sobrevive ao corte e o
`8.2` (0,2592) não, então o modelo passa a receber só o trecho errado onde
antes recebia os dois. É o contraexemplo conhecido do teto, e é a melhor razão
para a dívida da hipótese B existir.

## A Helô pública na landing (desde 23/12/2026)

Na página inicial, quem ainda não entrou no sistema conversa com a Helô por
uma bolinha no canto. O desenho completo está em
`docs/superpowers/specs/2026-12-23-helo-publica-design.md`; aqui ficam as
regras que o código obedece.

**A fonte é só o artigo da Base de Conhecimento.** A Helô pública usa a mesma
busca da Helô do chamado, com os mesmos filtros e o mesmo teto de distância,
mas filtrada pelo aparelho que a pessoa tocou (um dos 8 da lista). O PDF da
Biblioteca ligado ao artigo serve para comparar e completar o artigo, e não
para a Helô ler. Quando o PDF traz algo que o artigo não tem, quem atualiza é a
equipe, no artigo.

**O que é guardado.** Cada conversa fica em `helo_publica_conversas`, com:
o aparelho escolhido, o número de trocas com o modelo, o desfecho, o motivo e
as datas. Cada fala fica em `helo_publica_mensagens`, com o autor e a via:
`botao`, `texto`, `pronta` ou `ia`.

**O que não é guardado.** IP, nome, e-mail, CNPJ, telefone ou usuário: as
tabelas não têm coluna para isso, e um teste trava a regra. O limite por IP
usa o IP só na hora, no balde do slowapi, no Redis.

**As marcas de desfecho**, que os números contam:

- `resolvida`: o certificado, ou a pessoa confirmou que deu certo;
- `foi_para_o_chamado`: saiu pela mensagem fixa de quando ela não resolve,
  por qualquer motivo, e o motivo fica gravado (`pediu pessoa`, `fora da
  base`, `teto de trocas`, `IA fora`...);
- `foi_para_o_email_de_servicos`: calibração, manutenção, orçamento ou preço;
- `sem_fim`: 30 minutos sem mensagem.

**Apagamento.** O texto das mensagens é apagado depois de 12 meses. A linha da
conversa fica, com as datas e a marca, para os números.

**O interruptor.** Fica na tabela `configuracoes` (chave `helo_publica`) e
quem muda é o admin, em Configurações. Ele é independente de `HELO_ENABLED` e
de `HELO_MODO` e nasce desligado: sem linha, ou com qualquer valor diferente de
`{"ligada": true}`, a bolinha não aparece. Cada mudança vai para a auditoria
com o antes e o depois.

**Os tetos.**

- 30 mensagens por hora por IP (`RATE_LIMIT_HELO_PUBLICA`), e o toque em botão
  também conta.
- 500 respostas da IA por dia (`HELO_PUBLICA_TETO_DIARIO_IA`), somando todas as
  conversas, no dia de São Paulo. Conta só a fala em que o modelo foi chamado.
  Batido o teto, a dúvida escrita recebe a mensagem fixa até virar o dia, e os
  botões continuam funcionando.
- 6 trocas com o modelo por conversa, como no chamado, e 40 mensagens da
  pessoa por conversa.
- Os dois primeiros vão para a tela de Configurações quando ela passar a
  editar ajustes. Hoje cada um é lido num lugar só (`helo_publica.py` e
  `routers/publico.py`).

**Nunca o WhatsApp no lugar do chamado.** O que a Helô não resolve vai para o
chamado. O WhatsApp só aparece dentro do texto fixo, para quem tiver problema
ao abrir o chamado. O modelo não escreve contato nenhum: ele termina com uma
linha de fim (`ESCALAR:`, `SERVICOS:`, `CERTIFICADO:` ou `RESOLVIDA:`), e o
sistema responde com o texto fixo correspondente.

## Testes

### Teste cuja garantia É uma cláusula `WHERE` não vai em mock

Regra nascida de um defeito medido, não de preferência.

A suíte do backend mocka a sessão do banco. O mock devolve o resultado que o
teste combinou de antemão — ele **não olha a consulta**. Isso isola bem quem
depende do banco, e não prova nada sobre quem depende do `WHERE`.

Como isso apareceu: a guarda de silêncio da Helô (`_humano_ja_esta_na_conversa`)
pergunta se alguém da equipe já falou no chamado, com três condições no
`WHERE` — o chamado, a junção com o autor e o papel dele. **Removendo o filtro
por papel, os 39 testes de `test_helo.py` continuavam verdes.** Sem esse filtro
a consulta casaria a mensagem do próprio cliente, que está sempre presente
quando a Helô vai responder: ela ficaria muda em todo chamado, para sempre. Um
defeito de comportamento total, invisível para a suíte inteira.

**A regra:** quando o que o teste promete garantir é o conteúdo de um `WHERE` —
um filtro por papel, por dono, por escopo de empresa, um `EXISTS`, um `JOIN`
que decide inclusão — o teste vai para um arquivo `*_postgres.py`, que executa
a consulta contra PostgreSQL de verdade. Mock continua certo para o resto:
ramificação, contrato de rota, texto, erro de provedor.

Os arquivos `*_postgres.py` (`test_helo_postgres.py`,
`test_dashboard_postgres.py`, `test_tickets_postgres.py`,
`test_migrations_postgres.py`) leem `TEST_POSTGRES_URL` quando existe — o CI
passa a variável (`.github/workflows/ci.yml`), então **eles rodam no gate** —
e senão sobem um Postgres efêmero via `pgserver`. Sem nenhum dos dois, pulam
em vez de falhar: quem não tem Postgres à mão continua rodando a suíte inteira.

⚠️ **O alcance disto é maior do que a Helô.** Se o mock responde sem olhar a
consulta, então **toda** cláusula `WHERE` coberta apenas por mock está sem
cobertura de fato — inclusive as de escopo por cliente e por empresa, que são
as mais valiosas do sistema. O que existe hoje em `*_postgres.py` é um começo,
não um inventário. Ao mexer numa consulta cuja correção é o filtro, presuma
que ela não está coberta e confira.

**Como conferir se um teste prova o que diz:** apague a cláusula do código e
rode. Se nenhum teste cair, o teste não cobre a cláusula — cobre o caminho até
ela.

## ⚠️ O `.env` de desenvolvimento aponta para produção

**O que está protegido: a suíte de testes e, desde 10/09/2026, a migration.**
O `backend/tests/conftest.py` **atribui** `DATABASE_URL` para um localhost
falso no topo do módulo, antes de qualquer import de `app` — atribuição e não
`setdefault`, com o comentário dizendo exatamente por quê. `pytest` é seguro.
E o `alembic/env.py` recusa host remoto fora do contêiner — ver "A trava
EXISTE", abaixo.

**O que não está protegido: todo o resto.** Tudo que lê a configuração de
verdade pega a URL de produção:

- ~~**`alembic upgrade head` na máquina local.** O `alembic/env.py` monta a URL
  com `get_settings().database_url`, que lê o `.env`. Migration aplicada por
  engano em produção não tem desfazer barato.~~ Travado em 10/09/2026.
- os scripts avulsos de `backend/scripts/` (`redefine_senha.py`,
  `funde_empresas_duplicadas.py`, `normaliza_cnpj.py`, ...);
- `python -c` e shell interativo que importem `app.core.config`;
- `psql` com a URL copiada do `.env`.

**Por que isso vira risco agora.** A primeira coisa que a Fase 2 da Helô roda é
uma migration criando extensão no banco (`pgvector`). O gesto natural de testar
isso é exatamente `alembic upgrade head` — e, até a trava de 10/09, esse
comando, dessa máquina, aplicava em produção sem perguntar nada. O erro era
silencioso: sem confirmação, sem aviso, e o sucesso indistinguível do sucesso
local.

### Mitigação

**O conserto de verdade é o `.env` não guardar credencial de produção.** A URL
de produção vive no painel do EasyPanel; a da máquina aponta para um Postgres
local. Isso remove a arma em vez de travá-la. Custa subir um banco local —
`pgserver` já está instalado e as migrations montam o schema sozinhas (ver a
Rota B em `desenvolvimento-local.md`, na raiz).

**A trava EXISTE desde 10/09/2026** (`app/utils/migrations.py`,
`exige_alvo_liberado`): o `alembic/env.py` recusa host remoto, nomeando o host
antes de abortar, e o `start.sh` exporta a liberação. Continua sendo trava, não
conserto — a arma segue na mesa para script avulso e para `psql`.

O ponto delicado do desenho é que ela **não pode quebrar o boot do container**,
onde rodar migration contra produção é o comportamento certo — o `start.sh`
faz `alembic upgrade head` na linha 5. A saída que não depende de ninguém
lembrar de nada: **o próprio `start.sh` exporta a variável de liberação** antes
de chamar o alembic. Ele está no repositório e sempre roda no container, então
produção passa por construção, e um laptop nunca tem a variável. Uma variável
que precisasse ser configurada no painel seria pior: esquecer de configurar
derruba o deploy, e o modo de falha do deploy é sempre pior que o do laptop.

Três detalhes do desenho que os testes prendem, e que não são óbvios:

- **A liberação é o literal `"1"`.** `"true"`, `"sim"` e `"yes"` não liberam:
  variável sobrevivente no shell de alguém não pode virar liberação por
  acidente de valor.
- **Alvo local passa sem liberação nenhuma.** Barrar quem desenvolve ensinaria
  a exportar a variável no `.bashrc`, e aí a trava estaria morta para tudo.
- **URL ilegível passa.** A trava não pode ser o motivo de o contêiner não
  subir, e erro de digitação o alembic reporta melhor do que ela.

O teste que importa roda `python -m alembic upgrade head` como **subprocesso**,
com URL remota no ambiente: trava escrita e não ligada passa em teste de
unidade e não impede nada. Há também um teste que lê o `start.sh` e confere que
o nome da variável bate com a constante — renomear uma sem a outra travaria o
DEPLOY, com o EasyPanel mostrando build verde e o contêiner não subindo, que é
o mesmo modo de falha do `alembic heads`.

**O hábito que vale desde já e não custa nada** — antes de migration ou script,
imprimir para onde se está apontando:

```
cd backend && python -c "from app.core.config import get_settings; print(get_settings().database_url.rsplit('@', 1)[-1])"
```

Se sair host que não é `localhost`, o próximo comando fala com produção.

Ver `desenvolvimento-local.md` e `docs/fechar-banco-para-a-internet.md` — o
banco estar alcançável da máquina do desenvolvedor é a outra metade disto.

# Pendências conhecidas

## Anonimização: achados fora da ANON-01 (26/10/2026)

Medidos na auditoria da ANON-01, em PostgreSQL descartável, e **não
corrigidos** — cada um pede decisão própria antes de código.

### ANON-02 — o `POST /anonymize` preserva dados que pedem decisão

A anonimização substitui nome e e-mail e apaga telefone, setor, foto (com o
arquivo), ramal e o consentimento na conta. Ficam na linha:

- **dados empresariais** da conta: `company_name`, `cnpj`, `company_cep`,
  `company_address`, `company_city`, `company_state`;
- **`client_notes`**: nota interna da equipe sobre o cliente, texto livre que
  pode conter dado pessoal;
- **senha (hash)** e `email_verified`;
- **histórico de aceites** (`lgpd_consents`): as linhas ficam, sem marca de
  revogação.

Os itens acima foram medidos. Pela leitura do código, ficam também o MFA
(`mfa_secret`, `mfa_enabled`) e o `last_login` — não exercitados na sondagem.

Cada item precisa de auditoria (o que é dado pessoal, o que a retenção da
Política exige guardar) antes de mudar o endpoint.

### ANON-03 — sessões não são revogadas na anonimização

O `POST /anonymize` não apaga o refresh token (`token:refresh:{uid}`, 7 dias).
Hoje o efeito fica contido porque a conta anonimizada não passa no
`get_current_user` nem no `/auth/refresh` (ambos exigem `active`) e, desde a
ANON-01, não volta a `active` pelo PATCH. Na auditoria, antes da ANON-01, um
técnico anonimizado e reativado voltava a renovar acesso com o refresh de
ANTES da anonimização. Os access tokens já emitidos também seguem válidos até
o vencimento (mesma limitação de "Access token sobrevive à revogação de
sessão", em Dívidas com gatilho).

## Migrations: a política do caminho de volta

As migrations rodam **sozinhas no boot do container** (`start.sh`: `alembic
upgrade head` → seeds → uvicorn). Migration quebrada não é teste vermelho: é a
API que não sobe, em produção, no meio de um deploy. Por isso o `downgrade`
importa mesmo que quase nunca seja usado — no dia em que for, será sob pressão.

Estas regras vieram de uma medição de 02/09/2026, não de livro. Até aquele dia
nenhum teste tinha exercitado um `downgrade`.

**1. Tipo criado no upgrade é derrubado no downgrade.** `sa.Enum` dentro de
`create_table` emite `CREATE TYPE`; `drop_table` **não** emite `DROP TYPE`.
Índice e constraint somem em cascata com a tabela — tipo nomeado não some. Foi
assim que a `75ec9d264ccb` deixou nove tipos órfãos por cinco meses. O modelo é
a `n4i5j6k7l8m9`: `op.execute("DROP TYPE IF EXISTS calendareventtype")`.

**2. `alembic downgrade` sair com código 0 não prova que o banco voltou.** Foi
exatamente o que aconteceu: exit 0, banco sujo, e o erro só aparecendo no
`upgrade head` seguinte com `DuplicateObjectError: type "slalevel" already
exists` — ou seja, no boot do container, depois de um rollback, longe da causa.
Quem prova é `tests/test_migrations_postgres.py`, comparando o schema depois do
ciclo com o da subida limpa.

**3. Downgrade não apaga dado que a migration não criou.** A `r8m9n0o1p2q3`
começa o `downgrade` com `DELETE FROM ticket_history WHERE user_id IS NULL` para
poder repor o `NOT NULL` da coluna. Só que essas linhas não são dela: são a
trilha de auditoria que a aplicação grava para ação do sistema
(`ticket_lifecycle.py:115`, o fechamento automático e a Helô). Um rollback de
emergência apaga a prova do que o sistema fez, sem avisar, e o re-upgrade não
traz nada de volta. Diante desse caso, **aborte o downgrade com mensagem** em
vez de apagar calado — a limpeza é decisão humana. E vale a regra que já existe
no projeto: correção de dado histórico vai em **script avulso**, nunca em
migration.

**4. Downgrade vazio precisa de motivo escrito, e o motivo tem que ser uma
impossibilidade.** O caso aceito é a `b2c3d4e5f6a7`: o PostgreSQL não remove
valor de enum, ponto. "Não vale a pena" e "ninguém vai usar" não são motivo — se
o caminho de volta não existe, quem for reverter precisa ler isso **antes**, no
arquivo, e não descobrir no meio do incidente.

**5. Migration com `server_default` diz o que acontece no re-upgrade.** A
`z6u7v8w9x0y1` apaga a coluna dos interruptores da IA no downgrade; o re-upgrade
recria tudo com `TRUE`. O estado não volta neutro — volta **ligado**. Com a IA
desligada por decisão de LGPD, um ciclo de rollback e resubida religaria a IA
para quem a tinha desativado. Quem escrever `server_default` responde essa
pergunta na docstring.

**6. Constraint recriada no downgrade pode não caber no dado de hoje.** A
`x4s5t6u7v8w9` recria um índice UNIQUE parcial sobre dado que a chave nova
permite duplicar. O downgrade que funciona no banco vazio do teste falha no
banco cheio da produção — que é o único que importa nesse momento.

**7. A docstring não promete o que o SQL não faz.** A `t0o1p2q3r4s5` diz
"escolhendo o equipamento mais antigo de cada chamado" e o SQL ordena por
`equipment_id`, que é UUID v4 e não carrega cronologia nenhuma. Quem ler a
docstring para decidir um rollback decide sobre uma promessa falsa.

**8. Antes de rodar rollback em produção, backup.** `downgrade` é rollback de
**estrutura**. De dado, só o backup — e 19 das 27 migrations destroem dado ao
descer.

### O que se perde ao descer — consultar antes de um rollback

| Migration | O que some |
|---|---|
| `75ec9d264ccb` | tudo: o banco inteiro |
| `j0e1f2g3h4i5` | hierarquia grupo → empresa → cliente, com CNPJ e endereço |
| `v2q3r4s5t6u7` | vínculos aparelho↔usuário que não vêm de `owner_id` |
| `y5t6u7v8w9x0` | segredo TOTP de todo mundo que aderiu ao segundo fator |
| `g7b8c9d0e1f2` | o que o cliente digitou no onboarding, e o flag de concluído |
| `d4e5f6a7b8c9` | cadastro de etiquetas e todo vínculo etiqueta↔chamado |
| `f6a7b8c9d0e1` | árvore de comentários dos artigos da base de conhecimento |
| `k1f2g3h4i5j6` · `c3d4e5f6a7b8` | notas internas de chamado e de técnico |
| `i9d0e1f2g3h4` | `resolution_note`: como cada chamado foi resolvido |
| `e5f6a7b8c9d0` | observações escritas pelos clientes |
| `o5j6k7l8m9n0` | respostas rápidas, com o texto inteiro |
| `p6k7l8m9n0o1` | vínculo artigo↔produto — e a ausência de linha **significa** "vale para todos" |
| `q7l8m9n0o1p2` | quem confirmou e-mail e quando |
| `a1b2c3d4e5f6` | resumos de conversa gerados pela IA |
| `h8c9d0e1f2g3` | CEP e endereço da empresa |
| `r8m9n0o1p2q3` | ⚠️ trilha de auditoria de ação do sistema (ver regra 3) |

## Dívidas com gatilho — escolhas conscientes, não esquecimentos

Saíram da auditoria de agosto/2026. Cada uma foi decidida com o custo na mão;
o que está escrito é **quando revisitar**, para que a decisão não vire hábito
por inércia.

| Dívida | Por que ficou assim | Revisitar quando |
|---|---|---|
| ~~**Chat sem backplane**~~ | **Quitada em 27/08/2026** — ver "Chat em mais de um worker" abaixo. O `--workers 1` fica por estágio, não por impedimento. | — |
| **O backplane perde mensagem durante a reassinatura** | Redis pub/sub não guarda nada: não há replay, confirmação nem cursor. Se a assinatura de um worker cair, o que os outros publicarem naquela janela não chega a ele. A mensagem está no banco e aparece num F5 — mas ninguém sabe que precisa dar F5. | O readiness mostrar reassinatura frequente, ou alguém relatar mensagem que não apareceu. A saída é Redis Streams, que tem posição de consumidor — bem mais complexidade. |
| **Protocolo por leitura-e-escrita** | A ordenação passou a ser numérica, o que remove a trava do 10.000º chamado. A corrida entre dois cadastros simultâneos continua mitigada por retentativa, não eliminada. | Colisão de protocolo começar a aparecer no log. A saída é uma sequência do PostgreSQL por ano — que resolve os dois de uma vez. |
| **Prazo de resposta sem campo por ciclo** | Reabrir renova só o prazo de resolução. A exibição foi corrigida (o chip diz "Respondido" em vez de mentir "Vencido"), mas o ciclo novo não ganha prazo de resposta próprio. | A operação precisar medir a resposta do ciclo reaberto. Exige um campo por ciclo, não por chamado. |
| ~~**Sem MFA para contas de staff**~~ | **Quitada em 26/08/2026** — ver "Segundo fator" abaixo. | — |
| **Access token sobrevive à revogação de sessão** | Ativar ou desligar o segundo fator apaga o refresh, despejando as sessões. Os access tokens já emitidos, porém, valem até o próprio vencimento: a exposição cai de 7 dias para 8 h, não para zero. Fechar de verdade pede um `sessions_valid_after` conferido no `get_current_user`. | Houver incidente real de sessão comprometida — ou o TTL do access subir. |
| **Não existe mais o tempo de espera por um HUMANO** | Consequência aceita da decisão de 28/08/2026 (ver "O que conta como primeira resposta"): com a Helô carimbando, o único tempo gravado é o dela. Quanto o cliente esperou até alguém de carne e osso responder deixou de entrar no banco — e por isso **não volta por filtro nem por relatório**, só por coluna nova. | A operação precisar cobrar prazo da equipe, ou alguém estranhar o indicador vivendo em 100%. A saída é um campo próprio (`sla_first_human_response`), carimbado no mesmo ponto e com a guarda de autor que valia antes. |
| ~~**Escalar não desliga a IA no chamado**~~ | **Quitada em 09/09/2026**, na Etapa 4 da Fase 2 — no mesmo commit em que o teto deixou de ser de falas e virou de trocas, que era o gatilho registrado. `ticket.ai_enabled = False` no caminho de escalada, e vale para os dois jeitos de escalar: o pedido explícito de humano, reconhecido antes do modelo, e a escalada que o próprio modelo pede com a linha `ESCALAR:`. ⚠️ **A consequência aceita ali durou um dia e foi revertida em 10/09**: desligar o `ai_enabled` fechava também o `suggest-reply` e o `summarize` do TÉCNICO, e nos três motivos que não são o pedido do cliente isso tirava a ferramenta dele justamente nos chamados em que a IA já tinha falhado. Hoje quem guarda o estado é `tickets.helo_saiu`, e o `ai_enabled` voltou a ser só o botão de gente — com uma exceção deliberada: no pedido explícito de humano os dois caem, porque ali quem quis sair da IA foi o cliente. Ver "O interruptor da Helô é dela; o `ai_enabled` é de gente" abaixo. | — |
| **Editar um artigo reindexa todos os trechos dele** | Reescrita em 10/09/2026, quando a fonte passou a ser a Base de Conhecimento: a varredura de `helo_indexacao.py` compara o hash do corte do artigo INTEIRO e, se mudou, apaga todos os trechos dele e recria com ids novos, pagando embedding de todos. Corrigir uma linha de contato no manual do Phoebus reembute os 18 trechos, inclusive os 17 idênticos. Hoje custa pouco: o embedding é do serviço próprio (CPU, segundos por artigo), e nada fora da busca referencia `helo_chunks`. | A base crescer a ponto de a varredura pesar, ou — o que torna urgente de vez — a resposta da Helô registrar a citação por `chunk_id`: aí o refaz deixa citação apontando para trecho que não existe mais. A saída é casar trecho a trecho por hash do conteúdo antes de apagar — os iguais mantêm id e embedding, e só `ordem`/`secao` são atualizados. |
| **O `.env` de desenvolvimento aponta para produção** | A suíte está blindada (o `conftest.py` força uma URL falsa) e, desde 10/09/2026, a migration também (o `alembic/env.py` recusa host remoto fora do contêiner). Script avulso, shell e `psql` na máquina do desenvolvedor continuam falando com o banco real. Ver a seção própria acima. | O gatilho registrado — a primeira migration da Fase 2 — chegou e foi atendido pela trava. O próximo é **qualquer script avulso novo que escreva no banco**; o conserto de verdade é o `.env` deixar de guardar credencial de produção. |
| **O trecho genérico domina a busca (hipótese B)** | `6. Passo a Passo para Utilização` do Titan — e o `5.` equivalente do iBlow — fala de operação em geral e vence perguntas de assunto diferente: 4 de 8 numa sondagem livre, incluindo impressora num aparelho sem impressora. O teto de 0,25 tira a maior parte do dano hoje, e num caso conhecido agrava: para *"como coloco o aparelho em português"*, o aspirador sobrevive ao corte e o `8.2 Alterar Idioma` não. Com três manuais dói pouco — quase toda pergunta fora do manual já não devolve nada. | **Quando houver manual técnico para mais de três produtos.** Aí o aspirador passa a competir com candidatos legítimos dentro do teto, e o dano deixa de ser contornado por ele. O conserto é do lado do trecho — cortar aquele mais fino, ou tirá-lo da base —, e NÃO do corte de todo mundo: a hipótese A foi medida e caiu, os trechos curtos são os que mais acertam. |
| **O teto de 0,25 depende do acervo** | Registrada em 10/09/2026. O número foi medido em 09/09 contra 74 trechos de 8 arquivos (margem de 0,009) e remedido em 10/09 contra 46 trechos de 3 artigos (margem de 0,007): mudou a fonte, mudou a margem, e ninguém mexeu no número. Com o suporte escrevendo artigos, o acervo vai continuar andando e o teto anda junto sem que nada quebre — a falha dele é silenciosa nas duas direções: acerto virando escalada, ou trecho errado passando. O método, as 40 perguntas e o viés (as 27 com resposta foram escritas por quem sabia a resposta; os acertos preservados são o melhor caso) estão em "Como remedir", na seção do teto. | **O acervo indexado mudar de ordem de grandeza** (46 trechos em 10/09; chegando às centenas, remedir), **ou entrar artigo de produto que hoje não tem manual** (Deimos, EBS-010, Mark X, Mercury) — as 40 perguntas não têm nenhuma sobre eles, então remedir inclui escrever perguntas para esse produto. Trocar o modelo de embedding invalida a medição inteira e também é gatilho. |
| **Contador de artigo útil sem voto identificado** | `POST /kb/articles/{id}/feedback` incrementa sem registrar quem votou; o mesmo usuário incrementa em laço. Não vaza nada. | O número for usado para decidir alguma coisa. |
| **O chamado não sabe quem é o cliente quando o staff o abre** | Medido em 18/09/2026: `Ticket` tem exatamente duas FKs para `users` — `creator_id` e `assignee_id` —, `TicketCreate` não tem campo de destinatário e `creator_id = actor.id` é incondicional. Quando um técnico abre chamado em nome de alguém (prática que o próprio código reconhece em comentário), **o cliente real fica sem vínculo nenhum**: some da listagem dele, leva 404 no detalhe, no chat e nos anexos, e a pesquisa de satisfação fica travada. Na mesma medição: 23 chamados, 4 abertos por staff, **os 4 já fechados e nenhum ativo**. Por isso a telefonia sai com o caminho barato — a ligação só aparece quando o criador do chamado é `role=client`, e nos demais a ação fica indisponível com motivo, em vez de discar para a pessoa errada. | **Antes de suportar formalmente a abertura de chamado por staff em nome de um cliente.** A saída é um `requester_id`/`client_id` explícito no chamado, com migration e backfill do histórico — e aí ele passa a ser a fonte do telefone da ligação, no lugar do criador. |
| **WebSocket: 4001 e 4004 fecham antes do handshake** | Medido em 28/10/2026 (Edge 156, uvicorn 0.34.0, starlette 0.51.0): fechar antes do `accept()` vira HTTP 403, e o navegador recebe **1006**, sem código nem motivo. O `ChatPanel` só para de reconectar com 1000, 4001 e 4003, então token inválido e chamado inexistente ou alheio reconectam a cada 3 s, sem fim. O 4428 do aceite foi feito do jeito certo (`accept` e depois `close`). Os dois antigos ficaram fora de propósito, para não mudar contrato na frente do aceite. | Quando alguém mexer no contrato do chat, ou se aparecer carga de reconexão no log. O conserto é o mesmo padrão do 4428, com cuidado para manter igual o 4004 de chamado inexistente e o de chamado alheio. |
| **Revogar o aceite fecha só os chats deste processo** | O `ConnectionManager` indexa os sockets por usuário na memória do processo. Com um worker (`start.sh`) isso cobre tudo. | **Antes de subir para mais de um worker.** A saída é uma mensagem de controle no backplane (`helphs:chat`) pedindo a cada worker que feche os sockets daquela pessoa. |
| **Antivírus aceita quando está fora do ar** | Bloquear upload com o ClamAV indisponível derrubaria o anexo por falha de infraestrutura. Hoje o estado é reportado, não mais silencioso, e há script de revarredura. | O ClamAV estiver no ambiente e estável — aí bloquear passa a custar pouco. |


Coisas que os documentos de Requisitos preveem e que **não estão implementadas**.
Nenhuma delas foi pedida pelo cliente até agora — estão aqui para não se
perderem.

### Não há fila de tarefas assíncronas

Deixou de ser pendência em 25/08/2026: o Celery que estava no repositório nunca
executou nada e foi removido (ver "Por que a rotina roda dentro da API"). O que
precisa rodar sozinho roda dentro do processo da API.

Se um dia aparecer trabalho pesado o bastante para justificar — algo que não
caiba numa rodada de hora em hora, ou que não possa competir com as requisições
pelo mesmo processo — aí sim vale subir uma fila de verdade. A decisão de qual
ferramenta fica em aberto de propósito: escolher agora, sem o problema na mão,
foi exatamente o que produziu o pacote morto.

### Telefonia (API4COM): o que já está fechado com o fornecedor

Nada da integração está implementado — o que existe é a Fase 1A do telefone,
acima. O que segue é contrato **confirmado**, registrado para que ninguém
precise redescobrir, e para que a implementação não copie o material
desatualizado que circula.

| Item | Valor confirmado |
|---|---|
| Autenticação | `Authorization: <token>` — **o token cru, SEM o prefixo `Bearer`**. Confirmado pelo suporte e medido na nossa conta (`GET /users/me` → HTTP 200). |
| Endpoint de chamada | `POST /calls`. O `POST /dialer` está **descontinuado** na documentação oficial e devolve um id que não é o da chamada. |
| Payload | `caller`, `called`, `extension`, `metadata` — o `{extension, phone, metadata}` que aparece em material antigo é o da rota morta. |
| `webhookVersion` | literal **`"1.8"`**, sem o prefixo `v`. ⚠️ A nossa conta tem uma integração armazenada como `v1.8`; o valor a ENVIAR é `1.8`, confirmado pelo suporte. |
| `webhookConstraint` | `{"metadata": {"gateway": "HelpHS"}}` — recomendação direta do suporte para esta integração. A chave é definida por quem chama (a integração `pipedrive` da mesma conta usa `api4comGateway`), então o `POST /calls` precisa enviar `metadata.gateway = "HelpHS"` **exatamente assim**, ou a entrega para em silêncio. |
| Eventos | `channel-answer` e `channel-hangup`, e só esses dois. |

⚠️ **Duas integrações da conta estão sem filtro** (`webhook` com
`webhookConstraint` nulo, `oficina` com `{}`). Se constraint vazia significar
"sem filtro", os webhooks das chamadas do HelpHS também serão entregues nesses
endpoints, que pertencem a outros sistemas da empresa. É mais um motivo para o
`metadata` não levar nome, e-mail, CPF nem texto do chamado — só identificadores.

**Quatro coisas seguem em aberto, e nenhuma pode ser resolvida por suposição:**

- **o formato aceito em `POST /calls.called`** — a documentação mostra
  `4833328530` e `+554833328530` para a mesma rota, e o suporte não definiu
  canônico. O que `GET /calls` devolve descreve o que a API emitiu, não o que
  ela aceita;
- **o fuso semântico dos webhooks** — os exemplos vêm sem offset. O `GET
  /calls` da nossa conta devolve ISO com offset explícito, mas isso é outro
  contrato. Gravar data de webhook antes de resolver isto é erro de três horas
  que não levanta exceção nenhuma;
- **o payload completo de `channel-answer`** — o evento existe, exemplo
  público não;
- **autenticação de origem do webhook** — não há HMAC, assinatura, secret nem
  faixa de IP documentados. A proteção terá de ser desenhada do nosso lado.

### Fase 2A da telefonia: a fundação existe e não liga para ninguém

`backend/app/services/api4com.py` sabe fazer `POST /calls`. **Nenhum router,
lifespan ou laço de fundo o importa**, e isso é o desenho, não uma etapa que
faltou: em produção a 2A continua incapaz de iniciar ligação por ausência de
consumidor. Quem ligar o primeiro precisa ter lido as quatro categorias de erro
abaixo.

**A integração nasce desligada.** `API4COM_ENABLED=false`, pelo mesmo raciocínio
do `HELO_ENABLED`, só que mais forte: ligada, ela disca para o telefone de uma
pessoa.

| Variável | Default | Papel |
|---|---|---|
| `API4COM_ENABLED` | `false` | interruptor |
| `API4COM_TOKEN` | vazio | credencial, **`SecretStr`** |
| `API4COM_BASE_URL` | `https://api.api4com.com/api/v1` | configuração com padrão, critério do `DEEPSEEK_BASE_URL` |
| `API4COM_TIMEOUT_SECONDS` | `15` | teto de UMA tentativa |

`API4COM_CALLER` e `API4COM_EXTENSION` **não existem**. O número de origem tem
formato ainda não definido com o fornecedor, e o ramal é identidade do agente —
dado de usuário, não configuração global. Os dois são argumentos de
`create_call` até a Fase 2C resolver a origem deles.

#### Três divergências deliberadas do resto da casa

**1. `SecretStr`, e é o único do projeto.** `smtp_password`,
`deepseek_api_key` e `mfa_secret_encryption_key` são `str` cru e saem por
extenso em `repr`, `str`, `model_dump` e `model_dump_json` — o que os segura
hoje é disciplina de quem escreve log, não o tipo. Segredo novo não precisa
nascer com essa dívida. O valor é lido por `get_secret_value()` num único
ponto: a montagem do `Authorization`. Um teste documenta o ESCOPO da
divergência e cai se alguém converter os antigos sem conversar sobre migração
de painel.

**2. A validação de boot roda também em dev e testing.** Todas as outras
validações do `model_post_init` saem cedo em `is_development or is_testing`,
porque protegem contra subir PRODUÇÃO com valor de desenvolvimento — e em dev
aquele valor é o certo. Esta protege contra ligar a integração sem ter como
autenticar, o que está errado em qualquer ambiente. Por isso a chamada fica no
**topo** do `model_post_init`, antes do `return`; há teste que prende essa
posição.

**3. A exceção de configuração NÃO é `ValueError`.** Enquanto era, o pydantic a
embrulhava num `ValidationError` — que imprime `input_value=` com o dicionário
de entrada **truncado no meio**, cabeça e cauda visíveis. MEDIDO no pydantic
2.11.3, com o token vindo do ambiente e outra validação falhando: os 22
caracteres finais do token saíam na mensagem, e iam para o log de boot.
`ConfiguracaoDaTelefoniaInvalidaError` herda de `RuntimeError`, que o pydantic
deixa subir intacta. Consequência: `pytest.raises(ValueError)` não pega esta.

#### Por que nunca pode haver retry em `POST /calls`

É a **primeira escrita externa** do HelpHS. Todas as outras chamadas que saem
daqui são leitura (ViaCEP, BrasilAPI) ou idempotentes na prática (DeepSeek,
embedding). Escrita externa traz o problema que nenhuma delas tem: quando a
resposta não volta, não dá para saber se o outro lado agiu — e aqui "agir"
significa tocar o telefone de alguém.

Medido no `httpx` 0.28.1 / `httpcore` 1.0.9 instalados:

- `retries` default é **0** nos dois transportes;
- o laço de retentativa vive em `_connect()` e captura estritamente
  `(ConnectError, ConnectTimeout)` — cobre TCP/TLS, e **nenhum byte de
  requisição é escrito ali**. `ReadTimeout`, 5xx e 429 nunca são repetidos,
  nem com `retries` alto;
- a **única** porta de duplicação é o redirect: `follow_redirects` vem `False`,
  mas 307 e 308 preservam método e corpo (`_redirect_method` só rebaixa para
  GET em 301/302/303). Ligar redirect no cliente da telefonia criaria duas
  ligações com um clique.

Por isso `retries=0` e `follow_redirects=False` vão **explícitos**, mesmo sendo
os defaults. `httpcore` é transitiva e **não está pinada** (só `httpcore==1.*`
pelo metadado do httpx): pinar foi descartado para não mexer no gate de
dependências, e quem avisa se um rebuild mudar o comportamento é o teste que
prende `await_count == 1`.

#### As quatro categorias de erro respondem sempre a mesma pergunta

**A ligação saiu?**

| Situação | A ligação saiu? | Exceção |
|---|---|---|
| flag desligada | não houve tentativa | `Api4ComDesligadaError` |
| `ConnectError`, `ConnectTimeout` | não houve comunicação HTTP útil | `Api4ComIndisponivelError` |
| **HTTP 4xx** | rejeição HTTP confirmada | `Api4ComRecusadaError` |
| **HTTP 5xx** | ⚠️ **INDETERMINADO** | `Api4ComResultadoIndeterminadoError` |
| **HTTP 3xx** | ⚠️ **INDETERMINADO** | `Api4ComResultadoIndeterminadoError` |
| transporte após conexão | ⚠️ **INDETERMINADO** | `Api4ComResultadoIndeterminadoError` |
| 2xx com corpo ilegível | ⚠️ **INDETERMINADO** | `Api4ComResultadoIndeterminadoError` |

⚠️ **5xx não significa que a chamada não ocorreu, e essa é a linha que custa
caro.** O fornecedor pode ter recebido o POST, disparado a ligação e só então
quebrado por dentro: o 500 descreve o estado do servidor dele, não o do telefone
de quem ia receber. A primeira versão deste módulo tratava todo não-2xx como
recusa — o que autorizaria uma segunda tentativa e tocaria o telefone duas
vezes. `Api4ComRecusadaError` é **só 4xx**, e a afirmação que ela faz é sobre a
REQUISIÇÃO ter sido rejeitada, nunca sobre o telefone.

3xx pela mesma razão: com `follow_redirects=False` o redirect chega sem ter sido
seguido, e um redirect inesperado num endpoint de escrita não é sucesso nem
recusa de domínio. Nunca seguir, nunca reenviar.

O resto do indeterminado leva demais `TransportError` (leitura, escrita,
protocolo, pool, proxy). `PoolTimeout` e `ProxyError` entram aí de propósito —
dá para argumentar que a requisição não saiu, mas o argumento depende de
detalhe interno de biblioteca não pinada, e o custo de errar para o lado
otimista é ligar duas vezes para a mesma pessoa.

**Em TODOS os casos: zero retry automático de `POST /calls`.**

Só a `Api4ComRecusadaError` guarda atributo, e é um `status_code`. **Nenhuma
guarda `Response` ou `Request`**: o objeto do httpx carrega os cabeçalhos por referência, e uma
exceção que o segurasse levaria o `Authorization` para dentro de qualquer
traceback. Pelo mesmo motivo a tradução usa `from None`.

#### `metadata` é fechado, e o motivo não é zelo

O corpo leva exatamente `{"gateway": "HelpHS"}`, sem parâmetro que permita
acrescentar nada — não dá para sobrescrever `gateway` porque não há por onde
passar. Duas integrações desta conta no fornecedor estão **sem filtro**
(`webhookConstraint` nulo e `{}`), e se constraint vazia significar "sem
filtro", os webhooks das nossas chamadas serão entregues a endpoints de outros
sistemas da empresa. Enquanto isso não for resolvido, `metadata` não carrega
nome, e-mail, documento, telefone nem texto de chamado.

#### `diagnose=False` nos três sinks do loguru

Não é da telefonia; é consequência de introduzir um segredo externo. O default
do loguru é `diagnose=True`, que acrescenta ao traceback o **valor das
variáveis locais** citadas na linha exibida de cada quadro. Uma função que
monte um `Authorization` passaria a imprimir a credencial em qualquer exceção
que atravessasse aquele quadro. O patcher de `_SEGREDO_NA_QUERY` não alcança
isso: ele reescreve `record["message"]`, e o bloco de diagnóstico é montado
depois, ao formatar a exceção. `backtrace` ficou como estava — ele mostra os
quadros e não imprime valor nenhum.

#### O que a 2A NÃO resolve

`create_call` repassa `caller`, `called` e `extension` **byte a byte como
chegaram**. Não normaliza telefone, não acrescenta nem remove `+55`, não valida
regra brasileira: o formato aceito em `called` segue em aberto com o fornecedor
(ver a seção acima), e transporte que "conserta" o número cria uma segunda
fonte de verdade competindo com `app/utils/telefone.py`.

`Api4ComCreateCallResult` tem `status_code` e `payload`, e **nenhum campo para
o identificador da chamada**: o schema da resposta de `POST /calls` não está
confirmado. Inventar `id`, `call_id` ou `data.id` criaria um contrato que o
fornecedor não prometeu. **A Fase 2B segue bloqueada até haver evidência.**

### Fase 2B: a telefonia ganha memória, e o contrato do `id` sai do escuro

A Fase 2A dizia, em código e em documento, que o schema da resposta de
`POST /calls` "não estava confirmado". **Estava.** A documentação oficial
baixada na Fase 0 responde a pergunta, e ninguém a tinha lido até o fim. Fica
registrado porque o erro foi de método, não de fato: tratamos por "não
determinado" algo que estava escrito, e por isso a 2B nasceu bloqueada sem
precisar.

#### O que a documentação oficial diz

`POST /calls`, seção **Respostas / 200**:

```json
{ "status": "200", "message": "successful request", "id": "1PkXhmBsYAvr9legLB2d7BimT0Q" }
```

E a prosa da mesma página: *"o `id` retornado por este método corresponde ao
mesmo ID da chamada exibido na Lista de Chamadas, podendo ser usado tanto para
consultas quanto para cancelar a chamada."* A página do
`POST /calls/{id}/hangup` confirma do outro lado: parâmetro de caminho `id`,
**tipo `string`, obrigatório**.

Portanto está estabelecido: **campo `id`, no topo do JSON, tipo `string`,
mesmo identificador usado no hangup.**

#### ⚠️ O formato NÃO está estabelecido, e é por isso que ele é opaco

Dois documentos oficiais mostram formatos diferentes **para o mesmo campo**:

| Fonte | Exemplo | Forma |
|---|---|---|
| Referência da API (`clickToCall`, `hangupCall`) | `1PkXhmBsYAvr9legLB2d7BimT0Q` | 27 caracteres, base62 |
| Guia "Integração utilizando Webphone próprio" | `bdf199fa-f85b-4378-80cd-0ac28c1355e9` | UUID textual, 36 |
| Payload do webhook `channel-hangup` | `2ee13fa4-975c-499d-bbb8-5177ff418316` | UUID textual, 36 |

Consequência direta, e é a decisão de schema da 2B: a coluna é **`TEXT`**, não
`uuid` nativo. O tipo nativo do PostgreSQL **rejeitaria o primeiro formato**. O
HelpHS trata o identificador como **string opaca**: não valida formato, não
valida comprimento, não transforma, não normaliza caixa nem espaço. Há teste
que grava `"  com-espaco  "` e exige que volte igual.

Estreitar depois, quando o fornecedor confirmar, é uma linha. Ter quebrado em
produção por validar o que ele nunca prometeu, não.

#### Só 200 é sucesso. 201 e 202 são indeterminados

A documentação publica **apenas 200** como criação aceita. Aceitar 201 seria
assumir contrato que o fornecedor não escreveu — e se ele responder 202 com o
corpo em outro formato, teríamos aceitado um identificador que não sabemos ler.
A pergunta está na lista enviada ao suporte.

A classificação completa do `services/api4com.py` passa a ser:

| Situação | A ligação saiu? |
|---|---|
| flag desligada | não houve tentativa |
| `ConnectError` / `ConnectTimeout` | não houve comunicação HTTP útil |
| HTTP 4xx | rejeição HTTP confirmada |
| **HTTP 200 com `id` legível** | **SIM — e temos o identificador** |
| HTTP 200 sem `id` utilizável | INDETERMINADO |
| HTTP 201 / 202 / outro 2xx | INDETERMINADO |
| HTTP 3xx e 5xx | INDETERMINADO |
| transporte após conexão | INDETERMINADO |

Para o 200, exigimos: corpo é JSON, é objeto, tem `id`, `id` é `str`, e tem
pelo menos um caractere não-branco. Qualquer falha vira **indeterminado**, e
não erro de contrato — houve HTTP 200, então o fornecedor provavelmente criou a
chamada; o que falhou foi nossa capacidade de saber **qual**. Chamar isso de
falha autorizaria uma segunda tentativa.

#### `Api4ComCreateCallResult` encolheu

Era `(status_code, payload)`; virou `(status_code, provider_call_id)`. A 2A
devolvia o corpo inteiro porque não sabíamos qual campo importava. Agora
sabemos, e carregar o resto seria mais um lugar por onde `message`, metadata ou
dado de terceiro poderiam vazar para um log. Provado por busca que não havia
consumidor de `.payload` antes de remover.

#### `ticket_calls`: uma linha é uma TENTATIVA

O nome importa. A linha nasce **antes** de existir chamada, e pode terminar sem
que jamais saibamos se existiu.

| Coluna | Tipo | Por quê |
|---|---|---|
| `id` | UUID | identidade interna; é o que a 2C poderá mandar no `metadata` para reconciliar |
| `ticket_id` | UUID, FK `CASCADE` | como as outras sete filhas de `tickets` |
| `initiated_by_id` | UUID, FK `SET NULL`, nulável | a tentativa é fato do chamado e sobrevive à exclusão da conta; quem some é a autoria |
| `provider_call_id` | **TEXT, nulável, índice único** | string opaca; NULL é estado legítimo e frequente |
| `creation_status` | String(20) + CHECK | ver abaixo |
| `provider_http_status` | Integer, nulável | NULL quando não houve resposta — a diferença entre "não respondeu" e "respondeu 500" |

**Por que `provider_call_id` aceita NULL:** porque o estado mais perigoso da
integração é justamente aquele em que não temos o identificador. Uma coluna
NOT NULL tornaria o indeterminado **impossível de registrar** — e é ele que
precisa ser reconciliado, e o que impede uma segunda tentativa às cegas.

**O CHECK que existe:** `creation_status <> 'confirmed' OR provider_call_id IS
NOT NULL`. Confirmada sem identificador seria um registro que afirma saber da
chamada sem ter como apontá-la, nem para consultar nem para desligar. **O
inverso não é imposto**: ter identificador sem estar `confirmed` é estado
legítimo que a reconciliação da 2D pode produzir.

#### `creation_status` é String com CHECK, e não enum nativo

Decisão de custo, com os dois precedentes desta casa na mão: acrescentar valor
a enum nativo exige `ALTER TYPE ... ADD VALUE`, que aqui não pode ser citado em
DDL posterior porque o alembic roda a cadeia inteira numa transação só; e
remover valor custa recriar o tipo e converter toda coluna que o usa, como a
`f2a3b4c5d6e7` teve de fazer com `ticketcategory`. Esta máquina de estados
**ainda vai crescer na 2D**.

Os cinco estados descrevem o **resultado da criação**, não o estado telefônico:
`pending`, `confirmed`, `rejected`, `unavailable`, `indeterminate`. `ringing`,
`answered` e `hangup` chegam pelo webhook e são outra coluna, em outra fase — há
teste que recusa esses três valores nesta.

#### O que a 2B deliberadamente NÃO guarda

Telefone, `caller`, `extension`, cabeçalho, corpo da requisição, corpo da
resposta, `message` do fornecedor, metadata, URL de gravação. O telefone
canônico continua em `users.phone`.

A garantia não é disciplina: **nenhuma função de `services/telefonia.py` aceita
esses dados como parâmetro**, e há teste que varre as assinaturas e a lista de
colunas procurando por eles. Não há como persistir por descuido.

#### `services/telefonia.py` não conhece o transporte

Ele não importa `httpx` nem `api4com.py` — provado por AST em teste. É o mesmo
arranjo de `helo_embedding.py` (cliente) e `helo.py` (domínio). A orquestração
`banco → API4COM → banco` é da Fase 2C; a máquina de estados fica provada antes
de haver efeito externo para depurar junto.

#### Ainda em aberto, e registrado

- **Idempotência: NÃO DOCUMENTADA / NÃO CONFIRMADA.** A varredura em toda a
  documentação não encontrou `Idempotency-Key`, `externalId` nem
  `clientReference` — mas ausência na documentação não é prova de inexistência.
  Sem resposta do fornecedor: nada de chave de idempotência inventada, nada de
  retry automático. É pergunta aberta para a 2C.
- **Formato e comprimento do `id`** — pergunta enviada ao suporte.
- **Status 201/202** — idem.
- **`metadata` com o UUID interno da tentativa**: a documentação afirma que a
  metadata enviada em `POST /calls` chega no webhook, o que abriria a
  reconciliação do indeterminado. **Não implementado na 2B** — o payload seguiu
  só com `gateway` até a **Fase 2D.2**, que o resolveu. ⚠️ Este item dizia
  "decisão da 2C", e a 2C não o decidiu: quem decidiu foi a 2D.2, depois de a
  2D.1 medir que as alternativas do fornecedor não serviam. Ver **Fases 2D.1 e
  2D.2** mais abaixo.
- **Duplo clique e concorrência**: a 2B não cria unique de `pending` por
  chamado, lock nem rate limit. A tabela só precisa conseguir representar o
  estado; a proteção é decisão da 2C, junto com o endpoint.

#### Correção ao que a Fase 0 registrou sobre o formato de `called`

A sonda anota que "a doc mostra três grafias para o mesmo número". Separando
por rota, isso não se sustenta:

| Grafia | Onde | Natureza |
|---|---|---|
| `4833328530` | `POST /calls` (rota atual), campo `called` | **entrada documentada** |
| `+554833328530` | `POST /dialer` **descontinuada**, campo `phone` | rota morta, campo diferente |
| `04833328530` | payload do webhook, campo `called` | **saída**, não entrada |

A rota atual mostra **uma** grafia. Um exemplo não é especificação — a pergunta
segue na lista do suporte —, mas é bem mais forte que "três grafias
contraditórias".

### Fases 2D.1 e 2D.2: a gravação existe, e a correlação do CDR passou a ser nossa

A 2D.1 foi a primeira rodada da telefonia feita **com token, contra produção, só
leitura**. Ela respondeu perguntas que estavam abertas desde a 2B e, mais
importante, **derrubou duas suposições** que já estavam escritas neste documento.
A 2D.2 implementou a única consequência que não dependia de decisão de ninguém.

Vale o registro de método: a 2D.1 foi tentada antes sem token e **parou**. O
`API4COM_TOKEN` é `SecretStr` alimentado só pelo ambiente do processo, não mora
em tabela nenhuma, e da máquina de desenvolvimento não há caminho até o
container — sem SSH, sem docker. A medição só aconteceu quando rodou **dentro**
do container, por script sanitizado, com `SET default_transaction_read_only = on`
para que a garantia de leitura fosse do servidor e não da leitura do código.

#### O que foi medido em produção, 30/09/2026

| Medição | Resultado |
|---|---|
| `GET /extensions` encontra o ramal **1019** | sim |
| `gravar_audio` do 1019 | **`1` — gravação LIGADA** |
| Campo confiável de presença/online no objeto do ramal | **não existe** |
| `metadata` presente nas chamadas consultadas | **100 de 100** |
| Chamadas do HelpHS identificáveis por `metadata.gateway="HelpHS"` | sim, **inspecionando localmente** |
| `record_url` em chamadas atendidas | presente |
| Host dos `record_url` observados | `listener.api4com.com` |
| Extensão aparente | `.mp3` |
| Query string nas URLs observadas | **ausente** |
| `duration` | inteiro |

Campos que o `GET /calls` devolveu: `id`, `metadata`, `record_url`, `duration`,
`started_at`, `ended_at`, `call_type`, `hangup_cause`, entre outros.

| Desfecho observado | `hangup_cause` | `duration` | `record_url` |
|---|---|---|---|
| atendida | `NORMAL_CLEARING` | `> 0` | presente |
| não completada | `ORIGINATOR_CANCEL`, `NUMBER_CHANGED` | `0` | ausente |

**Transcrição: nenhum campo apareceu.** Não vieram `transcript`,
`transcription`, `transcription_text`, `summary`, `quality`, `evaluation` nem
`analysis`. ⚠️ Isso é afirmação sobre **este endpoint medido**, e nada além:
não prova que o produto comercial de IA da API4COM não exista. Prova que não se
pode construir transcrição em cima do `GET /calls` como ele é hoje.

A ressalva se confirmou: em 01/10/2026 o suporte enviou documentação do módulo
**Native AI**, que é separado e entrega por outro caminho. Ver *O que sabemos
sobre a Native AI da API4COM* adiante — e a decisão de não contratá-lo.

#### O que o suporte da API4COM confirmou por escrito

**Webphone** — e isto encerra a esperança que a 2C.6 tinha deixado em aberto:

- incluir o domínio `helphs.healthsafetytech.com` **não** habilita comunicação
  direta com o Webphone;
- é possível verificar se o **ramal está registrado**, mas isso **não** indica
  se o Webphone está ativo e disponível para ligar — são coisas diferentes;
- **não existe evento** que avise o HelpHS quando o ramal ficar online;
- o Webphone **não pode ser aberto** por sistema externo;
- com o Webphone **já aberto**, o `POST /calls` consegue direcionar o foco para
  a extensão.

Consequência, e é regra: **manter o fluxo manual de preparação do Webphone.**
Não documentar `sessionStorage` nem qualquer sinal local como presença real —
ele registra que alguém **leu uma orientação**, nunca que o ramal está pronto. O
HTTP 424 continua sendo o sinal operacional observado de ramal ou Webphone
indisponível para aquela tentativa. **Não inventar detecção automática de
disponibilidade**: não existe meio honesto de fazê-la hoje.

**Gravação:**

1. `gravar_audio` é configuração **do ramal**.
2. Com gravação habilitada, o `record_url` aparece no `GET /calls` e também em
   payloads de webhook.
3. O `record_url` normalmente fica disponível **imediatamente** após o
   encerramento.
4. **Não há prazo de expiração definido** para a gravação.
5. O link MP3 é **estático** e permite download e reprodução direta.
6. A gravação contém **os dois lados** da conversa.
7. O `GET /calls` aceita filtros por intervalo de datas, ramal e origem/destino.
8. É possível usar identificador próprio em integrações por meio de `metadata`.

⚠️ O item 8 diz que **dá para enviar** identificador próprio. Ele **não** diz
que dá para **filtrar** por ele no servidor — e a nossa medição mostrou o
contrário disso. Ver abaixo.

#### As três âncoras que não servem

Esta é a parte da 2D.1 que mudou o desenho, e cada linha é medição, não leitura
de documentação.

**1. `provider_call_id` NÃO é chave de reconciliação do CDR.** O identificador
que o `POST /calls` devolve na criação **não corresponde** ao campo `id` que o
`GET /calls` devolve depois para a mesma chamada. A correlação exata foi testada
e deu **0 matches**. Buscar o CDR por ele não encontra.

Ele **continua armazenado e continua valendo** pelo que de fato é: o
identificador devolvido no efeito de criação. É a prova de que o fornecedor
aceitou a chamada, é o que sustenta a `CheckConstraint` de `confirmed` e é o que
torna a tentativa idempotente pelo índice único. O que mudou foi a
**descrição** — o comentário da coluna sugeria que servia para localizar a
chamada, e isso agora está medido como falso. Documentação interna sabidamente
errada é pior que ausente: alguém a leria como contrato.

**2. O filtro server-side por `metadata` NÃO é confiável.** Pedir
`metadata.gateway = HelpHS` responde **HTTP 200** e devolve registros que **não
são todos do HelpHS**. Um 200 não é prova de que o filtro filtrou. ⚠️ Nenhuma
reconciliação futura pode assumir que esse filtro restringe o resultado.

**3. Horário não é identidade.** Foi observada diferença sistemática de
**aproximadamente 3 horas** entre `ticket_calls.created_at` e o `started_at`
devolvido pela API4COM. Fica registrado como observação medida e **nada mais**:
não foi investigado nem corrigido de propósito. Mesmo resolvido, horário não
serve como mecanismo definitivo de correlação.

#### A decisão: um identificador nosso, opaco, no `metadata`

Caíram as três âncoras do fornecedor. Sobra o que nós mesmos plantamos:

```json
{ "gateway": "HelpHS", "ticket_call_id": "<UUID interno>" }
```

`ticket_call_id` é **UUID opaco**: sem telefone, sem nome, sem e-mail, sem
número do chamado, sem conteúdo do chamado, **sem PII de espécie nenhuma**. Ele
identifica uma linha do nosso banco e não diz nada sobre quem foi ligado.

A reconciliação futura deve **listar** chamadas, **inspecionar o `metadata`
localmente** e casar `metadata.ticket_call_id` com `ticket_calls.id`. Não pode
depender do filtro server-side por `metadata`, não pode depender de
`provider_call_id` e não pode depender só de horário.

#### Fase 2D.2: o que entrou no código

`api4com.create_call` ganhou um quarto argumento, **obrigatório** e keyword-only:

```python
create_call(*, caller: str, called: str, extension: str, ticket_call_id: uuid.UUID)
```

e o corpo do `POST` passou de `{"gateway": "HelpHS"}` para
`{"gateway": "HelpHS", "ticket_call_id": str(ticket_call_id)}`. O único call
site, em `ligacao.py`, passa `ticket_call_id=tentativa.id`.

O parâmetro é **obrigatório de propósito**: com um call site só, um opcional
criaria a chance de alguém esquecer e a correlação desaparecer sem que teste
nenhum reclamasse.

⚠️ **A porta que a 2A fechou continua fechada.** A 2A proibiu deliberadamente
passar `metadata` para este módulo, porque duas integrações desta conta estão
sem filtro de webhook e o que sai daqui pode chegar a endpoints de outros
sistemas da empresa. A 2D.2 **não** afrouxou isso:

- o `metadata` é montado **exclusivamente** dentro de `api4com.py`;
- **não existe** parâmetro `metadata: dict`, e também **não existe** `**kwargs`;
- o conjunto de chaves é **FECHADO** em `{"gateway", "ticket_call_id"}`, e há
  teste que reprova a chave extra;
- o tipo interno é `uuid.UUID`, e é essa a trava que impede telefone ou e-mail
  de entrarem por descuido de chamador — o `str()` acontece só na montagem do
  JSON.

O `id` já é **durável** quando o fornecedor o recebe: a linha é commitada duas
vezes antes do efeito externo (`pending` e `dispatching`), então o identificador
enviado nunca pode ser apagado por um rollback.

Intocados: os seis estados, o tratamento do HTTP 424, a ausência de retry
automático, o rate limit, o lock do Redis, o `provider_call_id` em si, o schema
público, os routers, o frontend e os logs. **Nenhuma mudança de schema e
nenhuma migration** — `ticket_call_id` é a coluna `id` que já existia.

Provado por **mutação, 6 de 6 detectadas e zero sobreviventes**: remover a
chave, grafá-la em camelCase, enviar o UUID sem `str()`, dar default ao
parâmetro, acrescentar chave de PII ao `metadata`, e mandar `ticket_id` no lugar
de `tentativa.id`.

#### Validação ponta a ponta em produção

**Fase 2D.2 validada ponta a ponta em produção** em 01/10/2026, com uma chamada
controlada feita **depois** do deploy — nenhuma chamada histórica foi reutilizada,
porque a correlação é prospectiva e reaproveitar o passado provaria outra coisa.

| O que foi verificado | Resultado |
|---|---|
| Chamada posterior ao deploy | sim |
| `creation_status` | `confirmed` |
| `provider_http_status` | 200 |
| `provider_call_id` presente | sim |
| `GET /calls` | HTTP 200 |
| CDR localizado por `metadata.ticket_call_id` | **sim** |
| `metadata.gateway` | `HelpHS` |
| `metadata.ticket_call_id` == `ticket_calls.id` | **igualdade exata** |
| `duration` | 9 |
| `hangup_cause` | `NORMAL_CLEARING` |
| `record_url` presente | sim, host `listener.api4com.com` |

O CDR foi achado **sem usar `provider_call_id`** e **sem heurística de horário** —
listando chamadas e inspecionando o `metadata` localmente, que é exatamente o
procedimento que a 2D.1 tinha indicado como o único confiável. Nenhum áudio foi
baixado, o `record_url` não foi aberto, e nenhuma escrita tocou o banco durante a
validação (a consulta correu com `default_transaction_read_only = on`, para que a
garantia fosse do servidor e não da leitura do código).

**O que isto fecha, e que vale como regra daqui para frente:**

- **`metadata.ticket_call_id` é a chave determinística de correlação** de CDR para
  chamadas novas. Determinística, e não heurística: é igualdade de UUID.
- A correlação é **prospectiva**. Chamadas anteriores a este deploy continuam sem
  esse `metadata` do lado do fornecedor, e não há backfill — ver a subseção
  seguinte.
- **`provider_call_id` continua armazenado e continua NÃO sendo chave do CDR.**
  Vale pelo que é: prova de que a criação foi aceita.
- **Horário não é chave.** Serve, no máximo, para separar "antes" de "depois" de
  um deploy.
- **O filtro server-side por `metadata` continua não confiável** — responde 200 e
  traz registros alheios. Quem reconciliar inspeciona localmente.

⚠️ Validada a correlação, **nada sobre gravação foi liberado**. O HelpHS ainda não
baixa, não armazena, não reproduz e não transcreve áudio, e os dois BLOQUEIOS
abaixo continuam de pé.

#### Estado em 09/10/2026: o evento de encerramento em produção, e o ramal 1018

Três itens que a auditoria de 02/10 listava como pendentes saíram da lista. Cada
um com a medição que o tirou de lá.

**A migration está aplicada.** Conferido no contêiner: `alembic current` devolve
`k7f8g9h0i1j2 (head)` e `alembic heads` devolve o mesmo. As quatro colunas do
desfecho — `duration_seconds`, `hangup_cause`, `recording_available`,
`hangup_event_received_at` — existem em produção.

**O endpoint foi implantado e validado em produção.** `POST
/api/v1/integrations/telefonia/call-ended`, exercitado contra o ambiente real:

| O que foi exercitado | Resultado |
|---|---|
| segredo incorreto | **401** |
| segredo correto + `ticket_call_id` inexistente | **404** |
| corpo com `record_url` a mais | **422** |
| autenticação sem segredo configurado | fail-closed, não abre |
| conjunto fechado do corpo (`extra="forbid"`) | recusa campo a mais |
| `record_url` como campo de entrada | **não é aceito** |

Os três códigos são exatamente a separação que o desenho pedia: 401 não distingue
ausente de errado, 404 diz "esse evento não é nosso" em vez de tratá-lo como
reentrega benigna, e 422 torna observável a tentativa de mandar o endereço da
gravação entre serviços.

⚠️ **O que isso NÃO prova.** Nenhum evento real chegou. O que foi validado é o
endpoint: autenticação, contrato e recusa. A entrega de um `channel-hangup`
verdadeiro depende do n8n, que não foi tocado — logo a **integração real segue
NÃO VALIDADA**, e as quatro colunas do desfecho continuam sem nenhuma linha
preenchida em produção.

**O ramal 1018 foi provisionado e medido.** O Gabriel está com
`role = technician`, `status = active` e `api4com_extension = 1018`. Do lado do
fornecedor, `GET /extensions` respondeu **200**, o 1018 foi **encontrado** e
`gravar_audio = 1`.

O objeto da extensão traz campo de senha SIP; **o valor não foi exposto** em
nenhum ponto da medição nem deste registro. E o que já se sabia continua
valendo: o objeto **não** oferece presença nem estado online — saber se o
Webphone está aberto permanece impossível pela API.

**O 1019 da Suelen não foi tocado nesta rodada.** `gravar_audio = 1` segue como
medido em 30/09. A associação pessoa↔ramal é *confirmada operacionalmente* e não
tem prova no código — nem deveria ter: ramal é dado em `users.api4com_extension`,
com índice único, e nunca constante no código. Os números 1018 e 1019 **não
aparecem** em `backend/app/`.

#### ⚠️ A correlação é PROSPECTIVA, e não há backfill

As chamadas criadas antes de a 2D.2 estar em produção já existem **no
fornecedor** com `metadata` sem `ticket_call_id`. Esse metadata é do lado de lá e
não há backfill seguro conhecido para reescrevê-lo. A reconciliação determinística
cobre **apenas** chamadas criadas depois de a instrumentação estar no ar — o
histórico anterior continua sem âncora, e isso é consequência de medir antes de
instrumentar, não defeito do desenho.

#### ⚠️ BLOQUEIO: `record_url` é segredo de acesso ao áudio

Juntando o que o suporte confirmou — áudio **bidirecional**, link **estático**,
**sem expiração definida**, com download direto — o `record_url` é um
**segredo**: quem tem a URL tem a conversa inteira, das duas pessoas, para
sempre.

Portanto a arquitetura futura **não deve**:

- mandar `record_url` ao navegador;
- registrar `record_url` em log;
- exibir URL externa no frontend;
- tratar o fornecedor como camada de autorização do HelpHS.

O caminho desejado, quando houver autorização para construí-lo:

```
API4COM → backend → download controlado → storage privado do HelpHS
        → endpoint autorizado do HelpHS → staff autorizado
```

**Não implementar isso agora.**

#### ⚠️ BLOQUEIO: a decisão de privacidade vem antes da função

**Estado atual observado: a gravação já está habilitada no ramal 1019 hoje.**
Fica registrado como fato, sem tentar resolver o tema jurídico aqui.

Antes de habilitar qualquer reprodução ou transcrição para pessoas, precisa
existir decisão organizacional e de LGPD sobre: finalidade da gravação; base
legal; aviso ou consentimento quando aplicável; quem pode ouvir; quem pode ler
transcrição; retenção do áudio; retenção da transcrição; exclusão; exportação;
auditoria de acesso; dados sensíveis que possam aparecer na conversa; e política
de download e compartilhamento.

Isso **não** é trabalho de engenharia e não se resolve escrevendo código. Ver a
seção **LGPD** deste documento.

#### Gravação de chamadas: o que ficou decidido e o que ainda bloqueia

A auditoria de 01/10/2026 mediu que a política de privacidade aprovada
(PGS-TI-031, revisão 00) **não cobria** gravação de ligação: a seção 6 não tinha
categoria de áudio, a seção 8 não tinha a finalidade, a seção 12 não tinha o
provedor de telefonia e a seção 13 não tinha prazo. A política ganhou uma seção
23 e cinco linhas nas seções existentes — ver `frontend/src/content/politica-privacidade.md`.

⚠️ **A revisão da política NÃO foi incrementada, e isso é deliberado.** Pela
seção 19 do próprio documento, elaborar e controlar versões é do Setor de
Qualidade/SGI e aprovar é da Diretoria. O texto novo está escrito; o cabeçalho
segue em **revisão 00** e a Tabela de Revisão e Aprovação segue intocada. Até que
sejam atualizados, **o documento está internamente inconsistente de propósito** —
o corpo descreve um tratamento que o cabeçalho ainda não versionou.

⚠️ E a consequência operacional é maior que um número de revisão. A seção 15 diz
que nova finalidade ou novo destinatário exigem **novo aceite** no primeiro acesso
seguinte, e a seção 20 exige **comunicação prévia de 15 dias** aos usuários.
Publicar esse texto, portanto, força re-aceite de toda a base. Não é mudança
redacional.

##### A. Decisões fechadas

| Tema | Decisão |
|---|---|
| Finalidade | registro do atendimento; continuidade do suporte; auditoria operacional; apuração de divergências; melhoria da qualidade |
| Acesso | **V1 staff-only**, pela regra de visibilidade do chamado |
| Cliente | **sem acesso** a gravação e sem acesso a transcrição na V1 |
| Download | **V1 sem download** — só reprodução controlada dentro do HelpHS |
| `record_url` | **nunca** ao frontend, **nunca** em log |
| Armazenamento | storage **privado**, endpoint **próprio** autenticado e autorizado por chamado |
| Áudio x transcrição | recursos **separados** para autorização e auditoria |
| IA paga | **fora de escopo** |
| STT futuro | **local ou self-hosted** |
| Logs | sem `record_url`, sem áudio, sem transcrição, sem payload bruto do fornecedor |
| Correlação | `metadata.ticket_call_id`, validada em produção |

⚠️ **O endpoint `/files/{token}` NÃO pode ser reaproveitado para gravação.**
Medido: ele não recebe `current_user` e autoriza por **posse do token**, sem
conferir visibilidade do chamado. Para anexo foi troca aceita; para áudio dos
dois lados de uma conversa é outra classe de risco — link repassado é acesso, e a
URL pode aparecer em log de proxy. Gravação exige caminho novo.

Auditoria de acesso precisará distinguir `recording_played`, `recording_viewed`,
`transcript_viewed`, `recording_deleted`, `transcript_deleted` e
`transcript_reprocessed` — e `recording_downloaded`, se download existir algum
dia. ⚠️ `AuditAction` é **Enum nativo do PostgreSQL** com 10 valores hoje:
acrescentar valor **exige migration**, diferente de `creation_status`, que é
`String` + `CheckConstraint` justamente para evitar isso. Nada disso foi criado
nesta rodada.

##### B. Pendências jurídicas e organizacionais — são elas que bloqueiam

1. **Base legal** aplicável à gravação — do Encarregado. Não escolhida aqui, e
   não se escolhe no código.
2. **Texto final do aviso** ao titular e a forma de apresentá-lo.
3. **Papel jurídico do provedor de telefonia.** ⚠️ Isto não é pendência só do
   futuro: a seção 12 da política enumera infraestrutura, Resend, consulta de
   CNPJ/CEP, provedor de IA, auditores e autoridades — e o provedor de telefonia
   **não estava lá**, embora o telefone do cliente já seja compartilhado com ele
   a cada ligação, com gravação ativa no ramal. A linha nova descreve o
   tratamento sem afirmar enquadramento jurídico; **qualificá-lo formalmente
   como Operador é decisão do Encarregado.**
4. **Contrato / DPA / termos de tratamento** do provedor.
5. **Subcontratados** do provedor.
6. **Retenção definitiva** do áudio e da transcrição.
7. **Eliminação no provedor** — anonimizar no HelpHS não apaga o áudio lá, e o
   fornecedor declarou **não haver prazo de expiração definido**.
8. **Classificação formal** da gravação segundo o PGS-TI-020.
9. **Exportação e exercício de direito** do titular sobre a gravação.

##### C. Proposta ainda NÃO aprovada

> **PROPOSTA — NÃO É REGRA VIGENTE AINDA**
>
> Retenção do áudio: **90 dias**.
>
> Pendente de aprovação organizacional e jurídica. **Não foi publicado na
> política**, e de propósito: a política diz apenas que o prazo será menor que o
> do conteúdo dos chamados e que será definido antes da ativação. Anunciar 90
> dias ao titular antes da aprovação criaria compromisso que ninguém assumiu — e
> que a plataforma hoje não teria como cumprir, porque a rotina de expurgo só
> está prevista para 30/06/2027 (seção 13.2 da política).
>
> A transcrição pode ter prazo próprio. **Não assumir o mesmo número.**

#### O que a API4COM respondeu sobre privacidade da gravação

Respostas do fornecedor obtidas em 09/10/2026. Estão separadas da interpretação
de propósito: a coluna da esquerda é o que **ele** afirmou; o que fazemos com
isso está na seção de decisões, e é nosso.

| Fato confirmado pela API4COM | |
|---|---|
| DPA separado | **não existe** |
| Cobertura contratual | Termos de Uso + Política do fornecedor cobrem **parte** dos pontos |
| Onde o áudio fica | servidores **próprios** da API4COM |
| Localização | **São Paulo, Brasil** |
| Endpoint de exclusão | **não existe** |
| Botão de exclusão no painel | **não existe** |
| Exclusão específica | somente **via suporte**, sujeita a análise técnica e jurídica |
| Link da gravação | **único por chamada** |
| Áudio | **bidirecional** — as falas dos dois participantes |
| `record_url` | disponibilizado **após** o encerramento da chamada |
| HTTP 424 | ramal/Webphone **indisponível** |

🔴 **O item que muda o quadro é a exclusão.** Sem endpoint e sem botão, o HelpHS
**não consegue cumprir sozinho** um pedido de eliminação do titular sobre o
áudio: a eliminação depende de abrir chamado no suporte do fornecedor e de uma
análise que ele conduz. Isso não é detalhe de implementação — é uma limitação de
**direito do titular**, e precisa de decisão de quem responde por isso.

Pela mesma razão, "anonimizar a conta no HelpHS" continua **não** produzindo
efeito no áudio que está lá. Já estava registrado; agora está confirmado pelo
fornecedor que nem existe caminho automatizado para produzir esse efeito.

⚠️ **O que é interpretação NOSSA, e não declaração dele:**

- que `record_url` deve ser tratado como **credencial de acesso ao áudio** — ele
  disse que o link é único por chamada e permite reprodução direta; concluir que
  isso o torna segredo é decisão interna;
- que a ausência de DPA é **lacuna a resolver** — ele disse que não existe, não
  que seja suficiente;
- que o armazenamento no Brasil **dispensa** a análise de transferência
  internacional da seção 10 da política — isso é leitura jurídica, e é do
  Encarregado, não daqui.

#### O que sabemos sobre a Native AI da API4COM — e o que o documento não prova

A ressalva da subseção de medição se confirmou: a transcrição **não aparece** no
`GET /calls`, e isso nunca significou que o produto não existisse. Ele existe, é
um módulo separado, e em 01/10/2026 o suporte confirmou e enviou documentação
técnica. Fica registrado em detalhe porque a decisão de **não usá-lo** (abaixo)
só tem valor se for possível reconstruir o que foi avaliado.

**O que o suporte confirmou:**

- existe documentação técnica para consumir a transcrição nativa;
- a transcrição suporta **português do Brasil** e faz **separação dos
  participantes** da conversa;
- **Cloud Recordings** para AWS/GCP **não tem documentação de integração
  disponível** hoje.

**O que o documento técnico demonstra.** O fluxo muda só no último passo:

```
sem AI:   CRM inicia ligação via API -> API4COM finaliza -> webhook recebe dados da ligação
com AI:   CRM inicia ligação via API -> API4COM finaliza -> webhook recebe dados da ligação + dados de AI
```

A entrega é um **envelope de conector** — campos como `connectorName`, `status`,
`configuration.webhook.url` — que encaminha para uma URL de webhook configurada.
Dentro dele, `data.output` carrega o resultado de AI e `data.rawInput` **preserva
o evento original** `channel-hangup`, com campos `id`, `domain`, `direction`,
`caller`, `called`, `startedAt`, `answeredAt`, `endedAt`, `duration`,
`hangupCause`, `hangupCauseCode`, `recordUrl` e `metadata`.

O documento mostra **dois cenários**, e a diferença entre eles é operacionalmente
importante:

| Cenário | `data.output` |
|---|---|
| chamada **abaixo** da duração configurada | lista **vazia** |
| chamada **igual ou acima** da configurada | lista de objetos `{type, mediaType, format, content}` |

Ou seja: **o webhook pode chegar sem nenhum output de AI**, legitimamente, quando
a chamada não atinge o critério configurado. Quem consumir isso não pode tratar
lista vazia como erro.

⚠️ **O documento usa placeholders, e placeholder não é especificação.** Ele **não**
estabelece: os nomes concretos dos tipos de output; qual output corresponde à
transcrição e qual ao resumo; o formato concreto da separação de participantes; a
estrutura interna do conteúdo; nem ordem garantida entre os outputs. No exemplo,
os dois objetos da lista têm **o mesmo placeholder** de tipo — o documento não
chega a mostrar que eles diferem.

⚠️ **E continua desconhecido**, porque o documento não trata: autenticação do
webhook recebido pelo HelpHS, HMAC, assinatura criptográfica, retries, número de
tentativas, timeout, garantia de entrega, política de reenvio, chave de
idempotência, latência de processamento da AI, comportamento detalhado em falha e
SLA da transcrição.

Uma precisão que importa para não ler garantia onde não há: o exemplo técnico
contém um header relacionado a **API key**, e **o valor foi deliberadamente
omitido** deste registro. Esse header aparece na requisição que chega ao serviço
de conectores **do próprio fornecedor** — não é evidência de como um webhook
entregue ao HelpHS seria autenticado. A pergunta de autenticação segue aberta.

**A rota de correlação que isso abriria — capacidade documentada, não plano.**
Como o `rawInput` preserva o `metadata` enviado na criação da chamada, e como a
Fase 2D.2 passou a enviar `{"gateway": "HelpHS", "ticket_call_id": "<UUID>"}`,
existe caminho técnico plausível de `rawInput` → evento `channel-hangup` →
`metadata.ticket_call_id` → `ticket_calls.id`. Fica registrado como **hipótese
arquitetural**, não como decisão e não como trabalho previsto.

**Custos informados pelo suporte em 01/10/2026** — informação comercial recebida
nessa data, e **não** preço permanente, contratual ou garantido:

| Item | Custo informado |
|---|---|
| Gravação padrão de áudio | incluída; **sem custo adicional informado** para gravar e armazenar na plataforma |
| IA / transcrição por IA | **assinatura separada**: R$ 99,90 por usuário/mês no plano anual, R$ 129,90 no mensal |

**Observação sobre os dois relógios do exemplo.** No payload de exemplo,
`created_at` vem com sufixo `Z` (UTC) enquanto `startedAt`, `answeredAt` e
`endedAt` vêm como texto **sem marcador de fuso**, e a diferença entre os dois
relógios no próprio exemplo é de pouco mais de três horas. Isso é **consistente**
com a diferença de ~3h que medimos entre `ticket_calls.created_at` e o
`started_at` do fornecedor, e torna "campo sem fuso" uma hipótese mais plausível
que "relógio errado". ⚠️ **Não é prova** — os dois campos do exemplo não
descrevem o mesmo instante — e **nada foi investigado nem corrigido**. A regra da
subseção anterior continua valendo integralmente: horário não é identidade.

#### Decisão de negócio: IA paga está FORA DE ESCOPO

**O HelpHS não contratará, não assinará e não pagará serviço de IA para
transcrição.** É decisão de negócio do projeto, não conclusão técnica, e por isso
nenhuma medição a reabre.

Consequências, explícitas para quem for planejar:

- a **Native AI da API4COM está fora de escopo**; não planejar a contratação
  desse módulo e não construir integração que dependa dele;
- a solução paga do fornecedor **não** é o caminho futuro do HelpHS;
- também estão fora: OpenAI API, Google Speech-to-Text, AWS Transcribe e
  **qualquer** serviço de IA pago como solução de transcrição.

⚠️ A Native AI **não foi apagada** deste documento de propósito. Ela existe, o
suporte a confirmou, o documento técnico demonstra o formato, e ela foi
**descartada por custo**. Registrar as três coisas juntas preserva a história
técnica sem que alguém confunda evidência recebida com opção ativa de roadmap —
e evita que a avaliação seja refeita do zero daqui a um ano.

#### Direção futura: transcrição local ou self-hosted

A transcrição futura do HelpHS, se houver, deve ser **local ou self-hosted**:
executada na nossa infraestrutura, **sem assinatura recorrente** de serviço
externo de IA e **sem custo por usuário ou por chamada** para fornecedor de IA.

**Whisper self-hosted é citado como candidato técnico — e nada além disso.** Não
está escolhido. Antes de escolher tecnologia, ainda é preciso **medir**: CPU
disponível; GPU disponível ou não; memória; duração média dos áudios; tamanho
médio dos MP3; concorrência; fila; tempo de processamento; throughput; qualidade
em PT-BR; necessidade de diarização; custo da própria infraestrutura; retenção;
LGPD; isolamento dos arquivos; e estratégia de processamento assíncrono.

Nenhum desses números existe hoje. Escolher a ferramenta antes de medir seria
repetir o erro de método que a Fase 2B já pagou — tratar o que não foi medido
como se estivesse decidido.

#### ⚠️ Diarização não vem de graça na solução própria

O suporte informou que a **Native AI paga** separa os participantes da conversa.
Isso é fato sobre o produto **do fornecedor**, e não se transfere.

Numa solução self-hosted, separação de participantes (*speaker diarization*) é
capacidade **separada**, que precisa ser investigada e medida por conta própria.
**Não prometer diarização na primeira versão sem medição.** A gravação conter os
dois lados da conversa torna a transcrição possível; não torna a atribuição de
falas resolvida.

#### O próximo trabalho técnico — e por que ele não tem número aqui

O passo que abria este roteiro **está feito**: a 2D.2 está integrada e
implantada, a migration `k7f8g9h0i1j2` está aplicada em produção e o endpoint
de encerramento foi validado lá — ver *Estado em 09/10/2026* acima. O que
sobra, em ordem, e cada passo dependendo do anterior:

1. **o n8n passar a rotear 1018/1019 para o HelpHS**, em cópia controlada, e
   um evento REAL chegar ao endpoint — hoje ele responde certo e não recebe
   nada;
2. **decisão organizacional e de LGPD**, agora com um item a mais: o
   fornecedor confirmou que **não há endpoint nem botão de exclusão** da
   gravação, só pedido ao suporte sujeito a análise;
3. **reconciliação de CDR e gravação**;
4. **download seguro do áudio pelo backend**;
5. **storage privado** do HelpHS, com endpoint próprio — e **não** o
   `/files/{token}`, que autoriza por posse do token;
6. **avaliação de STT local ou self-hosted**, com as medições listadas acima;
7. **só depois** implementação de transcrição.

Duas coisas **não entram** nesse roteiro, e é deliberado. A **Native AI da
API4COM** não entra como solução candidata, por decisão de negócio. E o **Cloud
Recordings para AWS/GCP** não entra como dependência, por dois motivos somados:
não há documentação de integração disponível, e a arquitetura pretendida —
download pelo backend para storage próprio — não precisa dele.

Deliberadamente **sem número de fase atribuído**. A numeração `2D.x` não foi
reservada em lugar nenhum deste documento, e batizar a próxima fase sem que o
roadmap a tenha reservado criaria conflito com qualquer uso futuro da mesma
numeração. Quem for abrir a fase escolhe o número no roadmap, não aqui.

### Antivírus (ClamAV) não está no ambiente

O upload de anexo passa por varredura antivírus antes de gravar
(`backend/app/services/antivirus.py`). Como o serviço **não existe no EasyPanel**,
o resultado da varredura vem como `unavailable` e o arquivo é aceito assim mesmo,
marcado como não escaneado (`virus_scanned = false` na tabela `attachments`).

Ou seja: **nenhum anexo enviado hoje é verificado contra vírus**. Nada trava, mas
arquivo malicioso enviado por um cliente entra sem checagem.

Decidido em 05/08/2026 manter assim por ora e revisar depois. Para ligar, basta
subir um serviço `clamav/clamav:latest` e apontar `CLAMAV_HOST`/`CLAMAV_PORT` —
o código já está pronto, não precisa de alteração.

### `tsc --noEmit` no frontend dá falso verde

O `frontend/tsconfig.json` é um *solution file* (`"files": []` + references), então
`npx tsc --noEmit` **termina sem saída mesmo com erros de tipo**. Quem confiar
nele passa direto por erro que derruba o build do EasyPanel.

Para validar de verdade: **`npm run build`** (`tsc -b && vite build`), o mesmo
comando do Dockerfile. Aconteceu em 11/08/2026 — um deploy quebrou com um
import faltando e um conflito de tipos que o `--noEmit` não acusou.

O CI **ainda roda o comando inútil** no passo "TypeScript check"
(`.github/workflows/ci.yml`), mas o risco está neutralizado: o passo de Build,
logo depois, roda o `tsc -b` de verdade e reprova o pipeline. Ou seja, o passo
existe como teatro — trocar por `tsc -b` seria uma linha e evitaria que alguém
leia o verde dele como garantia.

### Cobertura de testes desigual

A cobertura do backend é **concentrada**: alta na média e baixa em módulos
específicos, sendo o `groups.py` o ponto fraco persistente.

O número atual **não fica escrito aqui** — um percentual em documento nasce
certo e vira mentira sozinho, sem ninguém mexer nele. O valor por arquivo sai
do `term-missing` a cada execução (`pytest` a partir de `backend/`), e o CI
reprova abaixo de 80% (`--cov-fail-under=80` no `backend/pyproject.toml`).

### O prazo de resposta não é renovado na reabertura

Ver "Ciclo de encerramento do chamado". A exibição foi corrigida, mas o ciclo
novo continua sem prazo de resposta próprio. O desenho provável é um campo por
ciclo em vez de um por chamado — decisão de produto, não conserto.

### SMTP de produção não está configurado

Sem ele não há confirmação de e-mail nem recuperação de senha em produção.
Duas coisas esperam por isso:

- **ligar `EMAIL_VERIFICATION_ENABLED`** (ver "Acesso");
- **resposta neutra no cadastro.** Hoje o cadastro com e-mail já existente
  devolve `409`, o que permite descobrir quem tem conta. O desenho aprovado é
  responder `201` neutro e mandar um e-mail de "você já tem conta" — e ele
  depende do SMTP existir, senão o usuário legítimo fica sem conta e sem aviso.

O envio em `forgot-password` e no reenvio de confirmação **já sai em segundo
plano**, então o tempo de resposta não vai denunciar quais e-mails existem
quando o SMTP entrar. O cadastro ainda envia inline; quando a resposta neutra
for implementada, o envio precisa ir junto para segundo plano, senão a
neutralidade nasce furada pelo relógio.

### Rate limit de login é um balde único

O `start.sh` sobe o uvicorn sem autorizar proxy nenhum, e o padrão do uvicorn
faz o contador do rate limit enxergar sempre o **IP do proxy** do EasyPanel. Na
prática, `RATE_LIMIT_LOGIN=5/15minutes` vale para o sistema inteiro: cinco
senhas erradas de qualquer pessoa travam o login de todos.

Ligar `FORWARDED_ALLOW_IPS` resolve, **mas só depois de fechar a publicação da
porta 8000**. Com a porta aberta na internet, autorizar cabeçalhos de proxy
deixa qualquer um forjar o `X-Forwarded-For` e furar o limite por completo —
pior do que o balde único. A ordem é: fechar a porta, depois autorizar.

### `PATCH /kb/articles/{id}` com `null` explícito dá 500 — defeito anterior à Helô

**Não foi introduzido pelo trabalho da Helô**, e está escrito aqui para o
próximo a encontrar não achar que foi. O laço que causa o defeito está no
`main` desde o CRUD da Base (`3db616c`, 06/04/2026); a Fase 2 só acrescentou
`helo_pode_ler` à lista de campos que ele atinge, e ele atinge os outros igual.

Todos os campos de `KBArticleUpdate` são `X | None = None`, então a validação
aceita `{"campo": null}`. O `model_dump(exclude_unset=True)` mantém o `null`
explícito — ele foi enviado —, e o laço de `setattr` grava `None` no artigo.
Todas as colunas de `kb_articles` são NOT NULL, e a aplicação não tem tratador
de `IntegrityError`:

| Campo | Onde falha |
|---|---|
| `title` | antes do banco: `slugifica(None)` chama `.lower()` em `None` |
| `content`, `category`, `tags`, `status`, `helo_pode_ler` | no commit: violação de NOT NULL |
| `product_ids` | **não falha**: o `pop` trata `null` como "não enviado" |

Nos dois casos nada é gravado: é erro 500, não dado corrompido. **Lido no
código em 10/09/2026, não medido.** O conserto vale para a rota inteira, não
para `helo_pode_ler` sozinho — recusar `null` explícito no schema, ou
descartar os `None` antes do laço.

### Quatro dos sete produtos não têm manual técnico

> **Superado em parte em 15/09/2026.** O escopo mudou: os sete aparelhos
> ganham manual técnico novo, escrito pela assistência técnica, e a Helô fica
> em `HELO_MODO=triagem` até os sete estarem publicados — ver "O modo da Helô".
> O "ela saúda, o cliente responde, ela escala" abaixo vale só no modo
> `completa`; em triagem a resposta do cliente recebe o encerramento.

Constatado em 09/09/2026, ao rodar as primeiras buscas de verdade. **É decisão
de escopo do cliente, não pendência de código** — fica registrado para ninguém
tratar como defeito nem "consertar" publicando a ficha comercial na Base. A
tabela é do acervo de manuais de 09/09; desde 10/09 só os três manuais técnicos
entram, como artigo.

| Produto | Manual técnico | Ficha comercial |
|---|---|---|
| Titan | 15 trechos | — |
| Phoebus | 18 trechos | — |
| iBlow 10 Pro | 12 trechos | 8 trechos |
| Deimos | **nenhum** | 6 trechos |
| EBS-010 | **nenhum** | 5 trechos |
| Mark X | **nenhum** | 6 trechos |
| Mercury | **nenhum** | 4 trechos |

Desde 10/09 a base é a Base de Conhecimento, e ficha comercial não entra nela:
tem preço e promessa de venda, e é justamente o que não pode virar procedimento
técnico. Então, para um chamado dos quatro últimos, a base vem vazia **em todo
turno** — a menos que exista artigo publicado sem produto vinculado que
responda: ela saúda, o cliente responde, ela escala. É o comportamento correto.
O efeito prático é que a Helô só ajuda de fato em três dos sete aparelhos até
existir manual dos outros.

### Duas contradições nos manuais esperam decisão do suporte técnico

Levantadas em 08/09/2026, ao preparar a base da Helô (Fase 2). **Não são
decisão de código:** ninguém no desenvolvimento sabe qual dos números está
certo, e escolher no chute seria escolher por ela.

Por que importa: busca vetorial não resolve contradição. Ela traz os dois
trechos e o modelo escolhe um, ou mistura — e a Helô responde **com a fonte
citada**, que é pior do que responder sem fonte, porque parece conferível.

| Contradição | O que a documentação diz |
|---|---|
| **Titan: memória e autonomia** | "Memória: até 8.000 testes" e "Autonomia: até 8.000 testes por carga", num aparelho com bateria Ni-MH de 400 mAh. O segundo número parece cópia do primeiro — uma bateria dessas dificilmente sustenta 8.000 sopros por carga. Enquanto não houver resposta, a Helô pode prometer autonomia que o aparelho não tem. |
| **Canal de contato oficial** | Três telefones — (11) 4007-1507, (81) 9 9118-9612, (81) 98177-1177 — e dois e-mails, `cs@` e `sac@`. Não há como saber qual é o canal para o cliente sem perguntar. |

**As outras contradições do corpus não precisam de decisão**, e vale registrar
por quê para ninguém reabrir: todas elas são ficha comercial contra manual
técnico — o aplicativo do iBlow10 Pro (Health App na ficha, i-SOBER no
manual), os dois aplicativos do Deimos, o tempo de análise do iBlow10 Pro
(5 s na ficha, 2 s no manual). Como as fichas comerciais ficam **fora da busca
técnica** por decisão da Fase 2, esses pares nunca chegam juntos à Helô. Se um
dia existir uma Helô comercial, elas voltam a valer.

## `backend/scripts/` vai para a imagem de propósito

O `.dockerignore` exclui `tests/` e **não** exclui `scripts/`. Isso não é
descuido: os scripts avulsos são operados **pelo terminal do container**, e é lá
que eles precisam existir.

É o caso do `redefine_senha.py` quando alguém perde a senha e o SMTP de produção
ainda não entrega o "Esqueci minha senha"; do `desliga_mfa.py` quando some o
celular com o segundo fator; do `diagnostico_empresa_aparelho.py` antes de uma
migration que cria índice único. Nenhum deles roda no boot, nenhum é importado
por módulo de `app/` — mas todos são rodados contra o banco real, e o terminal
do container é o único lugar onde as credenciais de produção já estão no
ambiente.

Tirá-los da imagem trocaria isso por copiar script e credencial para uma máquina
de quem administra, na hora do incidente. Pior em todo sentido.

### O que isso obriga

**Estar na imagem não é estar no caminho de execução, e a diferença importa na
hora de classificar um alerta.** Nenhum script é alcançável por requisição: não
há rota, não há import a partir de `app/`, e o `start.sh` não os toca. Um alerta
de análise estática em `scripts/` é sempre sobre o que acontece quando *uma
pessoa* roda aquilo à mão.

O que não muda é a régua do conteúdo: **script que vai à imagem é código que
chega a produção**, então nada de segredo escrito, nada de valor de exemplo que
alguém possa copiar, e nada de saída que revele credencial. Foi o que motivou o
`testa_smtp.py` a trocar a máscara parcial — que imprimia os 6 primeiros e os 4
últimos caracteres da chave — por uma impressão digital que não revela caractere
nenhum. Máscara pela metade continua sendo vazamento, e o mais enganoso é que a
saída *parece* segura.
