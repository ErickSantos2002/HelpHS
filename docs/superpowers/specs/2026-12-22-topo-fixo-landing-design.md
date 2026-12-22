# Topo fixo da landing com as seções — desenho curto

Data: 22/12/2026. Complementa `2026-12-21-landing-page-design.md` (seção 1, Topo).

## Por quê

Landing pages modernas deixam o topo fixo, com links para as seções. A landing do
Help tem 14 partes; hoje o topo tem só o logo e o "Entrar", e os dois somem assim
que a pessoa rola. Com o topo fixo, quem chega vai direto à parte que quer ver, e o
"Entrar" fica sempre à mão.

## O que muda

- A barra de cima (logo, seções e "Entrar") vira uma peça separada do resto do topo
  e fica **fixa** no alto da tela enquanto a página rola. O título, o texto e a foto
  do topo continuam rolando como hoje.
- **Seções no menu**, na ordem da página e com o mesmo rótulo que cada uma já mostra:
  **Como funciona · Aparelhos · Serviços · Dúvidas**. Cada uma ganha um `id` próprio
  (`como-funciona` já existe).
- **Computador e tablet (a partir de `md`, 768px):** logo à esquerda, as 4 seções no meio, "Entrar"
  à direita.
- **Celular (abaixo de `md`):** logo à esquerda; à direita, o "Entrar" e o
  botão de menu (☰). O menu abre logo abaixo da barra, com as 4 seções em linhas
  grandes de tocar. Fecha ao tocar numa seção, no ✕ e com Esc. Decidido pelo
  Welton: opção A, entre A (menu ☰), B (só logo e Entrar fixos, sem seções) e C
  (links numa linha que desliza de lado).
- **Clique numa seção:** a página rola até ela, e o título não fica escondido atrás
  da barra. Rolagem suave, e instantânea para quem pediu menos movimento no aparelho.
- **Seção atual marcada no menu**, enquanto a pessoa rola.

## Minhas escolhas (o Welton pode mudar)

- A barra fica **sempre visível** (não some ao rolar para baixo): é fina, e o
  "Entrar" fica sempre a um toque.
- **Altura** de no máximo ~64px no computador e ~60px no celular (abaixo de 1/10
  da tela, como pede a Nielsen Norman Group).
- **Cor:** no alto da página, a barra se confunde com o azul do topo; depois de
  rolar, fica azul-escuro sólido (`hs-navy`) com uma sombra leve, para não sumir
  sobre as partes brancas.
- Ficaram **fora do menu**: "Depoimentos" (não aparece na produção enquanto não
  houver depoimentos reais), "Contato" (empurraria para WhatsApp e e-mail, o
  contrário do que a página defende) e "Certificados" (já tem a faixa própria logo
  abaixo do topo, e é link para outro site).
- As seções em linha valem **a partir de `md`** (768px): logo, as 4 seções e o
  "Entrar" cabem com folga em 720px de conteúdo. Abaixo disso, o menu ☰.

## Não é para fazer agora

- Nada da Helô na barra. Decidido pelo Welton em 22/12/2026: a Helô pública fica
  só na bolinha do canto inferior direito, e não terá botão no topo — isso
  substitui o "botão no topo" previsto no desenho de 21/12.
- Submenus, barra que some ao rolar, mudar o conteúdo das seções.

## O que daria errado mesmo funcionando

- Título da seção (ou o foco do teclado) escondido atrás da barra depois do clique.
- Barra alta demais no celular, comendo a tela.
- Links pegando a cor do tema do sistema: o `base.css` pinta `a:hover` e `h1`–`h4`
  (armadilha já vista em `8bf83ed`). Cada link da barra precisa de cor própria,
  inclusive no hover, e só o navegador mostra esse vazamento.
- O "Ver como funciona ↓" do topo deixar de funcionar.
