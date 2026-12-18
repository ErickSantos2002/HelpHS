# Changelog — HelpHS (repositório)

Changelog técnico, para desenvolvedores. O changelog do **produto** — o que o
cliente final vê dentro do sistema — vive em
`frontend/src/data/changelog.ts` e é mantido pela skill
`help-changelog-update`; este arquivo não o substitui.

Formato inspirado em [Keep a Changelog](https://keepachangelog.com/pt-BR/).
Datas em DD/MM/AAAA.

## [Não publicado]

Trabalho que ainda **não** entrou numa versão do produto. Desde a v1.26.0
a produção sobe da `main` inteira: o que está na `main` e ainda não foi
implantado entra aqui, e sai daqui na próxima versão.

Nada por enquanto.

### Pendente

- **PR #13 — o socket recusa o anexo em vez de descartá-lo.** Aberta, **não
  mergeada**. Até entrar, um `library_file_id` mandado pelo WebSocket segue
  sumindo em silêncio; não morde hoje porque a tela não manda anexo por ali.

## [v1.27.1] — 18/12/2026

Ajustes visuais pedidos pelo Welton com prints da produção: conversa do
chamado, cartão do quadro e o modal de solicitações de vínculo. Sem migration.

### Conversa do chamado (`07e1398`)

- `lib/nome.ts`: `nomeCurto` (primeiro + segundo nome, pulando da/das/de/do/dos/e;
  "Usuário Anonimizado …" fica inteiro) e `primeiroNome`. O nome completo vai
  no `title`.
- O `space-y-0` da lista zerava as margens dos itens e colava os avisos de
  anexo; a lista passa a `space-y-3`.
- A hora sai do rodapé da bolha e vai para o cabeçalho; a coluna da bolha é um
  item flex com `max-w-[75%]`, então a largura é a maior entre cabeçalho e texto.

### Modal e Selector (`07e1398`, `0933ed2`)

- `Modal`: o conteúdo ganha padding embaixo (`pb-4 sm:pb-6`); o `ModalFooter`
  compensa com margem negativa.
- `Selector` `variant="form"`: o painel passa a abrir num portal com
  `position: fixed` (antes `absolute`, cortado pelo overflow do modal), abre
  para cima quando falta espaço embaixo e se reposiciona no scroll.
- Escape com a lista aberta fechava a modal junto (a Modal escuta no
  `document`). O Selector agora para a propagação, inclusive a nativa.
  Defeito anterior a esta versão.

### Nome de quem abriu no cartão (`6398fc4`)

- `TicketListItemResponse` (subclasse de `TicketResponse`, só na listagem)
  com `creator_name`, vindo da mesma consulta de nomes do responsável.
- O cartão mostra "HS-2026-00XX · Primeiro nome".

## [v1.27.0] — 18/12/2026

Base de Conhecimento como fonte da Helô e do cliente: os manuais dos aparelhos
viram artigos publicados, cada um com o PDF original para visualizar e baixar.
Os horários e a verificação estão em "Registro de implantações — 18/12/2026".

### Helô sem redação de senha (`309f353`)

- As senhas dos manuais são públicas (decisão do Welton, 18/12/2026) e a Helô
  passa a informá-las. Saem as três travas: a redação em `helo_texto.py`
  (`redige`, `suspeitas`, `confere_redacao`), o detector que recusava indexar
  artigo com senha (`CredencialNaoRedigidaError`) e a marca que fazia a Helô
  escalar.
- Migration `v0s1e2n3h4a5`: remove `helo_chunks.exige_credencial_admin`. O
  downgrade recria a coluna com `server_default false`; o valor não tem o que
  restaurar, porque a reindexação recalcula os trechos.
- Prompt: a lista de escalada passa a ter calibração (certificado, gás,
  RBC/INMETRO), envio do aparelho, conserto, defeito, garantia, RMA, troca,
  devolução, nota fiscal, preço, orçamento e prazo. A Helô não informa endereço
  da empresa nem como enviar o aparelho.
- Sai o `scripts/importa_manuais_para_kb.py` (e o teste dele): a carga passa a
  ser pela API, pelos mesmos endpoints da tela.

### Manual em PDF no artigo (`a1d5265`)

- Migration `w1m2a3n4u5a6`: `kb_articles.library_file_id`, FK para
  `library_files.id` com `ON DELETE SET NULL`.
- A API só aceita arquivo da Biblioteca aberto para o cliente (422 para interno
  ou inexistente). Um manual fechado depois some do artigo para o cliente e
  continua visível para a equipe.
- No front, o card "Manual em PDF" com Visualizar e Baixar; o link é pedido na
  hora do clique. O formulário do artigo ganha o campo "Manual em PDF".

### Criar artigo com produto dava 500 (`30b9ac2`)

- Defeito anterior a esta versão, também na produção. A consulta dos produtos
  dava autoflush, o artigo novo virava persistente sem a coleção carregada, e a
  atribuição tentava carregá-la de forma síncrona (`MissingGreenlet`). A coleção
  agora nasce vazia no construtor. Teste novo contra PostgreSQL de verdade
  (`test_kb_postgres.py`), que falha sem a correção.

### Artigo formatado e tela cheia (`bbcbc5d`)

- O `@tailwindcss/typography` nunca tinha sido instalado: as classes `prose-*`
  não geravam CSS e o corpo dos artigos saía sem estilo. Entra o plugin, com as
  cores apontadas para os tokens de texto (que já trocam de tema), sem
  `prose-invert`.
- `ArtigoMarkdown`: um componente para o corpo do artigo, usado na página, na
  tela cheia e na prévia do editor.
- Botão de tela cheia no canto do artigo (Modal `3xl`, `max-w-5xl`). O ícone
  `expand` entra como emenda E25 do pacote de ícones.

## [v1.26.0] — 17/12/2026

Primeira versão publicada a partir da `main` inteira. Os horários, a
verificação e o mutirão de vínculo estão em "Registro de implantações —
17/12/2026". Reúne o que estava em *[Não publicado]*: parte já estava em
produção antes, por releases montadas com cherry-pick, e o quadro abaixo diz
o quê. Os itens antigos de setembro e outubro foram redistribuídos para a
[v1.15.0], a [v1.18.0] e a [v1.22.0]; onde a prova é só de piso ("no mais
tardar"), a própria entrada diz.

### O que já estava no ar antes da v1.26.0

Quadro feito na manhã de 17/12/2026, antes do deploy: diz o que de cada
seção abaixo já estava em produção e o que só chegou com a v1.26.0.

Conferência feita pelo git, contra o estado registrado ao fim de 16/12/2026
(ver "Registro de implantações" abaixo): API `bcd5f80` e frontend
`release/v1.25.2` (`574e0d1`). As seções seguem onde estavam; este quadro só
diz a situação de cada uma, para não atribuir item a versão errada.

- **Backend:** `backend/app` e `backend/alembic` da `main` são idênticos aos
  de `bcd5f80`. Toda parte de backend listada aqui está no ar.
- **Frontend:** as releases foram compostas por cherry-pick, sem a `main`.
  Um item conta como publicado só se o código dele está em `release/v1.25.2`.

| Seção | Backend | Frontend |
|---|---|---|
| ECE-01, equipamento por empresa | no ar (16/12), flag **desligada** | **não publicado** |
| INC-01, categoria "Outro" | no ar (filtro: OPS-FIX-01, 16/12) | no ar (v1.23.2) |
| RS-03 e RS-04, redefinição de senha | no ar | no ar (v1.24.1) |
| F1-B-04a, histórico do chat | no ar | — (só backend) |
| F1-B-03b, dashboards e relatórios por período | — | **não publicado** |
| F1-B-03a, relatórios por período | no ar | — (só backend) |
| F1-B-02, erros de validação | no ar | **parcial**: `apiError.ts` no ar desde a v1.23.2; `ErrorBoundary` e os ajustes de tela não |
| F1-B-01, senha errada não recarrega o login | — | **não publicado** (`services/api.ts`) |
| Aceite obrigatório da Política | no ar, **inerte** (`LGPD_EXIGE_REACEITE=false`) | — |
| F1-A, hierarquia de contas | no ar | no ar (PR #98) |
| Dependências do frontend (PRs #95 e #99) | — | no ar |
| Anexos do chamado | no ar | no ar (PR #86) |
| Foto de perfil: remoção pelo administrador | no ar | no ar (PR #91) |
| Foto dos participantes, Fase 3B | no ar | no ar (PR #94) |

Também estão na `main` sem seção própria aqui, com o backend no ar e a tela
**não publicada**: F1-C-01a (download de relatórios), F1-D1 (exclusão segura
de grupos e empresas) e as telas da ECE-01 em Produtos, Grupos, Equipamentos e
Onboarding. A F2-A1 e a SEC-12 são só de backend e estão no ar.

As seções antigas mais abaixo (Infraestrutura, Alterado, Adicionado...) ficam
fora deste quadro: foram redistribuídas em 17/12/2026 entre a [v1.15.0], a
[v1.18.0] e a [v1.22.0].

### Solicitações de vínculo, série obrigatória e primeiro acesso (17/12/2026)

Feito e testado na homologação (`erick-homo`, banco clonado da produção) no
mesmo dia. Sem migration.

- **Solicitações de vínculo de empresa** (`081fa72`, `cad76ff`):
  - o cliente continua só *declarando* a empresa no onboarding. O CNPJ
    autodeclarado não dá acesso a nada, e o vínculo segue sendo decisão da
    equipe;
  - ao concluir o onboarding sem empresa, administrador e técnico recebem
    notificação in-app (sem e-mail) que leva a Grupos › Solicitações
    (`/grupos?solicitacoes=1`). O clique segue `data.rota`, aceito só como
    caminho interno (`lib/destinoDaNotificacao.ts`);
  - "Grupos" no menu e o botão da aba mostram quantos clientes esperam vínculo
    (`GET /companies/suggestions/count`). O número se atualiza a cada 30 s, ao
    voltar à aba e logo depois de cada vínculo;
  - as sugestões trazem `existing_companies`, as empresas já cadastradas com o
    mesmo CNPJ. "Vincular" usa o novo
    `POST /groups/{g}/companies/{c}/link-suggested`, que recusa cliente com
    outro CNPJ, já vinculado ou inativo. Sem empresa, "Cadastrar e vincular"
    cria pelo `from-suggestion` no grupo escolhido;
  - a lista põe no topo as solicitações que já têm empresa e tem busca por
    empresa, CNPJ (com ou sem pontuação) ou cliente;
  - quando a exclusão de grupo ou empresa é recusada, o motivo aparece dentro
    do diálogo, em vez de um toast com o diálogo ainda aberto.
- **Número de série obrigatório para o cliente** (`d8584a6`, `39eeaa6`):
  - `POST /equipment/my` responde 422 sem série. O `PATCH` recusa apagar a
    série, mas ainda edita aparelho antigo sem série quando ela não vem. A
    equipe continua cadastrando sem série (inventário antigo);
  - a checagem de (produto, série) passa a comparar a série normalizada:
    caixa alta, sem espaços nas pontas e sem `-`, espaço, `.`, `/` e `_`, com
    `replace` encadeado, portável para o SQLite dos testes. A série é gravada
    como foi digitada. O índice único exato `uq_equipments_product_serial`
    continua como rede de segurança;
  - `limit(1)`: duas grafias legadas do mesmo aparelho resultam em 409, não
    em 500. Série só de separadores conta como vazia.
- **Cadastro e primeiro acesso** (`f7765a9`):
  - o telefone ganha asterisco quando o perfil é cliente;
  - o equipamento preenchido e não adicionado no onboarding não se perde mais
    ("Adicionar e continuar");
  - "Abrir primeiro chamado" leva à tela de novo chamado;
  - o seletor de empresa em Produtos lista as empresas ao abrir.
- Regras de negócio em `docs/decisoes-e-regras.md` ("Número de série é único
  por produto").

### Correções de 17/12/2026

- **USER-LASTLOGIN-01:** `users.last_login` passa a ser gravado quando a
  sessão é emitida (`_emitir_sessao`), na mesma transação da auditoria do
  login, com e sem segundo fator. O desafio do MFA não grava. A coluna existia
  desde o schema inicial e nunca era preenchida. Sem migration.
- **AUTH-AUTOFILL-01:** no modal "Novo usuário", a senha ganha
  `autocomplete="new-password"` e o e-mail `autocomplete="off"`. O gerenciador
  de senhas deixa de preencher o modal com a credencial de quem está logado.
- **Versão na `main`:** `frontend/src/data/changelog.ts` recebe da
  `release/v1.25.2` as entradas v1.23.1 a v1.25.2 e o `APP_VERSION` v1.25.2, e
  o `__version__` do backend acompanha (1.25.2), como exige
  `test_a_versao_do_backend_acompanha_a_versao_do_produto`. Antes, um build da
  `main` mostraria v1.23.0, uma versão mais antiga que a que está no ar.

### Equipamento por empresa — entra desligado (ECE-01, 26/11/2026)

> **Backend implantado em 16/12/2026** (`bcd5f80`, Alembic `u9m8e7r6g5e4`),
> com `EQUIPAMENTO_POR_EMPRESA` **desligada**. Ver "Registro de implantações
> — 09/12 e 16/12/2026". A flag continua desligada, e os itens pendentes abaixo
> continuam valendo.

O equipamento passa a ter uma **empresa**, além do responsável. Com
`EQUIPAMENTO_POR_EMPRESA` ligada, clientes da mesma empresa enxergam e usam em
chamados os equipamentos uns dos outros; editar e excluir continua sendo do
responsável e da equipe. **A flag nasce `false` e este pacote não a liga.**
**Uma migration, aditiva** (`o1j2k3l4m5n6`), sem preenchimento de histórico.
Regras em `docs/decisoes-e-regras.md`, seção "Consultas da equipe: Equipamentos
e Empresas".

⚠️ **Rollback:** o `downgrade` da `o1j2k3l4m5n6` **aborta** se houver
equipamento com empresa ou com a marca "sem empresa por decisão". Uma imagem
sem o arquivo desta migration não sobe num banco que já passou por ela (o
`start.sh` roda `alembic upgrade head`). Reverter a imagem não desfaz a
migration.

**Adicionado**

- `equipments.company_id` (FK `ON DELETE RESTRICT`) e
  `sem_empresa_por_decisao`. A equipe classifica o equipamento: omitir não
  altera, um id atribui, `null` explícito marca "sem empresa por decisão".
- Com a flag ligada, `/equipment/my` devolve os próprios e os da empresa, com
  `is_mine`; um chamado só aceita equipamentos todos da mesma empresa, ou todos
  sem empresa.
- Consulta da equipe mostra a empresa do equipamento e a do responsável,
  aponta divergência e ganha o filtro "Sem empresa".
- `GET .../companies/{id}` traz, por cliente, `company_equipment_count`; a
  confirmação de "Desvincular cliente" avisa quantos equipamentos ficam na
  empresa. A operação não muda.
- Scripts avulsos, nunca executados em dados reais:
  `preenche_empresa_do_equipamento.py` (confere por padrão; só escreve com
  `--aplicar`) e `funde_empresas_duplicadas.py`.
- E2E isolados da ECE-01 (`suite: ece01` no `e2e.yml`), nas duas configurações
  da flag.

**Muda com a flag DESLIGADA, assim que o backend for implantado**

- A empresa passa a ser gravada no equipamento em todo cadastro e quando a
  equipe vincula um cliente a uma empresa; cada gravação fica em `audit_logs`.
- Empresa com equipamento vinculado não pode mais ser excluída: HTTP 409, com a
  contagem e a indicação de que ela é pela empresa do equipamento.
- O filtro "Empresa" e o contador da tela de Empresas **continuam** pela
  empresa do responsável (decisão de 25/11/2026, registrada na documentação).

**Pendente (não incluído):** ligar a flag; preencher o histórico; ensaio das
migrations em PostgreSQL 17; referência de recuperação que conheça a
`o1j2k3l4m5n6`.

### Categoria "Outro" e erro ao abrir chamado (INC-01, frontend v1.23.2, PUBLICADA em 30/11/2026 às 16:38:45 -03)

Hotfix só de frontend (TaskHS #2734). **Sem migration**, sem variável nova,
sem mudança de contrato, de permissão nem de backend.

**O defeito**

- O PR #28 tirou `other` do enum `TicketCategory` em 18/09/2026, e a API
  passou a responder 422 a ele. O front continuou oferecendo "Outro".
- O `catch {}` vazio de `TicketFormPage.submitForm` trocava o 422 por "Erro
  ao salvar o chamado. Tente novamente.", e a nova tentativa falhava igual.

**Corrigido**

- "Outro" sai de `lib/categoria.ts`, e o `TicketFilters` deriva a lista dela.
- O 422 de campo volta ao formulário com o campo marcado e os dados
  preservados (`lib/errosDeCampo.ts`).
- Qualquer outro erro mostra só o motivo seguro da API: `pareceInterno`
  barra traceback, SQL, quadro de pilha, HTML, URL de conexão e IP.
- **Prevenção:** `backend/tests/test_categoria_contrato_front.py` compara a
  lista do front com o enum no CI.

**Integração na main**

- Commit `9f707223da40e324d5fcd97cabb007658346fe26` (30/11/2026): squash
  local dos 3 commits do PR #122, pelo fluxo Git local, com 12 arquivos.
- O PR #122 foi **fechado administrativamente**, sem merge pelo GitHub: o
  squash local gera um SHA diferente do head original, e o conteúdo dos 12
  arquivos é equivalente.
- Sobre `9f70722`: CI (run 46479774690) e CodeQL (run 46479774599)
  aprovados. O GitGuardian não rodou nesse commit; ele aprovou o PR #122.

**Publicação (só o frontend `helphs-sistema`, EasyPanel, deploy manual)**

- **De onde:** o front publicado vem da branch `release/v1.23.2`, **não da
  main**. Ela é a v1.23.1 mais:
  - os mesmos 12 arquivos;
  - o `lib/apiError.ts` da main (F1-B-02), com o teste dele;
  - a entrada v1.23.2 do changelog do app.

  Na main, o changelog do app ainda termina na v1.23.0.
- **Quando:** 30/11/2026, build Success às 16:38:45 -03 (19:38:45 GMT), em 57
  segundos. Foi um salvamento (Ramo `release/v1.23.1` → `release/v1.23.2`) e
  uma implantação.
- **SHA implantado:** `4d9839e4892a5a1ad85b6576b0fc4e27590c675a`, com o
  bundle `index-45ZewZjc.js`. A URL da API embutida não mudou.
- **Commits que não foram implantados:** o commit documental que registra
  esta publicação e o `9f70722` da main.
- **Validação visual aprovada:**
  - "v1.23.2" no rodapé;
  - 7 categorias, com "Geral" e sem "Outro";
  - o formulário de chamado percorrido até a revisão, **sem envio**;
  - nenhum erro no console.
- **Não tocado:** a API (`main` `94e2037`, banco em `n0i1j2k3l4m5`) e o
  `helphs-embedding`, sem nenhuma implantação nova. O auto-deploy segue
  desligado.

**Pendente**

- A comprovação de um chamado real aberto e gravado pelo formulário novo em
  produção. A validação visual não comprova persistência. O INC-01 **não**
  está encerrado.

**Riscos residuais e demandas independentes (nenhum incluído aqui)**

- **minimatch:** **não corrigido**. O aceite temporário vale até a
  reavaliação de 03/12/2026.
- **PR #123:** filtros `?category=` inválidos seguem dando HTTP 500 até ele
  entrar.
- **TaskHS #2740:** o filtro `priority`.
- **Mensagens HTTP 5xx:** o endurecimento é uma frente separada.
- **PR #117 (ECE-01):** a integração sobre `9f70722` está pendente.
- **Chamados antigos gravados com `other`:** se existirem, não foram
  verificados.

### Redefinição de senha: a tela não afirma mais o envio, e o log registra a gravação (RS-03 e RS-04, 23/11/2026)

> **Frontend implantado em 16/12/2026 na v1.24.1.** Ver "Registro de
> implantações — 09/12 e 16/12/2026".

Resultado da auditoria "pedi a redefinição e o e-mail não chegou" (19 a
23/11/2026). **Sem migration, sem variável nova, sem mudança na resposta da
API.** Regras em `docs/decisoes-e-regras.md`, seção "Acesso: confirmação de
e-mail e recuperação de senha".

**Corrigido**

- **Tela "Esqueci minha senha".** Depois do pedido, a tela dizia "Enviamos as
  instruções para o seu e-mail. O link vale por 1 hora" mesmo quando nenhum
  e-mail saía (conta inexistente, desativada ou e-mail diferente do
  cadastro). Agora diz que as instruções chegam **se houver uma conta ativa
  com aquele e-mail**, e orienta a conferir o spam, o e-mail do cadastro e,
  se preciso, falar com o suporte. Não cita mais prazo nem repete o endereço.
  O formulário também deixou de prometer link: o subtítulo pede "o e-mail
  associado à sua conta" e o botão virou "Solicitar redefinição". O texto de
  ajuda ganhou contraste (7:1) e "Tentar com outro e-mail" ganhou área de
  toque de 44 px e foco visível.
- **Log da gravação na fila de e-mail (backend).** O registro "queued" saía
  antes de qualquer gravação e uma falha ao gravar não tinha linha própria.
  Passam a existir três linhas ligadas por um identificador do pedido:
  agendado, gravado (só depois do commit) e falha ao gravar (com a classe do
  erro). Nenhuma leva e-mail, `user_id`, token ou SQL. Vale também para o
  reenvio da confirmação de cadastro.

**Não mudou:** a gravação continua em segundo plano, depois da resposta, e a
resposta continua igual para conta existente e inexistente.

**Pendente (não incluído):** RS-02 — recusar o pedido quando o worker da fila
está desligado por configuração; e a alternativa D — expor falhas de gravação
no health.

### Histórico do chat, envio idempotente e fechamentos do WebSocket — backend (F1-B-04a, 30/10 e 03/11/2026)

Auditoria Geral: parte de backend do FUN-30 e do FUN-32, o FUN-31 e a decisão
D4 (envio idempotente). **Uma migration, aditiva** (`m9h0i1j2k3l4`), sem
variável nova. Regras em `docs/decisoes-e-regras.md`, seções "Histórico do
chat" e "Envio idempotente no chat".

⚠️ **Rollback:** uma imagem sem o arquivo desta migration não sobe depois dela
(o `start.sh` roda `alembic upgrade head`, e a revision é desconhecida). O
rollback preferencial preserva esquema e dados: imagem de reversão com o código
anterior **e** a revision `m9h0i1j2k3l4`. Downgrade não é o padrão e depende de
autorização específica. Backup e restauração são planejados antes do deploy.

⚠️ **Sem garantia de entrega de todas as mensagens:** `created_at` pode
anteceder o commit, e uma mensagem gravada depois com horário antigo pode não
ser encontrada pela paginação. Pendência técnica registrada; a B-04b testa o
cenário e traz recomendação antes de qualquer deploy do chat.

- **Arquivo da biblioteca não derruba mais o histórico.** `GET
  /tickets/{id}/messages` respondia 500 (`MissingGreenlet`) em qualquer
  conversa com uma mensagem com arquivo, e a tela mostrava "histórico não
  carregou" para a conversa inteira. O arquivo agora vem carregado na consulta.
- **O histórico abre nas 100 mensagens mais recentes**, em ordem cronológica,
  com `has_more` e `next_before`; `before=<cursor>` traz as anteriores. A ordem
  é `(created_at, id)`, sem repetir nem pular na fronteira entre páginas.
  ⚠️ **Mudança de comportamento:** sem parâmetros, a resposta deixa de vir "do
  começo da conversa". Quem precisa da ordem antiga manda `offset` (mesmo
  `offset=0`) e recebe o contrato anterior, 50 por página. A tela atual, que
  pede só `limit=100`, passa a mostrar as 100 mais recentes assim que este
  backend subir.
- **Cursor inválido, cursor de outro chamado ou `before` junto com `offset`
  dão 422.** Chamado alheio continua com o mesmo 404 de inexistente, com ou sem
  cursor: a autorização vem antes do cursor.
- **A mensagem com arquivo chega pelo tempo real com o arquivo** (FUN-31): o
  quadro do WebSocket leva os campos `library_file_*`.
- **Arquivo que voltou a ser interno some para o cliente:** nome, tipo, tamanho
  e id saem nulos e `library_file_unavailable` vem `true`. A equipe continua
  vendo tudo. Campo novo, com default `false`.
- **4001 e 4004 chegam ao navegador:** o WebSocket aceita a conexão e só então
  fecha, como já fazia com o 4428. Antes o navegador via 1006, sem código, e a
  tela reconectava a cada 3 s, para sempre. Chamado excluído com a sala aberta
  também fecha com 4004.
- **O WebSocket usa a mesma regra de visibilidade do REST**
  (`_get_ticket_visivel`), em vez de uma cópia dela.
- **Envio idempotente (D4).** `POST /tickets/{id}/messages` e o WebSocket
  aceitam um `client_message_id` (UUID) opcional. Reenviar a mesma mensagem com
  a mesma chave devolve a que já foi gravada: 200 em vez de 201 no POST, e no
  socket um quadro `ack` com `duplicate: true` só para quem reenviou. Não grava
  de novo, não avisa ninguém de novo, não chama a Helô de novo, não muda o
  status de novo e não transmite de novo para a sala. A mesma chave com outro
  conteúdo dá 409 (no socket, erro `client_message_id_conflict`). A garantia é
  um índice único parcial em `(ticket_id, sender_id, client_message_id)`; a
  mensagem é gravada antes de qualquer efeito, e um reenvio simultâneo espera
  nesse índice. Sem chave, nada muda. As respostas e os quadros passam a trazer
  `client_message_id` (nulo para quem não mandou e para mensagens antigas), e
  o socket manda `ack` também na criação, para quem mandou chave.
- Testes contra PostgreSQL de verdade em `test_chat_historico_postgres.py` e
  `test_chat_idempotencia_postgres.py`, incluindo a caracterização do commit
  tardio (`created_at` é carimbado antes do commit, e uma mensagem pode cair
  atrás de um cursor já usado — a D4 não muda isso) e corridas determinísticas
  em que o teste só solta o primeiro envio depois de ver o segundo parado no
  índice.

### Dashboards e Relatórios por período de calendário — frontend (F1-B-03b, 30/10/2026)

Auditoria Geral, achados FUN-10 a FUN-13 e a parte de tela do FUN-16. Usa o
contrato da F1-B-03a (precisa dela implantada antes). **Sem mudança no
backend**, sem migration, sem variável nova. Regras em
`docs/decisoes-e-regras.md`, seção "Períodos e indicadores na tela".

- **Os mesmos sete períodos nas três telas** (dashboard do admin, do técnico e
  Relatórios): Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, Este mês, Mês
  passado e Personalizado. Cada um vira `start_date`/`end_date` no calendário
  de Recife; "Ontem" deixa de ser 48 h e "Mês passado" deixa de ser 60 dias.
  Os Relatórios perdem "Últimos 14 dias" e "Últimos 90 dias" (cobertos pelo
  Personalizado).
- **Personalizado manda as datas de verdade** para todos os blocos, inclusive
  os de técnico e a exportação, e é validado antes de pedir.
- **Cada bloco falha sozinho**, com o motivo da API e "Tentar de novo"; o
  seletor de período fica sempre à vista. Falha não vira zero nem SLA de 100%,
  resposta atrasada não sobrescreve o período atual e números do período
  anterior saem da tela enquanto o novo carrega.
- **SLA sem chamado no período é "—"**, não 100% (D3). Os indicadores do topo do
  dashboard do admin aparecem como acumulados desde o início (D4).
- **Comparação:** a tela diz com que dias a variação foi comparada, e em "Hoje"
  avisa que o dia de hoje até agora é comparado com o dia de ontem inteiro.
- **Personalizado inválido não fica "carregando":** os blocos do período dizem
  "Aguardando um período válido — corrija as datas acima." em vez de girar
  para sempre, e voltam a carregar quando as datas são corrigidas.
- **O filtro de técnico do dashboard do admin não some** ao carregar, ao falhar,
  com o intervalo inválido ou com a lista vazia: fica desabilitado enquanto a
  lista não está pronta e mantém o técnico escolhido.
- **Ajustes de tela:** os quatro rótulos do gráfico "Conformidade SLA por
  prioridade" aparecem (inclinados); "Personalizado" aparece inteiro no menu
  de período; "Fechar" do detalhe do técnico não quebra em duas linhas.

### Relatórios por período de calendário, no fuso de Recife — backend (F1-B-03a, 29/10/2026)

Auditoria Geral, achados FUN-10, FUN-11 (parte da API), FUN-16 e FUN-51.
**Sem migration** e sem variável nova. Contrato completo em
`docs/decisoes-e-regras.md`, seção "Contrato dos períodos dos relatórios".
A tela (B-03b) ainda não usa as datas: o front no ar continua funcionando como
antes, e "Hoje"/"Ontem" deixam de dar erro.

- **"Hoje" e "Ontem" deixam de responder 422** nos relatórios por técnico:
  `period` aceita de 1 a 365, como os outros relatórios.
- **`start_date` e `end_date` em todos os relatórios** (geral, técnicos,
  técnico, CSV e PDF), como dias do calendário em `America/Recife`, com janela
  `[início, fim)`. Uma data só, início depois do fim, fim no futuro, mais de
  366 dias ou formato fora de `AAAA-MM-DD` dão 422 com mensagem em português.
  O banco segue em UTC; `period` continua aceito com o significado de sempre.
- **Gráficos no relógio de Recife:** o chamado das 22:00 fica no dia em que foi
  aberto, e dia da semana e hora seguem o mesmo relógio. O gráfico diário tem
  uma barra por dia, sem a barra extra do intervalo personalizado.
- **Comparação:** mês civil completo compara com o mês civil anterior; o resto,
  com a mesma quantidade de dias imediatamente antes. A resposta traz o
  intervalo aplicado (`start_date`, `end_date`, `timezone`) e o da comparação.
- **Corrigidos:** 500 quando o período anterior tinha chamado sem prioridade;
  justificativas de SLA sem o fim do período; média de 0,0 h mostrada como
  ausência de dado; fim do intervalo em 23:59:59 perdia o último segundo.

### Erros de validação aparecem na tela e não a derrubam (F1-B-02, 29/10/2026)

Auditoria Geral, achado FUN-02 (e FUN-191). **Sem migration** e sem variável
nova. Contrato completo em `docs/decisoes-e-regras.md`, seção "Contrato de
erros da API".

- **`getApiError` lê o formato real do 422.** O backend manda
  `detail: [{field, message}]` e o front lia `msg`: toda validação virava
  "Alguns campos não foram preenchidos corretamente.". Agora lê `message`
  (com `msg` como reserva), junta sem repetir, aceita `detail` em texto, lista
  ou objeto e devolve sempre texto. Traceback no `detail` não vai para a tela.
- **Sete pontos deixam de desenhar `detail` cru** e passam pelo `getApiError`:
  troca de senha, remover e enviar a foto (perfil); adicionar, editar e
  excluir equipamento; adicionar equipamento no primeiro acesso. Com o 422 em
  lista, essas telas derrubavam a aplicação ("Objects are not valid as a React
  child"). Também: o salvar de produto (mostrava só um genérico) e o envio de
  mensagem com arquivo da biblioteca no chat (só aceitava `detail` em texto).
- **Backend: sem o prefixo `"Value error, "`.** O `ValueError` de um validador
  próprio chega com o texto do validador, tirado de `ctx["error"]`; o
  `EmailStr` inválido vira "E-mail inválido" em vez do motivo em inglês. O item
  do 422 continua só com `field` e `message`, sem eco do valor enviado.
- **ErrorBoundary na raiz** (`ProtecaoDaRaiz`): um erro de renderização mostra
  "Algo deu errado nesta tela" com Tentar novamente, Ir para o início e
  Recarregar a página, em vez de tela em branco. Detalhes só no console.

### Senha errada não recarrega mais a tela de login (F1-B-01, 29/10/2026)

Auditoria Geral, achado FUN-01. **Sem migration** e sem variável nova.

- **O interceptor do front para de tratar credencial errada como sessão
  vencida.** O 401 de `POST /auth/login`, `POST /auth/mfa/verify` e
  `POST /auth/refresh` volta direto para a tela: sem renovar a sessão, sem
  apagar o storage e sem `location.href = "/login"`. Antes, a senha errada
  recarregava a página e levava junto a mensagem, o e-mail digitado e o passo
  do código do segundo fator.
- **Comparação exata do caminho** (sem query e sem a base da API). Qualquer
  outra rota, inclusive `GET /auth/mfa` e `POST /auth/mfa/setup`, continua
  renovando a sessão no 401 como antes. O 428 do aceite da Política não muda.
- **`DELETE /auth/mfa` com senha errada responde 400** (`"Senha incorreta."`),
  não mais 401. Quem chama está logado, e o 401 fazia o front renovar a sessão
  e, sem refresh válido, deslogar a pessoa. A recusa não desliga o segundo
  fator, não derruba sessões e não grava auditoria. Nenhum outro consumidor
  dependia do 401.

### Aceite obrigatório da Política no backend (28/10/2026)

Decisão 2 (27/10/2026), Cenário B. Regras completas em
`docs/decisoes-e-regras.md`, seção "LGPD". **Inerte**: só vale com
`LGPD_EXIGE_REACEITE=true`, que continua `false`. O merge NÃO ativa nada.
**Sem migration** e sem variável nova.

- **A Política vigente bloqueia o backend.** Quem não tem aceite próprio
  (`auto_cadastro` ou `alteracao_propria`), aberto, da revisão vigente recebe
  **428** em toda rota autenticada. Vale para cliente, técnico e admin.
  `criado_por_terceiro` não satisfaz.
- **Rotas que passam sem o aceite:** `GET /users/me`,
  `GET`/`PATCH /users/me/lgpd-consent` e `POST /auth/logout`. Login, MFA e
  refresh continuam livres.
- **Os Termos NÃO bloqueiam o backend.** Seguem só na tela, só para clientes,
  como antes.
- **Contrato do 428:** `{"detail", "code": "aceite_politica_pendente",
  "revisao_politica_vigente"}`, em corpo plano. O front lê o `code`.
- **Chat:** com o aceite pendente, a conexão é aceita e fechada com **4428**.
  O aceite é conferido de novo a cada mensagem. Revogar fecha os chats abertos
  da pessoa neste processo.
- **`GET /users/me/lgpd-consent`** ganha `politica_pendente` e
  `termos_pendentes`. O `precisa_reaceitar` fica, para compatibilidade.
- **`PATCH /users/me/lgpd-consent` idempotente:** repetir o mesmo aceite
  devolve 200 sem linha nova nem auditoria. Pedidos simultâneos não duplicam.
- **Front:**
  - o 428 e o 4428 levam à tela de aceite, de qualquer página;
  - falha na consulta inicial continua liberando o sistema, como antes; quem
    obriga a Política é o 428 do backend;
  - a tela de aceite vem antes do onboarding.
- **Dívida registrada, não mexida:** 4001 e 4004 continuam fechando antes do
  handshake (o navegador vê 1006 e reconecta a cada 3 s).

### Hierarquia de contas e último administrador (F1-A, 27/10/2026)

Regras completas em `docs/decisoes-e-regras.md`, seção "Contas da equipe: só o
administrador gere". **Sem migration** e sem variável nova.

- **Técnico não altera mais conta de admin nem de outro técnico.** Editar,
  mudar situação, excluir e anonimizar devolvem 403 "Apenas administradores
  podem alterar contas da equipe.". Cliente e a própria conta seguem livres.
- **O sistema não fica sem administrador ativo.** Desativar, excluir,
  anonimizar ou rebaixar o último admin ativo devolve 409, inclusive quando é
  ele mesmo se rebaixando. Protegido contra corrida por trava do quadro de
  admins (`FOR UPDATE`), provado em Postgres com 25 combinações concorrentes.
- **Recusa só no log** (ids e papéis, sem dado pessoal); nada em `audit_logs`.
  O que é aceito passa a auditar antes/depois de `status`, `role` e
  `ai_enabled`.
- **`PATCH /users/{id}/ai` em conta que não é de cliente devolve 422.**
- **Tela de usuários:** técnico não vê Editar/Excluir nem alterna a situação
  nas linhas da equipe; a recusa do servidor aparece em aviso (situação) ou no
  diálogo (exclusão), que antes engoliam o erro ou só liam `detail` cru.

### Dependências do frontend (PR #95 em 26/10/2026, PR #99 em 29/10/2026)

Sem mudança de tela, de contrato ou de configuração. Baseline em
`.github/dependencias-conhecidas.toml`.

- **No bundle de produção (#95):** `dompurify` 3.4.16 → 3.4.17,
  `follow-redirects` 1.16.0 → 1.16.2 (transitiva do `axios`) e `zod`
  4.3.6 → 4.6.7, atualizações compatíveis.
- **Só em build e testes:** `vite` 6.4.2 → 6.4.5 e `vitest`/`@vitest/*`
  4.1.11 → 4.1.12 (#95); `happy-dom` 20.8.9 → 21.0.4, que leva o `ws` de
  8.20.0 para 8.22.0 (#99). A 21 desliga por padrão o carregamento de CSS
  externo e de página em iframe; nenhum teste dependia disso.
- **Baseline:** o #99 corrige GHSA-c8p4-j97h-3vg8 e GHSA-5fpq-26gf-qwcr por
  atualização, e as exceções do `happy-dom` (GHSA-834v-8h66-3h79) e do `ws`
  (GHSA-58qx-3vcg-4xpx, GHSA-96hv-2xvq-fx4p) saem por terem ficado obsoletas.

### Anexos do chamado (13/10/2026)

Regras completas em `docs/decisoes-e-regras.md`, seção "Anexos do chamado".
**Sem migration** e sem variável obrigatória nova.

- **Anexo adicionado aparece na conversa e na Atividade.** Cada arquivo aceito
  grava uma linha `attachment_added` em `ticket_history`, na transação do
  anexo. Não é mensagem de chat: não mexe em SLA, primeira resposta, Helô,
  não lidas, e-mail nem sininho. Sem evento retroativo nem de exclusão.
- **Autoria do anexo.** `AttachmentResponse` ganha `uploaded_by_name` e
  `uploaded_by_role`; `TicketHistoryResponse` ganha `user_role`. Lidos do
  cadastro na hora, então a anonimização vale.
- **Visualizador na tela do chamado** para imagem, PDF e TXT; os demais formatos
  oferecem Baixar. `GET /attachments/{id}` passa a dar 404 quando o arquivo
  sumiu do disco (o mesmo 404 do inexistente).
- **ZIP com todos os anexos.** `POST /tickets/{id}/attachments/archive` +
  `GET /files/archive/{token}`. Não verificados entram, com aviso antes; o
  pedido é auditado como `export` (só ids e contagens); nenhum ZIP fica
  guardado no servidor.

| | |
|---|---|
| Variável NA API | `RATE_LIMIT_ZIP_ANEXOS` (opcional) |
| Padrão | `5/15minutes`, por usuário |
| Estado hoje | não configurar: o padrão vale |
| Disco | o ZIP é montado no temporário do contêiner e apagado depois da entrega; o pior caso é 250 MB por pedido em andamento |

### Foto de perfil: remoção pelo administrador (15/10/2026)

Regras em `docs/decisoes-e-regras.md`, "A foto removida pelo administrador".
**Sem migration** e sem dependência nova.

- **`POST /users/{id}/avatar/remove`**, só admin, com justificativa obrigatória
  (5–2000 caracteres) e a versão da linha que a tela mostrava
  (`expected_updated_at`). 403 para técnico e cliente, 400 para a própria
  conta, 404 para inexistente, 422 para corpo inválido ou campo a mais, 409 se
  a conta mudou desde que a tela carregou. Alvo sem foto: 200 sem gravar nada.
- **Nenhuma chave vem do cliente**: o arquivo sai da linha do alvo e só a chave
  legítima é tocada; referência indevida é zerada sem apagar arquivo.
- **Auditoria** em `audit_logs` como `update`, com admin, alvo, justificativa,
  IP e user agent; sem chave, URL ou token.
- **Concorrência com o upload do dono**: `POST /users/me/avatar` passa a travar
  a linha (`FOR UPDATE`) antes de gravar o arquivo e reconfere se a conta
  continua ativa; a remoção isola o arquivo antes do commit e só apaga o nome
  isolado depois. Contrato do upload inalterado.
- **Tela de usuários**: o modal de edição indica, para o admin, que o usuário
  tem foto (sem mostrá-la) e abre um diálogo de confirmação com justificativa
  obrigatória; no 409 a lista é recarregada.

### Foto dos participantes do chamado — Fase 3B (20/10/2026, implementação local)

Regras em `docs/decisoes-e-regras.md`, "A foto dos participantes do chamado" e
"A foto para outras pessoas: autorização individual". **Com migration**
(`l8g9h0i1j2k3`, aditiva) e sem dependência nova. **Não publicada**: espera a
Política de Privacidade (minuta em `docs/proposta-politica-foto-para-outras-pessoas.md`).

- **A foto só aparece para outra pessoa se o dono autorizou**, no próprio
  perfil (`GET`/`PUT /api/v1/users/me/avatar/exibicao`). Começa desligado para
  todas as contas, antigas e novas, de todos os papéis; ter foto ou ter
  aceitado a Política não autoriza. A autorização é condição a mais sobre a
  regra abaixo, nunca a substitui. Cada escolha grava um evento em
  `avatar_visibility_events` no mesmo commit do estado, sob a trava da linha;
  repetir não grava de novo. A versão gravada é a do texto que o servidor
  entregou à tela. Em produção só autoriza um texto marcado como aprovado no
  catálogo; o único texto existente é minuta, e a opção fica indisponível
  mesmo que `AVATAR_AVISO_EXIBICAO_VERSAO` aponte para ela. A variável controla
  só novas autorizações: não esconde a foto de quem já autorizou. Revogar não
  depende do texto (exige, como toda rota logada, conta ativa) e vale a partir
  da próxima resposta — inclusive numa conversa com o WebSocket já aberto.
- **Conta inativa ou anonimizada não emite foto para terceiros**, com ou sem
  autorização gravada. Na conta só inativa não é revogação: a escolha fica,
  nenhum evento é gravado, e reativar a conta volta a respeitar o que estava
  gravado.
- **Anonimizar encerra a autorização**, na mesma transação do
  `POST /anonymize`. Sem evento em nome do titular: o efeito vai no registro
  de auditoria da anonimização.
- **`anonymized` deixou de ser um status do `PATCH /users/{id}/status`**
  (ANON-01). A rota alterna só os estados operacionais `active` e `inactive`;
  `anonymized` ou outro valor dá 422 no schema. Anonimizar é exclusivamente o
  `POST /users/{id}/anonymize` — o PATCH só trocava o status e deixava a conta
  "anonimizada" com nome, e-mail, telefone e foto intactos. Conta anonimizada
  é terminal nessa rota (409 para `active` e `inactive`), e não há fluxo de
  recuperação. O `status_change` passa a registrar o status anterior e o novo.
  O filtro `GET /users?status=anonymized` não muda. Fora do escopo,
  registrados em `docs/decisoes-e-regras.md`: ANON-02 (dados que o
  `POST /anonymize` preserva) e ANON-03 (sessões não revogadas).
- **Mudar a escolha não renova o `updated_at`** da conta, para não fazer a
  remoção da foto pelo admin acusar conflito sem foto nova.
- **Perfil:** seção "Foto para outras pessoas", com o interruptor no estado do
  servidor. **Aviso de lançamento** no topo do conteúdo, que não bloqueia nada
  e que, ao ser fechado, não autoriza nada.

- **A foto aparece na conversa, no responsável e no solicitante do detalhe**,
  e em nenhum outro lugar. Campos novos, opcionais:
  `ChatMessage.sender_avatar_url`, `TicketDetailResponse.assignee_avatar_url`
  e `TicketRequesterBrief.avatar_url`.
- **No detalhe, a equipe vê a foto do responsável e do solicitante; o cliente
  vê a própria e a da equipe**, nunca a de outro cliente. **Na conversa, só sai
  a foto de quem é da equipe ou do dono do chamado**, para todo destinatário —
  a foto de um remetente cliente que não é o dono (dado antigo, papel trocado)
  fica de fora até para a equipe. O papel considerado é o atual. A
  visibilidade do chamado não mudou.
- **REST e WebSocket com a mesma regra.** O WebSocket manda o mesmo payload a
  toda a sala, então a regra da conversa não depende de quem recebe.
- **Link com o TTL dos arquivos (1 h)**, uma assinatura por pessoa por
  resposta, nada gravado; falha ao assinar vira "sem foto". A validação da
  chave legítima saiu de `routers/users.py` para `app/utils/avatar.py`, sem
  mudar o comportamento.
- **Front:** o `Avatar` da casa na conversa, no responsável (de 20 para 24 px)
  e no nome do solicitante; o link passa por `resolveFileUrl` também no frame
  do WebSocket.

## Registro de implantações — 18/12/2026

Mesmo formato dos registros anteriores. Horários em Recife (GMT−3), com o GMT
entre parênteses.

| Data | Serviço | Versão / ramo | SHA | No ar |
|---|---|---|---|---|
| 18/12/2026 | `helphs-api` | v1.27.1, `main` | `1062da3e20dd000c122eb4bbe643422e03e19309` | 14h47:38 (17:47:38 GMT) |
| 18/12/2026 | `helphs-sistema` | v1.27.1, `main` | `1062da3e20dd000c122eb4bbe643422e03e19309` | 14h48:48 (17:48:48 GMT), bundle `index-BHnCaLbu.js` |
| 18/12/2026 | `helphs-api` | v1.27.0, `main` | `59a9aa6497a662c80e7f5d26c4fd0a318d2348b5` | 12h16:55 (15:16:55 GMT) |
| 18/12/2026 | `helphs-sistema` | v1.27.0, `main` | `59a9aa6497a662c80e7f5d26c4fd0a318d2348b5` | 12h21:38 (15:21:38 GMT), bundle `index-C1B6QHw0.js` |

Estado ao fim de 18/12/2026: API e frontend em `1062da3`, Alembic em
`w1m2a3n4u5a6`. Nenhuma variável de ambiente foi alterada.

### v1.27.1 — ajustes visuais do chat, do quadro e do modal de vínculo

- **Homologação antes:** `erick-homo` com API e front em `1062da3`; conferidos
  na tela o chat do HS-2026-0023, o cartão do quadro e o modal de vínculo (lista
  de grupos aberta e Escape).
- **Backup:** manual, do `helphs-banco`, às 14h47:22 (17:47:22 GMT), arquivo
  `erick/helphs-banco/2026-12-18T17:47:22.477Z.sql.gz`. Não há migration.
- **Ordem:** API primeiro (o campo `creator_name` é aditivo; o front antigo o
  ignora), depois o front.
- **Verificação:** `/api/v1/health` com banco e Redis `ok`; rota protegida sem
  token dá 401; o bundle contém `v1.27.1`; na tela, o rodapé mostra
  "HelpHS v1.27.1" e os 22 cartões do quadro trazem o nome de quem abriu.
- **Recuperação:** reimplantar `59a9aa6` nos dois serviços; sem migration,
  não há downgrade. Não acionada.

### v1.27.0 — Base de Conhecimento com os manuais

- **Homologação antes:** tudo rodou no `erick-homo` (API e front em `59a9aa6`),
  com a mesma carga de dados.
- **Backup antes das migrations:** backup manual do `helphs-banco` às
  12h16:28 (15:16:28 GMT), arquivo `erick/helphs-banco/2026-12-18T15:16:28.365Z.sql.gz`,
  no mesmo destino do backup diário.
- **Ordem:** API primeiro (as duas migrations rodam no boot; o front antigo não
  usa nenhuma das colunas), depois o front.
- **Verificação:** `/health` 200; `/api/v1/health` com banco e Redis `ok`; o
  bundle publicado contém `v1.27.0`; três PDFs baixados pelo link do artigo
  (200, `application/pdf`, tamanho igual ao gravado); a página do artigo
  aparece formatada, com o card do PDF e o botão de tela cheia.
- **Carga de dados, logo após o deploy**, com a sessão de administrador e pelos
  mesmos endpoints da tela:
  - produto **AlcoTorch V11**;
  - 13 arquivos na Biblioteca: os 8 manuais dos aparelhos, o Manual do HelpHS
    2026 e a instrução de rede genérica do Phoebus (Rev3.1) abertos ao
    cliente; as instruções de rede CSN, GERDAU e RUMO só para a equipe;
  - 9 artigos publicados, lidos pela Helô, cada um com o seu produto e o seu
    PDF (o do portal vale para todos os produtos);
  - os 3 rascunhos antigos "Manual Técnico" (Phoebus, Titan, iBlow 10 Pro)
    foram arquivados.
- Os textos dos artigos ficam fora do repositório, que é público.
- **Recuperação:** só reimplantar a v1.26.0 (`ee7d0be`) não basta, porque as
  migrations já rodaram e o código antigo ainda lê a coluna que saiu. O caminho
  é rodar `alembic downgrade u9m8e7r6g5e4` (recria a coluna da Helô e tira o
  vínculo do PDF) e depois reimplantar `ee7d0be`. O backup acima cobre o dado.
  Não acionada.

## Registro de implantações — 17/12/2026

Mesmo formato do registro de 09/12 e 16/12 (logo abaixo). Horários em Recife
(GMT−3), com o GMT entre parênteses.

| Data | Serviço | Versão / ramo | SHA | No ar |
|---|---|---|---|---|
| 17/12/2026 | `helphs-api` | v1.26.0, `main` | `2b5e23e2450267fe4cc0c23d44c0598379a1c80c` | até 15h25:27 (18:25:27 GMT), pela rota nova `/companies/suggestions/count` |
| 17/12/2026 | `helphs-sistema` | v1.26.0, `main` | `2b5e23e2450267fe4cc0c23d44c0598379a1c80c` | 15h28:30 (18:28:30 GMT), bundle `index-CrbAKR0H.js` |

Estado ao fim de 17/12/2026: API e frontend em `2b5e23e`, Alembic ainda em
`u9m8e7r6g5e4` (nenhuma migration nova), `EQUIPAMENTO_POR_EMPRESA` **desligada**
e `LGPD_EXIGE_REACEITE=false`. Nenhuma variável de ambiente foi alterada.

### v1.26.0 — a `main` inteira volta a ser a fonte da produção

- **Mudança de fonte:** no EasyPanel, `helphs-api` e `helphs-sistema` deixam de
  puxar de `release-candidate/ece-backend-r09` e `release/v1.25.2` e passam a
  puxar da `main` (mesmo repositório, mesmas pastas `/backend/` e
  `/frontend/`). Fim das releases por cherry-pick: cada deploy publica a `main`
  como está.
- **O que entrou:**
  - todo o frontend que estava só na `main` (ver o quadro "O que já estava no
    ar antes da v1.26.0" em [v1.26.0]):
    - F1-B-03b, dashboards e relatórios por período;
    - F1-C-01a, download de relatórios;
    - F1-D1, exclusão segura de grupos e empresas;
    - F1-B-01, senha errada não recarrega o login;
    - F1-B-02, `ErrorBoundary` e ajustes de tela;
    - as telas da ECE-01, que continuam inertes com a flag desligada;
  - as correções de 17/12 (USER-LASTLOGIN-01, AUTH-AUTOFILL-01);
  - o trabalho de 17/12:
    - solicitações de vínculo de empresa para administrador e técnico, com
      contador no menu, aviso no sino e busca;
    - número de série obrigatório no equipamento cadastrado pelo cliente, e
      série repetida reconhecida sem diferenciar maiúsculas, espaços e
      separadores (`- . / _`);
    - ajustes do primeiro acesso (rascunho preservado, "Abrir primeiro
      chamado") e do cadastro de usuários.
- **Homologação:** tudo isso rodou antes no projeto `erick-homo`, que sobe da
  `main`, com banco clonado da produção. Lá foram testados os fluxos de cliente
  (cadastro, primeiro acesso, série obrigatória, duplicidade 409 sem expor o
  dono) e de equipe (contador, sino, vínculo, busca).
- **Backend:** diferença `r09..main` só em `__init__` (versão), `auth.py`
  (`last_login`), `groups.py`, `products.py`, `users.py` e `schemas/groups.py`.
  Sem migration e sem configuração nova.
- **Ordem:** API primeiro, depois o frontend, num clique por serviço.
- **Verificação:**
  - API: `/health` 200; `/companies/suggestions/count` sem sessão responde 401,
    enquanto uma rota inexistente responde 404 (controle);
  - frontend: o bundle publicado contém `v1.26.0`.
- **Mutirão de vínculo, logo após o deploy:**
  - com a sessão de administrador, pelos mesmos endpoints da tela (`POST
    /groups` e `POST /groups/{id}/companies/from-suggestion`);
  - roteiro: simulação primeiro, execução depois do aval do Welton;
  - antes: 35 clientes pendentes;
  - criou 24 grupos, além do RUMO, que já existia, e vinculou 34 clientes;
  - resultado: 25 grupos, 32 empresas, nenhum CNPJ repetido;
  - ficou pendente só a conta de teste da HEALTHTECH (CNPJ 08.857.492/0001-48),
    de propósito.
- Recuperação disponível: `release-candidate/ece-backend-r09` (API) e
  `release/v1.25.2` (frontend). Basta voltar o ramo do serviço no EasyPanel e
  reimplantar; como não houve migration, o banco não precisa voltar. Não
  acionada.

## Registro de implantações — 09/12 e 16/12/2026

Registro efetivo das implantações em produção (EasyPanel, deploy manual, uma
implantação por serviço em cada janela). Horários em Recife (GMT−3), com o GMT
entre parênteses. A hora do clique é aproximada; "no ar" é o `Last-Modified`
do `index.html` (frontend) ou o "Application startup complete" (backend). As
evidências ficam no repositório de evidências da TI, de acesso restrito, e não
estão neste arquivo.

| Data | Serviço | Versão / ramo | SHA | No ar |
|---|---|---|---|---|
| 09/12/2026 | `helphs-sistema` | v1.23.3, `release/v1.23.3` | `7ca677e6cdabde6df2a0adc506ae77a8960b881c` | 10h13:14 (13:13:14 GMT), bundle `index-ODJgrt0l.js` |
| 16/12/2026 | `helphs-api` | OPS-FIX-01, `release-candidate/opsfix-backend-r06` | `60e67ae63f373188ca8ca92e5a57d4496b9bc5b2` | 08h10:00 (11:10:00 GMT) |
| 16/12/2026 | `helphs-sistema` | v1.24.1, `release/v1.24.1` | `8f2e91adace43cdaaafa9689f69977fa8587867f` | 10h04:57 (13:04:57 GMT), bundle `index-C8CJu0rU.js` |
| 16/12/2026 | `helphs-api` | ECE-01 backend, `release-candidate/ece-backend-r09` | `bcd5f80cfd53f93a5fb753e9753ac60d137a5fb5` | 12h43:47 (15:43:47 GMT) |
| 16/12/2026 | `helphs-sistema` | v1.25.1, `release/v1.25.1` | `7b5770bd1d0ef544cf88543cc14e5b2692ac45c1` | 13h01:29 (16:01:29 GMT), bundle `index-DoceWehN.js` |
| 16/12/2026 | `helphs-sistema` | v1.25.2, `release/v1.25.2` | `574e0d141976ceb1b481362c086fbe66503d6db7` | 15h39:12 (18:39:12 GMT), bundle `index-DZyTCA0p.js` |

Estado ao fim de 16/12/2026: API `bcd5f80` (Alembic `u9m8e7r6g5e4`,
`EQUIPAMENTO_POR_EMPRESA` **desligada**) e frontend v1.25.2.

As releases de frontend foram compostas por cherry-pick sobre a linha de
release anterior, **sem incorporar a main**. Por isso, o conteúdo implantado
não é o mesmo da `main` desta data.

### v1.23.3 — dependências de segurança do frontend (SEC-DEP-01, #2765)

- Preparada em 04/12/2026 (data exibida no "O que há de novo?"), com
  disponibilização planejada para 08/12/2026. **Publicada em 09/12/2026.** A
  data efetiva vem do `Last-Modified` do `index.html`, medido em 15/12/2026.
- dompurify atualizado para 3.5.1, que corrige os advisories de segurança do
  dompurify. Homologada no laboratório `homologacao-release-frontend.yml`
  (run 48132530064, SUCCESS).
- Substituída pela v1.24.1 em 16/12/2026. `release/v1.23.3` continua sendo a
  referência de recuperação da v1.24.1.

### OPS-FIX-01 — backend (#2740, #2741 e #2751)

- Uma implantação manual, por volta das 08h07 (11:07 GMT). Build concluído às
  11:09:53 GMT e boot até 11:10:00 GMT, **sem** migration nova (Alembic
  continuou em `t1c2l3o4s5e6`). Backup do banco feito antes da implantação.
- Validação: contagens antes e depois idênticas; filtros de prioridade e
  categoria inválidos respondem 422 com as opções válidas; sem sessão, 401;
  CORS presente nas respostas 200 e 4xx. Nenhum 5xx foi provocado.
- Recuperação: não acionada.

### v1.24.1 — autenticação, recuperação de senha e consentimento LGPD (RELEASE A)

- Itens: RS-03/RS-04 (#2667), AUTH-UI-01 (#2668) e o frontend do #2751
  (consentimento LGPD pelo perfil).
- A v1.24.0 (`440d3e7`) foi preparada em 15/12/2026 e **não chegou a ser
  implantada**. A v1.24.1 é a mesma entrega, mais o semver 7.8.6
  (GHSA-rfgr-cjwv-66j6, `17f7ee9`).
- Clique único às ≈10h03 (≈13:03 GMT). Atualização comprovada pela versão no
  rodapé, pelo bundle novo e pelos assets (68/68 com 200). O EasyPanel não
  oferece build sem cache.
- Validação com escrita autorizada: 9 passos, com conta sintética (criada sem
  consentimento, consentimento dado pelo titular, redefinição de senha pelo
  link, resposta neutra para e-mail inexistente). A conta foi **desativada**,
  não excluída. Telas públicas de acesso conferidas nos dois temas.
- Limitações:
  - a confirmação de e-mail só foi vista no estado sem token, porque o estado
    de sucesso exige um token válido;
  - achados provisórios não impeditivos, sem correção:
    - AUTH-AUTOFILL-01: o navegador preenche e-mail e senha de quem está
      logado no modal "Novo usuário";
    - USER-LASTLOGIN-01: `last_login` fica vazio depois de um login bem-sucedido.
- Recuperação disponível: `release/v1.23.3`. Não acionada.

### ECE-01 — equipamento por empresa, backend

- Uma implantação manual, por volta das 12h42 (≈15:42 GMT), com backup do
  banco verificado antes. No boot, as migrations levaram o banco de
  `t1c2l3o4s5e6` a `u9m8e7r6g5e4`. Startup completo às 15:43:47 GMT.
- **`EQUIPAMENTO_POR_EMPRESA` desligada:** é a decisão definitiva desta
  implantação. A flag não foi ligada.
- Validação da equipe feita só com leitura. O escopo do cliente **não** foi
  validado em produção, porque não havia sessão de cliente.
- Recuperação daqui em diante: **somente** `943ccfb`
  (`recovery/ece01-pos-u9m8-r09`), nunca `60e67ae` nem `1dff26c`. Não acionada.

### v1.25.1 — conversa do chamado (RELEASE B: CHAT-01 #2746, CHAT-02 #2747)

- Itens:
  - mensagens da equipe e do cliente sempre em lados opostos;
  - data e hora completas em cada mensagem e separador quando o dia muda;
  - testes de tema `11f22df`.
- Composição: v1.24.0 + `f2e43bc`, `6795153` e `11f22df` + semver 7.8.6. A
  v1.25.0 (`bd5124f`) foi preparada e **não chegou a ser implantada**.
- Clique único às ≈13h00 (≈16:00 GMT). Os 69 assets publicados são idênticos
  ao build local de `7b5770b` depois de normalizados; a única diferença é a URL
  base da API.
- Validação só de leitura: data e hora, separadores, lados da conversa,
  WebSocket "Conectado", temas claro e escuro, larguras de 844 e 660 px. Nenhuma
  mensagem foi enviada.
- Limitações:
  - **não foi executado teste em aparelho físico.** A Central dispensou esse
    teste; a responsividade foi verificada pela largura da janela do navegador;
  - a chegada de uma mensagem nova pelo WebSocket não foi exercitada em
    produção, porque exigiria escrita. Esse comportamento é coberto por teste
    automatizado.
- **Ressalva cronológica, mantida como registro e não resolvida em
  definitivo:**
  - a sessão recebeu a confirmação operacional de encerramento da inspeção
    ECE-R14 por volta das 12h59;
  - a implantação começou por volta das 13h00;
  - a liberação formal da ECE foi registrada às 13h05.
- Recuperação disponível: `release/v1.24.1`. Não acionada.

### v1.25.2 — mensagens de erro 5xx (#2741, critério 373)

- Patch `0c2a61b` sobre a v1.25.1: o mesmo `apiError.ts` da PR #154
  (`4d5e501`), mais 8 leituras diretas de `response.data.detail` migradas para
  `getApiError` (equipamentos, perfil, primeiro acesso e chat). Erros 5xx
  mostram sempre a mensagem fixa do frontend, e as mensagens 4xx legítimas
  ficam preservadas.
- Homologação local: 2391/2391 testes, mutações de controle mortas.
- Clique único às ≈15h38 (≈18:38 GMT). Os 69 assets JS/CSS são idênticos ao
  build local de `574e0d1` depois de normalizados.
- Validação só de leitura: rodapé, Dashboard, chamados, chat e WebSocket,
  Perfil e Equipamentos sem erro no console. A correção está presente no código
  publicado. Nenhum erro 500 foi provocado em produção: o comportamento 5xx foi
  comprovado por testes unitários e por mutação.
- Recuperação disponível: `release/v1.25.1`. Não acionada.

## [v1.22.0] — 16/10/2026

Entrada reconstruída em 17/12/2026, com o que o changelog do produto da
v1.22.0 anuncia ("Remover a própria foto de perfil" e "Fotos e anexos abrem
mais rápido") e o git confirma: os dois commits estão na `main` antes do
fechamento da versão (`e7dbbbb`). Os outros itens da v1.22.0 têm seções
próprias dentro da [v1.26.0] (anexos e remoção de foto pelo administrador).
No fim desta entrada estão cinco itens antigos que estão no ar no mais tardar
com ela.

### Adicionado

- **A pessoa pode remover a própria foto de perfil.** `DELETE /users/me/avatar`,
  com confirmação na tela de perfil; sem foto, responde 204 do mesmo jeito. A
  foto continua opcional, e sem ela — ou com uma imagem que não carrega — o
  `Avatar` e o retrato do perfil mostram as iniciais, sem insistir na mesma URL
  quebrada. A troca de `.png` por `.jpg` passa a apagar o arquivo anterior, e a
  anonimização apaga o arquivo da foto; nos três casos o arquivo só sai **depois**
  do commit, e só a chave legítima da própria conta é tocada. A gravação em disco
  ficou atômica (temporário + `os.replace`), para uma falha não truncar a foto
  sobrescrita. Corrige também dois defeitos anteriores do front: o
  `getMeApi` não resolvia a URL da foto (o Topbar perdia a foto ao recarregar
  com front e API em domínios diferentes), e salvar o perfil trocava a foto da
  tela pela chave crua da resposta do `PATCH /users/me`. Sem migration. Foto de
  terceiros continua fora. Cobertura em
  `tests/test_foto_perfil_remocao_e_higiene.py` e nos testes de `Avatar`,
  `ProfilePage`, `authService` e `userService`.

### Infraestrutura

- **Links de arquivo ~20× mais baratos de emitir, sem mudança visível.** Cada
  link de foto, anexo ou biblioteca reinterpretava a chave PEM (~60 ms medidos
  fora de produção); agora a chave interpretada fica em cache por processo e a
  assinatura cai para o custo do RS256. O link é estável dentro de uma janela de
  300 s — mesma assinatura memorizada, mesma URL — sem nunca passar da validade
  configurada, e leva a versão do arquivo (`st_mtime_ns`) para que conteúdo
  novo saia com URL nova. `/files` passa a responder
  `Cache-Control: private, max-age` limitado à validade restante do link e a
  `FILE_URL_EXPIRES_SECONDS`; `nosniff`, `no-referrer` e a CSP `sandbox`
  continuam. Nenhuma tela, permissão ou contrato de resposta muda; sem migration
  e sem dependência nova. Tokens de login e de conta (`core/security.py`,
  `account_tokens.py`) **não** foram tocados. Cobertura em
  `tests/test_assinatura_de_arquivos.py`. Regras em `docs/decisoes-e-regras.md`,
  "O custo de assinar, e o link estável por janela".

### No ar no mais tardar com esta versão

Cinco itens que ficaram acumulados em *[Não publicado]* desde setembro e
outubro e que nenhum changelog do produto anunciou. Redistribuídos para cá em
17/12/2026. **A prova é de piso, não de data exata:** a branch
`release/v1.22.0` é idêntica ao commit de fechamento desta versão (`e7dbbbb`)
e contém os cinco, e o guia de transição (`mudanças.md`) a lista entre as
referências históricas de produção.

⚠️ **Ressalvas.** Não há registro de deploy dizendo, com todas as letras, que
a v1.22.0 foi publicada a partir dessa branch, e o backend daquela época não
era medível de fora (ver [v1.19.0]). Se essa prova não valer, o piso garantido
passa a ser a `release/v1.23.3`, no ar em 09/12/2026. E podem ter ido ao ar
antes, mas não dá para atribuí-los à versão em que entraram na `main`: a
extensão de prazo, por exemplo, estava na `main` desde 23/09 e **não** estava
no site em 07/10.

| Item | Na `main` desde | Observação |
|---|---|---|
| Prioridade definida na triagem | v1.17.0 (`ba6543a`, 22/09) | tem migration |
| Estender o prazo de resolução | v1.17.0 (`b256992`, 23/09) | **não** estava no site em 07/10 |
| Painel e relatórios com o prazo efetivo | v1.17.0 (`b256992`, 23/09) | veio junto com a extensão de prazo |
| Relógio de prazo em horas úteis | v1.17.0 (`ab056cd`, 23/09) | — |
| Protocolo não reutilizado depois de exclusão | v1.19.0 (`87e0560`, 07/10) | tem migration |
| `avatar_url` só pelo upload | v1.20.0 (`a7e329f`, 09/10) | segurança, sem anúncio |

#### Alterado

- **A prioridade do chamado passa a ser definida na triagem, não na abertura.**
  Quem abre descreve o problema; quem classifica a urgência é técnico ou
  administrador, pelo `PATCH /tickets/{id}/priority` — os dois com a **mesma**
  permissão, e o cliente com 403. O chamado nasce com `priority = NULL` e a
  tela diz "Sem prioridade" até alguém triar.
  - ⚠️ **Dois indicadores se mexem no dia do deploy, e é a intenção.** A
    distribuição por prioridade ganha um quinto balde ("Sem prioridade", no
    campo `by_priority_none`), e os cinco somam o total de chamados. E a
    **conformidade de SLA piora quando a triagem demora**: o prazo conta da
    ABERTURA (RN-013), então um chamado triado como crítico no dia seguinte
    nasce vencido e é marcado na hora. Antes ele nascia "Média" com 720
    minutos, e a demora não aparecia em lugar nenhum. O porquê está em
    `docs/superpowers/specs/2026-09-22-prioridade-definida-na-triagem-design.md`.
  - **"Média" deixa de querer dizer duas coisas.** O formulário vinha com ela
    pré-marcada, então o nível escolhido de propósito e o chamado que ninguém
    olhou ficavam idênticos no painel.
  - **Chamado sem triagem não tem prazo de SLA**, e por isso não mostra
    relógio nem entra no denominador da conformidade — não se cobra prazo que
    ainda não existe. O total de chamados continua contando com eles.
  - **Na ordenação por prioridade, o não triado vem PRIMEIRO** — sem
    prioridade → crítica → alta → média → baixa —, tanto no `sort_by=priority`
    da API quanto no quadro de chamados. Ele é o que precisa de ação inicial, e
    o prazo de resolução dele já corre desde a abertura: no fim da fila ficaria
    escondido justamente enquanto o relógio anda. É ordem operacional e não faz
    dele um quinto nível — segue fora do denominador da conformidade.
  - **`priority` saiu do `PATCH /tickets/{id}` genérico.** Um caminho só: o
    genérico gravaria o campo sem recalcular o SLA, e o chamado ficaria crítico
    com o prazo de quando era baixo.
  - **Resposta dada antes da triagem não vira violação retroativa.** O motor já
    guardava a violação de resposta atrás de `sla_first_response`, e a regra
    virou teste.
  - **Chamado encerrado não tem o SLA recalculado** ao corrigir a prioridade:
    grava o campo e o histórico, e deixa os prazos como estavam — uma
    justificativa de violação já escrita se apoia neles.
  - **Migration `h4c5d6e7f8a9`** (`tickets.priority` aceita `NULL`), sem
    backfill: chamado antigo mantém a prioridade que tem. O downgrade carimba
    `medium` no que for nulo, porque `NOT NULL` não volta de outro jeito.

#### Adicionado

- **Técnico e administrador podem estender o prazo de resolução**, em 1, 3, 5,
  15 ou 30 **dias úteis**, com justificativa obrigatória que o cliente lê. A
  ação fica na seção SLA do chamado; o cliente nunca vê o botão, mas vê o
  resultado.
  - **O prazo original não é sobrescrito.** `sla_resolve_due_at` continua sendo
    o da prioridade; a extensão vive num acumulador separado, e por isso
    sobrevive a uma troca de prioridade.
  - **Só antes de vencer.** A recusa compara o relógio com o prazo efetivo do
    motor, não com a flag de violação — que é velha por construção. A extensão
    evita o atraso, não o desfaz. E prorrogar **não apaga** violação já marcada.
  - Cada concessão vira uma linha própria em `ticket_sla_extensions`, com quem,
    quantos dias, de que prazo para qual e por quê. **Reabrir zera a extensão do
    ciclo novo** e não apaga os registros do anterior.
  - O cliente é **notificado** com o prazo novo e a justificativa, e vê a
    prorrogação na Atividade. A seção SLA mostra `SLA estendido · +N dias úteis`
    para todo mundo.
  - O novo prazo mostrado no modal vem do **backend**: dia útil, jornada e
    feriado continuam com uma fonte só.

#### Corrigido

- ⚠️ **O protocolo de chamado não é mais reutilizado depois de exclusão.**
  O próximo número era `max()+1` sobre os chamados que ainda existiam: zerar
  `tickets` voltava a `HS-AAAA-0001`, e apagar o mais recente devolvia o número
  dele. Passou a existir `ticket_protocol_counters`, com o último número
  emitido por ano, alocado de forma atômica na transação do chamado.
  - **Tem migration** (`0a17fd87823c`), que semeia cada ano com o maior
    protocolo existente. Ela precisa rodar **antes** de qualquer limpeza de
    chamados em produção.
  - Também fecha a corrida entre aberturas simultâneas, que antes gastava
    retentativas e podia terminar em 500 (medido: 3 de 10 simultâneas).
    Duplicata nunca houve.
  - Spec: `docs/superpowers/specs/2026-10-07-protocolo-duravel-design.md`.

- ⚠️ **O painel e os relatórios passaram a medir o MESMO prazo que o chamado.**
  Eles decidiam violação comparando a coluna crua `sla_resolve_due_at` contra
  `now()`, o que **ignorava a pausa acumulada** — um chamado pausado contava
  violação no painel que não contava na tela. Ninguém tinha medido essa
  divergência.
  - Passou a existir `sla_resolve_effective_due_at`, o prazo efetivo
    materializado, e o SQL compara essa coluna.
  - **A conformidade de SLA muda no deploy por causa disto**, inclusive para
    chamados que só tiveram pausa e nunca extensão. Foi decisão consciente: a
    alternativa era manter duas definições de prazo. Ver
    `docs/decisoes-e-regras.md`.
  - Afeta cinco números: o card do painel, a conformidade por prioridade, a
    comparação com o período anterior e as violações por técnico.
  - A ordenação por prazo de resolução também passa a usar o prazo efetivo —
    senão um chamado prorrogado continuaria aparecendo como se vencesse hoje.

- **O relógio de prazo da tela passa a contar horas ÚTEIS.** Ele subtraía
  `vencimento - agora` em tempo corrido, então um prazo de 12h úteis carimbado
  às 09:11 aparecia como **27h** — a conta incluía as 15 horas entre 17:00 e
  08:00, em que ninguém atende.
  - O contador **congela fora do expediente** (com o rótulo `· fora do
    expediente`) e volta a andar quando a jornada seguinte começa. Feriado,
    fim de semana e noite param o relógio, com a mesma régua do backend.
  - **A barra do cartão na lista tinha o mesmo defeito, em três lugares**: o
    texto, o percentual — que enchia sozinha durante a noite e o fim de
    semana — e a decisão de pintar de vermelho.
  - **O chip passa a usar o prazo EFETIVO**, com `sla_total_paused_ms` somado.
    Num chamado pausado por três horas ele escrevia "Vencido" três horas antes
    de o backend concordar.
  - O detalhe do vencimento aparece ao passar o mouse: `Vence em 24/09/2026 às
    12:11`, no fuso em que a jornada é definida — o fuso vem do backend, não é
    literal do frontend.
  - **Nenhum prazo mudou, e nenhuma migration foi necessária.** A conformidade
    de SLA não se mexe: ela sempre leu as flags do backend, que estavam certas.
    O que muda é a tela passar a dizer a mesma coisa que o motor.
  - ⚠️ Fica registrada uma dívida que esta entrega **não** conserta:
    `sla_total_paused_ms` é tempo corrido somado a um prazo em horas úteis, e
    uma pausa noturna alarga o prazo muito além do que ela custou. Virou frente
    separada — ver `docs/decisoes-e-regras.md`.

#### Segurança

- **A foto de perfil deixa de aceitar referência escrita à mão.** `avatar_url`
  era campo livre do `UserUpdate`, então `PATCH /users/me` e
  `PATCH /users/{id}` gravavam qualquer texto: URL externa (que o
  `resolveFileUrl` do front deixa passar intacta para o `<img>`) ou a chave da
  foto de **outra conta**, que o `GET /users/me` assinava e entregava. O campo
  saiu do schema — o PATCH responde 200 e o descarta, como já fazia com
  `status`, `email` e `password` —, e a foto só muda por
  `POST /users/me/avatar`. Na leitura, toda resposta de usuário só devolve a
  referência se ela for **exatamente** `avatars/{id-do-próprio}.{jpg,png,gif,webp}`;
  qualquer outra vira `null` e a tela mostra as iniciais. O que já estiver
  gravado no banco **não** foi corrigido nem apagado — só deixa de ser usado.
  Sem migration e sem mudança de contrato além de `null` no lugar do valor
  indevido. Cobertura em `tests/test_avatar_url_so_pelo_upload.py`.

## [v1.19.0] — 07/10/2026

A telefonia, que chegou à produção em pedaços ao longo de quatro versões e
**nunca foi anunciada ao cliente**. Esta versão existe para fechar essa dívida:
o que entra aqui não é código novo, é texto para funcionalidade que a equipe
**já usa**.

**Publicada depois de implantada, e o recorte foi decidido por medição.** Em
07/10 o bundle no ar (`/assets/TicketDetailPage-BcsJGbVS.js`, 72 929 bytes)
responde `Solicitante`, `Ligar para cliente`, `Webphone` e
`webphone_unavailable` — os quatro marcadores das frentes abaixo. A
`APP_VERSION` no bundle ainda era `v1.18.0`: a equipe operava com recurso que o
changelog do produto não mencionava.

⚠️ **O que ficou deliberadamente fora, e por quê.** A outbox de e-mail (Fases
3C e 3D), o conserto do `stale` (A3) e o protocolo durável mesclaram entre 30/09
e 07/10, mas **o deploy do backend não é verificável de fora** — o PostgreSQL de
produção foi fechado para a internet (medido em 07/10: portas 8888 e 5432 em
timeout) e a API não está exposta publicamente. Anunciar ao cliente o que não se
mediu seria prometer o que talvez não esteja no ar. Esses itens seguem em
*[Não publicado]* até haver confirmação.

Também fora: a correlação do CDR por `metadata.ticket_call_id` (Fase 2D.2,
PR #74). Ela é invisível ao cliente por construção — é identificador opaco no
payload do fornecedor, sem efeito em tela.

### Adicionado

- **Ligar para o cliente a partir do chamado.** Botão na tela do chamado, para
  `admin` e `technician`, que inicia a chamada pela API4COM sem o atendente
  copiar número. O destino **não** vem do navegador: o corpo da requisição é
  `{}` e o backend deriva `called` do cadastro de quem abriu o chamado no
  instante do clique — um `phone`, `called`, `caller` ou `extension` mandados no
  corpo viram 422, por `extra="forbid"` no `TicketCallCreate`. A ação só aparece
  quando o criador do chamado é `role=client` com telefone cadastrado.

  Cada tentativa nasce como linha em `ticket_calls` **antes** do efeito externo,
  e o histórico do chamado recebe um evento genérico (`field="ligacao"`,
  `new_value="tentativa"`): diz QUE houve tentativa, não como terminou. Sem
  número discado, sem identificador do fornecedor e sem payload.

- **Bloco "Solicitante" no chamado, e o técnico corrige o telefone do cliente.**
  Nome, empresa e telefone de quem abriu, no painel lateral — o telefone só para
  quem pode ligar. A empresa vem de `users.company_name`, escolhido por medição:
  21 de 36 contas de produção tinham o campo preenchido, 4 tinham `company_id` e
  **nenhuma** tinha só `company_id`.

  O técnico passou a editar o telefone do cliente. A causa do bloqueio anterior
  não era permissão de campo: era a guarda de atribuição de papel, que recusava
  a requisição inteira quando o corpo trazia `role` igual ao que já estava
  gravado. A guarda passou a comparar antes de recusar.

### Alterado

- **Repetir a ligação no mesmo chamado deixou de ter espera obrigatória.** Saíram
  a janela de 5 minutos entre tentativas e o teto de 3 por hora por chamado. O
  motivo é de operação, não de engenharia: a recusa mais comum é o Webphone
  fechado, e a correção é abrir e tentar de novo — a espera punia justamente o
  caminho de recuperação. Seguem de pé o teto de 20/h por ator, o lock do Redis
  contra duplo clique, e a ausência total de retry automático.

### Corrigido

- **Orientação do Webphone antes da primeira ligação da sessão.** Modal que
  lembra abrir o Webphone da API4COM, conectar com o ramal e liberar o
  microfone. Uma vez por sessão do navegador (`sessionStorage`, chave
  `helphs:webphone-api4com-ready-v1`), nunca permanente.

  ⚠️ É orientação, e **não** verificação. A auditoria da Fase 2C.6 mediu que
  detecção de prontidão é impossível hoje: as 45 operações da API4COM não têm
  nenhuma de status de ramal, o modelo `Extension` não tem `registered`,
  `online` nem `sip_status`, e a extensão Webphone instalada (manifest v3, v5.13.0)
  não expõe `externally_connectable` nem `onMessageExternal` — e seus 26 content
  scripts não incluem `helphs.healthsafetytech.com`. O fornecedor confirmou por
  escrito que não existe endpoint de presença. O `sessionStorage` registra que
  alguém **leu um aviso**, nunca que o ramal está pronto.

- **HTTP 424 do fornecedor passou a ter mensagem própria.** Era a recusa mais
  comum em produção — 3 de 5 tentativas na primeira semana — e caía no texto
  genérico de falha, levando o atendente a repetir sem abrir o Webphone. A
  API4COM confirmou por escrito que **424 significa ramal do operador offline ou
  indisponível**, o que inclui webphone fechado, desconectado ou deslogado.

  A tradução é vocabulário do HelpHS e mora num dicionário só, em
  `schemas/telefonia.py`: `424 -> reason "webphone_unavailable"`. Os outros 4xx
  seguem sem motivo público, porque inventar rótulo para eles seria publicar
  hipótese na tela de quem atende. O `provider_http_status` continua **privado**
  — persistido em `ticket_calls`, nunca na resposta ao navegador. Há sentinela
  AST impedindo que `424` volte a virar `if` em `api4com.py` ou `ligacao.py`.

## [v1.18.0] — 28/09/2026

Entrada reconstruída em 17/12/2026, só com os dois consertos de tela que
estavam acumulados em *[Não publicado]*. O changelog do produto da v1.18.0 não
os anuncia; **a prova é de medição**: em 07/10 o bundle no ar ainda declarava
`APP_VERSION` `v1.18.0` e já trazia as duas correções (ver [v1.19.0]). Os
commits entraram na `main` em 22/09 (PRs #32 e #34), antes do fechamento da
v1.17.0 (`be29848`). Então estão no ar **no mais tardar com a v1.18.0**, e
podem ter ido com a v1.17.0.

### Corrigido

- **Botão que leva a outra tela deixa de sumir no hover** (`eb0fc1c`). Visto
  na v1.15.0 em "Abrir chamado" e "Novo artigo". O `Button` com `to` vira
  `<a>`, e o `a:hover` do `base.css` do pacote (0,1,1) vencia a cor da
  variante (0,1,0). No primário, o `--text-link-hover` é o mesmo degrau do
  `--action-hover` do fundo, com contraste 1,00 nos dois temas. Nas outras
  variantes o texto virava azul-link sublinhado. O pacote não foi editado.

- **A página inteira deixa de rolar no quadro de chamados** (`62cd312`). Os
  `sr-only` são absolutos e, sem ancestral posicionado, escapavam de todo
  `overflow` e esticavam o documento: a sidebar terminava no meio da tela e
  sobrava uma faixa vazia. `relative` no `<main>` da `AppLayout` e nos três
  contêineres aninhados que rolam com `sr-only` dentro (lista da coluna,
  quadro e lista do painel do técnico). Medido antes: 1114 × 574 px no
  quadro, 973 px no painel do técnico e 3213 px na KB com 40 artigos.

### Testes

- **`e2e/rolagem-da-casca.spec.ts`**, que não depende de backend: as telas
  reais com a API interceptada e a rede barrada. Mede todo contêiner que
  rola, com e sem os `sr-only`, e exige diferença zero. Cada um dos quatro
  `relative`, tirado sozinho, derruba o teste da sua tela.

- A galeria ganha o bloco "Button como link", e o `galeria.spec.ts` compara
  no hover o par botão/link das cinco variantes, nos dois temas. Provado por
  mutação no `no-underline` e na cor do `ghost`.

## [v1.15.0] — 16/09/2026

Entrada reconstruída em 17/12/2026. Adicionado e Corrigido são
**comprovados**: anunciados no changelog do produto da v1.15.0 e na `main`
antes do fechamento da versão (`1a9a80a`). Os Testes são os da biblioteca. A v1.16.0 e a v1.17.0 não ganharam entrada
técnica; o que a `main` tinha nessas datas foi para a [v1.18.0] e para a
[v1.22.0], que dizem o porquê.

### Adicionado

- **Biblioteca de arquivos frequentes, e o anexo deles na conversa.** O acervo
  fica em `/biblioteca`, no grupo Gestão do menu, e é **só para staff** — o
  cliente não o vê, recebe o arquivo pelo que o técnico anexa. O técnico escolhe
  um item pelo seletor do chat, e ele aparece na bolha com nome e tamanho.
  (`98e10fc` — service, `LibraryPage` e modal de envio, PR #11;
  `d652f43` e `9a70098` — rota, menu, seletor e bolha, PR #14.)
  - **Item INTERNO não entra em conversa**, e a recusa é da API, com a razão
    escrita, antes de gravar. O default de visibilidade é `internal`: abrir para
    o cliente é ato explícito de quem envia, e o esquecimento falha do lado
    seguro.
  - **O link é emitido no clique, e não gravado na bolha.** Ele tem validade, e
    o `/library/{id}/download` confere a visibilidade ao emitir — um item que o
    admin fechar depois do envio para de abrir para o cliente. Um `href` gravado
    continuaria valendo para sempre.
  - Mensagem com anexo sai pelo **REST**, e não pelo WebSocket: o manipulador do
    socket lê só `content` e descarta o resto do payload, então o
    `library_file_id` sumiria em silêncio. Texto puro continua saindo pelo
    socket.
  - `content` é `min_length=1`: **não existe mensagem só com arquivo**.

- **O relatório de SLA passa a mostrar o motivo do atraso**, ao lado da
  contagem (`7e77012`, PR #12). Ele dizia *quantos* estouraram e nunca *por
  quê* — e cinco atrasos por peça em falta e cinco por chamado aberto na sexta
  às 17h dão o mesmo número e pedem providências opostas. O campo já vinha na
  resposta e no CSV; só a tela não o mostrava.

### Corrigido

- **A violação de prazo de resolução passa a ser marcada no instante de
  resolver** (`f16cf0e`, PR #10). O `check_breaches` só testa esse prazo quando
  o chamado **não** está em estado terminal, e os dois caminhos que resolvem já
  puseram o status em `resolved` quando o chamam. Chamado que passou do prazo e
  ficou **quieto** até ser resolvido chegava com a marca em `False`, e o
  indicador agregado o dava como cumprido.
  ⚠️ **O indicador de conformidade vai cair a partir desta versão**, e o número
  novo é o certo: ele passa a contar atrasos que antes passavam calados.

### Testes

- O tipo `ChatMessage` do front passou a declarar os quatro campos
  `library_file_*` que o backend já mandava desde o PR #6. O tipo honesto
  apontou **duas fixtures** que descreviam respostas que o servidor não manda
  mais.

- Nove casos novos no `ChatPanel`, provados por mutação: mandar tudo pelo
  socket mata 2, tudo pelo REST mata 1, tirar o filtro `visibility: "client"`
  mata 1, desenhar a caixa do anexo sempre mata 1.

### Provavelmente nesta versão

Sem anúncio no changelog do produto, por serem internos ou de configuração,
mas da mesma leva: os PRs #9 e #19 entraram na `main` antes do fechamento da
v1.15.0, junto com os itens anunciados.

- **A Helô ganha um modo, e o padrão é a recepcionista da Fase 1.** Os manuais
  técnicos dos sete aparelhos estão sendo reescritos, e a Fase 2 com a base
  vazia escala toda pergunta. Em `triagem` ela saúda, encerra ou escala, sem
  embedding e sem LLM; em `completa` ela é a Fase 2 como está. Nada da Fase 2
  foi removido.

  | | |
  |---|---|
  | Variável NA API | `HELO_MODO` |
  | Valores | `triagem` ou `completa` (sem diferença de maiúscula ou espaço) |
  | Padrão | `triagem` — **ausente ou valor desconhecido também é `triagem`**, com aviso no log quando o valor está preenchido e não se reconhece (ex.: `completo`) |
  | Estado hoje | não configurar: fica em `triagem` |
  | Para virar | `HELO_MODO=completa`, **só com os sete manuais publicados na Base de Conhecimento** — o gatilho e a conferência antes de virar estão em `docs/decisoes-e-regras.md`, "O modo da Helô" |

  - ⚠️ **Virar para `completa` sem manual publicado devolve escalada em toda
    pergunta.** Ela saúda, o cliente responde às três perguntas, e em vez do
    encerramento ele é transferido para um atendente, turno após turno.
  - **O modo não liga nada.** Ele é ortogonal ao `HELO_ENABLED`: desligada é
    desligada em qualquer modo. E em `triagem` a chave da DeepSeek preenchida
    não a acorda — o modo, e não a falta de configuração, é o que segura a
    Fase 2.
  - **Corrige, para o modo `triagem`, a tabela da v1.14.0.** Lá, "para ligar"
    pede `HELO_ENABLED=true` **e** `DEEPSEEK_API_KEY`, sem chave "toda
    pergunta cai na escalada", e o teto é de seis trocas. Tudo isso passa a
    valer só em `completa`. Em `triagem`, ligar é só `HELO_ENABLED=true`: a
    chave não é usada, a resposta do cliente recebe o encerramento (e não a
    escalada), e o teto é de duas falas.
  - **O pedido de humano passa por cima do teto, nos dois modos.** Na Fase 1,
    passadas as duas falas, "quero falar com um atendente" recebia silêncio;
    agora escala, grava a saída, derruba o `ai_enabled` e chama a equipe com
    "Cliente pediu atendimento humano". Resposta comum passado o teto continua
    em silêncio.
  - **O encerramento volta, e volta chamando a equipe** com "Triagem
    concluída", como na Fase 1. Ele grava `helo_saiu`: um chamado triado não
    ganha conversa nova quando o modo virar.
  - A varredura de indexação continua rodando em `triagem` (texto de artigo,
    não de cliente), para a base estar pronta no dia de virar.
  - **Limitação conhecida:** voltar de `completa` para `triagem` com conversa
    em andamento a deixa calada nesses chamados para resposta comum, sem aviso
    à equipe. Só importa com `HELO_ENABLED=true`.

- **O cache do dashboard deixa de falhar em silêncio** (`e931950`, PR #9,
  alerta #28 do CodeQL). Engolir a exceção está certo — derrubar o
  `/dashboard/stats` porque o cache não gravou trocaria degradação por
  indisponibilidade. O defeito era a mudez, não a política.

- **O `testa_smtp` parava de vazar a chave na saída** (`e931950`, PR #9).

## [v1.14.0] — 11/09/2026

Fechada com `c547100`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

Implantada **antes** de publicada: quando a versão saiu, o banco de produção
já estava no head `c9x0y1z2a3b4` e o front no ar já tinha o `85450ab`. Para o
cliente, quatro entradas — o motivo do atraso, os prazos em minutos, os
feriados fora do relógio e os consertos da tela de SLA. A Fase 2 da Helô e a
biblioteca de arquivos estão aqui e ficaram fora do texto do cliente: uma é IA
desligada à espera do documento de LGPD (`a265133`), a outra ainda não tem
tela.

### Infraestrutura

- **A `main` tem seis migrations a mais que a `v1.13.0`, e o boot passa por
  uma trava nova.** Desde a `v1.13.0` (`5e7712b`) entraram seis revisions em
  `backend/alembic/versions/`, e nenhum arquivo antigo mudou (diff de
  `5e7712b` a `9c8c068`). O `start.sh` aplica antes do uvicorn as que o banco
  ainda não tiver, numa cadeia só: head único `c9x0y1z2a3b4`, conferido lendo
  os arquivos em `9c8c068`, sem rodar o alembic. **Em produção as seis já
  rodaram:** em 11/09 o `alembic_version` do banco de produção estava em
  `c9x0y1z2a3b4`, o head (consultado no próprio banco).

  | Revision | Pai | O que faz | Aditiva? |
  |---|---|---|---|
  | `a7b8c9d0e1f2` | `z6u7v8w9x0y1` | SLA em minutos: renomeia `*_hours` → `*_minutes` em `sla_configs` e multiplica os valores por 60 | **não** |
  | `b8c9d0e1f2a3` | `a7b8c9d0e1f2` | `tickets.sla_breach_justification` (TEXT, nulável) | sim |
  | `c9d0e1f2a3b4` | `b8c9d0e1f2a3` | biblioteca: ENUM `libraryvisibility`, tabela `library_files`, `chat_messages.library_file_id` (FK `SET NULL`) | sim |
  | `a7v8w9x0y1z2` | `c9d0e1f2a3b4` | base vetorial da Helô: `helo_chunks` (`vector(1024)`) e `helo_indexacao` | cria tabelas; **exige a extensão `vector`** (ver abaixo) |
  | `b8w9x0y1z2a3` | `a7v8w9x0y1z2` | `tickets.helo_saiu` (boolean NOT NULL, padrão `false`) | sim |
  | `c9x0y1z2a3b4` | `b8w9x0y1z2a3` | `kb_articles.helo_pode_ler` (boolean NOT NULL, padrão `true`) | sim |

  - ⚠️ **O downgrade da `a7b8c9d0e1f2` perde dado.** Ele divide por 60 com
    `GREATEST(x / 60, 1)`, então os 30 min da Crítica voltariam como 1 h.
    Descer depois de gravar prazo em minutos não devolve o que havia.
  - **As migrations irmãs foram enfileiradas para não haver dois heads.** SLA,
    biblioteca e Helô saíram do mesmo pai (`z6u7v8w9x0y1`). Com dois heads o
    `alembic upgrade head` recusa, e o contêiner morreria com build verde. A
    biblioteca foi reapontada para depois do SLA (`3dabcff`). A da Helô foi
    reapontada duas vezes, dentro dos merges (`0a3f96a`, `b501ed3`); a segunda
    quem pegou foi o CI no merge ref, porque o `alembic heads` local só via a
    branch. As migrations que já estavam na `main` não foram tocadas.
  - ⚠️ **A `a7v8w9x0y1z2` foi reescrita e reapontada enquanto só existia na
    branch.** Desde `9c8c068` ela está na `main`: a partir daqui é imutável, e
    qualquer conserto vira revision nova.
  - ⚠️ **A API sobe antes do front.** O front da `main` manda só
    `response_time_minutes` e `resolve_time_minutes` no `PATCH` de
    `/sla-configs/{id}` e lê os minutos da resposta. A API da `v1.13.0` só
    conhece `*_hours` e não proíbe campo extra: o `PATCH` responde 200 sem
    mudar prazo nenhum, e a lista recebe `undefined` onde espera os minutos. O
    contrário é seguro, porque a API da `main` ainda aceita `*_hours` na
    escrita, como ponte (`backend/app/schemas/sla.py`).
  - ⚠️ **Com a API da `main`, resolver pela tela um chamado fora do prazo dá
    422**, pelo botão de resolver e pela troca de status, até o front ganhar o
    campo `sla_breach_justification`, que ele não tem hoje. Nenhuma ordem de
    subida resolve isso: é decisão de deploy. Detalhe no item "Justificativa
    obrigatória ao resolver chamado fora do prazo", em Adicionado.
  - **Trava de alvo remoto nas migrations** (`161c973`). O `alembic/env.py`
    chama `exige_alvo_liberado` (`app/utils/migrations.py`) antes de qualquer
    conexão. Host local (`localhost`, `127.0.0.1`, `::1`) ou URL sem host
    passa. Qualquer outro host só passa com `ALEMBIC_ALVO_REMOTO_LIBERADO=1`,
    exatamente `"1"`: `true`, `sim` e `yes` não liberam. Vale para todo comando
    que carrega o `env.py` (upgrade, downgrade, stamp, check). O motivo é a
    dívida registrada em `docs/decisoes-e-regras.md`: um `.env` de
    desenvolvimento pode apontar para produção, e um `alembic upgrade head` de
    teste aplicaria DDL lá sem perguntar.
    - **O painel não precisa de nada.** A liberação vem na própria linha do
      `start.sh` (`ALEMBIC_ALVO_REMOTO_LIBERADO=1 alembic upgrade head`), e a
      imagem sobe por `CMD ["/app/start.sh"]`. Uma variável no painel foi
      recusada de propósito, porque esquecer de configurá-la derrubaria o
      deploy.
    - ⚠️ **Só um cenário faz a trava derrubar o boot:** o serviço da API no
      EasyPanel ter um comando de start próprio, que substitua o `CMD` da
      imagem e chame o `alembic` sem a liberação. Isso não se confere daqui;
      confira no painel. O sintoma seria o de sempre: build verde, contêiner
      que não sobe e, no log, `Migration apontada para um banco REMOTO`.
    - A trava cobre **só o alembic**: `python -c`, `psql` e os scripts avulsos
      que gravam (`importa_manuais_para_kb.py --aplicar`,
      `aplica_sla_aprovado.py --aplicar`) continuam indo para onde o `.env`
      apontar. O aviso da importação está na "Ordem de subida", no item do
      quinto serviço.
  - **Dependência nova na imagem da API:** `pgvector==0.4.1`, só o adaptador
    SQLAlchemy/asyncpg, sem modelo e sem torch. Ele arrasta o `numpy`: 53,49 MB
    medidos, o maior pacote do ambiente do backend. Entra no rebuild normal do
    deploy.

- **A Helô ganha um QUINTO SERVIÇO no EasyPanel: o embedding.** É o que o
  painel vai precisar, e nada disto sobe sozinho.

  | | |
  |---|---|
  | Serviço | `helphs-embedding` (nome sugerido; o que vale é a URL bater com a variável) |
  | Fonte | mesmo repositório, **contexto `backend/`**, Dockerfile em `backend/servico_embedding/Dockerfile` |
  | Porta interna | **8080** — não publicar na internet: só a API precisa alcançá-la. O serviço **não tem autenticação** nas rotas; a porta fechada é a proteção |
  | Healthcheck | `GET /health` — responde **503 enquanto o modelo não carregou**, 200 com `{"dimensao": 1024}` |
  | Variável NA API | `HELO_EMBEDDING_URL=http://helphs-embedding:8080` |
  | Variável opcional na API | `HELO_EMBEDDING_TIMEOUT_SECONDS` (padrão 10) |
  | Variável opcional no serviço | `HELO_THREADS` (padrão 1) |

  E o interruptor dela, que é de outra natureza e não está na tabela acima
  porque não é do serviço de embedding — é da API:

  | | |
  |---|---|
  | Variável NA API | `HELO_ENABLED` — **ausente ou `false` = ela não fala** |
  | Estado hoje | **não configurada, de propósito.** Ela sobe desligada |
  | Para ligar | `HELO_ENABLED=true` **e** `DEEPSEEK_API_KEY` preenchida |
  | Opcional NA API | `HELO_INDEXACAO_INTERVALO_SEGUNDOS` — padrão 300; zero desliga a varredura |

  - ⚠️ **Ligar é decisão, e está travada por fora do código.** A Política de
    Privacidade ainda tem marcador em aberto e os Termos de Uso não existem;
    enquanto isso, uma IA falando com cliente não pode ser ligada. O padrão
    `false` no `config.py` é a rede: sem ele, o deploy seguinte faria a IA
    começar a falar com o cliente sem ninguém ter pedido.
  - **Ligada sem chave da DeepSeek ela não fica pela metade.** A saudação sai
    igual (é montada sem IA), e do segundo turno em diante toda pergunta cai
    na escalada com mensagem neutra — o chamado vai para a equipe, com o
    motivo `a IA não respondeu` na notificação. Nada trava, mas ela também não
    resolve nada: é o pior dos dois mundos, e é por isso que as duas variáveis
    andam juntas.

  - ⚠️ **O build baixa 543 MB de modelo** e leva o tempo disso. É de propósito:
    baixar no start faria cada reinício depender da rede do servidor e do
    Hugging Face estarem de pé. Se o download falhar, o build falha — que é o
    lugar certo para descobrir. A imagem pronta sobe sem rede nenhuma.
    O modelo (`Xenova/bge-m3`, quantizado) fica **preso por revisão e por
    SHA-256** em `backend/servico_embedding/baixa_modelo.py`, e não pelo nome
    (`f13cf12`). Embedding de um modelo não se compara com o de outro, e a
    busca pioraria sem erro nenhum. Hash que não bate derruba o build.
    ⚠️ Trocar a revisão ou o hash é trocar de modelo: a base inteira precisa
    ser reembutida e o teto de 0,25 remedido. Trocar a **dimensão** (1024)
    exige migration, porque ela é tipo de coluna (`vector(1024)`). A API
    confere a dimensão de cada vetor que recebe (`8930bb6`).
  - **Memória: piso de 864 MB residentes**, medido, com o modelo carregado e
    sem calcular nada. O pico numa pergunta de cliente é 866 MB. Cold start de
    2,9 s. Um worker, e o Dockerfile fixa isso: dois seriam 1,7 GB para atender
    uma fila que hoje é de uma pergunta por vez.
    O pico cresce com o **lote**, e por isso o lote tem teto de **4 textos**,
    conferido dos dois lados (`f89c6c3`, `f13cf12`): a API fatia sozinha
    (`TETO_DO_LOTE` em `helo_embedding.py`), e o serviço recusa lote maior com
    422. Medido em 09/09 com o bge-m3 quantizado e trechos do tamanho dos
    manuais, não perguntas de cliente: 905 MB com 1 trecho, 1,2 GB com 8,
    1,9 GB com 24 e 3,7 GB com os 74 da base. Segundo o `f89c6c3`, o servidor
    tinha ~5,1 GB livres e é o mesmo que compila as imagens no deploy, porque
    não há registry.
  - **A API não quebra sem ele.** Sem `HELO_EMBEDDING_URL`, o cliente devolve
    `None` em silêncio — é o estado de hoje, com a Helô desligada. Com a URL
    configurada e o serviço fora do ar, qualquer falha (timeout, conexão
    recusada, 503, resposta fora do contrato) também devolve `None`: a busca
    não acontece, o bloco de contexto recebe a string `NADA ENCONTRADO` e a
    Helô **escala com mensagem neutra**. Nenhum chamado fica preso, e nenhuma
    dessas falhas aparece como erro na tela do cliente.
  - ⚠️ **Antes do primeiro deploy da API com esta versão**, alguém com
    superusuário precisa rodar `CREATE EXTENSION vector;` no banco de produção.
    A migration `a7v8w9x0y1z2` EXIGE a extensão e recusa criá-la — criar
    exigiria superusuário no boot do contêiner, para sempre, por causa de um
    comando que roda uma vez. Sem a extensão, a migration falha com mensagem
    dizendo exatamente isto, e a API não sobe (`65deedb`).
    - ✅ **Em produção, já feito.** Em 11/09 o banco de produção estava no
      head (`c9x0y1z2a3b4`), e só se chega lá com a `a7v8w9x0y1z2` aplicada.
      O aviso continua valendo para qualquer outro banco: staging, dev,
      restauração de backup.
    - A extensão é **por banco**, não por servidor. A imagem com pgvector só
      põe os arquivos no lugar; o `CREATE EXTENSION` ainda precisa rodar
      conectado ao banco que vai usá-la. Se o próprio comando falhar com
      `could not open extension control file`, falta o pgvector no servidor
      Postgres, e o conserto é de infraestrutura, não de banco.
    - Isto vale para **qualquer** deploy da API a partir da `main` desde
      `9c8c068` (PR #3): a cadeia de migrations é linear e a `a7v8w9x0y1z2`
      está nela. Não confunda com a "Trava de alvo remoto nas migrations", no
      item das seis migrations, que com o comando de start da imagem passa
      sozinha.
    - No boot, a migration só **lê** `pg_extension`. O usuário da aplicação
      não precisa de privilégio especial.
    - ⚠️ **Vale também fora de produção** (lido nos arquivos, não rodado). O
      `backend/docker-compose.dev.yml` e o `backend/docker-compose.staging.yml`
      sobem `postgres:15-alpine`, a imagem oficial, sem pgvector (o `b56b41c`
      registra o mesmo para a `postgres:16`), e nenhum dos dois mudou desde a
      `v1.13.0`. A Rota A do `desenvolvimento-local.md`, "a padrão", para no
      `python -m alembic upgrade head`. Na Rota B o `pgserver` traz o pgvector
      (0.6.2, segundo o `b56b41c`), mas o guia cria o `helpdesk_db` sem
      `CREATE EXTENSION`, e ela precisa rodar nesse banco antes da migration.
  - **Ordem de subida:** extensão no banco → serviço de embedding → API (com o
    comando de start da própria imagem, `/app/start.sh`; ver "Trava de alvo
    remoto nas migrations", no item das seis migrations) → importar os três
    manuais (`scripts/importa_manuais_para_kb.py`; eles nascem rascunho) →
    alguém lê e publica → a varredura indexa em até 5 min → (depois, e só
    depois do documento de LGPD) `HELO_ENABLED=true`. A API com a variável
    apontando para um serviço que não existe funciona (escala em tudo), mas não
    responde nada de útil.
    - ⚠️ O front sobe **depois** da API, nunca antes: o front da `main` fala
      só minutos na `/sla-config` (ver "A API sobe antes do front", no item
      das seis migrations).
    - ⚠️ **A importação grava no banco para onde o `.env` de quem roda
      apontar**, e a trava de alvo remoto não a cobre. Sem `--aplicar` é
      relatório. Com `--aplicar`, que exige `--autor`, ela grava. Rodar de uma
      árvore cujo `.env` aponta para produção é gravar em produção, então
      confira o alvo antes.
  - **Como conferir que subiu certo, sem ligar a Helô:** `GET /health` do
    serviço de embedding respondendo 200 com `{"dimensao": 1024}`. No banco,
    `SELECT count(*) FROM helo_chunks WHERE embedding IS NOT NULL` devolve
    **0** até os manuais serem importados e publicados — a base nasce vazia, de
    propósito — e **46** depois, com estes três manuais (medido em 10/09 num
    banco local). Tudo verde e `HELO_ENABLED` ausente é o estado pretendido:
    tudo pronto, ela calada.

### Segurança

- **O baseline de dependências acompanha a troca de id do `aiosmtplib`**
  (`c41a145`). O `pip-audit` passou a reportar a falha do STARTTLS do
  `aiosmtplib`, antes `CVE-2026-55558`, como `PYSEC-2026-3805`. É a mesma
  vulnerabilidade, com o texto de impacto idêntico. Como o gate indexa por
  id, no mesmo dia ela apareceu como "nova" e como entrada "obsoleta". A
  justificativa foi mantida palavra por palavra, porque é a da análise de
  01/09: segundo ela, produção usa TLS implícito na 465, e o `config.py`
  derruba o boot se configurarem STARTTLS com o `aiosmtplib` vulnerável. O
  SMTP de produção não foi medido de novo.

- **As três advisories novas do front foram fechadas por conserto, e nenhuma
  entrou no baseline**: `js-yaml` GHSA-2883-xcg3-v3hh (high, → 4.3.2),
  `vitest` GHSA-82fw-gwwq-j7x9 (→ 4.1.11, com a família junto, que é presa por
  *peer* na versão exata) e `baseline-browser-mapping` GHSA-w5vr-8v7q-w6rv
  (→ 2.11.21). Subir o `vitest` fechou junto as três **críticas** do
  `@vitest/browser` que estavam aceitas desde 02/09, e as seis entradas
  obsoletas saíram do baseline. Total: **15 → 9**, com critical e moderate a
  zero.

### Adicionado

- **Biblioteca de arquivos frequentes**, com anexo direto na conversa: o que a
  equipe manda toda hora deixa de ser reenviado (`b953d39`, PR #6).
  - ⚠️ **Por enquanto é só backend.** As rotas existem (`GET/POST /library`,
    `PATCH/DELETE /library/{id}`, `GET /library/{id}/download`), mas o front
    não tem tela nem chamada para elas: nenhuma ocorrência em `frontend/src`.
  - A visibilidade nasce `internal`, e abrir um arquivo para o cliente é
    decisão explícita. O acervo é ferramenta de atendimento: só admin e
    técnico listam, e só admin cadastra, edita e apaga. O cliente só baixa o
    que estiver aberto para cliente; o resto responde como não encontrado.
  - O arquivo passa pelo mesmo caminho dos anexos de chamado (limite de
    tamanho, ClamAV, armazenamento). É guardado uma vez e apontado por muitas
    mensagens. A migration é a `c9d0e1f2a3b4`, aditiva; o downgrade derruba a
    tabela e a coluna, mas não apaga os arquivos em disco.

- **Feriado nacional entra no relógio do SLA**, com o Carnaval **calculado** a
  partir da Páscoa (`dateutil.easter`), e não escrito à mão ano a ano
  (`5f7a99f`, PR #7).
  ⚠️ Feriado municipal e ponto facultativo por decreto **não** entram, por
  decisão registrada em `backend/app/utils/feriados.py`.
  - ⚠️ **Em 2027 um teste fica vermelho sozinho, de propósito.** O
    `ANOS_CONFERIDOS`, em `feriados.py`, só tem 2026. Em produção, ano fora do
    conjunto só gera `logger.warning`, sem erro. A suíte reprova até alguém
    conferir Corpus Christi e as emendas do ano novo.
  - Dependência nova na imagem da API: `holidays==0.65`, presa de propósito.
    `types-python-dateutil` entra só no ambiente de desenvolvimento.

- **Justificativa obrigatória ao resolver chamado fora do prazo** (`105878d`,
  PR #4). `POST /tickets/{id}/resolve` e `PATCH /tickets/{id}/status` (para
  `resolved`) recusam com 422 quando o prazo de primeira resposta ou o de
  resolução passou e não veio `sla_breach_justification`. A violação é
  calculada pela data, não pelas marcas `sla_*_breach`, que chegam falsas
  justamente no chamado vencido e esquecido. A coluna é
  `tickets.sla_breach_justification`, criada pela migration `b8c9d0e1f2a3`
  (aditiva).
  - ⚠️ **O front ainda não tem o campo.** Não há nenhuma ocorrência de
    `sla_breach_justification` em `frontend/src`. Depois do deploy do backend,
    resolver pela tela um chamado fora do prazo recebe **422**, tanto pelo
    botão de resolver quanto pela troca de status. Segundo o `105878d`, o
    modal vem depois.
  - `backend/scripts/diagnostico_sla_violado.py` (`2c3c7b1`) é só leitura,
    sem `--aplicar`. Ele mede, contra o dado real, quantos chamados
    resolvidos passariam a contar como violados: o `check_breaches` pula o
    teste de resolução em estado terminal, e o indicador agregado subconta.
    Existe para a proposta ao SGI levar número medido. Nenhum resultado de
    execução está registrado.

- **O formulário de SLA passa a falar minutos**, o que torna os 30 min da
  Crítica escrevíveis pela tela. Recusado o campo com seletor de unidade:
  trocar "minutos" por "horas" sem mexer no número multiplicaria o prazo por 60
  em silêncio, e o formulário passaria a converter nos dois sentidos.
- **A base da Helô passa a ser a Base de Conhecimento.** A fonte deixou de ser
  uma pasta de manuais: artigo com `status = published` e `helo_pode_ler =
  true` alimenta as respostas dela sem ninguém rodar nada. Uma varredura
  periódica dentro da API indexa o que é novo ou editado; despublicar tira o
  texto das respostas no mesmo instante, porque a busca filtra ao vivo.
  - ⚠️ **Publicar artigo passa a mudar o que a Helô diz para o cliente.** O
    suporte não tinha esse poder e não sabe que passou a ter. Passo a passo
    errado num artigo publicado vira procedimento errado ditado ao cliente, com
    a fonte citada. Artigo **sem produto vinculado vale para TODOS os
    aparelhos**. Para manter um artigo na barra lateral e fora da IA, há a
    marcação própria (`helo_pode_ler`) — não é tag, e não é despublicar.
    ⚠️ **A marcação ainda não está na tela.** A API aceita e devolve o campo,
    mas o formulário da KB não o mostra (nenhuma ocorrência em
    `frontend/src`). Pela tela, todo artigo nasce com `true` e fica assim.
  - Os três manuais técnicos entram por `scripts/importa_manuais_para_kb.py`,
    como **rascunho**, já com as senhas redigidas; uma pessoa lê e publica. Ali,
    produto que não casa com o cadastro é erro fatal — o oposto da tela, e de
    propósito. Casar com dois produtos também é fatal: `products.name` não é
    único no banco, e a trava ficou no script para não virar constraint
    rodando no boot contra dados que podem ter duplicata (decisão de
    `1400812`). O importador substitui o `ingere_manuais.py`, apagado em
    `06ec337`. Os manuais ficam **fora do repositório** (`--pasta` ou
    `HELO_MANUAIS_DIR`, sem padrão), porque o repositório é público e o
    manual do Phoebus traz senhas.
  - **Redigir e detectar são funções separadas, com contratos opostos**
    (`4fae9bd`). Em `c1b3683` as duas foram para `app/services/helo_texto.py`,
    para não existirem dois redatores. O redator é preciso e troca a senha do
    manual por um marcador. O detector é largo de propósito: pega linha que
    fala de senha, código, PIN ou credencial e traz três ou mais dígitos que
    não sejam número formatado. Ele não redige; confere se esses dígitos
    sobreviveram no texto que iria ao banco. Se sobreviveram, a importação
    para, sem transcrever a senha, e a varredura isola aquele artigo com log
    `ERROR` a cada rodada. Calibrado contra os oito arquivos de 09/09, ele
    acusa exatamente as três linhas conhecidas do Phoebus.
  - **O trecho que exige senha de administrador é marcado, não excluído**
    (`helo_chunks.exige_credencial_admin`, `9316a80`). Excluído, a busca não
    acharia nada e a Helô escalaria sem saber por quê. Com a marca, ela
    recebe o trecho junto com a instrução de escalar dizendo que o
    procedimento exige senha de administrador, que ela não tem e não pode
    fornecer.
  - Nova coluna `kb_articles.helo_pode_ler` (migration `c9x0y1z2a3b4`, aditiva,
    padrão `true`). O padrão `true` cobre sem backfill o acervo de 10/09: um
    artigo publicado, número informado pelo Rickelme e não medido. Com esse
    acervo o opt-in (padrão `false`) foi recusado, e a decisão está datada
    para ser revista se o acervo crescer. A `a7v8w9x0y1z2`, que até
    `9c8c068` só existia na branch da Helô, foi reescrita no formato final em
    vez de ganhar uma migration destrutiva, e nenhuma tabela é derrubada no
    deploy (`06ec337`). As tabelas da versão anterior (`helo_documents`,
    `helo_chunk_products`) nunca chegaram à `main`.
  - **A varredura** (`app/services/helo_indexacao.py`, subida no `lifespan`)
    compara o SHA-256 do **resultado do corte**. O `updated_at` não serve,
    porque anda a cada visualização, e o texto cru não enxerga mudança na
    receita de corte. Ela grava artigo por artigo. Com o serviço de embedding
    fora, encerra a rodada no primeiro artigo sem gravar nada. Uma trava no
    Redis impede rodada dupla, e sem `HELO_EMBEDDING_URL` o laço nem sobe.
    ⚠️ Editar um artigo reindexa **todos** os trechos dele, com ids novos e
    embedding pago de novo; a dívida está registrada em
    `docs/decisoes-e-regras.md`.
- **A Helô passa a resolver o que está documentado (Fase 2).** Ela deixou de
  ser recepcionista: busca nos manuais por similaridade, responde em passos
  numerados citando a fonte, e escala o que não está na base. **A saudação
  continua sem LLM** — previsível, instantânea e grátis, e é a primeira coisa
  que o cliente lê; o modelo entra a partir do segundo turno.
  - O teto deixou de ser de duas falas e virou de **seis trocas**, e ele
    **escala** em vez de emudecer (`813ee0b`).
  - **O que se decide sem o modelo vem antes do modelo.** Os interruptores, o
    humano já na conversa, o teto de trocas e o pedido explícito de humano são
    conferidos antes da chamada ao LLM. Assim, "quero falar com uma pessoa"
    escala na hora mesmo com o LLM fora do ar. A busca vetorial roda num
    SAVEPOINT próprio: sem a extensão, sem a tabela ou com erro de consulta,
    ela segue com a base vazia e escala, sem levar junto a mensagem do
    cliente.
  - **Escalar encerra a conversa dela naquele chamado**, o que a Fase 1
    prometia e não fazia, e o histórico do chamado passa a registrar o motivo.
    O botão "Desligar IA neste chamado" continua sendo só do técnico — ele só
    cai junto quando foi o **cliente** quem pediu para falar com uma pessoa.
    Em 09/09, escalar gravava `ai_enabled = False`, o que desligava junto a
    sugestão de resposta e o resumo do técnico justamente nos chamados em que
    a IA já tinha falhado. Um dia depois (`2622218`), a saída dela virou campo
    próprio: `tickets.helo_saiu` (migration `b8w9x0y1z2a3`, aditiva), gravado
    nos quatro motivos de saída. O histórico registra `helo_saiu` sem autor,
    com o motivo no comentário. O campo não aparece no front (nenhuma
    ocorrência em `frontend/src`): o técnico lê o motivo no histórico. O
    gravador de histórico saiu de `routers/tickets.py` para
    `app/utils/history.py` (`registra_historico`), porque o import de volta
    seria ciclo.
  - Desde 10/09 a base é a **Base de Conhecimento** (ver o item "A base da
    Helô passa a ser a Base de Conhecimento", acima): a busca enxerga artigo
    **publicado**, marcado para a Helô, e que sirva ao **produto daquele
    chamado**. Ficha comercial, com preço, não entra na Base.
    - **Chamado sem produto não recebe nada**, nem o artigo que vale para
      todos os aparelhos. Sem saber qual aparelho está na mão do cliente,
      citar procedimento é o mais arriscado, então ela escala. Era
      comportamento herdado e virou decisão em 10/09 (`0b82bc6`).
    - O filtro por tipo de documento de 09/09 (`392cb25`), que recusava a
      ficha comercial na busca, morreu com a troca de fonte (`06ec337`). No
      iBlow 10 Pro a ficha diz "Health App" e o manual diz "i-SOBER". A
      proteção contra a ficha passou a ser ela não ser publicada na Base com a
      marcação da Helô ligada.
  - ⚠️ **Só três dos sete produtos têm manual técnico** (Titan, Phoebus,
    iBlow 10 Pro). Para Deimos, EBS-010, Mark X e Mercury a base vem vazia em
    todo turno e ela sempre escala. É decisão de escopo, não defeito.
- **A busca para de entregar trecho longe demais** (`767fca1`). Ordenar não é
  filtrar: sem teto, ela devolvia sempre os quatro trechos mais próximos por
  mais longe que estivessem — "como conecto na impressora" num aparelho sem
  impressora entregava o passo a passo de ligar. O corte de **0,25** saiu de
  medição com 40 perguntas rotuladas contra o corpus real, não de palpite; nas
  mesmas 40, os trechos entregues ao modelo caem de 160 para 25. Ele barra as
  13 perguntas sem resposta. Das 27 com resposta, preservava 22 em 09/09 e 21
  na remedição de 10/09, contra os três manuais já como artigo. Tudo o que é
  cortado cai no mesmo `NADA ENCONTRADO`.
  - ⚠️ **O número é frágil, e o código diz isso** (`helo_base.py`). A margem
    até a pergunta sem resposta mais próxima é 0,007 (era 0,009). As duas
    populações se sobrepõem entre 0,25 e 0,26: o teste de pooling tem um
    acerto a 0,2533 que o corte mata. E a medição vale só para o bge-m3 e
    estes textos.
  - **Os acertos preservados são o melhor caso** (`77f8b38`). As 27 perguntas
    com resposta foram escritas por quem já tinha lido os manuais, com as
    palavras do manual. Em produção o número é menor.
  - O teto virou dívida com gatilho (`00e4bf5`). Remedir quando o acervo
    indexado mudar de ordem de grandeza (46 trechos em 10/09), quando entrar
    artigo de um produto que hoje não tem manual, ou quando trocar o modelo de
    embedding. O método e as 40 perguntas, verbatim, estão em
    `docs/decisoes-e-regras.md`.

### Alterado

- O `__version__` do backend (`backend/app/__init__.py`) vai de 1.12.0 para
  1.13.0 e acompanha o produto (`b2de6d8`). Quem pegou a defasagem foi o
  `test_a_versao_do_backend_acompanha_a_versao_do_produto`, que derrubou o CI
  da `main`. É a terceira defasagem desse número e a primeira percebida na
  hora. Só muda o `info.version` do OpenAPI.

- **Os prazos de SLA foram cortados pela metade e passam a ser contados em
  minutos** (`d3921b0`, PR #4). A Crítica responde em **30 min** — valor que a
  tela não conseguia escrever, aplicado por script, e que foi a origem dos
  quatro defeitos da `/sla-config` corrigidos em 10/09. As colunas mudam de
  nome e de unidade na migration `a7b8c9d0e1f2` (ver Infraestrutura: o
  downgrade perde dado).
  - O script é o `backend/scripts/aplica_sla_aprovado.py` (`659cd78`):
    avulso, idempotente, relatório por padrão, e só grava com `--aplicar`;
    `--por` atribui autor no `audit_log`. Ele escreve só em `sla_configs` e
    `audit_logs`, e um teste proíbe `UPDATE` em `tickets`. Não é migration
    porque prazo é configuração do cliente, e migration aplicaria no boot. A
    condição de saída que ele mesmo declarou ("quando a tela de SLA aceitar
    minutos") foi cumprida em `9e41693`, e o script continua no repositório.
  - A semente de SLA só cria o que não existe. Banco que já tem as quatro
    linhas segue com os prazos antigos até alguém editar pela tela ou rodar
    o script.

- A lista de SLA passa a mostrar o prazo exato (`30min`) no lugar do traço,
  pelo mesmo formatador da dica de edição.

### Corrigido

- **Resolver pela tela um chamado fora do prazo deixa de dar 422 sem saída**
  (`85450ab`). O backend exige `sla_breach_justification` desde o `105878d`
  (PR #4), e o front nunca ganhou o campo. Em 11/09 isso estava em produção:
  banco no head `c9x0y1z2a3b4` e front de 10/09 sem o campo em nenhum dos 65
  arquivos do bundle. Quem concluía um chamado vencido via um toast de 4 s com
  o nome técnico do campo, e cada nova tentativa devolvia o mesmo 422.
  - O campo "Motivo do atraso" aparece quando o **servidor** tem certeza: marca
    de violação ligada, ou o próprio 422, que passa a abrir o campo no modal,
    com o foco nele e o aviso de qual prazo passou, em vez do toast. Vale para
    "Concluir ticket" e para "Alterar status" → Resolvido.
  - ⚠️ **Prever pela data foi recusado.** O front não recebe a pausa acumulada
    (`sla_total_paused_ms`), e o relatório de SLA violado filtra pela
    **presença** da justificativa: um falso positivo poria no relatório um
    chamado que não violou nada. Pela mesma razão, nada sobra de um pedido
    para o outro: o Cancelar limpa, trocar de chamado na mesma tela zera, o
    modal não fecha com a resposta a caminho, e só vai no corpo o que está
    exigido na tela.
  - O histórico passa a mostrar a entrada com nome legível e o texto. Antes
    aparecia `sla_breach_justification` cru, e o texto sumia.
  - Um teste do front lê `backend/app/routers/tickets.py` e reprova se a recusa
    deixar de ser 422, de citar o campo ou de dizer qual prazo passou; outro
    confere o limite de 2000 contra `schemas/ticket.py`.
  - **Só front:** sobe sem migration e sem deploy do backend. Desenho, riscos
    que ficam e o que ficou de fora em
    `docs/superpowers/specs/2026-09-11-justificativa-de-sla-na-tela-design.md`.

- **`/sla-config` mostrava "nullh" na Crítica.** O front declarava
  `response_time_hours: number` e o backend manda `int | None` — o campo é
  derivado dos minutos e vale `None` quando o prazo não é hora cheia.
  `null < 24` é `true`, a interpolação escrevia `${null}h`, e **nem o
  TypeScript nem o runtime avisaram**, porque o tipo dizia que não podia
  acontecer.

- **O subtítulo da `/sla-config` prometia 08h–18h**, e a jornada é 08h–17h
  (`_WORK_START = 8`, `_WORK_END = 17`). Quem abria chamado às 17h30 lia que
  ainda estava no expediente, e o relógio já tinha rolado para o dia seguinte.

- **Editar a Crítica apagava os 30 min**: o formulário só falava em horas
  inteiras e trocava o prazo por um número redondo, calado.
- **A equipe era chamada a cada fala da Helô, e o aviso mentia o motivo.** Com
  ela falando uma vez por chamado, um aviso por chamado. Com seis trocas, todo
  técnico e todo admin passaria a receber até seis notificações por chamado —
  cinco delas dizendo "Triagem concluída" com a conversa em andamento. Agora a
  equipe só é chamada quando ela **sai de cena**, e o aviso diz por quê: o
  pedido de humano continua sendo o único que muda a ordem da fila, e os
  outros três motivos (o modelo decidiu, o teto estourou, a IA não respondeu)
  chegam com o motivo escrito — inclusive o que o próprio modelo redigiu.
- **Falha da Helô não custa mais a mensagem do cliente.** A fala dela nasce no
  mesmo commit da fala do cliente, e em PostgreSQL um erro de consulta aborta a
  transação inteira: um defeito dentro dela derrubava o `POST` e apagava junto o
  que o cliente tinha acabado de escrever — ele digitava, enviava e via um erro.
  A Helô agora roda dentro de um SAVEPOINT, e o que falha é só ela. O defeito
  vai para o log com o traço; engolir é para proteger o cliente, não para
  esconder o defeito.
- **A sugestão de resposta ao técnico perdia o começo da conversa.** A janela
  era de 10 mensagens, e bastava enquanto um chamado triado tinha três. Com
  seis trocas a conversa chega a 13, e a janela cortava justamente a resposta
  do cliente às perguntas da triagem — a mensagem mais útil que existe para
  sugerir uma resposta. A janela passa a sair do teto de trocas, e as duas
  coisas se movem juntas.

### Removido

- O `formatHours` da `/sla-config`, que perdeu o último chamador quando a lista
  passou a falar minutos.

### CI

- **O Postgres do CI passa a ser `pgvector/pgvector:pg16`** (`b56b41c`). O
  `postgres:16` oficial não traz a extensão e quebraria o
  `test_migrations_postgres.py`, o teste que reproduz o boot do contêiner.
  Desligá-lo com `skipif` foi recusado por isso. O `pgserver` local já traz o
  pgvector, então o teste ficaria verde no laptop e vermelho só no PR.
  - ⚠️ **Só o `ci.yml` foi trocado.** O `e2e.yml`, que só roda à mão,
    continua em `postgres:16`, sem nenhum `CREATE EXTENSION`, e roda `alembic
    upgrade head` no passo "Migrations". Desde `9c8c068` a `a7v8w9x0y1z2` está
    na cadeia e recusa subir sem a extensão, então o e2e para nesse passo.
    Lido no workflow, não rodado. O último commit no `e2e.yml` é o `3478bae`,
    de 24/08.

### Testes

- Os testes de feriado passam a contar em minutos (`c41a145`). Os valores
  esperados não mudam (4 h = 240 min): o feriado decide quais dias contam, e a
  unidade decide quanto se conta.

- **A trava de alvo remoto é testada rodando o alembic de verdade**
  (`backend/tests/test_alvo_da_migration.py`, `161c973`). O teste roda
  `python -m alembic upgrade head` em subprocesso contra uma URL remota, num
  endereço reservado para documentação. Outro teste lê o `start.sh` e confere
  que o nome da variável bate com a constante: renomear só um dos lados
  travaria o deploy com build verde.

- **Teste de presença: toda coluna do modelo existe depois do `upgrade
  head`** (`test_o_modelo_nao_anda_na_frente_das_migrations`, `2622218`). Os
  testes que montam o schema com `create_all` ficam verdes mesmo com coluna
  sem migration, e quem descobriria seria o contêiner, com `UndefinedColumn`
  em produção. Nenhuma deriva antiga foi encontrada.

- **Cobertura do front, fase 5** (`6327f2d`, PR #1). Os números foram medidos
  na árvore do PR, antes da junção com o design system: arquivos de teste de
  40 para 49, casos de 352 para 511, statements de 66,86% para 74,90%. A suíte
  da `main` depois da junção é a da linha "Suíte do front em 96 arquivos".
  Uma revisão adversarial reprovou dois arquivos. Em `ticketConstants` havia
  teste comparando o dado com ele mesmo: sobreviviam 8 de 10 mutantes, agora
  0 de 10. No `changelog`, três testes não tocavam `changelog.ts`. Entrou a
  `TABELA_CONGELADA` das versões publicadas, e publicar passa a custar duas
  edições.
  - A junção com a publicação da v1.13.0 (PR #5) derrubou a `main`, porque
    faltava congelar a v1.12.0 (`abb1305`). O resumo congelado saiu de uma
    reimplementação independente, conferida antes contra as 14 linhas já
    congeladas. Copiá-lo da mensagem de falha deixaria o teste ditar o
    próprio valor.
  - ⚠️ O PR #1 também versionou `frontend/scripts/.capturas-anteriores.json`
    (`5a26e45`, commit só com o título genérico "Create
    .capturas-anteriores.json", sem corpo): 17.645.492 bytes de PNG em base64,
    a referência do comparador de capturas. O `frontend/.gitignore` já excluía
    esse caminho quando ele entrou (`4e99a21`, 13h25 de 09/09; o arquivo, às
    15h35). Tirar o arquivo da árvore não o tira do histórico, e nenhum commit
    decidiu o que fazer com ele.

- **O agrupamento do embedding ganha teste que pega falha muda** (`f89c6c3`,
  `test_helo_pooling_postgres.py`). As três formas de errar o pooling
  (ignorar a máscara de atenção, usar só o CLS, não normalizar) produzem
  vetor com dimensão e tipo certos, sem exceção nenhuma. Por isso o teste
  afirma propriedades: invariância sob preenchimento, ordem e distância na
  busca contra Postgres real, e norma unitária. A entrada é a saída crua do
  bge-m3 para quatro textos sintéticos, nunca trecho de manual.
  `backend/servico_embedding` passa a contar no `source` da cobertura.

- **O seletor de senha do e2e deixa de casar com o olho** (`c6be1a5`,
  PR #2). 45 dos 46 testes falhavam com `strict mode violation`. O
  `getByLabel("Senha")` casa por substring e sem diferenciar caixa, então
  passou a pegar também o "Mostrar senha" do olho que revela a senha
  (v1.10.0, 27/08). O conserto foi `exact: true` nas duas ocorrências. O
  workflow só roda à mão, e a quebra ficou invisível por uma semana.
  - ⚠️ **Isso não pôs o e2e verde.** A execução do `e2e.yml` no próprio
    `c6be1a5` (04/09) terminou em `failure` no passo Playwright, e é a
    última registrada no GitHub. Quantos testes seguiram falhando, e por
    quê, não está escrito em lugar nenhum.

- Suíte do front em **97 arquivos e 1383 casos**, medida em 11/09 com a máquina parada.

### Documentação

- **O [Não publicado] foi fatiado em seis versões pela ancestralidade, não
  pela data** (`e072f27`). Da v1.8.0 à v1.13.0, cada marcador foi para a
  versão mais antiga cujo commit-limite tem o SHA citado como ancestral. A
  "Justificativa obrigatória" (`105878d`) ficou aqui porque não é ancestral
  de `5e7712b`.

- **`PATCH /kb/articles/{id}` com `null` explícito dá 500** (`1d576ab`),
  defeito registrado e não consertado, por decisão. O `null` passa pela
  validação, o laço de `setattr` grava `None` em coluna `NOT NULL` e o commit
  falha (em `title` a falha acontece antes do banco). É erro 500, não dado
  corrompido. O defeito é anterior à Helô (`3db616c`, 06/04/2026): a Fase 2 só
  acrescentou `helo_pode_ler` à lista. Foi lido no código, não medido.

- **O README apontava a porta errada** (`c70b7a1`). Mandava abrir
  `localhost:5173`, mas a porta é a 5190, com `strictPort`. No mesmo commit:
  - a linha do `mudanças.md` aparecia duas vezes na tabela de documentação;
  - `docs/design-system-migration/` não estava nessa tabela;
  - `npm run typecheck` e `npm run lint` entraram na seção de testes, com o
    aviso de que o typecheck é `tsc -b`.
  - ⚠️ O `desenvolvimento-local.md` ficou de fora: ainda diz `localhost:5173`
    em seis lugares, e o último commit nele é o `4015bcd`, de 24/08.

- **A trava de migration sai de proposta e vira feito nos documentos**
  (`a7661f6`, `d486117`). A dívida do `.env` que aponta para produção segue
  aberta, com gatilho novo: o primeiro script avulso **novo** que escreva no
  banco, porque a trava não cobre script. O conserto de verdade registrado é o
  `.env` deixar de guardar credencial de produção.

- **O desenho da Fase 2 da Helô deixa de ser plano e vira descrição**
  (`acc35a3`, `f4464d7`). As duas hipóteses para o "8.2 Alterar Idioma" do
  Titan ficaram registradas sem conserto, porque pediam consertos opostos
  (`566a270`). Depois viraram medição:
  - A do trecho curto caiu: as subseções curtas estão entre os melhores
    resultados.
  - A do "Passo a Passo" que sobe ao topo em assuntos diferentes se confirmou
    e virou dívida com gatilho: "quando houver manual técnico para mais de
    três produtos". O teto de 0,25 agrava o caso: em "como coloco o aparelho
    em português", sobra só o trecho errado.

- **O formatador do backend é o `black`, e isso virou regra escrita**
  (`9316a80`, seção "Formato do código" de `docs/decisoes-e-regras.md`). Um
  `ruff format` tinha reescrito um assert alheio e reprovado o `black --check`
  do CI (`1e90338`). A regra: black rodado de dentro de `backend/`, e o ruff
  só como linter; `ruff format` não é o formatador do projeto.

- **Duas contradições dos manuais esperam resposta do suporte técnico**
  (`850ba97`, `docs/decisoes-e-regras.md`). A primeira é a autonomia do Titan:
  "até 8.000 testes por carga" com bateria Ni-MH de 400 mAh, que parece cópia
  do número da memória. A segunda é qual dos três telefones e dois e-mails é
  o canal do cliente. Nenhuma foi decidida no código, porque escolher o número
  seria escolher pela Helô. ⚠️ O Titan é um dos três produtos com manual
  técnico: enquanto não houver resposta, ela pode citar essa autonomia com a
  fonte.

## [v1.13.0] — 09/09/2026

Fechada com `5e7712b`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Adicionado

- **O design system da Health & Safety passa a valer nas 22 telas** (v1.13.0).
  Os sete arquivos de token entram como cópia byte a byte do pacote em
  `frontend/src/design-system/`, com os SHA256 em `VERSION.md` — e a tabela de
  hashes virou teste que se mede sozinho, falhando em três direções (arquivo
  mudou, tabela envelheceu, arquivo novo não registrado).

- Primitivos novos no front: `Icon`, `Switch`, `Checkbox`, `FileUpload`,
  `Tooltip` e `Selector` (que unificou os três seletores que existiam).

- **Catraca de contraste** (`frontend/scripts/varredura-contraste.mjs`), que lê
  os pares de cor a partir do JSX e falha nos **dois sentidos**: subir reprova,
  e descer sem atualizar a linha de base também.

- **Sonda de captura** com a rede inteiramente interceptada por lista de
  permissão: 50 fotos de 25 entradas, chamada sem resposta prevista é erro.

### Alterado

- A **prioridade** ganhou fonte única (`frontend/src/lib/prioridade.ts`) e o
  rótulo foi ao feminino: "Crítica", e não "Crítico". Havia cinco cópias do
  mapa de papel e três de prioridade, já divergentes entre si.

- **Filtros (D9.2):** os 17 filtros ganharam nome acessível; lista curta e
  conhecida usa `Select` nativo, lista longa usa `Selector` com busca local.

- **Exclusão (D9.3):** virou uma forma só — `Modal` pequeno com Cancelar e
  Excluir em `danger`, com o título nomeando o que se exclui.

- A **porta de desenvolvimento do front é a 5190**, não a 5173, fixada com
  `strictPort`. Sem isso o Vite escorregava para 5174/5175 e o Playwright
  abraçava o servidor de **outro projeto** com `reuseExistingServer`.

### Corrigido

- O `Modal` voltou a devolver o foco a quem o abriu.

- O `aria-describedby` do `Selector` apontava para um `id` que só existe fora
  da variante de filtro — apontamento órfão não dá erro em JavaScript, HTML nem
  `tsc`, e o leitor de tela simplesmente não anuncia.

- Ordenar tabela deixou de ser ação só de mouse; a página atual da paginação
  deixou de ser um botão desabilitado; o erro de formulário passou a chegar a
  quem não o vê; o estado do antivírus no anexo deixou de ser invisível.

- **A Helô cala quando um humano já está na conversa.**

- Os dois polegares do conjunto de ícones estavam com os **nomes trocados**
  (E21-b).

### Removido

- **O `FilterSelect`**, depois que os 17 filtros migraram — ficou sem
  consumidor.

- **O último `confirm()` do sistema.**

- A tabela local de ícones do front, substituída pelo espelho do pacote (62
  traçados, regerados por extração).

### Infraestrutura

- **O disparo de e-mail passa a existir, pelo Resend em vez do Microsoft 365.**
  Confirmação de cadastro e redefinição de senha nunca tiveram por onde sair: o
  `.env.example` semeava `smtp.gmail.com` com senha `CHANGE_ME`. O envio agora
  sai de `mail.healthsafetytech.com`, subdomínio novo, com DKIM/SPF próprios.
  - **Nenhum registro do M365 foi tocado.** MX, SPF (`-all`) e DKIM continuam
    no domínio raiz como estavam — tudo do Resend vive sob o subdomínio, que
    era espaço vazio. Editar o SPF da raiz para caber um segundo remetente é o
    tipo de mudança que derruba o e-mail corporativo inteiro se sair errada.
  - **Por que não o Exchange Online**, que a empresa já paga: o destinatário é
    o cliente, fora do tenant; não há webhook de bounce nem lista de supressão,
    a reputação do disparo automático fica colada à do domínio corporativo, e o
    Basic Auth do SMTP vem desabilitado por padrão no fim de dez/2026. O HVE
    resolveria, mas só envia para dentro do tenant desde jun/2025. Razões e as
    alternativas descartadas em `docs/decisoes-e-regras.md`.
  - `SMTP_USER` agora é a palavra literal `resend`, não um endereço — a senha é
    a API key. Cada ambiente usa a sua, para revogar uma sem derrubar a outra.
  - ⚠️ **`EMAIL_VERIFICATION_ENABLED` continua `false`.** A redefinição de senha
    não depende dela — só a confirmação no cadastro depende. Ligar a flag é
    decisão à parte, e só depois do envio verificado em produção.
  - `backend/scripts/testa_smtp.py`: envia pelo `smtplib` da biblioteca padrão,
    sem passar pelo FastAPI-Mail nem pelo `Settings`. Separa "credencial ou
    domínio errados" de "defeito na aplicação", que é a dúvida que aparece
    quando alguém diz que o e-mail não chegou. Não imprime a senha inteira.
  - O bloco do **mailpit** (SMTP falso do `docker-compose.dev.yml`) ficou
    comentado no `.env.example`: mexer no fluxo de e-mail em dev não precisa
    gastar cota nem mandar mensagem de verdade para ninguém.

### CI

- **Gate de auditoria de dependências**, com chave por **advisory** e não por
  pacote. A primeira versão indexava por pacote e tinha um buraco que anulava o
  gate: advisory novo num pacote já listado passava calado — justo o que ele
  existe para pegar. Entrada sem justificativa e entrada **obsoleta** também
  derrubam o CI.

### Testes

- **A régua de comparação de capturas é por tolerância declarada**, não byte a
  byte: nenhum pixel difere mais que 8 unidades por canal, área afetada em ~1%
  ou menos, e a diferença tem de estar **espalhada** — pixels concentrados são
  elemento, não antialias. O comparador conta os nomes dos **dois lados**,
  porque num contador só "nenhuma diferença" e "nenhum arquivo" são iguais.

- A tabela de hashes do `VERSION.md` virou teste.

- `campos-aria` passou a ter tabela **por capacidade declarada**: cada
  implementador declara à mão se suporta `error`, `hint` ou ambos. Inferir
  suporte do comportamento é espelho, e é o que a regra proíbe.

### Documentação

- Checkpoints 1 a 4 da adoção do design system, em
  `docs/design-system-migration/`, cada um com a medição colada e não o resumo
  dela. O Checkpoint 4 fecha com a catraca em **2 pares e 1 cor cheia** (de 49
  e 28 antes da Fase 11), 22 fichas da §29 e 50 fotos.

- Duas regras de verificação registradas em `COMPARTILHADO/DECISOES.md`:
  **"mecanismo certo, conjunto com buraco"** (quatro ocorrências no mesmo dia,
  em contextos sem relação) e **"verificação que passa por não ter medido"** —
  `npx tsc --noEmit` compilava **zero** arquivos de `src/`, porque o
  `tsconfig.json` do front é arquivo-solução. Use `npm run typecheck`
  (`tsc -b`).

## [v1.12.0] — 31/08/2026

Fechada com `f4c6d8e`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Adicionado

- **A Política de Privacidade vira página, e o cadastro para de mentir**
  (`721248b`, `5c123ee`). A caixa de aceite pedia *"Li e aceito os termos de uso
  e a política de privacidade"* com as duas expressões em
  `<span class="text-primary">` — cor de link, sem serem link. Não havia rota,
  não havia documento, não havia nada para abrir: pedia-se que a pessoa
  declarasse ter **lido** o que ela não tinha como ler.
  - O texto entra como **markdown versionado** (`src/content/`), não embutido
    no componente. Cada revisão vira um diff, e é assim que se prova depois o
    que a revisão 00 dizia — que é exatamente o que o registro de aceite
    promete comprovar. O `.docx` da qualidade fica fora do repositório: ele se
    substitui, o git não.
  - **"Termos de uso" continua sem link, de propósito** — esse documento ainda
    não existe. Um link que funciona vale mais que dois que fingem.
  - **Guarda de rascunho:** enquanto o texto tiver marcador em aberto
    (`[validar prazos de retenção]` e outros onze), a página avisa que é
    documento em elaboração. A detecção olha o conteúdo, não uma flag — flag
    alguém esquece de virar; o marcador some sozinho quando o texto fecha.
  - ⚠️ **Achado de lado, não consertado:** o `@tailwindcss/typography` **nunca
    esteve instalado** (`plugins: []`). As classes `prose-*` do
    `KBArticlePage` são inertes, e a Base de Conhecimento renderiza markdown
    sem estilo nenhum. Instalar o plugin consertaria a KB por acidente,
    mudando uma tela que não era o alvo deste trabalho. Esta página se
    estiliza sozinha; a KB fica registrada aqui.

### Alterado

- **O DeepSeek passa a ser o ÚNICO provedor de LLM; OpenAI e Anthropic saem.**
  Decisão do Rickelme em 31/08/2026. O `llm.py` tinha a mesma requisição HTTP
  escrita **oito vezes** — quatro funções públicas × dois provedores — com a URL
  fixa em oito linhas. Com um provedor só, quatro blocos viraram código morto e
  os outros quatro, a mesma função repetida: apagar e unificar é consequência
  direta da decisão, não refatoração por preferência. O arquivo caiu de 634 para
  472 linhas.
  - **A fronteira ficou entre "fazer a chamada" e "interpretar a resposta"**,
    porque as quatro não esperam a mesma coisa. `classify_ticket` quer JSON
    estruturado e recusa a resposta que não cumpre o contrato; `suggest_reply`,
    `summarize_conversation` e `improve_message` querem um campo de texto, cada
    uma com o **seu** nome (`suggestion`, `summary`, `improved`). Sobrou um
    transporte, `_chamar_deepseek`, que devolve o texto cru e não interpreta
    nada; o parsing ficou por função. Colapsar os dois juntos quebraria uma das
    quatro em silêncio.
  - **Não foi criada camada de abstração de provedores.** Existe um.
  - Configuração nova: `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` e
    `DEEPSEEK_BASE_URL` — a última com padrão e configurável, para a URL não
    voltar para dentro do código. Metade do trabalho foi tirá-la de lá.
  - ⚠️ **O endpoint e o nome do modelo NÃO foram conferidos contra a
    documentação oficial da DeepSeek.** É por isso que os dois são configuração
    com padrão e não constante: quando a chave chegar, o teste contra o serviço
    real corrige no painel, sem tocar em código e sem deploy. Nenhum docstring
    afirma que foram verificados, porque não foram.
  - ⚠️ **A `temperature` do `suggest_reply` mudou de valor.** Era `0.7` fixo no
    código e agora aponta para `LLM_TEMPERATURE` (`0.3`), a mesma configuração
    das outras três — que era o `OPENAI_TEMPERATURE`, com o mesmo `0.3`. As
    sugestões de resposta ficam mais conservadoras. Quem quiser o `0.7` de volta
    muda no painel; antes precisava de deploy.
  - **A IA continua desligada.** `LLM_ENABLED` não foi tocado e o
    `DEEPSEEK_API_KEY` nasce **vazio** no `.env.example`. A chave vai para o
    EasyPanel, nunca para o repositório, e ligar depende do documento de LGPD
    publicado no cadastro — decisão de conformidade, não de configuração.
  - Os testes mockavam os dois provedores. Não bastou apagar os da Anthropic: os
    quatro que provavam sucesso foram reescritos contra o envelope do DeepSeek,
    e o `test_classify_ticket_falls_back_to_anthropic` — que provava que a falha
    do primeiro levava ao segundo — deu lugar a um que prova o oposto, contando
    os POSTs: falhou, acabou. Entraram um teste de que a URL, o modelo e a
    `temperature` vêm da configuração (fixar a URL de novo o derruba), o
    primeiro teste próprio do `improve_message`, e um que manda os três campos
    de texto na mesma resposta para provar que cada função lê o seu.

### Corrigido

- **A versão do backend congelou de novo — 1.8.0 com o produto em v1.11.0**
  (`e5debd5`). O `dcfc25f` unificou a fonte porque o número vivia escrito à mão
  em dois pontos do `main.py` e as duas cópias pararam em `"1.0.0"`. Unificar
  não bastou: a fonte única recongelou **uma versão depois**.
  - ⚠️ **O silêncio tem causa, e a causa é a lição.** `__version__` só alimenta
    o construtor do FastAPI, logo só o spec OpenAPI — e o spec está fechado em
    produção (`/openapi.json` e `/docs` respondem 404). O único espelho que
    denunciaria a defasagem foi desligado por outra razão, boa. Ninguém vê o
    número errado, então ninguém corrige. **Fonte única sem ninguém conferindo
    volta a congelar**: a correção que importa é o teste, não o número.
  - `test_a_versao_do_backend_acompanha_a_versao_do_produto` compara o
    `app/__init__.py` com o `APP_VERSION` de `frontend/src/data/changelog.ts`,
    que é a versão que o cliente vê. **Mutação conferida nos dois sentidos:**
    mexer só num dos lados derruba a suíte.
  - **O "v" é traduzido no teste, não alinhado nas pontas.** No front
    `APP_VERSION` é texto de tela — o Sidebar imprime "HelpHS v1.11.0" e o
    modal casa com as entradas do `CHANGELOG`, todas com "v". No backend o
    valor vira o `info.version` do OpenAPI e o dunder de um pacote Python, que
    pedem o número puro. Cada ponta guarda o formato do seu domínio; a
    conversão é de quem compara.
  - **Arquivo do front ausente falha, não pula** — decidido, não herdado. O
    `.dockerignore` exclui `tests/`, então a imagem do backend não leva a
    suíte: o checkout só-backend que justificaria o skip não roda `pytest`
    nenhum. O arquivo sumir significa front movido, renomeado ou checkout pela
    metade, e nos três casos um skip devolveria verde justamente ao teste cuja
    única razão de existir é impedir o congelamento silencioso. O ramo foi
    exercitado de verdade, renomeando o `changelog.ts`.
  - A raiz do repositório sai de `Path(__file__).resolve().parents[2]`,
    ancorada no arquivo de teste e não no diretório de onde o `pytest` foi
    chamado — a suíte roda de `backend/` (CI, README) e também da raiz. Mesmo
    idioma de `test_seeds.py` e `test_seeds_e2e.py`, que já atravessam para o
    front.

### Removido

- **`LLM_FALLBACK_ENABLED`, `OPENAI_*` e `ANTHROPIC_*` saíram da configuração.**
  Com provedor único o `llm_fallback_enabled` não tem para onde cair. **Foi
  removido, não mantido:** uma flag chamada "fallback" que não alterna nada é
  configuração que mente — quem a vê no painel do EasyPanel e a põe em `false`
  acredita ter restringido alguma coisa, e não restringiu. Guardar o lugar para
  um segundo provedor que não existe é a mesma arquitetura que este projeto
  recusa em outros pontos; se um dia voltar, a flag volta junto com o código que
  a lê. Os interruptores honestos continuam de pé: `LLM_ENABLED` e
  `HELO_ENABLED`.
  - ⚠️ **Sobra no painel do EasyPanel.** `Settings` roda com `extra="ignore"`,
    então `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` e `LLM_FALLBACK_ENABLED` que
    ainda estejam lá **não derrubam o boot** — são só variáveis mortas. Vale
    apagar, para não parecer que existe um segundo provedor. Quem tiver
    `OPENAI_TEMPERATURE` com valor diferente de `0.3` precisa recriá-la como
    `LLM_TEMPERATURE`: o nome antigo deixou de ser lido.

### Documentação

- O checklist de deploy (`help-deploy-check`) descrevia `GET /api/v1/health`
  como "versão e env certos" — a versão saíra na rodada anterior e o readiness
  mudou o contrato de novo. Agora descreve os dois contratos e o que um
  `auto_close.last_success` parado quer dizer.

## [v1.11.0] — 31/08/2026

Fechada com `9b0cce4`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Segurança

- **O cadastro para de contar quem já tem conta — o `#3.1`** (`9988fe4`). O
  `POST /register` respondia `409` *"Este e-mail já está cadastrado"*: para quem
  tem uma lista de endereços, isso é um oráculo — dá para descobrir quem é
  cliente da Health & Safety sem nunca acertar uma senha.
  - O desenho estava **aprovado desde agosto** e adiado por uma razão boa: sem
    e-mail, a resposta neutra deixa a pessoa legítima sem saída — ela registra de
    novo, vai ao login, a senha nova não funciona e nada explica por quê. O
    Resend (`5630edc`) destravou.
  - ⚠️ **A neutralidade é por construção, não por coincidência.** A resposta
    virou um schema próprio que **não carrega dado de conta**: só o e-mail
    digitado (que quem pediu já sabe) e o `email_verified` que a tela usa.
    Devolver `id` e `name` obrigaria a inventá-los no caminho do e-mail
    existente — ou a devolver os da conta alheia, que vazaria **mais** que o 409
    que veio substituir. Há mutação provando isso.
  - **Depende de haver como avisar:** sem SMTP o `409` volta, e o porquê está
    escrito no código. É o mesmo motivo que segurou o achado por dois meses.
  - O envio sai por `BackgroundTasks`, fechando também o oráculo de **tempo** —
    a entrada abaixo, de quando os outros fluxos ganharam esse tratamento, já
    deixava dito que o register precisaria dele ao virar neutro. Teste de ordem
    pelo ASGI cru, como os outros.
  - O front foi alinhado junto: a interface declarava um `id` que o backend
    deixou de mandar. Mesma classe de defeito que mordeu o projeto duas vezes
    esta semana — tipo do TypeScript afirmando sobre o runtime em vez de
    verificar.

- **O envio de e-mail sai da frente da resposta em `forgot-password` e
  `resend-verification`** (`902d331`). O SMTP só é chamado no ramo da conta
  existente; enquanto o envio fosse aguardado dentro do handler, os dois ramos
  respondiam em tempos diferentes e o relógio dizia o que a mensagem cala — o
  oráculo de enumeração que o `f8e6013` fechou no login, renascendo ao lado.
  ⚠️ **Hoje isso não é mensurável em produção só porque não há SMTP
  configurado**: o oráculo nasceria pronto no dia em que ligassem. Com
  `BackgroundTasks` a resposta sai antes de o envio começar. O teste mede
  **ordem**, não relógio (mock de rede não tem latência e teste de tempo em CI
  compartilhado mediria o runner): pelo ASGI cru, o corpo da resposta precisa
  sair antes do envio. O `register` ficava de fora de propósito — lá a resposta
  ainda diferia por ramo (`409`). ✅ **Fechado em 27/08 pelo `#3.1`** (`9988fe4`):
  a resposta virou neutra e o envio ganhou o mesmo `BackgroundTasks`, com teste
  de ordem próprio.

### Alterado

- **A fala da Helô passa a carimbar a primeira resposta do SLA** (`77237c1`).
  Decisão do cliente em 28/08/2026, revertendo o desenho de 11/08: quando ela
  responde, o atendimento começou de fato, e mostrar "aguardando primeira
  resposta" para quem acabou de ser respondido é o indicador mentindo para o
  lado contrário. A guarda de "não é o autor" passou a valer **só para gente**
  — a Helô fala com remetente nulo e, sem uma saída explícita, seria recusada
  justamente no caso que o cliente pediu. `is_system` continua sem carimbar.
  - ⚠️ **O preço, dito antes da decisão e aceito junto com ela:** com a Helô
    ligada todo chamado ganha primeira resposta em segundos, e o indicador vira
    **~100% permanente**. Ele deixa de medir a equipe e passa a medir o robô,
    que é sempre rápido. Quanto o cliente esperou por um **humano** não existe
    mais — seria coluna nova, não filtro sobre esta.
  - A consequência está registrada nos dois lugares onde alguém a encontraria:
    como **dívida com gatilho** em `docs/decisoes-e-regras.md`, junto da
    definição da regra e de um aviso ao lado do que já existia sobre a v1.8.0;
    e como **nota de emenda** no spec de 20/08, que previa o efeito contrário
    ("o número vai piorar no dia do deploy") e agora diz por que não piorou.

### Corrigido

- **Chamado sem responsável ia para "Aguardando técnico" e parava o relógio do
  SLA** (`9eeb683`). O estado só faz sentido quando existe um técnico esperando
  por ele — sem `assignee_id` o chamado ainda não é de ninguém, e mandá-lo para
  lá anuncia um atendimento que não começou. Antes da Helô o caso quase não
  aparecia: o cliente raramente escrevia antes de alguém falar com ele. Com ela
  respondendo à triagem em segundos, **todo** chamado triado caía nesse estado
  — que ainda por cima está em `_PAUSE_STATUSES` e **parava a contagem de
  prazo justamente enquanto o cliente esperava um humano**. O indicador ficaria
  melhor que a realidade em todo chamado novo. A regra passa a exigir
  `assignee_id`; depois que um técnico se vincula, tudo volta a funcionar como
  sempre funcionou.

## [v1.10.0] — 27/08/2026

Fechada com `c3e2c2a`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Segurança

- **Backplane do chat, para o tempo real sobreviver a mais de um worker**
  (`dfaa82f`). Cada worker assina `helphs:chat` no Redis e reemite para os
  próprios sockets. Sem isso, subir `--workers 2` não estourava nada: as
  mensagens continuavam sendo gravadas corretamente e duas pessoas no mesmo
  chamado apenas paravam de se ver — falha invisível para o monitoramento e
  visível só para o cliente.
  - ⚠️ **A origem é atributo de INSTÂNCIA, não global de módulo**, e isso é o
    desenho. Foi o defeito que um painel adversarial achou nas propostas: com
    origem global, dois `ConnectionManager` do mesmo processo dividem o carimbo,
    a supressão de eco descarta a mensagem que deveria atravessar, e **o teste
    de entrega entre processos não tem como ser escrito**. Mutar para global
    derruba dois testes.
  - **Entrega local antes do publish**, com teste que afirma a ordem: publicar
    antes faria a latência do Redis atrasar o socket do mesmo processo.
  - **Redis fora não piora o que já funciona**: `publicar` engole a falha, e há
    teste com o broker quebrado exigindo que o socket local receba assim mesmo.
  - **Log só na transição** — uma linha por tentativa vira inundação numa queda
    de Redis. Teste deixa ~20 tentativas correrem e exige no máximo um aviso.
  - `--workers 1` **fica**, por estágio e não por falta: o assinante já sobe,
    publica e descarta o próprio eco, ficando exercitado em produção sem risco.
    O readiness passa a reportar `chat_backplane.assinado`.
  - ⚠️ **Resíduo assumido:** pub/sub não guarda nada. Durante uma reassinatura,
    o que os outros publicarem para aquele worker se perde. Fica no banco e
    aparece no F5 — mas ninguém sabe que precisa dar F5.

- **O WebSocket passa a respeitar o logout e a ter teto de mensagem**
  (`82552e6`). `_authenticate_ws` conferia assinatura, tipo e status da conta e
  parava aí: `_is_blacklisted` — onde o logout escreve — nunca era consultada, e
  um token revogado continuava abrindo chat até vencer sozinho, até oito horas
  depois de a pessoa sair.
  O teto **não era só do WS**: `ChatMessageCreate` validava `min_length=1` e
  nenhum máximo, com a coluna em `Text` — os dois caminhos aceitavam megabytes.
  `LIMITE_CONTEUDO = 20_000`, generoso de propósito, com teste afirmando
  `>= 10_000` para que **apertar demais também reprove**.

- **Rate limit nos endpoints que faltavam** (`5273c30`). `/reset-password` e
  `/verify-email` não tinham limite algum; o primeiro é um caminho de
  **escrita** que troca senha a partir de um token. O knob virou três, um por
  modelo de ameaça — um só reaproveitado em quatro endpoints fazia apertar o
  login apertar junto o cadastro e o esqueci-a-senha.
  ⚠️ **O `/refresh` ficou de fora, e o motivo está registrado em teste.** Com
  `FORWARDED_ALLOW_IPS` vazio o limite enxerga o IP do proxy — um balde único
  para o sistema inteiro (está escrito no próprio `config.py`). O `/refresh` é
  chamado automaticamente pelo interceptor de toda sessão ativa: um limite por
  IP ali deslogaria a empresa inteira assim que o volume normal passasse do
  teto, trocando um risco hipotético de força bruta por indisponibilidade certa.

- **Correlação de requisição no log** (`69cb868`). Não havia **nada**:
  `request_id`, `correlation_id`, `ContextVar` e middleware que não fosse o CORS
  retornavam zero no grep. Cada linha era um evento solto, e o `serialize=True`
  produzia JSON sem nenhum campo além da mensagem.
  - **`ContextVar`, não variável de módulo** — o servidor atende concorrente o
    tempo todo, e uma variável compartilhada faria duas chamadas simultâneas
    verem o id da última que escreveu, em silêncio. Teste com `asyncio.gather`.
  - **Middleware ASGI puro, não `BaseHTTPMiddleware`** — o do Starlette embrulha
    a requisição em tasks e interfere em streaming, `BackgroundTasks` e
    propagação de exceção, que é o que este projeto usa. Teste de que 422, 404 e
    os cabeçalhos de CORS continuam idênticos.
  - **O `X-Request-ID` de fora é adotado, mas conferido**: ele entra em toda
    linha da requisição, então ecoar entrada arbitrária ali é injeção de log —
    quebra de linha forja registros inteiros. Charset fechado, teto de 128.
  - O patcher é instalado na **importação**, não no `setup_logging`: aquele só
    roda no lifespan, e os avisos de configuração — os que mais interessa
    correlacionar quando um boot dá errado — escapariam do carimbo.

- **E-mail sai de oito linhas de log de `auth.py`** (`69cb868`). A pior
  registrava o e-mail **digitado** numa tentativa falha: de quem não tem conta
  (material de enumeração servido pronto) e, de vez em quando, a senha, quando a
  pessoa erra o campo. Essa perdeu o e-mail por completo; as outras sete
  trocaram `{user.email}` por `user_id={user.id}`.
  ⚠️ Os pontos de `email.py` e `notifications.py`, que logam o **destinatário**,
  ficaram: ali o endereço é o objeto da operação. É decisão de LGPD, não de
  higiene.

- **Segundo fator (TOTP) para o staff** (`e0251bc`…`cb61d85`). Sete commits.
  `admin` e `technician` podem exigir um código de seis dígitos além da senha;
  cliente não tem acesso ao recurso (403 em todas as rotas).
  - **O segredo é cifrado, não hasheado** — conferir o código exige recalculá-lo
    a partir do segredo, então um hash tornaria a verificação impossível. O que
    protege é a chave morar fora do banco (`MFA_SECRET_ENCRYPTION_KEY`). **Não
    existe chave default e não há nenhuma no repositório**: uma chave versionada
    cifraria e decifraria sem erro, o sistema pareceria funcionar, e o segredo
    estaria protegido contra exatamente ninguém. Sem a variável o recurso se
    declara indisponível e o login segue intocado — nenhum boot é derrubado.
  - **O desafio sai como 403, não como 200 com campos opcionais.** Com um 200,
    um front que fizesse `set(data.access_token, data.refresh_token)` sem
    conferir gravaria `undefined` — exatamente o defeito corrigido em `b3d629f`
    logo abaixo. A invariante vira: **2xx no `/auth/login` significa sempre que a
    sessão existe**.
  - **Token de desafio opaco, não um sexto tipo de JWT.** Um JWT novo
    compartilharia a chave RS256 e o `iss` dos outros cinco, e a separação
    passaria a depender de todo consumidor futuro de `decode_token` lembrar de
    conferir o claim `type`. A chave no Redis guarda o **sha256** do token, não o
    token: um `KEYS` num Redis compartilhado com cache de dashboard não entrega
    material que pula a senha.
  - **Ativar e desativar apagam o refresh da conta.** `/auth/refresh` confere
    tipo, correspondência e status — **nunca `mfa_enabled`**. Sem isso, quem já
    tivesse a senha e uma sessão aberta seguiria renovando access tokens por até
    sete dias sem jamais ver um código, e o recurso falharia justamente no caso
    em que alguém liga o segundo fator por desconfiar que foi comprometido.
    ⚠️ **Resíduo assumido:** os access tokens já emitidos valem até o próprio
    vencimento. A exposição cai de sete dias para o TTL do access, não para zero.
  - **Antirreplay por passo de tempo**, marcado **depois** da conferência —
    marcar antes deixaria alguém queimar os códigos legítimos da vítima só
    chutando.
  - **Nada falha para o lado de deixar entrar**: Redis fora do ar, segredo
    ilegível (chave trocada) e conta desativada entre o login e o código viram
    recusa, com teste para cada um.
  - `CHECK (mfa_enabled = false OR mfa_secret IS NOT NULL)` na migration
    `v2q3r4s5t6u7`: o par proibido é uma conta trancada, e a regra caberia só no
    código até o dia em que um caminho de escrita novo esquecesse dela.
  - Sem códigos de recuperação, por decisão de escopo: a saída de emergência é
    `scripts/desliga_mfa.py`. Sem leitor de QR, por decisão de escopo: o segredo
    sai agrupado de quatro em quatro e o link `otpauth://` abre o app no celular.
  - Dependências: `pyotp==2.10.0` (wheel pura, sem transitivas) e `cryptography`
    sai de transitiva do `python-jose` para **dependência direta e pinada**,
    porque agora é importada de verdade (Fernet).

### Adicionado

- **`scripts/desliga_mfa.py` — saída de emergência do segundo fator**
  (`cb61d85`). Avulso, no molde do `redefine_senha`: dry-run por padrão,
  `--aplicar` para gravar, rastro em `audit_logs`.
  Existe porque a API não tem esse caminho **e não deve ter**: `DELETE /auth/mfa`
  exige a senha *e* uma sessão, e quem está trancado fora não tem nenhuma das
  duas; um endpoint de admin para desligar o fator de terceiros seria uma forma
  de remover a proteção de outra pessoa.
  ⚠️ **O `redefine_senha.py` não resolve esse caso** — com `mfa_enabled = true`,
  a senha nova não destranca nada, porque o login segue pedindo o código depois
  dela. O docstring dele passou a dizer isso: descobrir durante a emergência é o
  pior momento possível.
  Apaga também o refresh da conta (sem `REDIS_URL`, avisa e segue). Provado
  rodando contra PostgreSQL real em cinco cenários: dry-run, aplicar,
  idempotência, conta inexistente e `--por` inexistente abortando antes de
  escrever.

### Corrigido

- **O resumo da IA cortava a conversa pelo lado errado** (`40d4209`).
  `summarize_conversation` fazia `history_text[:6000]`: juntava as mensagens em
  ordem cronológica e guardava os **primeiros** 6000 caracteres. O endpoint
  carregava 200 mensagens do banco para descartar as **mais recentes** — e quem
  abre o resumo está tentando descobrir onde o chamado está, não como começou.
  O enunciado do problema não dependia disso: título, categoria e status vão
  para o prompt por fora.
  O corte passou a guardar o fim e a ser **por mensagem**, não por caractere:
  fatiar a string produzia linha truncada no meio de uma frase, e o modelo
  recebia `"o erro é TIMEO"` como conteúdo íntegro. O texto avisa quando cortou.

- **IA desligada respondia igual a IA quebrada** (`40d4209`). Os três endpoints
  devolviam o mesmo 503 "tente novamente mais tarde" nos dois casos, e com a
  flag desligada retentar não ajuda nunca. `_exige_ia_ligada` virou dependência,
  então a recusa acontece **antes** de carregar chamado e mensagens do banco. A
  mensagem de provedor fora do ar continua mandando tentar de novo — ali é a
  coisa certa. A configuração é lida na chamada, não no import.

- **Colisão de id de migration deixava o container sem subir** (`6aec15d`).
  Duas migrations nasceram com o id `v2q3r4s5t6u7` — duas frentes partiram do
  mesmo head e escolheram o próximo da sequência ao mesmo tempo.
  ⚠️ **O efeito não é teste vermelho, é o boot**: `alembic upgrade head` recusa
  com "Multiple head revisions" e o `start.sh` morre **antes** do uvicorn. Ficou
  assim no `origin/main` por algumas horas; qualquer deploy teria falhado, com o
  EasyPanel mostrando build verde e o container antigo continuando a servir.
  A primeira tentativa de conserto **colidiu de novo** — a outra frente tinha
  avançado três migrations, não uma.
  **Regra nova:** rodar `alembic heads` e confirmar um head só sempre que criar
  migration. E rodar `ruff check .` da **raiz** do `backend/`, não só nos
  arquivos tocados — no mesmo dia um bloco de imports fora de ordem deixou o CI
  vermelho porque só `black` e `mypy` tinham sido rodados naquele arquivo.

- **O filtro "Suspenso" derrubava a lista de usuários com 422** (`94c7591`).
  `UserStatus` tem três valores — `active`, `inactive`, `anonymized` — e
  `suspended` nunca existiu. O front oferecia a opção, e selecioná-la produzia
  `GET /users?status=suspended`: 422 antes do handler, e a lista simplesmente
  não carregava.
  A correção foi além da remoção: `USER_STATUSES` virou fonte única e os mapas
  de label, cor e pílula passaram a ser tipados por ela, então um estado
  inventado **para de compilar** em vez de virar 422 em produção.
  ⚠️ O teste que afirmava que `setUserStatus("u1", "suspended")` funcionava foi
  **apagado** — testava contra um servidor que não existe. No lugar, um que **lê
  o enum de `backend/app/models/models.py`** e compara, sem repetir a lista:
  lista copiada volta a divergir.

- **Não dava para apagar descrição de evento nem de grupo** (`f8e9554`,
  `f86c9d2`). O front manda `null` explícito ao limpar o campo, e os routers
  testavam `is not None` — que não distingue "campo ausente" de "campo enviado
  como nulo". O nulo era ignorado, o texto antigo ficava e reaparecia no
  carregamento seguinte, como se a edição não tivesse acontecido.
  Passou a ser `body.model_fields_set`, e **só nos campos nullable**: aplicar aos
  `NOT NULL` trocaria um bug de usabilidade por erro de integridade. Há teste que
  reprova quem uniformizar.
  Outras três pistas do mesmo formato foram lidas e **não** eram defeito — em
  `tickets.py:927` e `groups.py:478` a atribuição é incondicional.

### Testes

- **`improve-message` ganhou os primeiros testes** (`40d4209`). É o único
  endpoint que manda para fora texto que o técnico **ainda não publicou**, e não
  tinha nenhum. Entraram sucesso, provedor fora do ar e recusa para cliente.

- **Uma mutação sobrevivente revelou um teste que provava outra coisa**
  (`174f45b`). O teste `test_o_mesmo_desafio_nao_serve_duas_vezes` passava, mas
  mutar `mfa_challenge.consumir` para devolver sempre `True` **não quebrava
  nada**: ele provava o antirreplay, não o uso único. Sequencialmente a segunda
  tentativa já morre na leitura do desafio, porque o `DEL` da primeira apagou a
  chave — **o valor de retorno do `DEL` só importa numa corrida**.
  A correção exigiu duas coisas: um teste com `asyncio.gather` e dar ao Redis
  falso um `await asyncio.sleep(0)` em toda operação. Sem ceder o event loop,
  duas requisições sob `gather` correm sequencialmente e a corrida simplesmente
  não acontece — o teste passaria pelo motivo errado. Vale como padrão: **mock
  que não suspende esconde condição de corrida**.

- **Sete testes de login precisaram declarar `mfa_enabled = False`**
  (`174f45b`). Eles usam `MagicMock` como usuário, e `MagicMock().mfa_enabled` é
  **truthy** — o login desviava para o segundo fator e a falha não dizia por
  quê. Defeito do mock, não do código: em produção a coluna é
  `NOT NULL DEFAULT false`.

## [v1.9.0] — 26/08/2026

Fechada com `2521b7d`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Segurança

- **O SMTP passa a verificar o certificado do servidor** (`36bfc85`).
  `VALIDATE_CERTS` estava fixo em `False`: qualquer um que conseguisse
  responder no endereço configurado recebia **usuário e senha do SMTP** — a
  credencial de envio da empresa inteira. Sem chave de configuração para
  desligar: uma opção "não verifique o certificado" é o tipo de coisa que
  alguém liga para destravar um relay interno e nunca mais desliga.

- **`LLM_ENABLED` permite desligar a IA sem esvaziar as chaves** (`79ef715`).
  A única forma de parar de mandar conteúdo de chamado para OpenAI e Anthropic
  era **apagar** as chaves do painel — manobra que destrói a configuração e não
  tem volta. Padrão `true`, de propósito: desligar por padrão apagaria a
  classificação automática em produção no deploy seguinte sem ninguém pedir, e
  mudança silenciosa é o oposto do que uma flag de emergência deve fazer. ⚠️ A
  guarda ficou nas **quatro** entradas públicas, não só nos dois helpers de
  chamada: `suggest_reply`, `summarize_conversation` e `improve_message` montam
  as suas próprias requisições — são oito construções de `httpx.AsyncClient` no
  arquivo. Por isso o teste conta **construções de cliente HTTP**, não o
  retorno: é o que separa "não mandou" de "mandou e deu errado".

- **O upload deixa de materializar o arquivo antes de medir** (`ab791c3`). Os
  dois endpoints que recebem arquivo faziam `await file.read()` e só então
  mediam `len(data)`: mandar 2 GB fazia o processo alocar 2 GB **antes** de
  recusar, e não há middleware de tamanho de corpo na aplicação — o único
  middleware montado é o CORS. A leitura passa a ser por blocos de 64 KB,
  abortando no primeiro que cruza o limite, e a extensão é conferida antes de
  ler qualquer byte. ⚠️ O status muda de 422 para **413** — conferido antes: o
  `apiError.ts` já tem 413 no mapa de fallback e prefere o `detail`, então a
  mensagem do anexo passou de inglês (que dependia do mapa de tradução) para
  português direto.

- **Rascunho da base de conhecimento deixa de existir para quem não é da
  equipe** (`bdd1418`). O `GET` do artigo fazia a checagem certa — não-staff
  mais não-publicado vira 404 — e os três vizinhos não repetiam. Com o UUID de
  um rascunho na mão, o cliente confirmava que ele existe (feedback devolvia
  **204**), lia a discussão interna da equipe (comentários, **200**) e ainda
  comentava nele (**201**) — os três números são dos testes antes da correção.
  Em vez de um segundo helper de checagem, o próprio fetch passou a **exigir o
  ator**: não sobra caminho para carregar artigo sem passar pela guarda, e quem
  escrever o próximo endpoint não tem como esquecer a linha. Diferença
  proposital em relação ao `ensure_ticket_visible`: lá a regra é "é seu?" e a
  exceção de staff fica no call site; aqui o papel **é** a regra inteira. As
  duas recusas saem com a mesma frase, com teste de paridade nas três rotas.

- **Anonimizar conta de admin passa a ser privilégio de admin** (`45a1601`).
  Anonimizar é o único dos quatro endpoints de gestão de usuário que **não tem
  volta**: reescreve nome e e-mail, e não existe caminho de desfazer. Qualquer
  técnico podia fazer isso com a conta de um administrador. Guarda de **papel**,
  não de identidade — outro admin continua podendo. Mexi só neste: editar e
  desativar são reversíveis e fazem parte do dia a dia de uma equipe de dois
  técnicos, e excluir já é barrado pelas chaves estrangeiras. Sem técnico
  externo na empresa, o que resta é o clique errado e a conta comprometida — a
  segunda pesa mais aqui porque **não há MFA** no sistema.

- **O spec da API deixa de ser público fora de desenvolvimento** (`6e8f409`).
  `docs_url` e `redoc_url` já eram desligados, mas o `openapi_url` ficou no
  default: o `/openapi.json` seguia público em produção — e o spec é o mapa
  completo (toda rota, todo parâmetro, todo formato), que é o que alguém
  precisa para escolher o que atacar. Desligar o `/docs` e deixar o spec de pé
  fecha a porta e deixa a planta na calçada. **Não** criei flag própria, embora
  fosse uma opção: o spec *é* a documentação em outro formato, e duas chaves
  para "expor a API por escrito" seria mais uma configuração para alguém deixar
  ligada sem querer. ⚠️ O `zap-scan.yml` se alimenta desse endpoint — o
  cabeçalho e a descrição do input passam a dizer que o alvo precisa ser um
  ambiente com o spec exposto; apontar para produção agora dá 404 no passo do
  ZAP.

- **Ambiente que não é local para de escapar das validações de boot**
  (`e3cea9a`). O guard começava com `if not self.is_production: return`, e
  `is_production` só reconhece "production"/"prod" — então um `APP_ENV=staging`
  aceitava `SECRET_KEY` curta, `CORS_ORIGINS=*` e `FRONTEND_URL` de localhost.
  Staging exposto na internet com essas três é produção com outro nome, e é
  onde se testa com dado copiado do real. A lista de quem escapa passa a ser
  **fechada** — development e testing: um `APP_ENV` desconhecido, ou digitado
  errado, cai no lado severo. Antes um typo em "production" desligava todas as
  validações; agora um typo as liga. Apertar não promove: `is_production`
  continua False para staging, senão ele herdaria o `/docs` desligado e o seed
  de admin que não roda.

- **O link de confirmação de e-mail passa a ser de uso único** (`e8c642e`). O
  token de senha já era: carrega a impressão da senha vigente e morre quando
  ela muda. O de confirmação não carregava estado nenhum, então valia pelas
  24 h inteiras — um link vazado (e-mail encaminhado, histórico do navegador,
  log de proxy) seguia servindo depois de a conta já estar confirmada. Agora
  carrega o estado de verificação de quando foi emitido. Cuidei de não trocar
  segurança por atrito: clicar de novo num link já usado continua respondendo
  a frase amigável "já estava confirmado", e não um erro — a conta já está
  ativa, não há nada a conceder. Não embuti também a impressão do e-mail
  (a simetria mais completa) porque **não existe fluxo de troca de e-mail** no
  sistema: seria amarra que não guarda nada hoje.

- **O admin de seed deixa de nascer com senha do repositório** (`3478bae`,
  `b736114`). `start.sh` roda `python -m app.seeds` **a cada boot do
  container**, entre a migration e o uvicorn, **inclusive em produção**. Com a
  senha `Admin@123456` escrita em `seeds.py` e nenhuma guarda de ambiente, todo
  deploy criava — ou recriava, se alguém apagasse a linha — um administrador
  ativo com credencial publicada neste repositório. O `app.seeds_e2e` já tinha
  essa proteção e a docstring dele já explicava o porquê: o raciocínio tinha
  sido aplicado à conta de teste e não à de admin, que é a mais poderosa das
  duas. Passa a haver **duas defesas independentes** — `APP_ENV` de produção
  não cria a conta, e sem `SEED_ADMIN_PASSWORD` não cria a conta. A segunda não
  é redundância: `app_env` tem default `development`, então a primeira falha
  **aberta** se a variável faltar ou vier digitada errada; senha ausente é a
  correção, guarda de ambiente é só a defesa. **Nenhuma das duas levanta**, e é
  aí que esta regra difere da do módulo de e2e (que *deve* falhar ruidosamente,
  porque nada o chama em produção): `seed_admin` está no caminho do boot sob
  `set -e`, e levantar trocaria um vazamento de credencial por uma
  indisponibilidade. Produto e configuração de SLA continuam sendo semeados
  normalmente — são catálogo, não credencial. A idempotência permanece e
  protege quem já trocou a senha em produção; em contrapartida, **apagar o
  usuário deixa de ser forma de reiniciá-lo**. ⚠️ O workflow de e2e passa a
  definir `SEED_ADMIN_PASSWORD` (banco efêmero do job), e **quem sobe o
  ambiente local precisa exportá-la** — sem ela o seed avisa no log e pula a
  criação. ⚠️ **Isto não fecha o incidente:** falta verificar se a conta existe
  hoje no banco de produção e com que senha. Nada foi executado contra
  produção nesta rodada.

### Adicionado

- **Revarredura de anexos e aviso de antivírus fora do ar** (`8ff214c`),
  preparando a subida do ClamAV. `scripts/revarre_anexos.py` é avulso, no molde
  do `normaliza_cnpj`: dry-run por padrão, `--aplicar` para gravar. Varre os
  anexos com `virus_scanned=False` — os que entraram enquanto o antivírus não
  existia, já que o upload trata `unavailable` como aprovado. **Não apaga
  nada**, nem infectado: anexo é prova de um chamado, e script de limpeza que
  descarta o que não entende é pior que o problema. A recusa que importa está
  na tradução da resposta: `unavailable` e `error:` **não** viram exame —
  marcar como examinado o que o ClamAV não conseguiu ler seria inventar
  resultado. No boot, fora de dev/teste, um `ping` (que exige `PONG`, porque
  abrir e fechar a conexão faria qualquer porta ocupada passar por antivírus no
  ar) avisa quando o serviço não responde. ⚠️ A **política não mudou**: o
  upload continua aceitando sem varrer, porque bloquear derrubaria o anexo
  inteiro por causa de um serviço auxiliar. O que mudou é o estado deixar de
  ser invisível.

- **`/api/v1/health` vira readiness de verdade; `/health` segue intocado**
  (`ec533c4`). A rota respondia `{"status": "ok"}` sem conferir nada — pior que
  rota nenhuma, porque dá a quem observa a certeza de que está tudo bem
  exatamente quando não está. Os dois conceitos ficam separados: `/health`
  (liveness) **não mudou**, e um teste novo trava isso — é o alvo do
  `HEALTHCHECK` do Dockerfile e dos compose, e se passasse a depender do banco
  uma oscilação do Postgres reiniciaria o container da API, trocando uma
  indisponibilidade parcial por uma total. `/api/v1/health` (readiness) confere
  banco (`SELECT 1`) e Redis, os dois com timeout de 2 s, em paralelo; alguma
  faltou responde **503** com `status: degraded` e o culpado em `checks`. Redis
  conta porque dele dependem a blacklist de token e o lock do fechamento
  automático. O carimbo do auto-close aparece em `auto_close.last_success`,
  **reportado e não usado para derrubar**: é `null` nos primeiros 60 s de cada
  worker, e derrubar por isso daria 503 em todo boot. Deu para mudar o status
  code porque **nada consome a rota programaticamente** — `HEALTHCHECK`, os
  dois compose, o k6, o `e2e.yml` e o `zap-scan` batem todos em `/health`.

- **Script de backfill de CNPJ** (`62f022e`, `backend/scripts/normaliza_cnpj.py`).
  O validador cuida do futuro; este script cuida do passado — sobretudo de
  `companies.cnpj`, que nasceu texto livre. **Avulso e rodado à mão, nunca em
  migration**, que é a regra do projeto: dado histórico se corrige em script,
  regra nova é prospectiva. Dry-run por padrão (`--aplicar` grava), e importa a
  mesma normalização do validador de propósito — cópia própria da regra
  gravaria linha que a API recusaria depois. Linha que não soma 14 dígitos é
  **relatada e deixada como está**, nunca apagada: script de limpeza que
  descarta o que não entende é pior que o problema que veio consertar.
  Verificado ponta a ponta em Postgres efêmero — dry-run não grava, `--aplicar`
  normaliza, linha torta sobrevive, segunda rodada não faz nada. ⚠️ **Ainda não
  foi rodado em produção**; o `backend/.env` local aponta para o banco real,
  então quem roda é o Rickelme, quando quiser.

### Alterado

- **O uvicorn sobe com um worker enquanto o chat depender da memória do
  processo** (`9175752`). O `ConnectionManager` guarda as conexões WebSocket
  num dicionário **do processo**. Com dois workers, duas pessoas no mesmo
  chamado caem em processos diferentes com probabilidade alta, cada uma numa
  sala que o outro não enxerga: ficam conectadas, sem erro nenhum, e não
  recebem a mensagem uma da outra. ⚠️ O **lock no Redis** do fechamento
  automático **fica**, mesmo sendo desnecessário com um worker só: voltar a
  dois é mudar um número, e sem o lock essa volta duplicaria histórico e
  notificação de cada chamado fechado — calada, do mesmo jeito. O backplane
  (Redis pub/sub reemitindo as mensagens entre workers) fica como dívida **com
  gatilho**: é o pré-requisito para voltar a mais de um. Três comentários que
  afirmavam `--workers 2` foram corrigidos para não depender do número.

- **A versão da API ganha fonte única e sai da resposta pública** (`dcfc25f`).
  Estava escrita à mão em dois pontos do `main.py`, e as duas cópias
  congelaram em `"1.0.0"` enquanto o produto seguiu para v1.8.0; agora vive em
  `app/__init__.py` e um literal novo derruba o teste. E some do
  `/api/v1/health`, que **responde sem autenticação** — a release exata
  entregue a qualquer um só ajuda quem quer casar versão com vulnerabilidade
  conhecida, e quem chama health check quer saber se a API está de pé. A versão
  continua no metadado do FastAPI, visível no `/docs`, desligado em produção.
  Nada quebra: o front mostra a versão a partir do próprio `changelog.ts`, e os
  `HEALTHCHECK` do Dockerfile e dos compose batem em `/health`, intocado. O
  teste antigo fixava `data["version"] == "1.0.0"` — travava a correção do
  próprio valor que estava errado.

- **`tags.py` deixa de anotar usuário como `object` e de mentir na permissão**
  (`21e8b22`). Os cinco `Depends` estavam anotados como `object`, e o código
  faz `actor.id` em cima disso — enquanto o mypy não está ligado ninguém
  reclama; no dia em que ligar, o erro aparece longe dali. O resto do projeto
  já usa `Annotated[User, ...]`. O docstring dizia que `PATCH` e `DELETE` são
  "admin", mas o código sempre chamou `authorize(admin, technician)`: corrigido
  o **docstring**, não o código — técnico mexer em etiqueta é coerente com o
  resto do sistema, onde ele já cria etiqueta e vincula etiqueta a chamado.

- **O `.dockerignore` do backend passa a excluir `.coverage` e `uploads/`**
  (`4e975b7`). Os dois estão no `.gitignore` desde sempre, mas o
  `.dockerignore` ficou para trás — e o Dockerfile copia com `COPY . .`. O
  `.coverage` existia na árvore com 69 KB e entrava em toda imagem; `uploads/`
  é onde os anexos são gravados, e um build a partir de uma cópia local levaria
  arquivo de chamado para dentro da imagem.

### Corrigido

- **Renovar o token deixava a sessão morrer em 16 h em vez de 7 dias**
  (`b3d629f`, `32a09b8`). `/auth/refresh` devolve `AccessTokenResponse` — três
  campos, **sem `refresh_token`**. O front declarava que havia, no genérico de
  `axios.post<{...}>`, que é uma **afirmação sobre o runtime e não uma
  verificação**: o TypeScript não tinha como reprovar. `data.refresh_token` era
  `undefined`, e `localStorage.setItem` grava isso como a string literal
  `"undefined"` — truthy, portanto passa pela guarda `if (!refreshToken)` e vai
  ao backend como se fosse um token.
  ⚠️ **O efeito não aparecia na renovação, e sim na seguinte**: uma para gravar
  o lixo, outra para morrer nele. Como o sintoma é "fui deslogado" e a reação do
  usuário é logar de novo — o que reescreve o localStorage corretamente — isso
  podia nunca ter chegado como bug reportado.
  `tokenStorage` ganhou `setAccess`: o problema de fundo era **um método
  servindo dois contratos** (login recebe dois tokens, renovação recebe um), e
  agora o call site diz qual dos dois é.
  ⚠️ **Os três mocks de `api.test.ts` descreviam um servidor que não existe** e
  por isso defendiam o defeito com o interceptor a 100% de cobertura. O mock de
  login em `AuthContext.test.tsx` estava certo e ficou como estava — ali os dois
  tokens existem mesmo. Do lado do backend entrou um teste que fixa o
  **conjunto** de campos da resposta, não só a presença: foi na folga entre as
  duas coisas que o front supôs um campo por tempo indeterminado.

- **O índice de `calendar_events` deixa de ser declarado duas vezes**
  (`205a893`). A coluna `start_date` tinha `index=True` — que já gera
  `ix_calendar_events_start_date` — e o `__table_args__` declarava um `Index()`
  com esse mesmo nome: duas definições, dois `CREATE INDEX`, o segundo estoura.
  ⚠️ **Não era bug vivo**: em produção o schema foi construído pelo Alembic, e a
  migration cria o índice uma vez só — o banco está correto e o nome bate. O
  que existia era divergência entre modelo e migration, invisível porque
  ninguém pedia `create_all`, e que travava qualquer fixture montando o schema
  a partir dos modelos. Sem migration: o banco já está como o modelo agora
  descreve. Achado ao medir o custo da fixture do A6.

- **O protocolo deixa de travar no 10.000º chamado do ano** (`32f07de`). A
  consulta do máximo ordenava `Ticket.protocol` como **texto**, e a sequência
  tem 4 dígitos: `'HS-2026-9999' > 'HS-2026-10000'` é verdade em ordenação de
  texto. O efeito não é um número fora de ordem — é **parada total**: o máximo
  volta a ser 9999 para sempre, o gerador propõe 10000 de novo, as cinco
  tentativas colidem no índice único e nenhum chamado novo pode ser aberto.
  Conserto mínimo: comprimento primeiro, texto depois — vale nos dois bancos e
  não levanta em nenhum (um CAST para inteiro seria mais direto de ler, mas
  estouraria no Postgres se uma linha com sufixo não-numérico entrasse por fora
  do gerador). A `SEQUENCE`, que resolveria também a corrida, fica registrada
  no docstring **com gatilho**: se colisão de protocolo aparecer no log, é hora.

- **O cadastro deixa de ficar pendurado no SMTP** (`36bfc85`). O `/register`
  era o único dos três fluxos de e-mail que **aguardava** o envio dentro do
  handler, sem timeout — servidor lento atrasava o cadastro, servidor que não
  responde o segurava até o timeout do proxy. Passa a `BackgroundTasks`, como
  os outros dois já faziam. O teste mede **ordem**, não relógio.

- **`PATCH /sla-configs/{id}` deixa de devolver 500 em toda chamada**
  (`43c3238`). A linha de auditoria construía o `AuditLog` com três kwargs que
  o modelo não tem: `resource_type`, `resource_id` e `new_values`, quando os
  campos são `entity_type`, `entity_id` (UUID, não string) e `new_data`.
  Confirmado executando — o construtor levanta `TypeError`. Como isso acontece
  **depois** de aplicar as mudanças e antes do commit, o PATCH falhava em 100%
  das chamadas: **configurar prazo de SLA pela interface nunca funcionou**. ⚠️
  Sobreviveu porque o `test_sla.py` tinha 30 testes do motor de SLA e nenhum
  que batesse no endpoint — e porque o **mypy não pega**: modelo declarativo do
  SQLAlchemy não tem `__init__` conferido. A rede que faltava era teste de
  endpoint, e é o que entra: um afirma 200 e persistência, outro que a linha de
  auditoria nasce com `entity_type="sla_config"` e `entity_id` UUID, porque só
  afirmar o 200 deixaria passar um `AuditLog` com qualquer nome.

- **`DELETE /users/{id}` confere o que o banco recusa e explica o 409**
  (`52a3b7f`). A guarda contava só `Ticket.creator_id`: um técnico que nunca
  abriu chamado mas tem chamados **atribuídos** passava por ela e ia bater na
  chave estrangeira — e `assignee_id` não tem `ondelete`. Sem `except`, isso
  vira **500**, e um 500 num DELETE não diz ao admin o que fazer. Duas camadas:
  a contagem passa a cobrir as **onze** referências a `users.id` sem `ondelete`
  (levantadas uma a uma), e o `except IntegrityError` é rede para a tabela nova
  que nascer fora da lista. A mensagem diz o que fazer (anonimizar, com a rota)
  e o que segurou, com número e tipo. ⚠️ Como auditoria entra na lista, usuário
  que já agiu no sistema deixa de ser excluível e passa a ser caso de
  anonimização — que é o comportamento correto para a LGPD e já era a intenção
  do código; a diferença é que antes isso falhava com 500. Quem nunca agiu
  continua excluível.

- **As duas listagens sem paginação param de mentir o `limit`** (`8e03e05`).
  `GET /users/technicians` e `GET /products/my-equipment` respondiam
  `limit=100, offset=0` fixos sobre queries **sem** limit: com mais de 100
  registros o cliente leria "100 de N" e concluiria que há outra página, que
  não existe. Escolhi devolver os números reais em vez de paginar, pelo que as
  rotas **são**: uma alimenta o dropdown de responsável, a outra mostra os
  aparelhos do próprio usuário — as duas telas precisam do conjunto inteiro, e
  paginar esconderia opções atrás de uma página que a tela não sabe pedir.
  Conferido que o front lê só `items`.

- **O laço do fechamento automático sobrevive ao erro e diz que está vivo**
  (`9146dc2`). O `while True: await _run_once()` não tinha `try/except`: uma
  exceção encerrava a task e o RN-005 parava até o próximo restart, **calado**
  — a exceção só reapareceria no shutdown, onde o `suppress` cobre apenas
  `CancelledError`. E nem todo caminho de `_run_once` estava protegido por
  dentro: os imports tardios e o `get_settings()` ficam fora dos dois `try` de
  lá, justamente as linhas que ninguém imagina que levantam. Junto vem o
  carimbo que o readiness usa: o instante da última rodada sem erro, na memória
  de cada worker. Ceder a vez para outro worker **conta** (a rotina aconteceu;
  se não contasse, o worker que quase nunca pega o lock reportaria rotina
  parada para sempre); rodada pulada por Redis fora ou que levantou **não**
  conta. ⚠️ O teste de cancelamento prova que o laço termina no `cancel`, e só
  isso — verifiquei por mutação que trocar o tratamento por `except
  BaseException` o mantém verde, porque desde o 3.11 o asyncio re-entrega o
  cancelamento pendente no `await` seguinte.

- **O e-mail de notificação só sai depois do commit que o torna verdade**
  (`66f2569`). O `notify()` criava a task de envio na hora, e o docstring
  mandava chamá-lo **antes** do commit — então qualquer commit que falhasse
  depois mandava e-mail sobre algo que não aconteceu. O laço de protocolo do
  `create_ticket` era o caso visível (um e-mail por tentativa descartada, cada
  um anunciando um protocolo que não passou a existir), mas o furo valia para
  todo chamador. O `db.add(notif)` continua antes do commit — a notificação faz
  parte da transação; o que mudou foi o **disparo**. `notify()` registra o
  e-mail como pendência da sessão e `commit_e_notificar()` dispara depois do
  commit. ⚠️ Se alguém chamar `db.commit()` direto depois de um `notify()`, o
  e-mail não sai — é o lado seguro do erro: deixar de mandar um aviso é
  recuperável, mandar aviso de algo que não aconteceu não é.

- **O log de e-mail deixa de descartar o destinatário e o motivo** (`c615ad7`).
  Cinco chamadas usavam placeholder de `%`-formatting (`"%s"`), mas o loguru
  formata com `str.format()`: a linha saía com o literal `%s` e os argumentos
  eram jogados fora. O caso grave era o log de **falha de entrega**, que não
  dizia para quem nem por quê — exatamente o dado necessário quando alguém
  reclama que não recebeu. Passa a usar f-string, o estilo do resto do projeto
  (49 chamadas contra 1). Os testes capturam a linha já formatada e afirmam que
  destinatário e motivo aparecem nela.

- **Nenhum e-mail sairia com `SMTP_REPLY_TO` vazio** (`c53bb80`). Achado pelo
  teste do commit acima, não pela auditoria. O campo é opcional e nasce vazio;
  com ele vazio o `send_email` montava a mensagem com `reply_to=None`, e o
  `MessageSchema` do fastapi-mail recusa `None` ali — exige lista. A exceção
  estourava na **montagem**, antes de qualquer tentativa de entrega, e o
  `except` a engolia como se fosse falha de SMTP. ⚠️ Hoje está mascarado porque
  **não há SMTP em produção** e o `send_email` retorna antes, na guarda de "SMTP
  não configurado" — a falha apareceria inteira no dia em que o SMTP fosse
  ligado. O campo passa a receber lista vazia, que é o próprio default do
  fastapi-mail. O teste que já existia passava por coincidência: afirmava só
  `result is False`, verdade tanto pela falha simulada quanto por este erro.

- **As tags do artigo da KB deixam de ser uma lista compartilhada** (`e1985a4`).
  `default=[]` guarda **uma** lista, criada quando o módulo é importado, e o
  SQLAlchemy a reusa em toda inserção que não informe tags — quem mutasse o
  valor vindo dali contaminaria todos os artigos inseridos depois no mesmo
  processo. Com `default=list` cada linha nasce com a sua. Vale registrar o que
  o achado **não** era: default de coluna vale na inserção, não na construção
  (`KBArticle().tags` é `None`, não `[]`) — o risco é o compartilhamento entre
  inserções, não o clássico default mutável de argumento de função. Sem
  migration: default de Python não aparece no DDL.

- **A pesquisa de satisfação passa a cair junto com o ticket no ORM**
  (`a8de8c6`). Era o único filho de `Ticket` sem cascade no relationship. O
  banco já cobre pelo `ON DELETE CASCADE` da chave estrangeira, mas o ORM não
  sabe disso: um `db.delete(ticket)` faria o SQLAlchemy tentar orfanar a
  pesquisa, escrevendo `NULL` numa coluna `NOT NULL`. Latente — nenhuma rota
  apaga ticket pelo ORM hoje. O teste afirma a **regra inteira**, não a linha:
  todo filho `ONETOMANY` de `Ticket` precisa cascatear, então o próximo que
  alguém adicionar sem cascade também cai ali. Sem migration.

- **Limpar um campo da empresa passa a funcionar.** O `PUT` de empresa pulava
  todo valor `None`, então "enviado vazio" e "não enviado" eram
  indistinguíveis: o admin apagava o CNPJ na tela, salvava, e o valor velho
  voltava sem aviso nenhum — e valia para os sete campos, não só o CNPJ. A
  distinção agora vem do `model_fields_set` do pydantic, que diz o que o
  cliente **mandou**: ausente não mexe, enviado vazio limpa. `name` é a
  exceção, por causa do banco — a coluna é `NOT NULL`, então enviá-lo vazio
  devolve `422` com motivo, em vez do erro de servidor que "enviou, grava"
  produziria. O comportamento antigo estava preso por teste de caracterização
  desde o `470d56c`, escrito para que mudá-lo fosse decisão e não efeito
  colateral; as duas mutações (voltar a guarda antiga, tirar a guarda do nome)
  derrubam a suíte.

- **Criar empresa pela sugestão passa a vincular os clientes** (`abdee48`).
  `handleAddFromSuggestion` chamava só `createCompany`, e `create_company`
  nunca tocou em `User`: os clientes que geraram o card seguiam com
  `company_id` nulo, a sugestão reaparecia na abertura seguinte e clicar de
  novo criava **empresa duplicada**. O contador "3 clientes" era promessa que
  a ação não cumpria. Endpoint próprio
  (`POST /groups/{id}/companies/from-suggestion`) e não parâmetro no
  `create_company` — cadastro manual não pode ganhar efeito colateral de
  vínculo em massa; uma empresa criada à mão que, por coincidência de CNPJ,
  arrastasse clientes junto seria o **inverso** do defeito consertado aqui.
  Empresa com o mesmo CNPJ **no mesmo grupo** é reaproveitada em vez de
  duplicada; fora do grupo, cria — não é preferência, é que `Company.group_id`
  é `NOT NULL` e único, então "reusar" empresa de outro grupo seria mudá-la de
  grupo. O vínculo vai pela lista **explícita** de `client_ids` que a tela
  mostrou, com passo de confirmação exibindo nome e e-mail de cada um: vincular
  em massa sem ver quem é ação que ninguém desfaz. Cliente que mudou de estado
  entre a tela e o clique derruba tudo com `409` e **nada** é gravado, nem a
  empresa. O `key={s.company_name}` do React, que colidia quando duas sugestões
  compartilhavam o nome, passa a ser a tupla inteira. ⚠️ O agrupamento das
  sugestões **continua** pela tupla (endereço diferente ainda racha em duas):
  rechavear no CNPJ exige decidir qual nome vence quando os clientes discordam
  e o que fazer com quem tem `company_name` sem CNPJ — decisões de produto. O
  estrago acabou mesmo assim: com o reaproveitamento por CNPJ os dois cards
  caem na mesma empresa, e o defeito virou cosmético em vez de gerar duplicata.

- **A cobertura parava de contar depois do primeiro `await` no banco**
  (`e30968e`). O relatório subnotificava **todo** endpoint async que consulta o
  banco: contava a primeira linha do corpo e perdia o resto — em `groups.py`,
  `update_company` aparecia com a linha 280 coberta e 281-287 descobertas, o
  laço inteiro dado como não executado com teste passando por ele. A causa é o
  greenlet: o SQLAlchemy async atravessa `greenlet_spawn` a cada `await` de
  banco e o coverage perde o rastro na volta. `concurrency = ["thread",
  "greenlet"]` resolve. Não é cobertura nova, é a mesma medida direito —
  `groups.py` sai de 43% para 62% com exatamente os mesmos testes, e a suíte de
  84,48% para 85,20%. ⚠️ **Números anteriores a este commit estavam abaixo do
  real.** Descoberto por mutação: as linhas ditas descobertas derrubavam o
  teste quando mutadas, o que só podia significar que executavam.

- **CNPJ com pontuação deixa de chegar ao banco** (`62f022e`). O validador
  existia só no `OnboardingUpdate`; `UserUpdate`, `CompanyCreate` e
  `CompanyUpdate` aceitavam qualquer string até 18 caracteres, e o
  `placeholder` do front ensinava o admin a digitar com máscara. O resultado
  não era "nenhum lado normaliza", era **pior**: `users.cnpj` guardava 14
  dígitos crus e `companies.cnpj` guardava `11.222.333/0001-81` — normalizados
  em direções opostas, então comparar as duas colunas por string nunca dava
  igual, por construção. Foi esse o motivo real de a unicidade de série ter
  virado "por dono" em vez de "por empresa" (`d5fa7a6`), e está mapeado em
  `docs/superpowers/specs/2026-08-24-duas-fontes-de-verdade-empresa.md`.
  A regra passa a viajar no **tipo** (`CnpjOpcional` / `CnpjObrigatorio`, em
  `app/utils/documents.py`) e não num validador copiado por modelo: campo de
  CNPJ novo declarado com o tipo já nasce validado, que é exatamente o defeito
  que o `CompanyCreate` tinha. É `AfterValidator` e não `Before` para o valor
  chegar já coagido a `str` — com `Before`, um número viraria `AttributeError`
  em vez de `422`. **Opcional continua opcional:** `None` e string vazia viram
  `None`, porque limpar o campo no front manda `""` e não `null`, e recusar
  isso quebraria criar empresa sem CNPJ; já lixo com conteúdo (`"abc"`) vira
  erro e não `None` silencioso. No front o `placeholder` de empresa passa a
  pedir dígitos, a máscara volta só na **exibição** (`formatCnpj`) e a de
  digitação (`maskCnpjInput`) sai das duas cópias locais de `OnboardingPage` e
  `ProfilePage` para `lib/documents.ts`. A busca por CNPJ na tela de Grupos
  passa a comparar só dígitos — com a coluna normalizada, procurar com máscara
  pararia de achar. **Sem migration:** `String(18)` já comporta 14 dígitos.
  ⚠️ Um efeito colateral pequeno e assimétrico: campo enviado vazio agora vira
  `NULL` em vez da string `""`. Em `PATCH /users/*` isso limpa o CNPJ de
  verdade; no `PUT` de empresa o laço pula valor `None` (`groups.py:282`),
  então lá "vazio" passa a significar "não mexe" — o mesmo que `name`, `phone`
  e os outros cinco campos já faziam. Ou seja, limpar o CNPJ de uma empresa
  pela tela deixa de funcionar; era um caminho que gravava `""`, não `NULL`,
  e endireitá-lo é do Passo 3, junto com os testes de `groups.py`.

### Removido

- **Sete configurações que não alimentavam código nenhum** (`b30f75e`), todas
  com uso zero fora da própria definição: `llm_primary_provider` e
  `llm_fallback_provider` (o `llm.py` escolhe provedor por caminho de código
  explícito), `openai_max_tokens` e `anthropic_max_tokens` (o `llm.py` fixa
  `max_tokens` por tarefa — 256, 512, 400; um número só não serviria para as
  três), `llm_max_retries` (não há laço de retry que o leia),
  `clamav_max_file_size_mb` (quem barra arquivo grande é
  `upload_max_file_size_mb`) e `rate_limit_default` (o `Limiter` sobe sem
  `default_limits`; `rate_limit_login` segue em uso). Saem também do
  `.env.example`, senão a mentira apenas mudaria de arquivo. Remover campo do
  `Settings` é seguro aqui porque o `model_config` usa `extra="ignore"`: se a
  variável continuar setada no EasyPanel, o boot ignora em vez de quebrar.

- **O bloco SLA do `config.py`, que nunca alimentou o motor** (`3cf63d2`). Era o
  mais perigoso: o `config.py` anunciava `SLA_BUSINESS_HOURS_END=18:00`
  enquanto o `utils/sla.py` calcula com `_WORK_END = 17` — e o `sla.py` **não
  importa `Settings`**. O código está certo: 08:00–17:00, 9 h/dia, confirmado
  com o cliente em 05/08/2026 (RN-013). ⚠️ Quem um dia decidisse "consertar a
  divergência" ligando a configuração ao motor **mudaria o prazo de todos os
  chamados de uma vez**. Por isso remover era a única opção segura, e por isso
  veio em commit separado do de cima: ali a escolha entre remover e ligar era
  de gosto, aqui não era. Saíram os quatro campos, não só os dois do horário —
  `sla_business_days` e `sla_timezone` estavam igualmente mortos e são a mesma
  armadilha. A proteção real ficou no próprio `sla.py`: um comentário nas
  constantes explica por que são constantes e aponta para o documento de
  decisões, porque comentário de commit ninguém lê daqui a um ano.

- **O pacote `app/worker/` e o Celery, que nunca executaram nada** (`3c4b433`).
  Não havia uma única chamada `.delay(` ou `.apply_async(` no repositório,
  nenhum processo Celery no `start.sh`, nenhum `beat_schedule`; as duas tarefas
  de negócio devolviam `{"status": "queued"}` sem fazer coisa alguma. Um
  esqueleto que responde "queued" é pior que ausência — alguém acaba chamando
  acreditando que funciona. Havia inclusive uma colisão esperando acontecer:
  `tasks.classify_ticket` era um stub vazio enquanto o `classify_ticket` do
  `services/llm.py`, de mesmo nome, é o que de fato roda. Sai junto tudo que só
  existia por causa dele — `celery` do `requirements.txt` (o **`redis` fica**:
  cache, blacklist de token e o lock da rotina de fechamento), o bloco
  `CELERY_*` do `config.py` e do `.env.example`, o omit de cobertura e o
  override de mypy no `pyproject.toml`. Nos documentos, a rotina periódica
  dentro da API deixa de aparecer como consequência de uma falta e passa a
  constar como **decisão**, com o motivo.

### Desempenho

- **As três listagens administrativas param de consultar por item** (`d765587`).
  `/dashboard/reports/technicians` fazia 2 consultas por técnico,
  `/groups` uma por grupo, e `/groups/{id}` mais `/groups/{id}/companies` duas
  por empresa. Com 15 técnicos eram 31 consultas numa tela; com 40 empresas,
  81. Agora são 3 e 3, com o mesmo padrão que o `list_tickets` já usava:
  agregação com `GROUP BY` para a página inteira. Quem não tem filho nenhum não
  volta do `GROUP BY` — por isso toda leitura é `.get(id, 0)`. Os caminhos de
  item único seguem com os helpers individuais, onde não há N+1 a evitar. O
  teste não prende um número fixo de consultas (esse muda quando alguém
  acrescenta um campo) e sim a propriedade: **dobrar a lista não pode dobrar as
  consultas**.

### CI

- **mypy zerado e ligado** (`846c6c4`). 28 erros em 12 arquivos viraram zero, e
  o CI passa a rodar `mypy app` depois do black — a ferramenta já estava no
  `requirements-dev` desde sempre e nunca tinha sido executada. Nenhum dos
  erros escondia bug vivo: os dois mais suspeitos são benignos (o
  `_record_history` faz `str()` antes de gravar; o CSV só reusava o nome `c` em
  dois laços de tipos diferentes). O resto é anotação faltando, tipo estreito
  demais e limitação de biblioteca. Um achado saiu do meio disso e **não era
  bug**: `schemas/tag.py` passava `strip_whitespace=True` ao `Field`, que não é
  parâmetro do `Field` no pydantic v2 — chegava como kwarg extra e não fazia
  nada; o strip real vem do `str_strip_whitespace` do `AppBaseModel`, herdado.
  Decoração morta com o comportamento certo por outro caminho. De quebra sumiu
  a deprecation que sujava toda rodada de teste.

### Testes

- **As agregações do dashboard passam a rodar contra PostgreSQL de verdade**
  (`fcd1f86`). As 26 construções só-Postgres do `dashboard.py` — `date_trunc`,
  `extract('isodow')`, `count(...).filter(...)` — não eram executadas contra
  banco nenhum: os nove testes existentes são inteiramente mockados, e mock não
  valida SQL. Cinco testes cobrem as seis funções que carregam essas
  construções, com dado sintético montado no próprio teste, priorizados por
  risco — o `_resumos_de_tecnicos` primeiro, porque é o SQL reescrito na rodada
  do N+1 que nunca tinha tocado um Postgres. Um dos testes afirma que a versão
  em lote e a individual produzem os **mesmos números**, que é o contrato
  daquele refatoramento. **Nenhuma agregação falhou** — o que se compra é
  proteção contra regressão, não conserto de bug vivo; verificado por mutação
  que a rede pega (trocando `isodow` por campo inválido, o teste cai). O banco
  vem do `TEST_POSTGRES_URL` (CI) ou de um Postgres efêmero via `pgserver`, sem
  Docker; sem nenhum dos dois os testes se **pulam**, então quem não tem
  Postgres à mão continua com a suíte verde. ⚠️ O `services: postgres:16` só
  entrou no `ci.yml` **depois** de existir consumidor — serviço sem consumidor
  seria a configuração que mente. Custo no CI: ~11 s.

- **O domínio de empresa em `groups.py` sai do descoberto** (`470d56c`).
  Nenhum teste da suíte referenciava `Company`, `company_id` ou qualquer
  endpoint `/groups` — os únicos "company" em `tests/` eram `company_name` e
  `company_cep`, colunas de onboarding do `User`. São testes de
  **caracterização**: prendem o que o código faz hoje para que a próxima
  mudança seja decisão e não descoberta. Dois entram justamente porque são
  silenciosos e ninguém os escolheu — o `PUT` que ignora `None` (limpar CNPJ
  pela tela não funciona, e trocar a guarda mexe em sete campos de uma vez) e
  a exclusão de empresa, que desvincula cliente sem avisar. **Banco de
  verdade, não mock**: a exclusão não dá para provar com mock — quem
  desvincula é o SQLAlchemy com a FK `ON DELETE SET NULL` por baixo, e um mock
  afirmaria que `db.delete` foi chamado e passaria mesmo com a regra
  invertida. SQLite em memória reproduz o mesmo resultado do Postgres efêmero
  do levantamento e roda no CI sem subir serviço; `create_all` vai só no
  subconjunto de tabelas porque `kb_articles` tem `ARRAY`, que o SQLite não
  compila. Como passaram de primeira, foram verificados por **mutação** —
  e uma asserção não sobreviveu: `resp.content == b""` era tautológica (o
  `204` já garante corpo vazio) e foi trocada pelo status, que cai se a
  exclusão virar bloqueante ou informativa.

## [v1.8.0] — 21/08/2026

Fechada com `d8d074c`, o commit que publicou a versão no changelog do produto (`frontend/src/data/changelog.ts`).

### Segurança

- **Número de série passa a ser único por dono, não no sistema inteiro**
  (`d5fa7a6`). A unicidade global recusava cadastro legítimo — empresas
  diferentes têm aparelhos de mesmo número — e era um oráculo: o `409` contava
  ao cliente que outra empresa tinha aquele serial. ⚠️ **Migration**
  (`u1p2q3r4s5t6`), roda no boot: troca o índice único global por um composto
  `(owner_id, serial_number)` mais um parcial `WHERE owner_id IS NULL` — em SQL,
  `NULL` não conflita com `NULL`, e sem o parcial dois órfãos iguais passariam.
  Upgrade seguro por construção (regra nova é mais fraca que a antiga), sem
  backfill; o **downgrade pode falhar** se houver o mesmo serial em donos
  distintos depois do upgrade. Testada em Postgres efêmero: upgrade, os quatro
  casos de conflito, downgrade e upgrade de novo. **Furo aceito, por decisão:**
  dois usuários da mesma empresa podem cadastrar o mesmo aparelho, cada um no
  próprio escopo; a evolução para CNPJ depende de normalizar o campo. O `PATCH`
  de staff valida o par final (dono, serial) — mover para um dono que já tem o
  serial dá `409`.

- **Chamado alheio deixa de denunciar que existe** (`7371bc7`). Para o cliente,
  o chamado de outra pessoa passa a responder `404`, com o mesmo texto de um id
  inexistente, em vez do `403` que confirmava a existência — com uma lista de
  UUIDs dava para enumerar o sistema sem ler um chamado sequer. Mesmo formato
  que os equipamentos ganharam no `637ad0f`. A regra estava copiada em **quatro
  arquivos sob três nomes** (`_check_ticket_access` nos anexos,
  `_get_ticket_or_403` no chat, mais quatro inlines em tickets e avaliações),
  doze pontos ao todo; passa a existir `ensure_ticket_visible` em `app/utils/`.
  O helper **não abre exceção para staff** — quem decide isso é o call site,
  pela mesma razão do `2ad773c`: um helper que "sabe" que admin passa vira
  passe-livre invisível no dia em que for chamado de um endpoint novo. Vale só
  para cliente: técnico e admin já listam tudo sem escopo, então `404` entre
  eles não fecharia nada e quebraria assumir/atender. Onde a recusa é de
  **papel** o `403` fica — técnico na observação do cliente, staff que não
  abriu o chamado na avaliação. Três achados que varredura de status HTTP não
  mostra: `GET /attachments/{id}` vazava **duas vezes** (id do anexo e id do
  chamado pai, três respostas distinguíveis) e agora responde sempre pelo
  **anexo**; o **WebSocket** tinha o mesmo oráculo em código de fechamento
  (`4003` contra `4004`) e passa a fechar `4004` nos dois casos com o mesmo
  motivo; e `"Attachment not found"` não tinha tradução em `apiError.ts`, o que
  entregaria ao cliente o toast cru em inglês — o bug que o `2db8dfa` consertou
  para equipamento. Sem migration, sem backfill. 471 → 490 testes no backend.

- O hash descartável do login passa a acompanhar `BCRYPT_ROUNDS` sozinho
  (`a1bbd94`). Ligar a variável ao `pwd_context` na v1.7.0 deixou o knob vivo e
  criou uma armadilha: o dummy seguia fixado em 12 por literal, então
  `BCRYPT_ROUNDS=14` no painel fazia o e-mail desconhecido custar 486 ms e o
  cadastrado 1777 ms — o oráculo de tempo reabria **maior** do que era antes de
  ser fechado. O teste de paridade não pegava porque comparava contra o
  contexto do processo de teste, que nunca tem a variável no ambiente. Agora o
  import compara o custo embutido no literal com o do contexto e só regera
  quando divergem: o caminho normal não paga bcrypt nenhum.

- `POST`, `PATCH` e `DELETE /equipment/my*` passam a exigir perfil `client`
  (`b1ab978`). Com qualquer autenticado, staff criava equipamento pertencente a
  staff — o mesmo estado que os endpoints de staff recusam com `400`, invisível
  a todo cliente e impossível de vincular a chamado. A **leitura** fica aberta
  de propósito, para não esconder equipamento legado de quem virou staff depois
  de ter sido cliente.

### Adicionado

- **Filtro de equipamentos sem dono** na listagem de Produtos (`3f3af90`),
  fechando o outro lado do `3efb0cf`: atribuir dono já era possível, achar o
  órfão para atribuir não era. Precisou ser parâmetro novo do endpoint
  (`without_owner` em `GET /products/{id}/equipments`) e não filtro de tela —
  a listagem é paginada no servidor, então peneirar o array recebido acharia só
  o órfão que por acaso caiu na página aberta. A forma é um booleano e não um
  filtro de dono genérico porque as duas coisas são ortogonais: "sem dono" é a
  **ausência** de `owner_id` e não caberia num `owner_id=<uuid>` sem inventar um
  valor sentinela; um filtro por dono específico, se fizer falta, entra ao lado
  sem renegociar este contrato. O filtro **soma** ao escopo por dono do cliente
  e nunca o substitui — cliente pedindo `without_owner=true` recebe lista vazia
  em vez do parque órfão inteiro, e há teste para isso.

- Seletor de dono no cadastro de equipamento pela tela de Produtos
  (`3efb0cf`), fechando o ciclo do `51a9cb8`: o backend aceitava `owner_id`
  desde então, mas o `productService` omitia o campo e o equipamento continuava
  nascendo órfão. Novo componente `SearchSelect` com busca no servidor — um
  dropdown pré-carregado quebraria em silêncio ao passar de 100 clientes, que é
  o teto de `GET /users`. O campo aparece ao criar **e** ao editar, com
  "— Sem dono —", o que também conserta os órfãos existentes um a um.

### Alterado

- **O tema segue a preferência do sistema operacional na primeira visita**
  (`8542183`). Quem nunca escolheu recebia escuro fixo; agora vale
  `prefers-color-scheme`. Escolha salva continua mandando, contra o sistema
  inclusive. Duas consequências que a regra arrasta: a gravação saiu do efeito
  de montagem para o `toggleTheme` — gravar ao montar congelaria o valor do SO
  daquele dia e "seguir o sistema" valeria por uma visita só; e o script
  anti-flash do `index.html`, que roda antes do bundle, teve de repetir a regra
  nova à mão, senão quem usa o SO no claro veria flash escuro em toda visita.
  Valor salvo estragado deixa de contar como escolha; sem `matchMedia` no
  ambiente, o escuro segue sendo o padrão.

### Corrigido

- **Chip de SLA deixa de dizer "Vencido" para resposta já dada** (`32fc736`).
  Chamado respondido no prazo e reaberto dias depois aparecia "Resposta:
  Vencido" em âmbar — cor certa, letra errada: o chip comparava o prazo do
  primeiro ciclo com o relógio sem saber que a resposta tinha sido dada, porque
  `sla_first_response` não era enviado ao front. Passa a ser exposto no
  `TicketResponse` (leitura, sem migration) e o `SlaChip` ganha `respondedAt`:
  preenchido, diz "Respondido" e para o relógio. **Não** silencia pelo
  `breached`: a flag só é recalculada em escrita, e um chamado vencido e
  intocado chega com ela falsa — a contagem ao vivo é o único lugar que conta a
  verdade sobre ele. O chip saiu da `TicketDetailPage` para `components/ui`,
  com testes verificados por mutação. A lista de chamados tinha o mesmo bug na
  barra de "1ª Resposta" (o chamado respondido pelo chat não sai de `open`) e
  recebeu o mesmo tratamento. Prazo próprio para o ciclo reaberto fica como
  melhoria futura.

- `/onboarding` deixa de abrir para quem não tem onboarding (`77a8e9c`). A rota
  estava sob o `AuthGuard` e fora do `OnboardingGuard`, então qualquer
  autenticado abria a tela digitando a URL: o staff, que não tem onboarding
  nenhum, e o cliente que já completou — para quem refazer significaria
  sobrescrever dados de cadastro já revisados. Ficar fora do `OnboardingGuard`
  era proposital (senão o redirecionamento apontaria para si mesmo); o que
  faltava era o par, `OnboardingOnlyRoute`. Higiene de rota, só no front — a
  porta que importava, o endpoint, já foi fechada no `b1ab978`.

- **A primeira resposta do SLA passa a exigir uma fala ao cliente** (`230d670`).
  `sla_first_response` era carimbado sob `old_status == open`, então "primeira
  resposta" queria dizer "o chamado saiu do estado inicial" — e, como o mapa de
  transições só permite `open → in_progress` e `open → cancelled`, na prática
  "alguém assumiu ou cancelou". Duas distorções opostas conviviam: o técnico que
  respondia pelo chat sem mexer no status não registrava resposta nenhuma
  (`chat.py` não tocava no SLA), enquanto atribuir, assumir ou **cancelar** um
  chamado registrava resposta sem uma palavra ter sido dita. O card de violação
  de resposta e o tempo médio de primeira resposta mediam o tempo até alguém
  clicar. A regra nova não olha para status nenhum: marca a primeira mensagem de
  chat de quem **não é o autor** do chamado — o mesmo critério que o
  `_notify_other_party` já usa para decidir a quem notificar — e a resolução como
  rede de segurança, já que a nota de resolução é texto que o cliente lê. Sem
  migration e **sem backfill**: a regra decide quando gravar, não reescreve o que
  já está gravado. Desenho e levantamento dos 13 caminhos em
  `docs/superpowers/specs/2026-08-20-primeira-resposta-sla-design.md`.
  ⚠️ **O indicador piora no dia do deploy, e essa é a intenção.**

- Violação de primeira resposta que se apagava sozinha (`230d670`). Nos três
  pontos, o carimbo vinha antes do `check_breaches`, que só avalia o prazo
  enquanto `sla_first_response` é nulo — o chamado atendido com três dias de
  atraso saía com `sla_response_breach = False`, e a condição viva do dashboard,
  que também exige o campo nulo, perdia a violação do outro lado.
  `register_first_response` avalia antes de carimbar.

### Removido

- Duas linhas mortas (`0e1a917`): o comentário de `products.py` citando
  `_check_ticket_access`, apagado no `7371bc7`, e o `!disabled &&` do
  `FormDropdown` — o atributo `disabled` do `<button>` já impede o navegador de
  disparar o clique, como a verificação por mutação do `f7945e0` mostrou.

### CI

- **Playwright em workflow separado, `e2e.yml`** (`d361e78`), acionado à mão
  por enquanto; o agendamento noturno está comentado no arquivo e entra depois
  de duas execuções manuais verdes. Sobe Postgres e Redis como services, roda
  migrations e seeds, levanta o backend na 8001 e roda os 46 specs; relatório
  sempre como artefato, log do backend quando falha. `APP_ENV=testing` porque a
  suíte faz ~16 logins do mesmo IP contra o rate limit de 5/15 min; chaves JWT
  efêmeras geradas no job — nenhum segredo do repositório. **As contas do e2e
  não entram em `app.seeds`**, que roda no boot de produção: vivem em
  `app.seeds_e2e`, que se recusa a rodar em produção antes de abrir sessão, com
  teste provando que `app.seeds` não cria conta de teste nenhuma. A credencial
  de técnico saiu do `helpers.ts` — nenhum spec a usava. k6 (Fase 3) segue
  aguardando staging.

### Testes

- `FilterSelect`, `FormDropdown` e `ThemeContext` saem do descoberto
  (`f7945e0`). Os três tinham lógica real e nenhum teste; como o Vitest é gate
  do CI desde `1583b8b`, a ausência não aparecia como risco, aparecia como
  silêncio. Cobrem o que um `<select>` nativo daria de graça e aqui é código
  nosso — o painel em portal do `FilterSelect`, que precisa fechar sozinho em
  clique fora, scroll e resize e reancorar quando abriria fora da janela — e o
  ciclo escolher/sair/voltar do tema, que é onde a classe `dark` no `<html>` e a
  chave `helphs-theme` divergiriam. Fica registrado no teste que o padrão é o
  escuro e **não** `prefers-color-scheme`: o app não lê a preferência do sistema
  operacional. Cada arquivo foi verificado por mutação.

### Documentação

- Guia de desenvolvimento local (`f27f38c`, `3485092`) e mini-Redis de dev em
  `backend/scripts/` (`5fc7562`); skill de test review atualizada sobre o
  Vitest no CI (`b1f10b7`).

## [v1.7.0] — 19/08/2026

Fechada com o deploy de 19/08 (backend e frontend). Versão correspondente no
changelog do produto: `docs: changelog da v1.7.0` (`1c0399d`).

### Segurança
- Sanitização com DOMPurify do markdown renderizado da Base de Conhecimento,
  fechando XSS armazenado (`0c7164f`).
- Rate limiting com slowapi (5 tentativas / 15 min) nos endpoints de
  autenticação: login, register, forgot-password e resend-confirmation
  (`464d9be`). Desligado por padrão sob `APP_ENV=testing`.
- Login deixa de vazar, pelo tempo de resposta, quais e-mails têm conta
  (`f8e6013`): e-mail inexistente passa a ser conferido contra um hash
  descartável de 12 rounds, igualando o custo dos dois caminhos.
- Boot em `APP_ENV=production` passa a exigir `CORS_ORIGINS` com o domínio real
  do front e a recusar `*` (`8ab84c8`) — antes, a ausência da variável fazia a
  API subir em silêncio com origem de desenvolvimento. **Recriar o serviço sem
  `CORS_ORIGINS`, `FRONTEND_URL` e `APP_ENV` impede o boot** (vale também para
  `alembic upgrade` avulso, que instancia as mesmas configurações).
- Guard de produção endurecido (`ef636fe`): lista de origens vazia passava a
  valer como configuração válida; `APP_ENV=Production`/`prod` desligava **todas**
  as validações, inclusive a da `SECRET_KEY`; `[::1]` e `0.0.0.0` escapavam do
  filtro de loopback enquanto um domínio legítimo contendo "localhost" era
  barrado; `FRONTEND_URL` — que monta os links dos e-mails — passou a ser
  validada igual.
- Paridade de custo do hash descartável do login virou contrato de teste
  (`9634d7e`): se ele ficar mais barato que os hashes reais, a enumeração por
  tempo reabre.
- Equipamentos escopados por dono para o perfil cliente (`724322f`):
  `GET /products/{id}/equipments` passa a filtrar por `owner_id` e
  `GET /equipments/{id}` recusa equipamento de outro dono — ou sem dono
  (*fail closed*). Antes, qualquer autenticado lia o número de série do
  equipamento de qualquer cliente. Staff mantém acesso total.
- A recusa acima deixa de denunciar o que existe (`637ad0f`): para o cliente
  ela sai como `404`, com o mesmo texto de um id inexistente, em vez do `403`
  que confirmava a existência do equipamento. Vale também para os
  `/equipment/my*`. Para staff continua `403`, que já enxerga o parque inteiro.
- `BCRYPT_ROUNDS` deixou de ser configuração morta (`b06228f`): a variável
  estava documentada e lida, mas nunca chegava ao `pwd_context` — quem subisse
  com `14` no painel não mudava nada. O teste de paridade do hash descartável
  passou a comparar contra o custo efetivo, então subir os rounds sem regerar
  o dummy fica vermelho na suíte.
- `FORWARDED_ALLOW_IPS` passa a existir como configuração explícita
  (`701df8e`), com aviso no boot de produção quando está vazia. Sem ela, atrás
  de um proxy o rate limit de login enxerga sempre o IP do proxy e vira um
  limite único para todos os usuários. **Ligar exige confirmar a topologia
  antes** — ver `mudanças.md`.
- `APP_ENV` normalizado na origem (`a06daa4`): a tolerância a caixa e espaço
  valia só no ramo de produção, então `APP_ENV=Testing` num job de CI subia o
  rate limiter ligado contra o Redis e `Development` desligava o `/docs` em
  silêncio.

### Adicionado
- Staff pode atribuir o dono do equipamento (`51a9cb8`): `owner_id` opcional no
  `POST /products/{id}/equipments` e no `PATCH /equipments/{id}`, recusando com
  `400` quem não existe ou não é cliente. Sem isso o equipamento cadastrado
  pela tela de Produtos nascia órfão e ficava assim — invisível ao cliente
  real, sem poder virar chamado e sem poder ser recadastrado, porque o número
  de série já estava tomado. O campo **não** existe nos corpos aceitos pelos
  `/equipment/my*`. Falta a tela (seletor de dono na ProductsPage).

### Desempenho

- Login não bloqueia mais o event loop (`72f31bc`): o bcrypt, síncrono e de
  ~250 ms, passou a rodar em thread separada — antes, cada tentativa de login
  travava todas as requisições em voo, e a defesa contra enumeração por tempo
  havia estendido esse custo ao caminho do e-mail inexistente.
- Mesma correção nos demais endpoints que mexem com senha (`751bfeb`):
  cadastro, redefinição de senha por e-mail, criação de usuário pelo staff e
  troca de senha — nenhum deles trava mais a API enquanto calcula o hash.

### CI
- Vitest passou a rodar no job do frontend, entre o typecheck e o build
  (`1583b8b`).
- Backend reformatado com o black pinado (`57ca9d9`), devolvendo o CI ao verde:
  o Black format check reprovava no main desde 06/08 e, por rodar antes do
  pytest, impedia a suíte do backend de rodar — o gate de testes estava morto
  sem ninguém perceber. Reformatação mecânica, sem mudança de lógica.
- Chaves JWT efêmeras geradas pelo conftest (`4449ce2`): com o pytest de volta
  no CI, 54 testes que assinam RS256 morriam com `FileNotFoundError` porque
  `keys/` é gitignored e nada as gerava. Par RSA por sessão em diretório
  temporário — `pytest` roda em máquina zerada, e a suíte nunca toca as chaves
  reais do dev. Primeiro CI verde de ponta a ponta desde antes de 06/08.
- Suíte do backend deixou de depender do `.env` local (`e4ec7f2`): um
  `conftest.py` fixa `APP_ENV=testing` antes dos imports, então `pytest` roda
  verde sem variável no comando. Antes, quem rodasse localmente subia o rate
  limiter ligado e via falhas que o CI não tinha.
- Testes de configuração deixaram de depender das variáveis exportadas no
  shell (`4d8fbbf`): o `_env_file=None` calava o `.env`, mas não o ambiente —
  quem tivesse `CORS_ORIGINS` exportado, o caso de dentro dos containers de dev
  e staging, via os testes de default quebrarem sem ter mexido em nada.
- Suíte do front reforçada nos pontos de maior risco (`0cd019a` … `6049181`,
  192 → 229 testes): o interceptor do axios — refresh no 401, guards anti-loop
  e fila de chamadas concorrentes — saiu de 0% para 100%, junto com os três
  guards de rota (`AuthGuard`/`RoleGuard`/`OnboardingGuard`), o
  `equipmentService`, o `toastError` e os ramos restantes do `cn`.
  `src/components/layout/` entrou no `include` de cobertura do Vitest, que não
  enxergava a camada; `frontend/coverage/` entrou no `.gitignore` (`3ae937c`).

### Corrigido
- Build do frontend quebrado por typecheck que não checava nada (`882662b`).
- Toast em inglês para o cliente ao tentar equipamento alheio ou inexistente
  (`2db8dfa`): com a recusa por dono virando `404` (`637ad0f`), a mensagem que
  chega é "Equipment not found" — e ela não estava no dicionário de traduções
  do `apiError.ts`. A entrada antiga cobria o fluxo que deixou de existir.
- Login travava com "Confirme seu e-mail" sem nenhum e-mail chegar (`1b3d355`):
  a exigência de confirmação era inferida de `SMTP_USER`/`SMTP_FROM_EMAIL`
  preenchidos — e o `.env.example` vem com os dois preenchidos. A adoção agora
  é explícita via `EMAIL_VERIFICATION_ENABLED` (default `false`) junto do SMTP;
  em produção, flag ligada sem SMTP recusa o boot. Contas criadas presas voltam
  a entrar sem intervenção no banco.

### Documentação
- 11 skills `help-*` de revisão, segurança e deploy em `.claude/skills/`
  (`1d6e766`).
- Desenho do atendimento por IA (Helo) em 3 fases (`9f0aec1`).

## [v1.6.0] — 10/08/2026

### Adicionado
- Vários equipamentos por chamado: N:N entre ticket e equipamentos, com busca
  pelo número de série de qualquer aparelho vinculado e sugestão de artigos
  considerando todos os produtos envolvidos (`b58bfd8`).

## [v1.5.0] — 07/08/2026

### Adicionado
- Pergunta de recomendação (1 a 10) na pesquisa de satisfação e card
  Recomendação nos relatórios (`58f6773`).

## [v1.4.0] — 07/08/2026

### Adicionado
- Ciclo de encerramento do chamado (RN-005 e RN-006): reabertura pelo cliente
  em até 5 dias úteis e fechamento automático após 3 dias úteis sem
  manifestação, com prazo de SLA renovado na reabertura (`0e00a31`).

### Corrigido
- Chat espremido quando a pesquisa de satisfação aparecia no chamado.
- Tempo médio de resolução contava os dias de espera até o fechamento.
- Convite de avaliação era enviado duas vezes ao resolver o chamado.

## [v1.3.0] — 06/08/2026

### Adicionado
- Confirmação de e-mail no cadastro e recuperação de senha, com tokens,
  e-mails transacionais e telas próprias (`79469a6`, `b1a15e4`, `03830df`).
- Armazenamento de anexos e avatares em disco com volume, substituindo o
  MinIO (`8f93b37`).
- Visualização de anexo no navegador sem download (`84be869`).
- Produto e equipamento visíveis no ticket (`04e01c2`); busca de tickets pelo
  número de série (`3b0cd45`).

### Corrigido
- Anexos escolhidos na abertura do chamado eram descartados (`d44351d`).
- Base de conhecimento quebrava quando a API não mandava `products`
  (`6f7440c`).

## [v1.2.0] — 05/08/2026

### Adicionado
- Base de conhecimento por produto: vínculo artigo–produto, sugestões por
  produto/categoria do ticket, aba de KB no chamado e filtro por produto
  (`d752431`).
- Qualquer técnico pode concluir e responder qualquer ticket (`986d48d`).
- 16ª cor na paleta da agenda (`0d16819`).

### Corrigido
- Etiquetas do ticket legíveis e sem vazar da coluna (`49e6986`).

## [v1.1.0] — 04/08/2026

### Adicionado
- Respostas rápidas no chat com atalho `/` e página de gestão (`9f60877`).
- Técnico pode excluir comentários na base de conhecimento (`bfebbfc`).
- CNPJ e CEP obrigatórios no cadastro do cliente, com validação (`eb08065`).
- Paleta fixa de cores na agenda (`2a300e4`); mensagens de erro explicativas
  (`639bc2d`).

### Corrigido
- Escala do CSAT unificada em 1 a 10 (`d8fd1a2`).
- Ortografia, encoding corrompido e bug de hooks na KB (`b88ac2d`).
- Suíte do backend recuperada: 37 falhas → 0 (`fae7b95`); pipeline devolvido
  ao verde com ruff e cobertura de 80% (`98fd0e6`).

## [v1.0.0] — 20/05/2026

- Acesso completo de técnicos a Grupos, Usuários, Produtos e Etiquetas;
  interface responsiva para mobile e tablet; detalhes de equipamentos; audit
  logs adaptados para tablet.

## [v0.9.0] — 01/05/2026

- Módulo de Audit Logs; SLA por prioridade com alertas; etiquetas coloridas;
  performance do dashboard; correção de notificações no Safari.

## [v0.8.0] — 15/04/2026

- Base de Conhecimento com busca; gestão de grupos e empresas; modo
  escuro/claro; relatórios com gráficos.
