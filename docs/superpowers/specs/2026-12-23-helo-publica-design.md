# Helô pública na landing — desenho

Data: 23/12/2026. Etapa 2 do `docs/plano-continuidade-landing-e-helo.md`
(seção 4). A Helô logada (etapa 3) fica para um desenho próprio.

## 1. Para quê

A landing (`/` sem sessão) já explica o HelpHS. Falta quem tire as dúvidas
de quem chega nela sem conta: a Helô, numa bolinha no canto inferior direito
que abre um chatzinho.

Três objetivos, na ordem de importância:

1. **Resolver sozinha o que é simples:** o pedido de certificado (o mais
   comum) e as dúvidas que estão nos manuais da Base de Conhecimento.
2. **Levar para o chamado o que ela não resolve.** A empresa quer tirar o
   atendimento do WhatsApp e passar tudo para dentro do HelpHS. A Helô
   pública nunca oferece o WhatsApp como alternativa ao chamado.
3. **Medir:** guardar as conversas para saber se usam a Helô, se ela resolve,
   quantas vão para o chamado e quantas largam no meio. É só para melhorar a
   Helô.

## 2. Objetivos, não objetivos e o que seria fracasso

**Faz:** a bolinha e a janelinha na landing; três botões com respostas
prontas; a escolha do aparelho; a conversa livre com a IA sobre o aparelho
escolhido; guardar cada conversa, anônima, com a marca de como terminou; e a
pergunta "O que é a Helô?" no FAQ da landing (ver 5.10).

**Não faz (agora):**
- abrir chamado (isso é da Helô logada, etapa 3);
- pedir nome, CNPJ, número de série ou qualquer dado de quem conversa;
- tela para ver as conversas ou os números. Por enquanto, os números saem
  direto do banco; no futuro podem entrar na tela de Relatórios;
- aviso de LGPD na janelinha (decidido: a Helô não pede dado pessoal, e quem
  digitar um faz porque quer);
- guardar o IP de quem conversou;
- outros idiomas (o HelpHS inteiro é só em português);
- mudar a Helô que vive dentro do chamado hoje.

**Seria fracasso, mesmo funcionando:**
- a Helô dar procedimento de um aparelho para outro (o menu do Phoebus não
  existe no Titan) ou inventar passo, valor ou prazo;
- prender a pessoa numa conversa sem saída;
- um robô de spam gastar a IA à vontade;
- a pública mandar a pessoa para o WhatsApp em vez do chamado.

## 3. Restrições

- O repositório é **público**: nada de senha, variável de ambiente ou dado de
  cliente no código, no commit ou neste documento.
- A homologação (`erick-homo`) é onde se confere. Produção só com o OK do
  Welton, depois.
- A API roda com 1 worker; nada de trabalho pesado de CPU no event loop (por
  isso o embedding é um serviço à parte, `helo_embedding.py`).
- Migrations do Alembic rodam sozinhas no boot do container da API.
- Front: React 19 + Vite + Tailwind 3.4, paleta `hs-*` da landing, Vitest. Back:
  FastAPI + SQLAlchemy async + pgvector, pytest.

## 4. Formas consideradas

1. **A Helô de hoje num canal público (ESCOLHIDA).** Os botões e as respostas
   prontas ficam na página, sem IA. A dúvida escrita vai para um endpoint
   público sem login, que faz o que a Helô do chamado já faz: embedding, busca
   nos manuais do aparelho escolhido e resposta do DeepSeek com o perfil da
   pública. Cada mensagem é guardada na hora.
2. **Em duas entregas** (primeiro só os botões, depois a IA). Descartada:
   nada vai para a produção agora, então entregar em partes só dobraria a
   conferência na homologação.
3. **Ferramenta de chat pronta, de terceiros.** Descartada: guarda as
   conversas fora, não usa a Base de Conhecimento nem o filtro por aparelho,
   e cobra mensalidade.

A execução segue o jeito da landing: tudo planejado junto, um commit por
parte concluída.

## 5. O que foi decidido

### 5.1 A janelinha

- Bolinha da Helô no canto inferior direito da landing, e só nela (a landing
  não tem botão da Helô no topo). Ao tocar, sobe a janelinha de chat.
- A conversa vive só na janelinha. Recarregar ou fechar a página começa do
  zero (o que já foi dito continua guardado no banco; ver 5.6).
- Ao abrir:

  > Oi! Eu sou a Helô, assistente virtual da Health & Safety. Posso te ajudar com:
  >
  > [Quero meu certificado] [Dúvida sobre meu aparelho] [Como abro um chamado?]
  >
  > Ou, se preferir, escreva sua dúvida aqui embaixo.

  São só esses três botões.

### 5.2 As respostas prontas (texto fixo, sem IA)

**Quero meu certificado:**

> Você mesmo consulta o certificado de calibração, a qualquer hora, pela
> [consulta de certificados]. A busca é pelo CNPJ da empresa ou pelo número de
> série do aparelho. Se não encontrar, abra um chamado que a nossa equipe
> verifica.

O link é o `CONSULTA_CERTIFICADOS_URL` de `frontend/src/lib/linksExternos.ts`.

**Dúvida sobre meu aparelho:**

> Qual é o seu aparelho?
>
> [Phoebus] [iBlow10 PRO] [Mark X] [Mercury] [EBS-010] [Titan] [Deimos] [AlcoTorch V11]
> [Outro aparelho ou não sei]

Nessa ordem (a dos mais usados). O 9º botão, "Outro aparelho ou não sei",
existe para ninguém ficar preso na lista: leva direto à mensagem de 5.5, e o
técnico descobre o aparelho no chamado. A conversa termina como **foi para o
chamado** (motivo: aparelho fora da lista). Decidido em 23/12/2026. Depois da
escolha de um dos 8:

> Certo, <aparelho>. Qual é a sua dúvida?

Embaixo dessa fala, e de cada resposta da Helô enquanto há um aparelho
escolhido, vem o atalho discreto **Trocar de aparelho**. Ele encerra a conversa
(marca **sem fim**, motivo: trocou de aparelho) e mostra a lista de novo; a
escolha abre outra conversa, com histórico e contagem do zero, como em 5.5. Na
janelinha ele não recebe o foco sozinho: um Enter de quem ia escrever trocaria
o aparelho. Decidido em 24/12/2026.

**Como abro um chamado?**

> É rapidinho:
> 1. Toque em Entrar, no alto da página.
> 2. Se ainda não tem conta, toque em Registre-se e preencha seus dados.
> 3. Dentro do HelpHS, toque em Abrir chamado, escolha o aparelho e conte o
>    que está acontecendo. Se ajudar, anexe fotos ou vídeos.
>
> Um técnico da Health & Safety assume o seu caso e responde pelo próprio
> chamado.

Os nomes dos botões ("Entrar", "Registre-se", "Abrir chamado") são os que
estão nas telas hoje; se mudarem lá, mudam aqui. (Até 24/12/2026 dizia "Criar
conta", mas na tela de entrar o link é "Registre-se"; "Criar conta" é o botão
da tela seguinte. O teste `heloTextos.test.ts` confere.)

**Depois do certificado e do "Como abro um chamado?"** (proposta do desenho,
a confirmar na revisão): os três botões voltam logo abaixo da resposta, e a
conversa termina ali. O certificado conta como **resolvida** (motivo:
certificado); o "Como abro um chamado?" conta como **foi para o chamado**
(motivo: como abrir chamado). Se a pessoa escrever em seguida "não
encontrei", isso já é uma conversa nova, tratada pelas guardas de 5.3.

**Calibração, manutenção, orçamento e preço** (proposta do desenho): uma
resposta pronta própria, sem IA, e não a mensagem de 5.5:

> Calibração, manutenção e orçamentos são com o nosso time de serviços, pelo
> e-mail cs@healthsafety.com.br. É só escrever para eles por lá.

Depois dela os botões voltam, e a conversa termina com a marca **foi para o
e-mail de serviços** (ver 5.6).

### 5.3 O aparelho é obrigatório antes da dúvida escrita

Se a pessoa escrever a dúvida sem ter escolhido o aparelho, a Helô mostra a
lista dos 8 primeiro, e a dúvida segue depois da escolha. A busca nos manuais
só roda com o aparelho definido: é o que impede misturar procedimentos. Não se
pede número de série.

**Antes da trava do aparelho** (proposta do desenho): o texto livre passa por
guardas de palavras, no estilo do `quer_humano`, sem gastar IA. Nesta ordem:

1. pedido de pessoa ou técnico → mensagem de 5.5;
2. certificado → a mesma resposta pronta do botão (com o link);
3. calibração, manutenção, orçamento ou preço → a resposta pronta do cs@
   (5.2);
4. criar conta ou abrir chamado → a resposta pronta do "Como abro um
   chamado?";
5. qualquer outra coisa sem aparelho escolhido → a lista dos aparelhos.

Com o aparelho já escolhido, as guardas 1 a 4 continuam valendo antes da IA.

### 5.4 Como ela conversa (o perfil da pública)

Parte do prompt v5 que já está em `backend/app/services/helo_prompt.py`
(`SISTEMA`), e não do perfil antigo do WhatsApp. **Fica igual:**

- única fonte é a BASE TÉCNICA: nada de conhecimento geral, de deduzir por
  semelhança, de misturar modelos ou de completar passo pela metade;
- texto puro (sem asterisco, markdown ou emoji), curto, passos numerados, uma
  pergunta por vez, sem fórmula de call center;
- no fim de um procedimento, cita a fonte ("Fonte: Manual Técnico do
  Phoebus, seção 7.") e pergunta se resolveu;
- não inventa procedimento, menu, código de erro, valor ou prazo; não fala
  preço; nunca dá endereço; não manda abrir ou desmontar o aparelho; não pede
  dado pessoal.

**Muda na pública:**

- não há bloco CADASTRO: ela não sabe quem é a pessoa e não a chama pelo
  nome; o aparelho vem da escolha na janelinha;
- **senhas:** as que estão nos manuais são públicas e ela informa todas,
  inclusive as do Phoebus;
- **calibração, manutenção, orçamento e preço:** vão para o e-mail do time de
  serviços, `cs@healthsafety.com.br` (o mesmo do rodapé e do FAQ, que mudou
  em `15523da`), pela resposta pronta de 5.2;
- **certificado:** nunca escala. Recebe o link da consulta, como no botão
  (decidido em 21/12/2026, seção 6 do plano de continuidade). O "certificado"
  sai da lista de escalada que o v5 tem hoje;
- "escalar" não passa para um técnico (não há ninguém do outro lado): vira a
  mensagem de 5.5, e a conversa continua.

### 5.5 Quando ela não resolve

Sempre a mesma mensagem fixa:

> Essa eu não consigo resolver por aqui, mas um técnico da nossa equipe
> consegue. É só abrir um chamado no HelpHS:
> 1. Toque em Entrar, no alto da página.
> 2. Se ainda não tem conta, toque em Registre-se e preencha seus dados.
> 3. Dentro do HelpHS, toque em Abrir chamado e conte o que está acontecendo.
>
> O técnico responde pelo próprio chamado. Se tiver algum problema para abrir
> o chamado, fale com o suporte pelo WhatsApp (81) 9 9118-9612. Para
> calibração, manutenção ou orçamento, o e-mail é cs@healthsafety.com.br.

Ela manda essa mensagem quando:

- a pessoa pede para falar com uma pessoa ou técnico (na hora, sem insistir;
  `quer_humano` de `helo.py` já faz essa detecção sem gastar IA);
- o assunto é defeito, dano físico (caiu, molhou, tela quebrada), garantia ou
  envio do aparelho;
- a resposta não está na base (busca vazia ou longe demais);
- a pessoa disse pela segunda vez que não funcionou;
- a conversa chegou a 6 trocas sem resolver (`TROCAS_MAXIMAS`, controlado pelo
  sistema e não pela IA);
- a IA ou o embedding falharam (a pessoa não precisa saber que a IA caiu);
- é caso urgente (catraca travada, operação parada): também só o chamado,
  sem oferecer o WhatsApp como saída para a urgência. Decidido para tirar o
  atendimento do WhatsApp. É a mesma mensagem, um texto só: a linha do
  WhatsApp dela é para quem não conseguir abrir o chamado, não um atalho para
  a urgência.

Depois da mensagem, os três botões voltam e a pessoa pode perguntar outra
coisa, sobre outro aparelho. A contagem de trocas e de tentativas recomeça
do zero no assunto novo.

### 5.6 Começo, fim e marca de cada conversa

- Uma conversa começa na primeira ação da pessoa (botão ou mensagem) e termina
  quando os três botões voltam. A próxima ação abre outra conversa.
- Cada conversa tem só um identificador anônimo, gerado pelo servidor. Sem
  pessoa, sem CNPJ, sem IP.
- Marcas de fim:
  - **resolvida:** a pessoa confirmou que deu certo, ou encerrou satisfeita.
    A Helô fecha com uma frase curta e os botões voltam;
  - **foi para o chamado:** saiu pela mensagem de 5.5, por qualquer motivo,
    ou pelo "Como abro um chamado?";
  - **foi para o e-mail de serviços** (proposta do desenho, uma quarta marca):
    calibração, manutenção, orçamento ou preço. Contar isso como "foi para o
    chamado" inflaria o número de quem foi mandado ao chamado sem ter sido;
  - **sem fim:** 30 minutos sem mensagem nova e sem ter terminado (a pessoa
    saiu, recarregou ou largou).
- Junto da marca, guardar o **motivo** da saída (pediu pessoa, fora da base,
  duas tentativas, teto de trocas, IA fora, assunto de técnico, serviço do
  cs@ etc.). É o que mostra onde a Helô precisa melhorar.

### 5.7 O que fica guardado

- **Cada mensagem, na hora em que acontece**, da pessoa e da Helô, inclusive
  as respostas prontas. Não só no fim: assim as conversas largadas no meio
  também ficam.
- Por conversa: identificador, início, última mensagem, aparelho escolhido
  (se houve), marca de fim e motivo.
- **Prazo:** o texto das mensagens fica 12 meses e depois é apagado. A linha
  da conversa (datas, aparelho, marca, motivo) continua, para os números não
  se perderem.
- Nada de IP, nome ou dado de quem conversou, guardado pelo sistema.
- Nenhuma tela agora. Os números saem direto do banco.

### 5.8 Contra abuso

- **Limite por IP, só na hora:** usa o `limiter` de
  `backend/app/core/rate_limit.py` (slowapi + Redis, chave por IP). O IP não
  vai para a conversa guardada.
- **Teto diário geral** de respostas da IA, porque cada uma custa. Passou do
  limite (por IP ou geral): a janelinha mostra a mensagem de 5.5, sem chamar
  a IA.
- **Atenção à topologia:** atrás do proxy do EasyPanel, o limite por IP só vê
  o IP real se `FORWARDED_ALLOW_IPS` estiver configurado. Sem isso, o boot da
  API já avisa (`main.py`, `rate_limit_por_ip_do_proxy`) e o limite vira um
  só para todo mundo. Conferir na homologação, só com
  `[bool]`/leitura mascarada, sem nunca mostrar valor de variável.

### 5.9 Interruptor e medição antes de ligar (propostas do desenho)

- **Interruptor próprio**, desligado por padrão e independente do
  `HELO_ENABLED` e do `HELO_MODO` da Helô do chamado. Ligar a pública não pode
  acordar a Helô dentro dos chamados, e o modo `triagem` de lá (sem IA) não
  pode travar a pública. Com a pública desligada, a bolinha não aparece: nada
  pela metade na landing.
- **O interruptor fica na tela de Configurações, só para o administrador**
  (decidido em 23/12/2026): liga e desliga sem deploy e sem mexer em variável
  de ambiente. Hoje não existe tabela de configuração geral no banco (só a de
  SLA), então o valor precisa de um lugar novo, e a landing precisa de um jeito
  público de saber se a bolinha aparece. Quem liga ou desliga, e quando, fica
  registrado na auditoria.
- **Medir de novo o teto de distância** (`TETO_DE_DISTANCIA`, hoje 0,25) com
  os 8 manuais publicados, antes da conferência na homologação. O valor de
  hoje foi medido com 3 manuais (ver "O modo da Helô" em
  `docs/decisoes-e-regras.md`). A medição usa perguntas de teste escritas a
  partir dos próprios manuais, uma leva por aparelho, e o resultado fica
  registrado. É uma tarefa do plano, porque o erro que este desenho mais teme
  é dar procedimento de um aparelho para outro.

### 5.10 "O que é a Helô?" no FAQ da landing

Prevista no plano de continuidade (P9) para entrar junto com a Helô
pública. Texto aprovado em 23/12/2026:

> **O que é a Helô?**
> É a assistente virtual da Health & Safety. Ela fica no canto da página,
> tira dúvidas sobre os aparelhos a qualquer hora e, quando o caso precisa de
> um técnico, mostra o caminho para abrir o chamado.

Entra junto com a bolinha (o texto fala dela), e só aparece quando a
pública estiver ligada (5.9).

## 6. Onde encosta no código de hoje

- `backend/app/services/helo.py`: `quer_humano`, `TROCAS_MAXIMAS`, a lógica de
  `_o_que_ela_diz` (embedding → busca → prompt → DeepSeek → `le_resposta`) e o
  "toda falha vira escalada", que a pública reaproveita.
- `backend/app/services/helo_base.py`: `busca_trechos` recebe um `Ticket` de
  propósito, para ninguém buscar com um produto solto. A pública precisa de uma
  variante pelo aparelho escolhido que mantenha **todos** os filtros de hoje
  (publicado, `helo_pode_ler`, regra do vínculo por produto, teto de
  distância) e aceite só um dos 8 aparelhos.
- `backend/app/services/helo_prompt.py`: o `SISTEMA` v5 vira a base dos dois
  perfis.
- `backend/app/services/llm.py` (`responde_como_helo`) e
  `helo_embedding.py` (`embute_um`), sem mudança esperada.
- `backend/app/main.py` (`lifespan`): os workers que já rodam dentro da API
  (fechamento automático, aviso de SLA, outbox de e-mail) são o modelo para a
  limpeza dos 12 meses e, se for o caso, para marcar "sem fim".
- `frontend/src/pages/landing/`: a landing, onde entra a bolinha.
  `conteudo.ts` concentra os textos da landing; os textos fixos da Helô
  pública podem morar lá ou num arquivo vizinho.
- `frontend/src/services/api.ts`: o cliente axios com interceptadores de
  sessão. A chamada da Helô pública não tem sessão e não pode disparar o
  fluxo de renovação de token nem mandar para o login.

## 7. Fica com quem constrói

- Nomes de tabela, colunas, rota e formato do JSON.
- Se a marca "sem fim" é gravada por um worker ou deduzida na leitura.
- Os números do limite por IP e do teto diário (sugestão: 20 mensagens por
  hora por IP e 500 respostas da IA por dia, configuráveis), o tamanho máximo
  de uma mensagem e o número máximo de mensagens por conversa.
- Como o modelo sinaliza "resolvida" (algo como a linha `ESCALAR:` que já
  existe) e o texto curto do fechamento.
- O visual da janelinha (computador e celular a 390 px), dentro da paleta e
  dos componentes da landing, com teclado, foco e Escape funcionando.
- Como a lista dos 8 aparelhos chega à página (fixa no front ou por um
  endpoint público) e como cada nome se liga ao produto do banco.

## 8. Depois deste desenho

- **Helô logada (etapa 3):** desenho próprio. Já decidido para ela, para não
  perder: certificado manda o link da consulta (hoje ela escala), calibração,
  manutenção e orçamento vão para o cs@, e ela avisa que um técnico assume o
  chamado quando não resolve.
- **Relatórios:** um quadro da Helô pública na tela de Relatórios, quando o
  Welton pedir.
