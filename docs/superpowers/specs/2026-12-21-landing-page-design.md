# Landing page do Help — design

**Data:** 21/12/2026
**Etapa:** 1 de 3 do plano `docs/plano-continuidade-landing-e-helo.md`. As
etapas 2 e 3 são a Helô pública e a Helô logada.
**Status:** desenho aprovado pelo Welton em 21/12/2026, depois das perguntas
P1 a P11 do plano e de uma prévia visual em HTML, que ficou fora do
repositório.
**Escopo:** só o frontend. Sem migration, sem variável de ambiente nova e sem
rota nova na API.

## Por que existe

O endereço principal (`helphs.healthsafetytech.com`) cai direto no login. Quem
chega sem conta não sabe o que é o Help, quais aparelhos ele atende nem como o
suporte funciona. A tela de login ainda se apresenta como um help desk
genérico de Saúde e Segurança do Trabalho ("Suporte inteligente para sua
equipe"), e não como o suporte dos aparelhos da Health & Safety.

A landing explica o Help e leva ao login. Ela também resolve sozinha o pedido
mais repetitivo que chega ao suporte, que é o certificado de calibração.

## O que muda para quem chega

| Quem | Em `/` | Nas outras rotas protegidas |
|---|---|---|
| Sem sessão | **Landing** | Login, com volta para a rota pedida, como hoje |
| Com sessão | Home do sistema, como hoje | Como hoje |

- **Mecanismo:** quando não há sessão, o `AuthGuard` renderiza a `LandingPage`
  se a rota for exatamente `/`. Em qualquer outra rota, continua mandando para
  `/login` com `state.from`.
  - Os guardas internos (`ReaceiteGuard`, `OnboardingGuard`) ficam no
    `Outlet` e não são tocados.
  - O login, o cadastro e as rotas públicas continuam como estão.
- **Confirmado com o Welton em 21/12/2026:** quem está logado vai direto para
  o sistema. A alternativa era mostrar a landing a todos, com um botão "Ir para
  o sistema", e mover o painel para `/painel`. Foi descartada porque cobraria
  um clique a mais de quem usa o Help todo dia.
- **Sem flash:** sem token salvo, o `AuthContext` já termina o carregamento no
  primeiro efeito, e a landing aparece na hora. Com token salvo, aparece o
  spinner atual enquanto o `/me` responde, e depois a home. Quem está logado
  nunca vê a landing.
- **Lazy:** a `LandingPage` é carregada com `lazy()`. Quem está logado não baixa
  o código dela.
- **Botões:**
  - **Entrar** (topo e chamada final): leva a `/login`.
  - **Abrir um chamado** (topo): leva a `/login` com
    `state.from = "/tickets/new"`. Depois do login, a pessoa cai direto no
    formulário de chamado novo. O `LoginPage` já respeita o `from`.
- **Criar conta não aparece na landing** (P2). O cadastro continua pelo link
  que já existe na tela de login.

### Para onde vai quem sai (decidido em 21/12/2026)

| Como a sessão termina | Hoje | Passa a ser |
|---|---|---|
| "Sair" no menu do topo (`Topbar`) | `/login` | **`/`, a landing** |
| "Sair" na tela de primeiro acesso (`OnboardingPage`) | `/login`, pelo `AuthGuard`, com `from=/onboarding` | **`/`, a landing** |
| Sessão expirada (`services/api.ts`) | `/login` | `/login`, sem mudança. A pessoa volta de onde parou |
| Recusa do reaceite da Política (`ReaceiteGuard`) | `/login` | `/login`, sem mudança |

- **Por quê:** sem isso, quem já é cliente nunca veria a landing. A sessão
  fica guardada, e quem está logado vai direto para o sistema.
- **Os dois "Sair" fazem `await logout()` antes de `navigate("/", { replace: true })`.**
  Assim, a navegação acontece com a sessão já limpa, e `/` mostra a landing,
  não um instante da home.

## As seções, em ordem

Os textos abaixo são os aprovados. Mudar texto depois é só trocar o
conteúdo, sem mexer no desenho.

1. **Topo**, em azul-escuro com degradê:
   - logo HS branco à esquerda e o botão **Entrar** à direita;
   - selo "Suporte técnico Health & Safety";
   - título "Aparelho parado é operação parada." com "O suporte começa aqui."
     em azul-claro, numa linha própria (P1);
   - linha de apoio: "Cada chamado com protocolo, prazo e técnico responsável.
     Você acompanha tudo sem precisar cobrar ninguém e avalia no final.";
   - botão **Abrir um chamado** e o link "Ver como funciona ↓", que rola até a
     seção 5;
   - à direita, a foto do Phoebus no pátio de caminhões. No celular, a foto
     vai para baixo do texto.
2. **Atalho de certificados**, uma faixa fina (P11):
   - texto: "Procurando o certificado de calibração? Consulte pelo CNPJ ou
     pelo número de série →";
   - o link abre `https://gestorhs.healthsafetytech.com/consulta` em outra aba.
3. **Números**, fixos da empresa (P3):
   - "23 milhões+ testes registrados";
   - "200 mil+ colaboradores cadastrados";
   - "12 meses de garantia nos aparelhos".
4. **Logos passando** (P7): "Empresas que confiam na Health & Safety", com os
   14 clientes:
   - CCR, Vale, Gerdau, CSN, Rumo, ArcelorMittal, InterCement;
   - Mineração Caraíba, Votorantim Cimentos, EuroChem, Guanabara, VIX;
   - COFCO International e CMOC.
5. **Como funciona** (`id="como-funciona"`): "Do chamado aberto ao aparelho
   funcionando", com 4 passos:
   1. **Abra o chamado:** escolha o aparelho, conte o que está acontecendo e
      anexe fotos ou vídeos.
   2. **Um técnico assume:** você vê quem está cuidando do seu caso e o prazo
      de atendimento.
   3. **Acompanhe pelo chat:** converse direto com o técnico e receba um aviso
      a cada novidade.
   4. **Avalie o atendimento:** no fim, você dá uma nota. É assim que o
      suporte melhora.
6. **Comparativo**: "Suporte com começo, meio e fim". Tabela "WhatsApp /
   e-mail × Help", com a coluna do Help em azul-escuro e check verde:

   | Critério | WhatsApp / e-mail | Help |
   |---|---|---|
   | Protocolo | Não tem | Todo chamado tem número |
   | Prazo | Sem prazo combinado | Prazo visível na tela |
   | Quem está cuidando | Depende de quem responde | Técnico responsável, com nome |
   | Histórico | Espalhado em conversas | Tudo registrado no chamado |
   | Fotos e vídeos | Perdidos no meio das mensagens | Guardados junto do chamado |
   | Avaliação | Não tem | Nota ao fim de cada atendimento |

   No celular, a tabela cabe na tela, com letra menor. Ela não pode rolar de
   lado, porque a coluna do Help sumiria.
7. **Aparelhos passando** (P4): "Suporte para toda a linha".
   - Os 8 aparelhos, cada um num card com foto, nome e tipo:
     - **Bafômetro de acesso:** Phoebus e EBS-010;
     - **Bafômetro passivo:** iBlow10 PRO e AlcoTorch V11;
     - **Bafômetro profissional:** Titan, Deimos, Mark X e Mercury.
   - A faixa anda em sentido contrário ao dos logos e mais devagar.
   - Sem botão nem link nos cards. Embaixo da faixa: "Conheça a linha
     completa no site da Health & Safety →", com link para
     `https://healthsafety.com.br/`.
8. **Serviços** (P5): "Além do chamado".
   - **Calibração & Reparos** ocupa a largura toda, com a foto do módulo:
     "Calibração com certificado e reparo dos aparelhos. No Phoebus, o sensor
     fica num módulo calibrado em padrão RBC, válido por 12 meses: na hora de
     calibrar, é como trocar uma bateria, e a operação não para." Tem o link
     "Consultar certificado →".
   - Embaixo, três cards lado a lado (um embaixo do outro no celular):
     - **Cursos de Utilização:** treinamento para a sua equipe usar e cuidar
       do aparelho do jeito certo.
     - **App de Gestão:** os testes, os alertas e os relatórios da sua
       operação, no celular.
     - **Integração:** o Phoebus conversa com a catraca e com os sistemas da
       sua empresa.
9. **Segmentos** (P5): uma faixa compacta, só com ícone e nome:
   - Indústria, Mineração, Transporte & Frotas e Ferrovias;
   - Logística & Portos, Construção, Agronegócio e Segurança Rodoviária.
10. **Vídeos** (P6): "Veja os aparelhos em ação". São 4 miniaturas, duas por
    linha no celular:

    | Id | Título na tela |
    |---|---|
    | `sByexR1w9vw` | Phoebus: bafômetro automatizado configurável com WhatsApp |
    | `1QjnA6nqNFI` | Phoebus na operação de frota |
    | `Uao4sdoxWLU` | Phoebus: rapidez e resultados em tempo real |
    | `UtxC1yaNgPg` | iBlow10 PRO: controle de alcoolemia completo |
11. **Depoimentos** (P8): "Na palavra de quem usa". A regra está na seção
    "Depoimentos: exemplo nunca vai para a produção".
12. **Perguntas frequentes** (P9 e P11). Acordeão com `<details>`, nesta ordem:
    1. **Quem pode usar o Help?** Clientes da Health & Safety. A conta é
       gratuita: você se cadastra na tela de entrada, confirma o e-mail e já
       pode abrir chamados.
    2. **Como abro um chamado?** Entre no Help e abra um chamado novo. Escolha
       o aparelho, descreva o que está acontecendo e, se ajudar, anexe fotos
       ou vídeos.
    3. **Qual o horário de atendimento?** Segunda a sexta, das 8h às 17h
       (horário de Recife). Você pode abrir o chamado a qualquer hora, e o
       prazo conta dentro do expediente.
    4. **Como acompanho meu chamado?** Na tela do chamado você vê a situação,
       o técnico responsável e o prazo. A conversa com o técnico é pelo chat,
       e cada novidade chega como aviso no sininho.
    5. **Meu aparelho precisa de calibração ou está com defeito. O que faço?**
       Abra um chamado. O técnico avalia o caso e orienta o próximo passo,
       inclusive o envio do aparelho quando for preciso.
    6. **Como pego o certificado de calibração do meu aparelho?** Pela
       consulta de certificados (com link): busque pelo CNPJ da empresa ou
       pelo número de série do aparelho. Se não encontrar, abra um chamado.
    7. **Onde encontro o manual do meu aparelho?** Na Base de Conhecimento,
       depois de entrar no Help. Lá estão os manuais em PDF e as respostas
       para as dúvidas mais comuns.
    8. **Minha empresa já usa o Help. Preciso de uma conta própria?** Sim,
       cada pessoa tem a sua. No cadastro você informa a empresa, e a nossa
       equipe confirma o vínculo.
13. **Selos**: "Certificações da Health & Safety". A empresa é certificada
    ISO 9001 e ISO/IEC 27001 pela TÜV NORD, e os bafômetros são aprovados
    pelo DOT/NHTSA. Os três selos aparecem com legenda. Ficam perto do fim,
    como na LP do Phoebus, e não logo depois do topo, como no rascunho.
14. **Chamada final**, em azul-escuro:
    - título: "Precisa de suporte?";
    - texto: "Entre no Help e abra um chamado. Um técnico da Health & Safety
      assume o seu caso.";
    - três checks: "Protocolo e prazo em todo chamado", "Conversa direta com o
      técnico" e "Conta gratuita para clientes";
    - botão branco **Entrar**.
15. **Rodapé**, escuro:
    - logo branco e "Suporte técnico dos aparelhos Health & Safety";
    - **Atendimento:** WhatsApp (81) 9 9118-9612, cs@healthsafety.com.br e
      "Segunda a sexta, das 8h às 17h";
    - **Health & Safety:** healthsafety.com.br, Instagram e YouTube
      `@healthsafety.oficial`;
    - linha final: "© 2026 Health & Safety · HelpHS", Política de Privacidade
      (`/privacidade`) e Termos de Uso (`/termos`);
    - **sem endereço:** a LP do Phoebus mostra o de Recife, mas a regra da
      Helô é nunca dar endereço, para que nenhum aparelho seja enviado sem
      passar pelo técnico;
    - o ano do copyright sai do relógio.

**O canto inferior direito fica vazio nesta etapa.** O lugar é da Helô
(etapa 2). O botão "Tirar uma dúvida com a Helô", que estava no rascunho do
topo, também só entra com ela.

## Visual

- **Fonte:** Plus Jakarta Sans, **servida pelo próprio Help**, com o pacote
  `@fontsource-variable/plus-jakarta-sans` (licença OFL).
  - Ela é importada só no chunk da landing, então o sistema não carrega a
    fonte.
  - Nada vai para o Google Fonts, porque o pedido de fonte entrega o IP do
    visitante ao Google.
- **Cores**, as da LP do Phoebus. Entram como uma paleta própria no
  `tailwind.config` (prefixo `hs-`):

  | Token | Cor | Uso |
  |---|---|---|
  | `hs-ink` | `#0F1E2E` | texto |
  | `hs-muted` | `#4A5B6D` | texto secundário |
  | `hs-navy` | `#081E33` | topo, chamada final, coluna do Help |
  | `hs-navy-2` | `#0D2E4D` | fim do degradê |
  | `hs-mist` | `#EDF2F7` | seções alternadas |
  | `hs-blue` | `#1A71A8` | botão principal (`hs-blue-dark` `#155C89` no hover) |
  | `hs-sky` | `#7CC0EC` | segunda frase do título e rótulos no escuro |
  | `hs-line` | `#D8E1EA` | bordas |
  | `hs-footer` | `#06172A` | rodapé |

- **Isolada do tema claro/escuro do sistema.**
  - A landing não usa os tokens semânticos (`surface-*`, `conteudo-*`) nem
    variantes `dark:`.
  - O invólucro dela tem fundo próprio e `color-scheme: light`. Assim, a
    classe `dark` que o `index.html` põe na raiz não muda nada nela.
- **Medidas:**
  - coluna de texto com até 704px; seções largas com até 1120px;
  - botões com cantos de 10px;
  - seções alternando branco e `hs-mist`, com muito espaço vertical;
  - no celular, gutter lateral mínimo de 18px e nenhuma rolagem horizontal da
    página.

## Faixas passando (logos e aparelhos)

- **Só CSS:** `@keyframes marquee` de `translateX(0)` a `translateX(-50%)`,
  sobre a lista renderizada duas vezes. É a duplicação que faz o loop não ter
  emenda. A segunda cópia leva `aria-hidden="true"` e `alt=""`, para o leitor
  de tela não ler tudo duas vezes.
- **Velocidade:** logos em ~45 s por volta. Aparelhos em ~60 s, com
  `animation-direction: reverse`.
- **Pausa:**
  - ao passar o mouse e ao focar um item com o teclado;
  - no celular, um toque na faixa pausa e outro retoma.
- **`prefers-reduced-motion: reduce`:** sem animação. A faixa fica parada e
  rola de lado com o dedo ou a barra.
- **Logos:**
  - aparecem em cinza (`grayscale` e opacidade) e ganham cor no hover;
  - alguns arquivos vêm com fundo branco. O `mix-blend-mode: multiply` só
    some com esse fundo se a própria faixa tiver o fundo da seção, porque a
    animação cria um grupo isolado.

## Vídeos: nada sai para o Google antes do clique

- As miniaturas são **copiadas para o Help** (`public/landing/videos/`). Não se
  aponta para o `i.ytimg.com`.
- O player só entra no clique: troca a miniatura por um `<iframe>` de
  `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0`.
- Antes do clique, a página não faz nenhum pedido ao YouTube nem ao Google.
- O nginx do front não tem CSP hoje. Se um dia tiver, ela precisa liberar
  `frame-src https://www.youtube-nocookie.com`.

## Depoimentos: exemplo nunca vai para a produção

Decisão do Welton (P8). Depoimento inventado na produção seria propaganda
enganosa pelo CDC e contra o código do CONAR. Além disso, ficaria colado nos
logos reais.

- **Duas listas no código:**
  - `DEPOIMENTOS_REAIS`, que começa vazia e é preenchida com os que o Welton
    mandar;
  - `DEPOIMENTOS_EXEMPLO`, com 3 textos que se anunciam como exemplo
    ("Texto de exemplo…", "Nome do cliente", "Cargo · Empresa").
- **Regra:**
  - com lista real preenchida, aparecem os reais, em qualquer ambiente;
  - com lista real vazia, os exemplos só aparecem quando o host começa com
    `homo-` ou é `localhost`/`127.0.0.1`;
  - em qualquer outro host, a seção inteira não é renderizada.
- **A regra falha para o lado seguro.** Ela não testa "é produção". Ela testa
  "é homologação ou máquina local". Se a produção mudar de domínio, os
  exemplos continuam fora.
- Quando aparecem, os exemplos levam o selo "Exemplos: aparecem só na
  homologação" e borda tracejada.

## Certificados de calibração (P11)

A empresa tem uma consulta própria: `https://gestorhs.healthsafetytech.com/consulta`.
A busca é pelo CNPJ ou pelo número de série. O link aparece em quatro lugares:

1. **Landing, atalho logo abaixo do topo** (seção 2).
2. **Landing, card Calibração & Reparos**: "Consultar certificado →".
3. **Landing, pergunta 6 do FAQ.**
4. **Sistema, na tela de abrir chamado** (`TicketFormPage`):
   - aviso discreto e sempre visível: "Precisa só do certificado de
     calibração? Consulte pelo CNPJ ou pelo número de série →";
   - só quando `!isEdit`, ou seja, ao abrir, não ao editar;
   - usa os componentes e os tokens do sistema, porque esta parte respeita o
     tema;
   - o formulário não tem categoria de calibração para mostrar o aviso só
     nesse caso.

Todos os links abrem em outra aba, com `target="_blank" rel="noopener"`.

**A Helô de hoje não muda.** A regra "pedido de certificado: mandar o link
antes de escalar" vai para as etapas 2 e 3 (seção 6 do plano).

## Imagens

- Copiadas para `frontend/public/landing/`, em vez de apontar para os sites da
  empresa, porque um arquivo renomeado lá quebraria a imagem aqui:
  - **do site oficial** (`healthsafety.com.br/assets/`): logo branco, foto do
    topo, os 8 aparelhos e os 3 selos;
  - **da LP do Phoebus** (`marketinghs.healthsafetytech.com`): os 14 logos e a
    foto do módulo de calibração;
  - **as 4 miniaturas dos vídeos.**
- Formato `webp` quando a origem já for `webp`. Os logos ficam no tamanho em
  que vieram, que é pequeno.
- Fotos com `loading="lazy"`, exceto a do topo. Todas com largura e altura
  declaradas, para a página não pular enquanto carrega.
- O repositório é público, mas essas imagens já estão publicadas pela empresa.
  **Nenhum manual, PDF ou texto de manual entra.**

## O conteúdo fica num arquivo só

As listas ficam num módulo só de dados, `frontend/src/pages/landing/conteudo.ts`:
logos, aparelhos, vídeos, segmentos, comparativo, FAQ, os dois tipos de
depoimento e os números. Trocar um vídeo, um logo ou um número é mexer em uma
linha, sem tocar no layout.

## SEO

- `index.html`:
  - título: "HelpHS — Suporte técnico Health & Safety";
  - `meta description` igual à linha de apoio do topo.
- O título só aparece numa aba e vale também para o sistema, então serve
  para os dois.
- A landing tem um `<h1>` só, e os títulos das seções são `<h2>`.
- **Fora desta versão:** pré-renderização e Open Graph com imagem, que pede
  URL absoluta da produção. Se o Google não indexar bem a SPA, isso entra
  depois.

## Fora do escopo

- **Helô pública:** é a etapa 2, com o botão no topo e a bolinha no canto.
- **Números reais do Help e CSAT na vitrine:** ficam para quando houver
  volume (P3).
- **Inglês e espanhol** (P10).
- **Formulário de contato.**
- **PDF público dos manuais:** foi descartado na P4. O site oficial também
  não publica.
- **Cases e depoimentos inventados** (P5 e P8).
- **Reescrever o texto das telas de login e cadastro** para falar a mesma
  língua da landing. É uma sugestão para depois.

## Arquivos (proposta)

| Arquivo | O quê |
|---|---|
| `frontend/src/pages/landing/LandingPage.tsx` | A página, com cada seção num componente pequeno no mesmo diretório |
| `frontend/src/pages/landing/conteudo.ts` | As listas e os textos |
| `frontend/src/pages/landing/Faixa.tsx` | A faixa que passa (usada pelos logos e pelos aparelhos) |
| `frontend/src/pages/landing/Video.tsx` | Miniatura que vira player no clique |
| `frontend/src/pages/landing/depoimentos.ts` | A regra de exibição dos depoimentos (função pura, testável) |
| `frontend/src/components/layout/AuthGuard.tsx` | `/` sem sessão mostra a landing |
| `frontend/src/pages/tickets/TicketFormPage.tsx` | Aviso do certificado na criação |
| `frontend/src/components/layout/Topbar.tsx` | "Sair" leva a `/` |
| `frontend/src/pages/onboarding/OnboardingPage.tsx` | "Sair" leva a `/` |
| `frontend/tailwind.config.*` | Paleta `hs-*` e o keyframe `marquee` |
| `frontend/index.html` | Título e descrição |
| `frontend/public/landing/**` | Imagens |
| `frontend/package.json` | `@fontsource-variable/plus-jakarta-sans` |
| `frontend/src/data/changelog.ts` | Entrada da versão, pela skill `help-changelog-update` |

## Provas

**Vitest + Testing Library:**

- **`AuthGuard`:**
  - `/` sem sessão mostra a landing;
  - `/tickets` sem sessão vai para `/login` com `from`;
  - `/` com sessão mostra a home;
  - durante o carregamento com token salvo, aparece o spinner, e não a
    landing.
- **Sair:**
  - o "Sair" do `Topbar` e o do onboarding terminam em `/`, mostrando a
    landing;
  - a sessão expirada continua indo para `/login`, porque os testes atuais
    de `api.ts` continuam passando sem mudança.
- **Landing:**
  - o `<h1>` tem o título aprovado;
  - "Entrar" leva a `/login`;
  - "Abrir um chamado" leva a `/login` com `from = /tickets/new`;
  - não existe link "Criar conta".
- **Certificado:**
  - o link aparece 3 vezes na landing, sempre com `target="_blank"` e
    `rel="noopener"`;
  - na `TicketFormPage`, o aviso aparece ao criar e some ao editar.
- **Vídeos:**
  - antes do clique, não há `iframe` nem URL do YouTube ou do Google no
    DOM;
  - depois do clique, há um `iframe` com `youtube-nocookie.com/embed/<id>`.
- **Faixas:**
  - cada item aparece duas vezes;
  - a segunda cópia está inteira com `aria-hidden`.
- **Depoimentos:**
  - a função de regra, em tabela, cobre host de homologação, `localhost`,
    produção e um domínio desconhecido, cada um com e sem lista real;
  - na página, a seção some no host de produção com a lista real vazia.
- **FAQ:** 8 perguntas, na ordem aprovada.

**Antes de subir:**
- `npm run build` e `npx vitest run`, com o caminho em `C:/` maiúsculo.

**Na homologação**, conferência na tela, no computador e no celular:
- topo, faixas (com pausa), tabela sem rolagem lateral no celular, vídeo
  tocando, FAQ e os três links do certificado;
- o aviso do certificado na tela de abrir chamado;
- com sessão, `/` cai na home.

## Publicação

- **Só o front** (`helphs-sistema`): não há deploy da API nem migration.
- **Ordem:** a da seção 9 do plano, sem a etapa da API:
  1. changelog e versão na `main` (a próxima é a **v1.28.0**);
  2. homologação;
  3. backup manual;
  4. deploy do front;
  5. conferência na tela;
  6. registro no `Changelog.md`.
- **Volta:** reimplantar o SHA anterior do front. Como não há migration, não
  há downgrade.

## Pendências antes da produção

1. **Logos:** o marketing confirma que a autorização dos 14 clientes vale
   também para a página do Help (P7).
2. **Números:** conferir na LP do Phoebus se "23 milhões+" e "200 mil+"
   continuam os mesmos (P3).
3. **Depoimentos reais:** o Welton manda. Sem eles, a seção não aparece na
   produção, e a página fica completa assim mesmo.
4. **Fotos dos aparelhos (opcional):** algumas vêm com fundo (EBS-010 e
   Titan). Se o marketing tiver fotos mais parecidas entre si, trocam-se só
   os arquivos.
