/**
 * Tudo o que a landing diz, num lugar só (spec de 21/12/2026). Trocar um
 * vídeo, um logo ou um número é mexer aqui, sem tocar no layout. Os textos
 * são os aprovados pelo Welton em 21/12/2026, nas perguntas P1 a P11 e na
 * prévia.
 *
 * As imagens são caminhos dentro de `public/`, copiados dos sites da
 * empresa. O `conteudo.test.ts` confere que cada arquivo existe.
 */
import { CONSULTA_CERTIFICADOS_URL } from "../../lib/linksExternos";
import type { Depoimento } from "./depoimentos";

export const SITE_HS_URL = "https://healthsafety.com.br/";

export const IMAGENS = {
  logoBranco: "/landing/logo-hs-branco.png",
  topo: "/landing/topo-phoebus.webp",
  moduloCalibracao: "/landing/modulo-calibracao.jpg",
} as const;

export const miniaturaDoVideo = (id: string) => `/landing/videos/${id}.jpg`;

export const TOPO = {
  selo: "Suporte técnico Health & Safety",
  titulo: "Aparelho parado é operação parada.",
  tituloDestaque: "O suporte começa aqui.",
  apoio:
    "Cada chamado com protocolo, prazo e técnico responsável. Você acompanha tudo sem precisar cobrar ninguém e avalia no final.",
  fotoAlt: "Pessoa usando um terminal Phoebus em um pátio de caminhões",
} as const;

/**
 * GUARDADO E DESLIGADO (ver Baralho.tsx): as cartas do leque da capa, no
 * computador. A primeira é a foto de sempre do topo. `posicao` é o
 * `object-position` do recorte em pé. `zoom` aproxima a foto a partir de
 * `origem`: na do topo, tira do recorte os nomes CRACHÁ, ROSTO e SOPRO, o
 * "AGORA" e o logo, que vêm gravados na foto (no celular, a foto fica inteira).
 * `inteira` afasta mais que o recorte permite: a foto deitada fica com
 * `largura`% da carta, puxada `esquerda`% para a esquerda, sobre ela mesma
 * desfocada.
 */
export const BARALHO = [
  {
    arquivo: IMAGENS.topo,
    alt: TOPO.fotoAlt,
    posicao: "55% 50%",
    zoom: 1.3,
    origem: "50% 25%",
    inteira: false,
    largura: 100,
    esquerda: 0,
  },
  {
    arquivo: "/landing/baralho/reconhecimento.webp",
    alt: "Tela do Phoebus mostrando o rosto de quem está soprando",
    posicao: "38% 50%",
    zoom: 1,
    origem: "50% 50%",
    inteira: false,
    largura: 100,
    esquerda: 0,
  },
  {
    arquivo: "/landing/baralho/portaria.webp",
    alt: "Trabalhadora de capacete soprando no Phoebus antes de passar pela catraca",
    posicao: "56% 50%",
    zoom: 1,
    origem: "50% 50%",
    inteira: false,
    largura: 100,
    esquerda: 0,
  },
  {
    arquivo: "/landing/baralho/painel-gestao.webp",
    alt: "Pessoa acompanhando no computador o painel de gestão da Health & Safety",
    posicao: "40% 50%",
    zoom: 1,
    origem: "50% 50%",
    inteira: false,
    largura: 100,
    esquerda: 0,
  },
  {
    arquivo: "/landing/baralho/ponto-de-entrada.webp",
    alt: "Trabalhadoras de capacete fazendo o teste passivo antes da catraca",
    posicao: "42% 50%",
    zoom: 1,
    origem: "50% 50%",
    inteira: false,
    largura: 100,
    esquerda: 0,
  },
] as const;

export const ATALHO_CERTIFICADOS = {
  texto: "Procurando o certificado de calibração?",
  link: "Consulte pelo CNPJ ou pelo número de série",
  href: CONSULTA_CERTIFICADOS_URL,
} as const;

/**
 * A nota é a média de satisfação geral no formulário de avaliação dos
 * clientes, 9,85 em 94 respostas de abril de 2023 a abril de 2026. Fica 9,8
 * para não arredondar para cima (decidido em 23/12/2026).
 */
export const NUMEROS = [
  { valor: "23 milhões+", rotulo: "testes registrados" },
  { valor: "200 mil+", rotulo: "colaboradores cadastrados" },
  { valor: "12 meses", rotulo: "de garantia nos aparelhos" },
  { valor: "9,8", rotulo: "de 10 na avaliação dos clientes" },
] as const;

export interface Logo {
  nome: string;
  arquivo: string;
}

export const LOGOS: readonly Logo[] = [
  { nome: "CCR", arquivo: "/landing/clientes/ccr.png" },
  { nome: "Vale", arquivo: "/landing/clientes/vale.png" },
  { nome: "Gerdau", arquivo: "/landing/clientes/gerdau.png" },
  { nome: "CSN", arquivo: "/landing/clientes/csn.png" },
  { nome: "Rumo", arquivo: "/landing/clientes/rumo.png" },
  { nome: "ArcelorMittal", arquivo: "/landing/clientes/arcelormittal.png" },
  { nome: "InterCement", arquivo: "/landing/clientes/intercement.png" },
  { nome: "Mineração Caraíba", arquivo: "/landing/clientes/mineracao-caraiba.png" },
  { nome: "Votorantim Cimentos", arquivo: "/landing/clientes/votorantim-cimentos.png" },
  { nome: "EuroChem", arquivo: "/landing/clientes/eurochem.png" },
  { nome: "Guanabara", arquivo: "/landing/clientes/guanabara.png" },
  { nome: "VIX", arquivo: "/landing/clientes/vix.png" },
  { nome: "COFCO International", arquivo: "/landing/clientes/cofco-international.png" },
  { nome: "CMOC", arquivo: "/landing/clientes/cmoc.png" },
];

export const PASSOS = [
  {
    titulo: "Abra o chamado",
    texto: "Escolha o aparelho, conte o que está acontecendo e anexe fotos ou vídeos.",
  },
  {
    titulo: "Um técnico assume",
    texto: "Você vê quem está cuidando do seu caso e o prazo de atendimento.",
  },
  {
    titulo: "Acompanhe pelo chat",
    texto: "Converse direto com o técnico e receba um aviso a cada novidade.",
  },
  {
    titulo: "Avalie o atendimento",
    texto: "No fim, você dá uma nota. É assim que o suporte melhora.",
  },
] as const;

export const COMPARATIVO = [
  { criterio: "Protocolo", whatsapp: "Não tem", help: "Todo chamado tem número" },
  { criterio: "Prazo", whatsapp: "Sem prazo combinado", help: "Prazo visível na tela" },
  {
    criterio: "Quem está cuidando",
    whatsapp: "Depende de quem responde",
    help: "Técnico responsável, com nome",
  },
  { criterio: "Histórico", whatsapp: "Espalhado em conversas", help: "Tudo registrado no chamado" },
  {
    criterio: "Fotos e vídeos",
    whatsapp: "Perdidos no meio das mensagens",
    help: "Guardados junto do chamado",
  },
  { criterio: "Avaliação", whatsapp: "Não tem", help: "Nota ao fim de cada atendimento" },
] as const;

export type TipoAparelho = "Bafômetro de acesso" | "Bafômetro passivo" | "Bafômetro profissional";

export interface Aparelho {
  nome: string;
  tipo: TipoAparelho;
  arquivo: string;
}

export const APARELHOS: readonly Aparelho[] = [
  { nome: "Phoebus", tipo: "Bafômetro de acesso", arquivo: "/landing/aparelhos/phoebus.webp" },
  { nome: "EBS-010", tipo: "Bafômetro de acesso", arquivo: "/landing/aparelhos/ebs-010.webp" },
  {
    nome: "iBlow10 PRO",
    tipo: "Bafômetro passivo",
    arquivo: "/landing/aparelhos/iblow10-pro.webp",
  },
  {
    nome: "AlcoTorch V11",
    tipo: "Bafômetro passivo",
    arquivo: "/landing/aparelhos/alcotorch-v11.webp",
  },
  { nome: "Titan", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/titan.webp" },
  { nome: "Deimos", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/deimos.webp" },
  { nome: "Mark X", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/mark-x.webp" },
  { nome: "Mercury", tipo: "Bafômetro profissional", arquivo: "/landing/aparelhos/mercury.webp" },
];

export const SERVICOS = {
  destaque: {
    titulo: "Calibração & Reparos",
    texto:
      "Calibração com certificado e reparo dos aparelhos. No Phoebus, o sensor fica num módulo calibrado em padrão RBC, válido por 12 meses: na hora de calibrar, é como trocar uma bateria, e a operação não para.",
    link: "Consultar certificado",
    href: CONSULTA_CERTIFICADOS_URL,
    fotoAlt: "Módulo de medição trocável do Phoebus",
  },
  cards: [
    {
      titulo: "Cursos de Utilização",
      texto: "Treinamento para a sua equipe usar e cuidar do aparelho do jeito certo.",
    },
    {
      titulo: "App de Gestão",
      texto: "Os testes, os alertas e os relatórios da sua operação, no celular.",
    },
    {
      titulo: "Integração",
      texto: "O Phoebus conversa com a catraca e com os sistemas da sua empresa.",
    },
  ],
} as const;

export type IconeSegmento =
  | "industria"
  | "mineracao"
  | "frotas"
  | "ferrovias"
  | "portos"
  | "construcao"
  | "agro"
  | "rodovia";

export const SEGMENTOS: readonly { nome: string; icone: IconeSegmento }[] = [
  { nome: "Indústria", icone: "industria" },
  { nome: "Mineração", icone: "mineracao" },
  { nome: "Transporte & Frotas", icone: "frotas" },
  { nome: "Ferrovias", icone: "ferrovias" },
  { nome: "Logística & Portos", icone: "portos" },
  { nome: "Construção", icone: "construcao" },
  { nome: "Agronegócio", icone: "agro" },
  { nome: "Segurança Rodoviária", icone: "rodovia" },
];

export const VIDEOS = [
  { id: "sByexR1w9vw", titulo: "Phoebus: bafômetro automatizado configurável com WhatsApp" },
  { id: "1QjnA6nqNFI", titulo: "Phoebus na operação de frota" },
  { id: "Uao4sdoxWLU", titulo: "Phoebus: rapidez e resultados em tempo real" },
  { id: "UtxC1yaNgPg", titulo: "iBlow10 PRO: controle de alcoolemia completo" },
] as const;

/** Um pedaço de resposta: texto corrido ou um link de fora. */
export type Trecho = string | { texto: string; href: string };

export interface Pergunta {
  pergunta: string;
  resposta: readonly Trecho[];
}

export const FAQ: readonly Pergunta[] = [
  {
    pergunta: "Quem pode usar o Help?",
    resposta: [
      "Clientes da Health & Safety. A conta é gratuita: você se cadastra na tela de entrada, confirma o e-mail e já pode abrir chamados.",
    ],
  },
  {
    pergunta: "Como abro um chamado?",
    resposta: [
      "Entre no Help e abra um chamado novo. Escolha o aparelho, descreva o que está acontecendo e, se ajudar, anexe fotos ou vídeos.",
    ],
  },
  {
    pergunta: "Qual o horário de atendimento?",
    resposta: [
      "Segunda a sexta, das 8h às 17h (horário de Recife). Você pode abrir o chamado a qualquer hora, e o prazo conta dentro do expediente.",
    ],
  },
  {
    pergunta: "Como acompanho meu chamado?",
    resposta: [
      "Na tela do chamado você vê a situação, o técnico responsável e o prazo. A conversa com o técnico é pelo chat, e cada novidade chega como aviso no sininho.",
    ],
  },
  {
    pergunta: "Meu aparelho precisa de calibração ou está com defeito. O que faço?",
    // Calibração, manutenção e orçamento são com o time de serviços, pelo e-mail
    // do CS (o mesmo do rodapé); defeito continua com o técnico, no chamado.
    // Decidido em 23/12/2026, junto com a mensagem da Helô pública.
    resposta: [
      "Para calibração, manutenção ou orçamento, fale com o time de serviços pelo e-mail cs@healthsafety.com.br. Se o aparelho está com defeito, abra um chamado: o técnico avalia o caso e orienta o próximo passo, inclusive o envio do aparelho quando for preciso.",
    ],
  },
  {
    pergunta: "Como pego o certificado de calibração do meu aparelho?",
    resposta: [
      "Pela ",
      { texto: "consulta de certificados", href: CONSULTA_CERTIFICADOS_URL },
      ": busque pelo CNPJ da empresa ou pelo número de série do aparelho. Se não encontrar, abra um chamado.",
    ],
  },
  {
    pergunta: "Onde encontro o manual do meu aparelho?",
    resposta: [
      "Na Base de Conhecimento, depois de entrar no Help. Lá estão os manuais em PDF e as respostas para as dúvidas mais comuns.",
    ],
  },
  {
    pergunta: "Minha empresa já usa o Help. Preciso de uma conta própria?",
    resposta: [
      "Sim, cada pessoa tem a sua. No cadastro você informa a empresa, e a nossa equipe confirma o vínculo.",
    ],
  },
];

/**
 * Cada um junta o que as pessoas da empresa escreveram no formulário de
 * avaliação do atendimento da Health & Safety, com um polimento no texto e
 * sem acrescentar nada que ninguém disse. Os clientes autorizaram o uso das
 * avaliações. Vão sem nome de quem respondeu, sem cargo e sem nome de
 * funcionário (decidido em 23/12/2026). Vazia, a produção não mostra a seção.
 *
 * A nota é a média de satisfação geral nas avaliações da empresa, cortada na
 * primeira casa, sem arredondar para cima.
 */
export const DEPOIMENTOS_REAIS: readonly Depoimento[] = [
  {
    texto:
      "A equipe é solícita 100% das vezes e está sempre pronta para resolver o que vier. As dúvidas são atendidas com agilidade e eficiência, e o suporte ainda vai além, explicando o que for preciso para nenhuma questão ficar sem resposta. Isso passa confiança e tranquilidade.",
    empresa: "Rumo",
    nota: 9.8,
  },
  {
    texto:
      "Uma empresa muito eficiente, que nos ajuda bastante junto aos nossos colaboradores. Os canais de atendimento funcionam bem, e a equipe é muito solícita e educada.",
    empresa: "InterCement",
    nota: 10,
  },
  {
    texto:
      "O atendimento é sempre rápido e eficaz, com um tempo de resposta incrível e certeiro. E, além do ótimo atendimento, o custo e o prazo de entrega também fazem diferença.",
    empresa: "EuroChem",
    nota: 9.6,
  },
];

/** Só aparecem na homologação e na máquina local, quando não há depoimento real (`depoimentos.ts`). */
export const DEPOIMENTOS_EXEMPLO: readonly Depoimento[] = [
  {
    texto:
      "Texto de exemplo. Aqui entra o depoimento real de um cliente sobre o atendimento pelo Help.",
    empresa: "Empresa",
    nota: 10,
  },
  {
    texto:
      "Texto de exemplo. Um segundo depoimento real, de preferência falando de prazo ou de acompanhamento.",
    empresa: "Empresa",
    nota: 10,
  },
  {
    texto: "Texto de exemplo. Um terceiro depoimento real, de outra empresa ou de outro aparelho.",
    empresa: "Empresa",
    nota: 10,
  },
];

export interface Selo {
  nome: string;
  alt: string;
  arquivo: string;
}

export const SELOS: readonly Selo[] = [
  { nome: "ISO 9001", alt: "TÜV NORD ISO 9001", arquivo: "/landing/selos/iso-9001.webp" },
  {
    nome: "ISO/IEC 27001",
    alt: "TÜV NORD ISO/IEC 27001",
    arquivo: "/landing/selos/iso-27001.webp",
  },
  { nome: "DOT/NHTSA", alt: "DOT / NHTSA", arquivo: "/landing/selos/dot-nhtsa.webp" },
];

/** Rótulo, título e linha de apoio de cada seção, como na prévia aprovada. */
export const SECOES = {
  clientes: { rotulo: "Empresas que confiam na Health & Safety" },
  comoFunciona: {
    rotulo: "Como funciona",
    titulo: "Do chamado aberto ao aparelho funcionando",
    apoio: "Tudo acontece num lugar só, com registro de cada passo.",
  },
  comparativo: {
    rotulo: "Por que pelo Help",
    titulo: "Suporte com começo, meio e fim",
    apoio: "O que muda quando o atendimento sai da conversa solta e vira um chamado.",
  },
  aparelhos: {
    rotulo: "Aparelhos que atendemos",
    titulo: "Suporte para toda a linha",
    apoio: "Bafômetros de acesso, passivos e profissionais.",
    maisLink: "Conheça a linha completa no site da Health & Safety",
  },
  servicos: {
    rotulo: "Serviços",
    titulo: "Além do chamado",
    apoio: "O que a Health & Safety faz para o seu aparelho continuar trabalhando.",
  },
  segmentos: { rotulo: "Segmentos atendidos" },
  videos: {
    rotulo: "Vídeos",
    titulo: "Veja os aparelhos em ação",
    apoio: "O vídeo só carrega quando você clica.",
  },
  depoimentos: {
    rotulo: "Depoimentos",
    titulo: "Na palavra de quem usa",
    apoio: "O que as equipes dos nossos clientes disseram nas avaliações do atendimento.",
    seloExemplo: "Exemplos: aparecem só na homologação",
  },
  perguntas: { rotulo: "Dúvidas", titulo: "Perguntas frequentes" },
  selos: {
    rotulo: "Qualidade certificada",
    titulo: "Certificações da Health & Safety",
    apoio:
      "A empresa é certificada ISO 9001 e ISO/IEC 27001 pela TÜV NORD, e os bafômetros são aprovados pelo DOT/NHTSA.",
  },
} as const;

/**
 * As seções do menu do topo fixo, na ordem da página, com o `id` de cada
 * `<section>`. Ficaram de fora os depoimentos (somem na produção sem
 * depoimento real), o contato e os certificados (já têm a faixa logo abaixo
 * do topo). Decidido em 22/12/2026.
 */
export const MENU_DA_LANDING = [
  { id: "como-funciona", rotulo: "Como funciona" },
  { id: "aparelhos", rotulo: "Aparelhos" },
  { id: "servicos", rotulo: "Serviços" },
  { id: "duvidas", rotulo: "Dúvidas" },
] as const;

export const CHAMADA_FINAL = {
  titulo: "Precisa de suporte?",
  texto: "Entre no Help e abra um chamado. Um técnico da Health & Safety assume o seu caso.",
  checks: [
    "Protocolo e prazo em todo chamado",
    "Conversa direta com o técnico",
    "Conta gratuita para clientes",
  ],
} as const;

/** Sem endereço, de propósito: nenhum aparelho é enviado sem passar pelo técnico. */
export const RODAPE = {
  assinatura: "Suporte técnico dos aparelhos Health & Safety.",
  whatsapp: "WhatsApp (81) 9 9118-9612",
  // O suporte responde dúvidas; o CS agenda serviço, recebe aparelho e cuida
  // da manutenção (definido em 22/12/2026).
  emails: [
    { rotulo: "Suporte e dúvidas", endereco: "suporte@healthsafety.com.br" },
    { rotulo: "Serviços e manutenção", endereco: "cs@healthsafety.com.br" },
  ],
  horario: "Segunda a sexta, das 8h às 17h",
  instagram: "Instagram @healthsafety.oficial",
  youtube: "YouTube @healthsafety.oficial",
} as const;
