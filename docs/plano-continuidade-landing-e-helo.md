# Plano de continuidade: landing page, Helô pública e Helô logada

Escrito em 18/12/2026, no fim do trabalho no escritório. Daqui para a frente o
Welton continua de casa, numa sessão nova do Claude, **sem o histórico e sem as
anotações (memória) desta máquina**. Este arquivo é o ponto de partida.

> **Para o Claude da sessão nova:** leia este arquivo inteiro antes de
> qualquer coisa. Depois leia `docs/decisoes-e-regras.md` e o topo do
> `Changelog.md` (seções `[v1.27.1]` e `[v1.27.0]` e o "Registro de
> implantações — 18/12/2026"). Este repositório é **público**: nada de senha,
> variável de ambiente, dado de cliente ou conteúdo dos manuais entra em
> commit.

---

## 1. Onde paramos

- **Produção e homologação na v1.27.1** (commit `1062da3`, 18/12/2026). A
  versão sai na tela, no rodapé do menu, como "HelpHS v1.27.1".
- **Base de Conhecimento pronta e em produção.** São 9 artigos publicados, um
  por aparelho e um do portal. Cada um tem o manual em PDF para visualizar e
  baixar, o texto formatado e o botão de tela cheia. A Helô já lê esses artigos
  (a reindexação é automática, por hash do conteúdo).
- **Biblioteca em produção** com 13 arquivos:
  - os 8 manuais dos aparelhos, o Manual do HelpHS 2026 e a instrução de rede
    genérica do Phoebus (Rev3.1) estão abertos ao cliente;
  - as instruções de rede CSN, GERDAU e RUMO são só da equipe.
- **Ajustes visuais da v1.27.1:** a conversa do chamado mostra nome curto, hora
  no topo do balão e espaço entre os avisos de anexo; o cartão do quadro mostra
  o primeiro nome de quem abriu; a lista de grupos no modal de vínculo deixou
  de ser cortada.

## 2. A ordem combinada

1. **Landing page**, a próxima etapa. Ver a seção 3.
2. **Helô pública** (na landing). Ver a seção 4.
3. **Helô logada** (dentro do Help). Ver a seção 5.

Regra de trabalho para as três: **nada de código antes do desenho aprovado**.
Cada etapa tem uma conversa de desenho, uma pergunta por vez. O desenho
aprovado vira um spec em `docs/superpowers/specs/`, o spec vira um plano, e só
então vem o código. Tudo passa pela homologação antes da produção.

## 3. Landing page

**Status:** **desenho aprovado em 21/12/2026.** As perguntas P1 a P11 foram
respondidas (seções 3.4 e 3.5), e o Welton aprovou uma prévia visual em HTML,
que fica fora do repositório. O spec está em
`docs/superpowers/specs/2026-12-21-landing-page-design.md`.
**Próximo passo:** o plano de implementação a partir do spec, e depois o
código. As pendências antes da produção estão no fim do spec: autorização dos
logos, conferência dos números e depoimentos reais.

O rascunho da seção 3.2 ficou superado pelo spec, que tem a ordem final das
seções.

O que já foi combinado:

- Fica no **endereço principal** (`helphs.healthsafetytech.com`). Quem já está
  logado continua indo direto para o sistema.
- Explica os **aparelhos** e o **propósito do Help**: controle de chamados,
  acompanhar o andamento, avaliação do atendimento (CSAT) e tempo de resolução.
- **Botão "Login" no canto superior direito**, levando ao login e ao cadastro
  que já existem.
- **Helô no canto inferior direito**, no lugar onde as páginas de marketing
  põem o botão do WhatsApp. Ela é a etapa 2: na primeira versão da landing, o
  lugar dela pode ficar reservado.
- **Estrutura e visual** iguais aos da LP do Phoebus (link 1): página
  centralizada, azul-escuro e azul, rodapé no mesmo formato.
- **Faixa de logos passando** ("Empresas que confiam na Health & Safety"),
  como na página de contatos (link 2).
- **Vídeos do YouTube** da Health & Safety.
- **Equipamentos, segmentos, serviços e cases** a partir do site oficial
  (link 3).

### 3.1 As três referências

**Link 1 — LP do Phoebus, feita pelo marketing (a base principal)**
`https://marketinghs.healthsafetytech.com/p/phoebus`

- A página é montada por JavaScript: para ler, só abrindo no navegador, porque
  um fetch simples traz apenas o título.
- **Visual:**
  - fonte **Plus Jakarta Sans**;
  - texto `#0F1E2E` (rgb 15, 30, 46);
  - topo e faixa final em azul-escuro `#081E33` (rgb 8, 30, 51), com degradê;
  - seções alternando branco e cinza-azulado claro `#EDF2F7` (rgb 237, 242, 247);
  - botão principal azul `#1A71A8` (rgb 26, 113, 168), cantos de 10px.
- **Layout:** coluna central estreita. O bloco de texto tem no máximo 704px;
  o topo é mais largo, com texto à esquerda e foto e formulário à direita.
  Muito espaço em branco entre as seções.
- **Seções, de cima para baixo:**
  1. Topo escuro: logo à esquerda e "Falar no WhatsApp" à direita. Título
     grande ("Teste de álcool na entrada, sem ninguém para aplicar"), uma
     linha de apoio, 3 tópicos, foto da operação e formulário ("Quero testar
     30 dias grátis" e "Agendar reunião").
  2. Faixa de números: "23 milhões+ testes registrados", "200 mil+
     colaboradores cadastrados".
  3. Comparativo em tabela: "Processo manual" × "Phoebus". A coluna do Phoebus
     vem destacada em azul-escuro, com ícones de check.
  4. Como funciona: 3 passos (Identifica, Testa, Decide).
  5. Vídeo: "Veja o Phoebus em ação", com o texto à esquerda e a miniatura
     com botão de play à direita.
  6. Onde instalar: 4 cards com foto (parede, totem, catraca, caminhão).
  7. Plataforma: "Tudo o que acontece na entrada, no seu celular", numa grade
     3×2 (registro com foto, alertas, unidades, relatórios, integração, sem
     limite).
  8. Calibração sem parar a operação: texto e foto do módulo.
  9. Quem já usa: grade de logos (CCR, Vale, Gerdau, CSN, Rumo, ArcelorMittal,
     InterCement, Mineração Caraíba, Votorantim, EuroChem, Guanabara, VIX,
     COFCO, CMOC).
  10. Depoimentos ("Na palavra de quem usa").
  11. Perguntas frequentes (acordeão).
  12. Qualidade certificada: selos ISO 9001, ISO/IEC 27001 e DOT/NHTSA.
  13. Chamada final em azul-escuro: título, texto, 3 checks e botão branco.
  14. Rodapé escuro: logo branco, endereço, telefones, Instagram, site,
      copyright e Política de privacidade.
- **Botão flutuante:** WhatsApp redondo e verde no canto inferior direito. Na
  nossa landing, esse é o lugar da Helô.
- **Vídeo:** `sByexR1w9vw`.

**Link 2 — página de contatos (para a faixa de logos)**
`https://contatos.healthsafety.com.br/`

O link veio com parâmetros de campanha do Google. Para referência, vale só o
endereço acima.

- Topo claro, com selo, título em caixa alta, botões "Falar no WhatsApp" e
  "Ver como funciona" e foto. Depois vêm os selos de certificação.
- **"EMPRESAS QUE CONFIAM NA HEALTH E SAFETY":**
  - faixa de logos que passa sozinha da direita para a esquerda;
  - é animação CSS (`@keyframes marquee`, 20 s, em loop) sobre a lista de 7
    logos duplicada (14 itens). A duplicação é o que faz o loop não ter
    emenda;
  - logos em cinza: Rumo, Vix, EuroChem, Guanabara, Gerdau, Votorantim
    Cimentos e Mineração Caraíba;
  - para fazer igual: ação lenta, pausa ao passar o mouse e, quando o sistema
    pede menos movimento (`prefers-reduced-motion`), mostrar os logos
    parados.
- "Como funciona" em carrossel horizontal com cards. O primeiro card é um
  vídeo ("Phoebus na operação de frota") e o carrossel tem setas e "Arraste pro
  lado". Depois vêm "Chega de teste manual" (faixa escura com vídeo vertical),
  depoimentos e certificações.
- **Vídeo:** `1QjnA6nqNFI`.

**Link 3 — site oficial (conteúdo)**
`https://healthsafety.com.br/`

- **Visual:**
  - fonte Open Sans;
  - topo azul-escuro;
  - botão de WhatsApp verde `#228747`;
  - menu com Soluções, Segmentos, Serviços, Cases, Blog, Vídeos e Suporte.
- **Equipamentos** (imagens em `healthsafety.com.br/assets/...`):
  - Phoebus e EBS-010: bafômetros de acesso;
  - iBlow10 PRO e AlcoTorch V11: passivos;
  - Alcovisor Titan;
  - Júpiter X, Mark X, Deimos e Mercury: profissionais;
  - Drogômetro (AquilaScan);
  - acessórios.
- **Segmentos:** Indústria, Mineração, Transporte & Frotas, Ferrovias,
  Logística & Portos, Construção, Agronegócio e Segurança Rodoviária. Cada um
  tem página e imagem própria.
- **Serviços:** Calibração & Reparos, Cursos de Utilização, App de Gestão e
  Integração.
- **Cases:** logos de clientes (exibidos com autorização, segundo o próprio
  site) e quatro histórias sem nome de cliente: porto, canteiro, mineradora e
  transportadora.
- **Blog:** 25 edições, com categorias.
- **Certificações:** TÜV NORD ISO 9001, TÜV NORD ISO/IEC 27001 e DOT/NHTSA.
  Garantia de 12 meses.
- **Redes:** Instagram e YouTube `@healthsafety.oficial`.
- **Vídeos da página `/videos`:** os títulos e os ids saem na mesma ordem da
  página, então o par título/id é provável. Conferir antes de usar.

| Título | Id provável |
|---|---|
| Bafômetro automatizado Phoebus | `Uao4sdoxWLU` |
| PM usará bafômetro que detecta álcool no ar (reportagem de TV) | `6s5cf09ljOU` |
| O iBlow10 PRO em funcionamento | `UtxC1yaNgPg` |
| Onde o teste não pode falhar | `3zi1hMmODYo` |
| O Phoebus em operação | `3md4Er-nXEA` |
| Preciso testar meus funcionários todos os dias? | `1GNePOdv6_c` |

### 3.2 Rascunho das seções da landing do Help

Proposta inicial para discutir. Ainda não foi aprovada.

1. **Topo** em azul-escuro, no estilo do link 1:
   - logo HS à esquerda, **Entrar** e **Criar conta** à direita;
   - título sobre o suporte técnico da Health & Safety num lugar só (abrir
     chamado, acompanhar, falar com um técnico);
   - botões "Abrir um chamado" (vai para o login ou o cadastro) e "Tirar uma
     dúvida com a Helô";
   - foto de um aparelho em operação.
2. **Faixa de números do Help**, como os "23 milhões+" do link 1. Exemplos:
   chamados atendidos, tempo médio de resolução, nota de satisfação (CSAT).
   Ver a pergunta P3.
3. **Selos de certificação.**
4. **Faixa de logos passando**: "Empresas que confiam na Health & Safety"
   (link 2).
5. **Como funciona o Help**, em 4 passos: abre o chamado → um técnico assume
   → acompanha pelo chat → avalia o atendimento.
6. **Comparativo** "Suporte por WhatsApp/e-mail" × "Help", na tabela do link 1.
   Linhas: protocolo, prazo (SLA), histórico, anexos, quem está cuidando,
   avaliação.
7. **Equipamentos que atendemos**: cards com foto, nome e uma linha cada. O
   botão leva ao manual (Base de Conhecimento) ou à página do produto no site
   oficial. Ver a pergunta P4.
8. **Segmentos atendidos**: grade compacta com os 8 segmentos do link 3.
9. **Serviços**: calibração e reparos (com o módulo do Phoebus trocável),
   cursos, app de gestão e integração.
10. **Vídeos**: carrossel com os vídeos do YouTube.
11. **Perguntas frequentes** sobre o Help. Exemplos: como abrir chamado,
    prazo de resposta, o que fazer quando o aparelho precisa de calibração,
    como acompanhar o andamento.
12. **Chamada final** em azul-escuro: "Precisa de suporte?", com Entrar e
    Criar conta.
13. **Rodapé** no formato do link 1, com Política de Privacidade e Termos de
    Uso do Help.
14. **Helô flutuante** no canto inferior direito (etapa 2).

### 3.3 Decisões técnicas a confirmar no spec

- **Rota:** `/` passa a ser pública e mostra a landing. Quem tem sessão vai
  direto para o painel. O login e o cadastro continuam nas rotas de hoje.
  A landing fica no mesmo app React, para não criar mais um serviço no
  EasyPanel.
- **Estilo:** a landing segue o visual do marketing (fonte Plus Jakarta Sans e
  as cores da seção 3.1), mas isolada do tema claro/escuro do sistema, para não
  bagunçar os tokens das telas internas.
- **Vídeos (privacidade e LGPD):**
  - mostrar só a miniatura e carregar o player do YouTube **só no clique**;
  - usar `youtube-nocookie.com`;
  - o nginx do front (`frontend/nginx.conf`) hoje não tem CSP, então não há
    o que liberar. Se um dia ganhar CSP, ela precisa permitir o
    `youtube-nocookie.com` (`frame-src`) e o `i.ytimg.com` (`img-src`).
- **Imagens:** copiar as fotos e os logos do site oficial para
  `frontend/public/landing/`, em vez de apontar para o site deles (se o site
  mudar o nome de um arquivo, a imagem some). Os logos de clientes só com a
  mesma autorização que o site oficial já tem.
- **Faixa de logos:** CSS puro (keyframes e lista duplicada), com
  `prefers-reduced-motion` e pausa no hover.
- **SEO:** título e descrição próprios. Como é SPA, avaliar depois se vale
  pré-renderizar a landing.
- **Sem formulário de contato** na primeira versão. O caminho é criar conta e
  abrir chamado, ou falar com a Helô. A homologação não envia e-mail.

### 3.4 Perguntas para o desenho (responder uma por vez)

- **P1.** Topo: texto do título e da linha de apoio. A sugestão é o Claude
  propor 2 ou 3 opções.
  **Respondida em 21/12/2026:**
  - título: "Aparelho parado é operação parada. O suporte começa aqui.";
  - linha de apoio: "Cada chamado com protocolo, prazo e técnico responsável.
    Você acompanha tudo sem precisar cobrar ninguém e avalia no final."
- **P2.** O botão "Criar conta" aparece no topo junto do "Entrar", ou só o
  "Entrar"?
  **Respondida em 21/12/2026:** só o **"Entrar"**, no topo e na chamada final.
  O cadastro fica na tela de login, que já tem o link "Criar conta".
- **P3.** A faixa de números usa números **reais do Help**, calculados pela API
  (chamados resolvidos, tempo médio, CSAT), números fixos da empresa, ou não
  entra?
  **Respondida em 21/12/2026:** números **fixos da empresa**, os que o
  marketing já usa: "23 milhões+ testes registrados", "200 mil+ colaboradores
  cadastrados" e "garantia de 12 meses". Conferir na LP do Phoebus, na hora do
  código, se continuam os mesmos. Os números reais do Help (CSAT à frente)
  ficam para uma versão futura, quando houver volume. Hoje são poucos
  chamados, e não precisa de rota pública na API.
- **P4.** Os equipamentos vêm do cadastro de **Produtos** do Help (dinâmico, com
  foto nova) ou são uma lista fixa na landing? E o botão do card leva ao
  manual na Base de Conhecimento (que hoje pede login) ou ao site oficial?
  **Respondida em 21/12/2026:**
  - **Lista fixa** dos 8 aparelhos com manual: Phoebus, EBS-010, iBlow10 PRO,
    AlcoTorch V11, Titan, Deimos, Mark X e Mercury. O cadastro de Produtos não
    tem foto, por isso não vem dele.
  - **Faixa passando**, como a de logos. Cada card tem foto, nome e o tipo
    (acesso, passivo ou profissional).
  - A faixa anda em sentido contrário ao da de logos e mais devagar. Para
    quando a pessoa passa o mouse ou toca. Com `prefers-reduced-motion`, os
    cards ficam parados numa fileira que dá para arrastar.
  - **Sem botão nem link nos cards**, e nada de manual em PDF na landing.
  - Embaixo da faixa: "Conheça a linha completa no site da Health & Safety →".
  - Descartado: PDF público e a opção "Público (landing)" na Biblioteca. O site
    oficial não publica manuais.
- **P5.** Segmentos, serviços e cases: entram os três, ou só segmentos e
  serviços?
  **Respondida em 21/12/2026:**
  - **Serviços com destaque:** Calibração & Reparos (com o módulo trocável do
    Phoebus), Cursos de Utilização, App de Gestão e Integração.
  - **Segmentos compactos:** uma faixa com os 8 ícones e os nomes, sem foto nem
    texto.
  - **Cases ficam de fora.** São conteúdo de venda, e a faixa de logos já faz
    esse papel.
- **P6.** Quais vídeos entram, e quantos? A tabela da seção 3.1 tem 8
  candidatos.
  **Respondida em 21/12/2026:** entram 4 vídeos. Os títulos foram conferidos no
  YouTube; os da tabela da seção 3.1 não batiam.
  - `sByexR1w9vw`: "Phoebus - Bafômetro Automatizado Configurável com
    Whatsapp", o da LP do Phoebus;
  - `1QjnA6nqNFI`: "Phoebus - Operação frota", o da página de contatos;
  - `Uao4sdoxWLU`: "Bafômetro automatizado Phoebus - Rapidez, resultados em
    tempo real";
  - `UtxC1yaNgPg`: "O iBlow10 PRO chegou para ser a sua solução completa em
    controle de Alcoolemia".

  Ficam de fora a reportagem de TV (`6s5cf09ljOU`, do canal "Programa ND
  Notícias") e os três vídeos de propaganda (`3zi1hMmODYo`, `3md4Er-nXEA` e
  `1GNePOdv6_c`).

  Formato: quatro miniaturas lado a lado (duas por linha no celular), sem
  passar sozinhas. O player só carrega no clique, pelo `youtube-nocookie`. A
  lista fica numa constante no código, fácil de trocar ou aumentar depois.
- **P7.** Logos de clientes: qual lista vale? A LP do Phoebus tem 14 e a de
  contatos tem 7.
  **Respondida em 21/12/2026:** os **14 da LP do Phoebus**: CCR, Vale, Gerdau,
  CSN, Rumo, ArcelorMittal, InterCement, Mineração Caraíba, Votorantim,
  EuroChem, Guanabara, VIX, COFCO e CMOC. Antes de publicar, confirmar com o
  marketing que a autorização dos clientes vale também para a página do Help.
- **P8.** Depoimentos: entram? Se sim, são os mesmos das LPs ou outros, sobre
  o atendimento?
  **Respondida em 21/12/2026:** a seção entra.
  - **Na homologação:** aparece com textos de exemplo, para ver o visual.
  - **Na produção:** só aparece quando houver depoimento real. Com a lista
    vazia, a seção some.
  - **Nada de depoimento inventado na produção.** Seria propaganda enganosa
    pelo CDC e contra o código do CONAR, e ficaria ao lado dos logos reais.
  - O Welton tem vários depoimentos reais e vai mandar depois. Eles substituem
    os exemplos.
- **P9.** Perguntas frequentes: quais perguntas?
  **Respondida em 21/12/2026:** 7 perguntas. As respostas completas vão no
  spec.
  1. **Quem pode usar o Help?** Clientes da Health & Safety. A conta é
     gratuita: a pessoa se cadastra e confirma o e-mail.
  2. **Como abro um chamado?** Pelo chamado novo: escolhe o aparelho,
     descreve o problema e pode anexar foto ou vídeo.
  3. **Qual o horário de atendimento?** Segunda a sexta, das 8h às 17h
     (Recife). O chamado pode ser aberto a qualquer hora, e o prazo conta
     dentro do expediente.
  4. **Como acompanho meu chamado?** A tela do chamado mostra a situação, o
     técnico responsável e o prazo. A conversa com o técnico é pelo chat, e os
     avisos chegam pelo sininho.
  5. **Meu aparelho precisa de calibração ou está com defeito. O que faço?**
     Abre um chamado, e o técnico orienta, inclusive o envio quando for o caso.
  6. **Onde encontro o manual do meu aparelho?** Na Base de Conhecimento,
     depois de entrar no Help.
  7. **Minha empresa já usa o Help. Preciso de uma conta própria?** Sim, cada
     pessoa tem a sua. No cadastro, a pessoa informa a empresa, e a equipe
     confirma o vínculo.

  A pergunta "O que é a Helô?" entra junto com a Helô pública (etapa 2).
  Ficam de fora: preço (a regra é não falar de preço), prazo em horas (muda
  com a prioridade) e "esqueci a senha" (a tela de login já resolve).
- **P10.** A landing tem versão em inglês e espanhol, como o site oficial, ou
  só português?
  **Respondida em 21/12/2026:** **só português.** O Help inteiro (telas,
  Helô, manuais e técnicos) é em português, e os clientes do suporte são do
  Brasil.

### 3.5 Certificados de calibração (informado em 21/12/2026)

Chegam muitos pedidos de certificado. A empresa criou uma página para o
cliente consultar sozinho:
`https://gestorhs.healthsafetytech.com/consulta`.

- **Título da página:** "Certificados dos seus aparelhos — Calibração e
  manutenção".
- **Busca:** por **CNPJ** ou por **número de série**.
- Embaixo da busca há uma lista fixa, "Certificados da Health & Safety", com
  os certificados da própria empresa (por exemplo, o do gás).

Vale para a Helô (seção 6) e para o Help.

- **P11.** Onde o link dos certificados aparece no Help (landing e sistema)?
  **Respondida em 21/12/2026:** em quatro lugares.
  1. **Landing, atalho logo abaixo do topo**, numa faixa fina: "Procurando o
     certificado de calibração? Consulte pelo CNPJ ou pelo número de série →".
  2. **Landing, no card "Calibração & Reparos"** dos Serviços: link
     "Consultar certificado".
  3. **Landing, FAQ:** pergunta nova, "Como pego o certificado de calibração
     do meu aparelho?", com o link.
  4. **Sistema, na tela de abrir chamado:** aviso discreto e sempre visível,
     "Precisa só do certificado? Consulte aqui →". O formulário não tem
     categoria de calibração para mostrar o aviso só nesse caso.

  **A Helô de hoje (dentro do chamado) não muda agora**, porque ela vai ser
  refeita nas etapas 2 e 3. A regra do certificado entra lá (seção 6).

## 4. Helô pública (landing)

- **Tira dúvidas e não abre chamado.**
- Se não resolver, orienta a pessoa a se cadastrar ou entrar e a abrir um
  chamado.
- A conversa **zera ao sair** da página (sem histórico, sem login).
- Usa a mesma base de conhecimento dos artigos publicados.
- Pontos técnicos a desenhar: endpoint público sem autenticação, com limite de
  uso (rate limit) e proteção contra abuso; o que ela pode ou não citar sem
  saber quem é a pessoa.

## 5. Helô logada (dentro do Help)

- Já sabe quem é o cliente, a empresa e os aparelhos dele.
- **Ao começar a conversa, abre um chamado** e avisa o cliente disso.
- Se resolver, o chamado é fechado como **resolvido pela Helô**.
- Se não resolver, ou se o cliente pedir uma pessoa, **transfere para um
  técnico** com um resumo e a conversa inteira. O técnico continua no mesmo
  chat.
- Hoje a Helô só existe dentro de um chamado já aberto pelo formulário, em
  `backend/app/services/helo.py`. Tem os modos triagem e completa e usa o LLM
  DeepSeek.

## 6. Perfil da Helô (vale para as duas)

- **Base:** o perfil antigo do WhatsApp, "Perfil da IA Helô.txt" (v4.0,
  dez/2024), adaptado em dois perfis: pública e logada. O arquivo está na
  máquina do escritório (ver a seção 8).
- **Decidido (opção A):** texto **fixo** nas mensagens que importam (boas-vindas
  e escalada para humano, com os contatos oficiais certos) e fala **livre** no
  resto, mantendo o tom do perfil.
- **Ainda a alinhar, uma pergunta por vez:** o resto do perfil. Por exemplo:
  formatação sem asteriscos, não pedir de novo o aparelho que já está no
  chamado, tamanho das respostas.
- **Regras de conteúdo já decididas:**
  - As senhas dos manuais são públicas, e a Helô as informa.
  - A Helô **não fala preço** e **nunca dá endereço**.
  - A Helô só passa link que esteja no próprio PDF.
  - Calibração, envio do aparelho, acionamento de garantia e defeito vão
    **para o técnico**.
  - **Pedido de certificado (decidido em 21/12/2026):** a Helô manda o link
    da consulta, `https://gestorhs.healthsafetytech.com/consulta`, e explica
    que a busca é pelo CNPJ ou pelo número de série. Só se a pessoa não
    achar o certificado é que vai para o técnico.
    - É a única exceção à regra de "só passar link que esteja no PDF".
    - Hoje o prompt da Helô (v1.27.0) põe "calibração (certificado, …)" na
      lista de escalada. Isso precisa mudar.
  - No EBS-010 vale a tabela do PDF: fio vermelho no pino 7 (GND), fio preto no
    pino 8 (+12 V).
  - O passo a passo de troca do módulo do Phoebus entra.
  - O caminho do idioma do Titan entra.

## 7. Backlog (só quando o Welton pedir)

- **Convite por e-mail:** a equipe cria o cliente sem senha e o cliente recebe
  um link curto para definir a própria senha. Reaproveita o token do "Esqueci a
  senha". Enquanto não houver SMTP, a equipe copia o link e manda por WhatsApp.
- **Cópia do backup fora do servidor.** Hoje o backup diário do banco fica no
  disco do próprio servidor (ver a seção 9).
- **Backup do volume de anexos** (`/app/uploads`: anexos, fotos e PDFs da
  Biblioteca). Hoje não há rotina de backup para ele.
- Limpar os ramos antigos. Os de rollback (`recovery/ece01-pos-u9m8-r09`,
  `release/v1.25.2` e `release-candidate/ece-backend-r09`) ficam até segunda
  ordem.

## 8. O que levar desta máquina para casa (fora do git)

Nada disto está no repositório, e nada disto deve entrar nele:

| O quê | Onde está no escritório | Para quê |
|---|---|---|
| `backend/.env` | na pasta do repositório | rodar o backend local (tem segredos reais) |
| `.env.homo.local` | raiz do repositório | senhas das contas de cliente de teste da homologação |
| `HelpHS-base-helo\` | `Documentos\HelpHS-base-helo\` | os 9 textos dos artigos da Base de Conhecimento |
| `Helo atualizada\` | Área de Trabalho | os PDFs dos manuais e o "Perfil da IA Helô.txt" |
| `.mcp.json` e a variável `EASYPANEL_MCP_URL` | configuração local | acesso do Claude ao EasyPanel |

Leve os dois `.env` por um meio seguro (pendrive ou gerenciador de senhas),
nunca por e-mail ou chat.

## 9. Como o trabalho anda (para o Claude da sessão nova)

- **Responder sempre em português do Brasil.** O Welton fala por voz:
  "ILO"/"Elo" é a Helô; "emulação"/"Omo" é homologação; "Firebase" é Phoebus;
  "Alcotosh" é AlcoTorch.
- **Perguntar antes de cada commit.** Commit direto na `main`, sem PR, sem hook
  e sem gate novo. Mensagem no padrão `tipo: descrição em português`.
- **Testar antes de subir:**
  - front: `npm run build` (não usar `tsc --noEmit`, que não checa nada) e
    `npx vitest run`, com o caminho em `C:/` maiúsculo;
  - back: `pytest`.
  - Os arquivos do front usam CRLF.
- **Ambientes no EasyPanel:**
  - `erick-homo` é a homologação. Pode criar e apagar dados de teste lá.
  - `erick` é a produção. Só mexer com o OK do Welton. Esse projeto também
    hospeda outros sistemas: tocar só em `helphs-api`, `helphs-sistema` e
    `helphs-banco`.
- **Ordem de publicação:**
  1. changelog e versão na `main`;
  2. homologação;
  3. backup manual do banco;
  4. deploy da API;
  5. deploy do front;
  6. conferência na tela;
  7. registro no `Changelog.md`.
- **Nunca ler nem mostrar** valores de variáveis de ambiente, tokens ou a URL
  do MCP. Nunca digitar a senha real de ninguém. Na homologação não sai e-mail
  e não há ligação pela API4COM, de propósito.
- `users.cnpj` é declarado pelo próprio cliente e nunca dá acesso automático à
  empresa.
- **Backup do banco:** o EasyPanel faz um backup automático por dia (04:45 no
  relógio do servidor) e guarda os 30 últimos, apagando os mais antigos. Ele
  fica no disco do próprio servidor. Antes de cada deploy em produção, faz-se
  mais um backup manual, que fica na mesma pasta.
