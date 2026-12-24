# Pulso da bolinha da Helô — desenho curto

Decidido em 24/12/2026.

## Por quê

A bolinha da Helô pública, no canto da página inicial, é parada. Quem chega à
página não percebe que ela é clicável. O pulso serve para indicar o clique e
chamar um pouco a atenção para a Helô.

## O que muda

- Um anel azul (`hs-blue`, `#1A71A8`) sai da bolinha e some, sem parar, enquanto
  a Helô não foi aberta. A bolinha em si não muda de cor, tamanho nem ícone.
- O pulso para no clique que abre a conversa e não volta enquanto a pessoa
  estiver na página, mesmo que ela feche a conversa. Recarregar a página faz
  pulsar de novo. Nada é guardado no navegador.
- Quem pediu "reduzir movimento" no aparelho vê a bolinha parada: o anel não
  aparece (`motion-reduce`), além da regra geral do design system que já corta
  as animações.

## Abordagens consideradas

- **A. Anel que se espalha, 3 vezes e para.** Era a recomendação: chama a
  atenção na chegada e não incomoda depois.
- **B. A bolinha respira (cresce e volta, com halo), 3 vezes e para.** Mais
  discreta.
- **C. Anel contínuo até o primeiro clique.** Escolhida, depois de ver as três
  lado a lado: chama mais atenção, como o botão de WhatsApp de muitos sites.

O critério 2.2.2 da WCAG (movimento que começa sozinho e dura mais de 5 s
precisa de um jeito de pausar) fica atendido em parte: o clique para o pulso e o
"reduzir movimento" o desliga. A escolha de pulsar sem parar foi consciente.

## Fora

- A janelinha da Helô, o ícone e a posição da bolinha não mudam.
- Não entra no changelog: é acabamento visual.

## Para quem constrói

- O anel é um elemento decorativo (`aria-hidden`) atrás do ícone, com a
  animação no CSS; o estado "já abriu nesta visita" é um `useState` do
  componente da bolinha.
- O teste cobra: o anel existe ao carregar, some ao abrir e continua fora
  depois de fechar.
