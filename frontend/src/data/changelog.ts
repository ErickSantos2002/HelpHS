export const APP_VERSION = "v1.30.0";

export type EntryType = "novidade" | "corrigido" | "melhoria";

export interface ChangelogEntry {
  type: EntryType;
  text: string;
}

export interface ChangelogVersion {
  version: string;
  date: string;
  entries: ChangelogEntry[];
}

export const CHANGELOG: ChangelogVersion[] = [
  {
    version: "v1.30.0",
    date: "24/12/2026",
    entries: [
      {
        type: "melhoria",
        text: "Solicitações de vínculo: quando a empresa ainda não tem grupo, dá para criar o grupo ali mesmo, com o nome já sugerido; a empresa é cadastrada com a razão social da Receita, e a tela avisa quando o CNPJ parece ser de uma filial já cadastrada.",
      },
      {
        type: "melhoria",
        text: "Não dá mais para criar ou renomear um grupo com o nome de outro que já existe.",
      },
    ],
  },
  {
    version: "v1.29.0",
    date: "24/12/2026",
    entries: [
      {
        type: "novidade",
        text: "Helô na página inicial: quem acessa o Help sem estar conectado conversa com a Helô, a assistente virtual da Health & Safety, pela bolinha no canto da tela. Ela entrega o link do certificado de calibração, explica como abrir um chamado e tira dúvidas de uso dos aparelhos com base nos manuais. O que ela não resolve por ali, ela encaminha para um chamado.",
      },
      {
        type: "melhoria",
        text: "No cadastro e no perfil, um ícone de olho mostra a senha que você está digitando, para conferir antes de salvar.",
      },
    ],
  },
  {
    version: "v1.28.0",
    date: "22/12/2026",
    entries: [
      {
        type: "novidade",
        text: "Página inicial nova: quem acessa o Help sem estar conectado vê como o suporte funciona, os aparelhos atendidos, os serviços e as dúvidas mais comuns. O topo fica fixo enquanto a página rola, com atalhos para cada parte e o botão Entrar sempre à mão. Ao sair do sistema, você volta para essa página.",
      },
      {
        type: "novidade",
        text: "Ao abrir um chamado, um aviso traz o atalho para consultar o certificado de calibração pelo CNPJ ou pelo número de série.",
      },
      {
        type: "melhoria",
        text: "Conversa do chamado no celular: um botão abre a conversa em tela cheia, com o protocolo e o status no alto. No celular, o Enter pula linha e a mensagem vai pelo botão de enviar. A página também não rola mais sozinha até o fim da conversa ao abrir o chamado.",
      },
      {
        type: "melhoria",
        text: "A tela de cadastro cabe inteira em telas de notebook, sem precisar rolar.",
      },
      {
        type: "corrigido",
        text: "No iPhone, tocar num campo de texto ampliava a tela, que continuava ampliada depois.",
      },
      {
        type: "corrigido",
        text: "Na lista de equipamentos, e-mails e nomes de empresa compridos esticavam a tabela e escondiam a coluna Ações. O texto comprido agora é encurtado e aparece inteiro ao passar o mouse.",
      },
    ],
  },
  {
    version: "v1.27.1",
    date: "18/12/2026",
    entries: [
      {
        type: "melhoria",
        text: "No quadro de chamados, o cartão mostra o primeiro nome de quem abriu o chamado ao lado do número do protocolo.",
      },
      {
        type: "melhoria",
        text: "Conversa do chamado mais limpa: o nome de quem fala aparece com o primeiro e o segundo nome, a data e a hora ficam no topo do balão, o balão acompanha o tamanho da mensagem e os avisos de anexo não ficam mais colados.",
      },
      {
        type: "corrigido",
        text: "Na tela de solicitações de vínculo, a lista de grupos ficava cortada e escondia o botão de criar a empresa e vincular. Apertar Esc com a lista aberta também fechava a janela inteira.",
      },
    ],
  },
  {
    version: "v1.27.0",
    date: "18/12/2026",
    entries: [
      {
        type: "novidade",
        text: "Manual em PDF na Base de Conhecimento: os artigos dos aparelhos trazem o manual de instruções, que pode ser aberto no navegador ou baixado. Entram guias de uso e suporte do Phoebus, Mark-X, Mercury, Deimos, EBS-010, iBlow10 Pro, Titan e AlcoTorch V11, além de um guia de como usar o portal.",
      },
      {
        type: "melhoria",
        text: "Artigos mais fáceis de ler: títulos, listas e tabelas aparecem formatados, e um botão no canto do texto abre o artigo em tela cheia, com letra maior.",
      },
      {
        type: "melhoria",
        text: "A Helô passa a informar as senhas de configuração que estão nos manuais dos aparelhos, e encaminha para um técnico os assuntos de calibração, envio do aparelho, garantia e defeito.",
      },
      {
        type: "corrigido",
        text: "Criar um artigo da Base de Conhecimento ligado a um produto dava erro e o artigo não era salvo.",
      },
    ],
  },
  {
    version: "v1.26.0",
    date: "17/12/2026",
    entries: [
      {
        type: "novidade",
        text: "Vínculo de empresa mais rápido: quando um cliente informa a empresa no cadastro, a equipe recebe um aviso no sino e vê o pedido em Grupos › Solicitações, com o número de pendências ao lado de Grupos. Se a empresa já está cadastrada, um clique vincula o cliente; se não está, a equipe escolhe o grupo e a cria ali mesmo.",
      },
      {
        type: "novidade",
        text: "Dashboards e Relatórios por período: as três telas usam os mesmos períodos (Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, Este mês, Mês passado e Personalizado), contados no calendário de Recife, e o relatório pode ser baixado. Cada bloco que falhar mostra o motivo e um botão para tentar de novo, sem derrubar o resto da tela.",
      },
      {
        type: "novidade",
        text: "Equipamentos por empresa: a equipe passa a ver e filtrar a empresa de cada equipamento nas telas de Equipamentos, Produtos e Grupos.",
      },
      {
        type: "melhoria",
        text: "Número de série obrigatório ao cadastrar equipamento. O sistema também reconhece a mesma série escrita de outro jeito (com letras maiúsculas ou minúsculas, espaços ou hífens), o que evita o mesmo aparelho cadastrado duas vezes.",
      },
      {
        type: "melhoria",
        text: "Cadastro de usuários e produtos: o telefone aparece marcado como obrigatório para clientes, e a escolha de empresa já mostra a lista ao abrir, sem precisar digitar.",
      },
      {
        type: "corrigido",
        text: "Primeiro acesso: o equipamento preenchido e ainda não adicionado é cadastrado ao continuar, em vez de se perder, e \"Abrir primeiro chamado\" leva direto à tela de novo chamado.",
      },
      {
        type: "corrigido",
        text: "Senha errada no login mostra o aviso sem recarregar a página e mantém o e-mail digitado.",
      },
      {
        type: "corrigido",
        text: "Avisos de preenchimento aparecem no próprio formulário em vez de travar a tela, e um erro inesperado mostra \"Algo deu errado nesta tela\" com opções para tentar de novo.",
      },
      {
        type: "corrigido",
        text: "Excluir grupo ou empresa que ainda tem clientes ou equipamentos mostra o motivo dentro do próprio aviso, em vez de deixar a pergunta aberta.",
      },
      {
        type: "corrigido",
        text: "O navegador não preenche mais o formulário de novo usuário com o login de quem está usando o sistema, e o último acesso de cada usuário passa a ser registrado.",
      },
    ],
  },
  {
    version: "v1.25.2",
    date: "16/12/2026",
    entries: [
      {
        type: "corrigido",
        text: "Quando o servidor tem uma falha inesperada, o sistema mostra sempre um aviso claro para tentar de novo em instantes, em vez de exibir detalhes técnicos internos. A correção inclui as telas de equipamentos, perfil, primeiro acesso e a conversa do chamado.",
      },
    ],
  },
  {
    version: "v1.25.1",
    date: "16/12/2026",
    entries: [
      {
        type: "melhoria",
        text: "Conversa do chamado: cada mensagem mostra o dia e a hora em que foi enviada, e a conversa ganha um separador com a data sempre que o dia muda. Fica fácil acompanhar chamados que atravessam vários dias ou foram reabertos.",
      },
      {
        type: "corrigido",
        text: "Conversa do chamado: as mensagens da equipe da Health & Safety e as do cliente ficam sempre em lados opostos. Antes, quem acompanhava um chamado atendido por outro técnico via a fala do técnico do mesmo lado que a do cliente.",
      },
    ],
  },
  {
    version: "v1.24.1",
    date: "16/12/2026",
    entries: [
      {
        type: "novidade",
        text: "Consentimento pelo perfil: quem ainda não aceitou os termos de uso e a política de privacidade pode dar o consentimento na página Meu perfil, com o mesmo texto apresentado no cadastro. Contas criadas pela equipe não registram mais o consentimento em nome da pessoa.",
      },
      {
        type: "corrigido",
        text: "Recuperação de senha: a tela não afirma mais que o e-mail foi enviado. Ela informa que as instruções chegam se houver uma conta ativa com aquele e-mail, orienta a conferir a pasta de spam e permite tentar com outro e-mail.",
      },
      {
        type: "melhoria",
        text: "As telas de entrada, cadastro, recuperação e redefinição de senha e confirmação de e-mail ficaram legíveis no tema claro e com melhor contraste no tema escuro.",
      },
    ],
  },
  {
    version: "v1.23.3",
    date: "04/12/2026",
    entries: [
      {
        type: "melhoria",
        text: "Atualização de segurança: componentes internos do sistema foram atualizados para versões com correções de segurança. Nada muda no uso do sistema.",
      },
      {
        type: "corrigido",
        text: "Correção de segurança na sanitização e exibição de artigos da base de conhecimento e documentos legais.",
      },
    ],
  },
  {
    version: "v1.23.2",
    date: "30/11/2026",
    entries: [
      {
        type: "corrigido",
        text: "Corrigido problema que impedia abrir chamados na categoria \"Outro\". A opção foi retirada do formulário: quando nenhuma categoria se encaixar, use \"Geral\". Se algum dado do chamado não puder ser aceito, o formulário agora indica qual campo revisar e mantém o que já foi preenchido.",
      },
      {
        type: "melhoria",
        text: "Mensagens de erro de formulário mais claras: quando um dado não é aceito, a tela passa a dizer o motivo, em vez de um aviso genérico.",
      },
    ],
  },
  {
    version: "v1.23.1",
    date: "24/11/2026",
    entries: [
      {
        type: "corrigido",
        text: "Corrigido problema em que editar um chamado poderia remover involuntariamente os equipamentos associados. A edição agora preserva os vínculos quando o conjunto não é alterado, mantendo a opção de remover equipamentos intencionalmente.",
      },
    ],
  },
  {
    version: "v1.23.0",
    date: "29/10/2026",
    entries: [
      {
        type: "melhoria",
        text: "Contas da equipe só com administradores: técnicos continuam gerenciando as contas de clientes, mas editar, ativar ou desativar, excluir e anonimizar contas de técnicos e de administradores passa a ser feito apenas por administradores.",
      },
      {
        type: "melhoria",
        text: "O sistema não deixa mais desativar, rebaixar, anonimizar ou excluir o último administrador ativo, para que a plataforma nunca fique sem administrador.",
      },
      {
        type: "melhoria",
        text: "Anonimizar uma conta é definitivo e acontece só pela ação Anonimizar: uma conta anonimizada não pode mais voltar a ficar ativa ou inativa.",
      },
      {
        type: "melhoria",
        text: "Preparação para uma futura opção de mostrar a sua foto de perfil aos outros participantes dos chamados. A opção ainda não está disponível: por enquanto, a sua foto continua aparecendo só para você.",
      },
      {
        type: "melhoria",
        text: "Preparação para um futuro novo aceite da Política de Privacidade. Nada muda agora: a Política continua na Revisão 00 e nenhum novo aceite é pedido.",
      },
      {
        type: "melhoria",
        text: "Atualizações de segurança em componentes do sistema.",
      },
    ],
  },
  {
    version: "v1.22.0",
    date: "16/10/2026",
    entries: [
      {
        type: "novidade",
        text: "Remover a própria foto de perfil: na tela de perfil, um botão retira a foto depois de uma confirmação, e no lugar dela voltam as iniciais do nome.",
      },
      {
        type: "novidade",
        text: "Administradores podem remover a foto de perfil de outro usuário pela tela de Usuários, por exemplo quando a imagem é imprópria. A remoção exige uma justificativa, que fica registrada, e o administrador não vê a foto em nenhum momento.",
      },
      {
        type: "corrigido",
        text: "A foto de perfil deixava de aparecer depois de salvar o perfil. Agora ela continua na tela, e quando uma imagem não consegue carregar o sistema mostra as iniciais do nome em vez de uma imagem quebrada.",
      },
      {
        type: "corrigido",
        text: "A aba Atividade do chamado passa a mostrar o perfil e a data e hora de quem anexou cada arquivo. Em chamados com histórico longo, os eventos mais recentes aparecem sem nenhum repetido ou faltando.",
      },
      {
        type: "melhoria",
        text: "Fotos e anexos abrem mais rápido, e as imagens que já foram vistas são reaproveitadas pelo navegador em vez de baixadas de novo.",
      },
    ],
  },
  {
    version: "v1.21.0",
    date: "13/10/2026",
    entries: [
      {
        type: "novidade",
        text: "Tela de Equipamentos para técnicos e administradores: todo o parque de clientes numa lista só, com busca por nome, série, modelo ou responsável e filtros por produto, empresa, status e equipamentos sem responsável.",
      },
      {
        type: "novidade",
        text: "Tela de Empresas para técnicos e administradores: todas as empresas de todos os grupos, com busca por nome ou CNPJ, filtro por grupo, clientes vinculados e equipamentos de cada empresa.",
      },
      {
        type: "melhoria",
        text: "O detalhe do equipamento separa a empresa vinculada pela equipe da empresa informada pelo cliente no cadastro.",
      },
    ],
  },
  {
    version: "v1.20.0",
    date: "13/10/2026",
    entries: [
      {
        type: "novidade",
        text: "Visualizar anexos sem sair do chamado: imagens, PDFs e textos abrem na própria tela, e os demais formatos têm o botão Baixar.",
      },
      {
        type: "novidade",
        text: "Baixar todos os anexos do chamado de uma vez, num único arquivo ZIP. Se algum arquivo não passou pela verificação de vírus, o sistema avisa antes de baixar.",
      },
      {
        type: "novidade",
        text: "Quando alguém anexa um arquivo, a conversa e a Atividade do chamado mostram quem enviou, com o perfil e a data e hora.",
      },
      {
        type: "melhoria",
        text: "Cada anexo mostra quem o enviou e quando, e os botões de visualizar, baixar e excluir ficaram acessíveis pelo teclado e no celular.",
      },
    ],
  },
  {
    version: "v1.19.0",
    date: "07/10/2026",
    entries: [
      {
        type: "novidade",
        text: "Ligar para o cliente a partir do chamado. Na tela do chamado, técnico e administrador têm um botão que inicia a ligação para quem abriu o pedido, sem copiar número para o telefone nem sair do sistema. O destino não é escolhido na tela: ele vem do cadastro de quem abriu o chamado, no momento do clique, e por isso a ação só aparece quando o chamado foi aberto por um cliente que tem telefone cadastrado. Cada tentativa fica registrada no histórico do chamado, com quem ligou e quando — sem o número discado e sem o conteúdo da conversa.",
      },
      {
        type: "novidade",
        text: "O chamado passa a mostrar quem o abriu. Um bloco Solicitante reúne o nome, a empresa e o telefone de quem registrou o pedido, que antes exigiam sair para a tela de usuários. O telefone aparece só para quem pode ligar. E o técnico passa a corrigir o telefone do cliente ali mesmo: antes disso, número errado ou desatualizado só era ajustado por um administrador, e a ligação ficava bloqueada até isso acontecer.",
      },
      {
        type: "melhoria",
        text: "Antes da primeira ligação de cada sessão, o sistema lembra o que precisa estar pronto: o Webphone da operadora aberto, conectado com o ramal e com o microfone liberado. O aviso aparece uma vez por sessão do navegador e não se repete a cada chamada. É orientação, e não verificação: o HelpHS não tem como saber se o Webphone está aberto — a operadora não oferece nenhum caminho para consultar isso —, e prometer essa checagem seria afirmar o que não se mede.",
      },
      {
        type: "melhoria",
        text: "Quando a ligação não sai porque o ramal ou o Webphone estão indisponíveis, a mensagem diz isso, com a ação a tomar, em vez de um erro genérico. É a recusa mais comum na prática, e confundi-la com falha do sistema levava a tentar de novo sem abrir o Webphone. Repetir a tentativa é livre: não existe espera obrigatória entre uma ligação e a próxima no mesmo chamado, e o sistema nunca repete sozinho — quem decide ligar de novo é uma pessoa.",
      },
    ],
  },
  {
    version: "v1.18.0",
    date: "28/09/2026",
    entries: [
      { type: "novidade", text: "O HelpHS agora avisa a equipe quando o prazo de resolução de um chamado está próximo do vencimento. O aviso chega no sininho e por e-mail para todos os técnicos e administradores ativos, nos ambientes em que o envio de e-mail estiver configurado — sem isso, o aviso funciona normalmente pelo sininho e nenhum e-mail é enviado. Chamado pausado, aguardando o cliente, não recebe aviso: a equipe não pode agir nele enquanto espera, e um aviso nessa hora só seria ruído." },
      { type: "melhoria", text: "O momento do aviso respeita o percentual configurado para cada nível de prioridade, na tela de Configuração de SLA — não é mais um número único para todos os chamados. Baixar o limiar de um nível faz o aviso chegar mais cedo só para ele." },
      { type: "melhoria", text: "A barra de prazo da lista de chamados passa a acompanhar esse mesmo limite, em vez de mudar de cor sempre nos mesmos pontos fixos. Quem tem um limiar mais apertado configurado vê a barra ficar amarela e vermelha mais cedo, do mesmo jeito que o aviso chega mais cedo para esse nível." },
      { type: "corrigido", text: "Chamados reabertos calculavam o percentual do prazo de resolução a partir da abertura original, e não do novo prazo que a reabertura concede. Um chamado antigo reaberto podia aparecer com a barra quase cheia no mesmo instante em que voltava a ser atendido. O percentual agora conta do início do ciclo atual." },
    ],
  },
  {
    version: "v1.17.0",
    date: "24/09/2026",
    entries: [
      { type: "novidade", text: "Chamado aberto agora avisa a equipe inteira, e não só quem abriu. Todos os técnicos e administradores ativos recebem o aviso no sininho na hora, com o número e o título do chamado, e clicar nele abre o chamado direto. Antes o chamado novo só aparecia para quem estivesse olhando o quadro, e um pedido aberto no fim da tarde podia esperar a manhã seguinte para ser visto. O aviso vai para a equipe toda de propósito, e não para um técnico sorteado: o chamado nasce sem responsável, e escolher um seria inventar uma atribuição que ninguém pediu." },
      { type: "melhoria", text: "Quem abre o chamado continua recebendo a mesma confirmação de antes, com o protocolo. Um técnico ou administrador que abre chamado em nome de um cliente recebe só essa confirmação, uma vez — ele não recebe também o aviso de chamado novo." },
      { type: "novidade", text: "O chamado novo passa a gerar também aviso por e-mail para os técnicos e administradores ativos, nos ambientes em que o envio de e-mail estiver configurado. É o único evento da equipe que sai por e-mail: atribuição e reabertura seguem só no sininho, a pedido de quem trabalha dentro do sistema o dia inteiro." },
      { type: "melhoria", text: "Os e-mails do sistema passam a usar um layout único com a identidade da Health & Safety: a marca no topo, o texto organizado e um botão que abre o chamado. A mesma mensagem leva também uma versão em texto simples, para quem lê e-mail em programa que não mostra imagem ou formatação — o conteúdo é o mesmo nos dois casos, e o nome da empresa continua legível mesmo se a imagem for bloqueada." },
      { type: "melhoria", text: "O assunto dos e-mails passa a começar com [HelpHS] e a trazer o número do chamado. Antes cinco chamados resolvidos renderiam cinco e-mails com o mesmo assunto, sem dizer de qual chamado se tratava. Observação operacional: o envio de e-mail depende da configuração do servidor de e-mail (SMTP) do ambiente. Sem isso, os avisos do sininho funcionam normalmente e nenhum e-mail é enviado." },
    ],
  },
  {
    version: "v1.16.0",
    date: "22/09/2026",
    entries: [
      { type: "melhoria", text: "As listas de escolha do sistema — os filtros das telas e os campos de formulário — passaram a abrir dentro do próprio sistema. Antes quem desenhava a lista era o Windows, o Android ou o navegador, e ela ficava de fora do tema: no modo escuro abria clara, e mudava de aparência conforme o aparelho de cada pessoa. Agora ela segue as cores do sistema em qualquer navegador, marca a opção que está escolhida e, no celular, abre para cima quando não há espaço embaixo. O que cada campo faz continua igual: as setas, o Enter e a digitação da primeira letra funcionam como antes, e nenhum filtro, formulário ou prazo mudou de comportamento." },
    ],
  },
  {
    version: "v1.15.0",
    date: "16/09/2026",
    entries: [
      { type: "novidade", text: "Biblioteca de arquivos: a equipe guarda uma vez os manuais, formulários e documentos que manda toda semana, e passa a anexá-los nos chamados sem subir o mesmo arquivo de novo. Cada item nasce interno à equipe; deixá-lo visível para o cliente é uma escolha explícita de um administrador." },
      { type: "novidade", text: "No chat do chamado, a equipe anexa um arquivo da biblioteca direto na conversa. Item marcado como interno não chega ao cliente." },
      { type: "novidade", text: "Os eventos da agenda passaram a ter hora de início e de fim. Quem marca um treinamento que ocupa o dia todo deixa a chave \"dia inteiro\" ligada e não digita horário nenhum, e um plantão que vira a madrugada aparece nos dois dias. Os eventos que já existiam viraram dia inteiro, na mesma data de sempre." },
      { type: "melhoria", text: "A cor do evento da agenda passou a vir do tipo dele, e a legenda voltou ao rodapé do calendário dizendo qual cor é qual. Antes a cor era escolhida à mão e não queria dizer nada: dois treinamentos podiam sair de cores diferentes, e um treinamento e uma reunião saíam do mesmo azul. Os tons foram escolhidos para o texto sobre a cor ficar legível." },
      { type: "melhoria", text: "A agenda mostra quem criou cada evento." },
      { type: "melhoria", text: "Os motivos de atraso informados pela equipe passaram a aparecer no relatório, logo depois da conformidade de SLA por prioridade. O relatório já dizia quantos chamados estouraram o prazo, mas não por quê — e cinco atrasos por peça em falta pedem providência diferente de cinco atrasos por chamado aberto na sexta às 17h." },
      { type: "melhoria", text: "Quando o login é bloqueado por tentativas erradas, a tela passou a mostrar a contagem regressiva ao vivo até a liberação, e se libera sozinha quando ela zera." },
      { type: "corrigido", text: "Entrar com o e-mail escrito em maiúsculas passou a funcionar. Antes \"Fulano@empresa.com\" e \"fulano@empresa.com\" podiam virar duas contas diferentes, e quem digitasse a caixa errada recebia \"senha incorreta\" sem entender o motivo." },
      { type: "corrigido", text: "Clicar fora de uma janela do sistema não a fecha mais — um clique fora por engano descartava tudo o que já estava digitado. Ela sai pelo X ou pelo Cancelar, e todas as janelas passaram a ter o X." },
      { type: "corrigido", text: "O indicador de SLA deixou de dar como cumprido um chamado que passou do prazo e ficou parado até ser resolvido. Na medição dos últimos seis meses o percentual não mudou — esses chamados já contavam pela data —, mas a marca de violação no chamado agora fica correta." },
    ],
  },
  {
    version: "v1.14.0",
    date: "11/09/2026",
    entries: [
      { type: "novidade", text: "Ao concluir um chamado que passou do prazo, a equipe informa o motivo do atraso, que fica registrado no histórico do chamado." },
      { type: "melhoria", text: "Os prazos de atendimento ficaram mais curtos e passaram a ser acompanhados em minutos. Um chamado de prioridade Crítica, por exemplo, recebe a primeira resposta em até 30 minutos." },
      { type: "melhoria", text: "Feriados nacionais e o Carnaval deixaram de contar no prazo de atendimento. Feriados municipais continuam contando." },
      { type: "corrigido", text: "Na tela de Configuração de SLA, os prazos passaram a ser exibidos e editados em minutos. Antes a prioridade Crítica aparecia como \"nullh\", editar a Crítica apagava os 30 minutos, e o texto informava o expediente das 8h às 18h, quando ele vai das 8h às 17h." },
    ],
  },
  {
    version: "v1.13.0",
    date: "09/09/2026",
    entries: [
      { type: "novidade", text: "Interface alinhada ao design system da Health & Safety: cores, tipografia, contraste e tema escuro." },
    ],
  },
  {
    version: "v1.12.0",
    date: "31/08/2026",
    entries: [
      { type: "novidade", text: "A Política de Privacidade agora pode ser lida dentro do sistema. Na tela de cadastro, o texto \"política de privacidade\" virou um link que abre o documento completo — antes ele tinha aparência de link mas não abria nada, e a pessoa marcava a caixa dizendo ter lido algo que não tinha como ler." },
    ],
  },
  {
    version: "v1.11.0",
    date: "31/08/2026",
    entries: [
      { type: "melhoria", text: "A resposta da Helô passou a contar como a primeira resposta do chamado. Como ela responde em segundos, o indicador de primeira resposta dentro do prazo sobe para perto de 100% a partir desta versão: ele passa a medir o atendimento da IA, e não mais quanto tempo o cliente esperou até alguém da equipe falar com ele." },
      { type: "corrigido", text: "Chamado que ainda não tem responsável deixou de ir para \"Aguardando técnico\" quando o cliente responde. Aquele estado pausa a contagem de prazo — ou seja, o relógio parava justamente enquanto o cliente esperava alguém da equipe assumir. Ele volta a ser usado só depois que um técnico assume o chamado." },
    ],
  },
  {
    version: "v1.10.0",
    date: "27/08/2026",
    entries: [
      { type: "novidade", text: "A Helô passa a responder no chamado assim que ele é aberto: dá as boas-vindas, acompanha a conversa e chama alguém da equipe quando você pede para falar com uma pessoa." },
      { type: "novidade", text: "A equipe pode desligar a IA em um cliente ou em um chamado específico. Desligada no chamado, ela para de fazer tudo ali — inclusive a classificação automática e a sugestão de resposta — e qualquer pessoa da equipe pode religar no mesmo botão." },
      { type: "melhoria", text: "Ao criar uma conta com um e-mail que já está cadastrado, o sistema não avisa mais na tela que aquele endereço existe — em vez disso, envia uma mensagem ao dono do e-mail explicando que ele já tem conta e como entrar. Assim ninguém consegue descobrir, de fora, quem é cliente da Health & Safety." },
      { type: "corrigido", text: "Quando o login é bloqueado por tentativas erradas, a tela agora diz que é um bloqueio temporário e quantos minutos faltam. Antes a mensagem culpava a conexão, e não havia como saber quanto esperar." },
      { type: "corrigido", text: "Ao sair do sistema, o chat que estava aberto também é encerrado. Antes aquela conexão continuava valendo até a sessão vencer sozinha." },
      { type: "corrigido", text: "O filtro de situação da lista de usuários oferecia a opção \"Suspenso\", que não existe no sistema — escolhê-la fazia a lista deixar de carregar. A opção foi removida." },
      { type: "corrigido", text: "Não dava para apagar a descrição de um evento da agenda: o texto antigo reaparecia no carregamento seguinte, como se a edição não tivesse acontecido." },
      { type: "corrigido", text: "O resumo automático de uma conversa longa descartava justamente as mensagens mais recentes. Agora ele considera o fim da conversa." },
      { type: "melhoria", text: "A tela de login ganhou o olho para revelar a senha digitada." },
      { type: "melhoria", text: "Os e-mails do sistema passaram a sair por um serviço dedicado de envio, o que torna a entrega mais confiável." },
      { type: "melhoria", text: "O chat em tempo real passou a funcionar com o sistema atendendo em mais de um processo ao mesmo tempo — dá para crescer o atendimento sem que duas pessoas no mesmo chamado deixem de se ver." },
      { type: "melhoria", text: "Mensagens muito longas no chat passaram a ser recusadas na hora, com um aviso sugerindo mandar o texto como anexo." },
    ],
  },
  {
    version: "v1.9.0",
    date: "26/08/2026",
    entries: [
      { type: "novidade", text: "Na tela de Grupos, aceitar a sugestão de empresa agora cria o cadastro e já vincula todos os clientes com o mesmo CNPJ — e limpar o campo de empresa, que havia parado de funcionar, voltou a funcionar." },
      { type: "novidade", text: "Anexos que não puderam ser verificados pelo antivírus ganham um aviso e podem ser verificados de novo depois — e a equipe fica sabendo quando a verificação está fora do ar." },
      { type: "corrigido", text: "Um defeito na renovação automática da sessão podia desconectar você do nada no meio do uso. Agora a sessão se renova sem encerrar a si mesma." },
      { type: "corrigido", text: "A tela de configuração de prazos de SLA voltou a salvar as alterações — toda tentativa terminava em erro." },
      { type: "corrigido", text: "Mensagens do chat e notificações em tempo real podiam se perder dependendo de qual conexão as recebia. Agora chegam sempre." },
      { type: "corrigido", text: "Na Base de Conhecimento, artigos em rascunho deixaram de aparecer para clientes, e um defeito que podia misturar as tags de artigos criados em sequência foi corrigido." },
      { type: "melhoria", text: "Depois de uma atualização do sistema, o navegador passa a buscar a versão nova sozinho — sem tela em branco nem precisar recarregar à força — e as páginas ficaram mais leves de carregar." },
      { type: "melhoria", text: "As listagens administrativas (usuários, grupos, relatórios) carregam mais rápido em contas com muitos registros." },
      { type: "melhoria", text: "Criar conta ficou mais rápido: a confirmação não espera mais o envio de e-mail terminar. E as notificações por e-mail só saem depois que a ação foi de fato registrada." },
      { type: "melhoria", text: "O fechamento automático de chamados resolvidos não para mais por causa de um erro isolado, e ao tentar excluir um usuário que não pode ser excluído o sistema agora explica o motivo." },
    ],
  },
  {
    version: "v1.8.0",
    date: "21/08/2026",
    entries: [
      { type: "novidade", text: "O cadastro de equipamento na tela de Produtos agora tem o campo de dono, com busca pelo nome do cliente — e um filtro para encontrar de uma vez os equipamentos que ainda estão sem dono." },
      { type: "melhoria", text: "O tema claro ou escuro passa a seguir a preferência do seu computador na primeira visita. Se você escolher um tema, a sua escolha continua valendo." },
      { type: "corrigido", text: "O prazo de primeira resposta não mostra mais \"Vencido\" em chamados que já foram respondidos — inclusive nos reabertos, onde o aviso ficava para sempre." },
      { type: "corrigido", text: "Não era possível cadastrar um equipamento cujo número de série já tivesse sido usado por outra empresa. Agora o número só precisa ser único dentro do seu próprio cadastro." },
      { type: "melhoria", text: "Ao tentar abrir um chamado que não é seu, a resposta passou a ser a mesma de um chamado que não existe — assim ninguém descobre, pelo endereço, quais chamados existem no sistema." },
      { type: "melhoria", text: "O indicador de primeira resposta do SLA passou a considerar apenas o que foi de fato dito ao cliente. Antes, assumir ou cancelar um chamado já contava como resposta, e responder pelo chat não contava — por isso os números de primeira resposta mudam a partir desta versão." },
    ],
  },
  {
    version: "v1.7.0",
    date: "19/08/2026",
    entries: [
      { type: "corrigido", text: "Contas que ficavam presas no aviso \"Confirme seu e-mail para ativar a conta\" voltaram a entrar normalmente: o aviso só aparecerá quando a confirmação por e-mail estiver de fato ativa." },
      { type: "melhoria", text: "Privacidade dos equipamentos: cada cliente agora vê somente os próprios aparelhos e números de série — equipamentos de outras empresas deixaram de aparecer nas consultas." },
      { type: "melhoria", text: "Proteção extra no acesso: várias tentativas seguidas de senha incorreta passam a ser bloqueadas temporariamente." },
      { type: "melhoria", text: "Entrar no sistema deixou de atrasar as demais operações em andamento nos horários de maior movimento." },
      { type: "melhoria", text: "Reforço de segurança na exibição dos artigos da Base de Conhecimento." },
      { type: "corrigido", text: "O aviso ao consultar um equipamento indisponível aparecia em inglês; agora está traduzido." },
    ],
  },
  {
    version: "v1.6.0",
    date: "10/08/2026",
    entries: [
      { type: "novidade", text: "Um chamado pode cobrir vários aparelhos: marque todos os equipamentos afetados sem precisar abrir um chamado para cada um." },
      { type: "melhoria", text: "A busca encontra o chamado pelo número de série de qualquer um dos aparelhos vinculados." },
      { type: "melhoria", text: "Os artigos sugeridos consideram todos os produtos envolvidos no chamado." },
    ],
  },
  {
    version: "v1.5.0",
    date: "07/08/2026",
    entries: [
      { type: "novidade", text: "Nova pergunta na pesquisa de satisfação: o quanto o cliente recomendaria a empresa, de 1 a 10." },
      { type: "novidade", text: "Card Recomendação nos relatórios, com a média das notas de recomendação do período." },
    ],
  },
  {
    version: "v1.4.0",
    date: "07/08/2026",
    entries: [
      { type: "novidade", text: "Reabrir chamado: se o problema voltar, o cliente reabre o chamado em até 5 dias úteis, sem perder o histórico." },
      { type: "novidade", text: "Chamados resolvidos passam sozinhos para Fechado depois de 3 dias úteis sem manifestação." },
      { type: "novidade", text: "O prazo para reabrir aparece dentro do chamado, junto da nota de resolução." },
      { type: "melhoria", text: "A pesquisa de satisfação deixou de ser enviada por e-mail: agora fica só na notificação e no próprio chamado." },
      { type: "melhoria", text: "Reabrir um chamado devolve um prazo de atendimento novo, em vez de trazê-lo de volta já vencido." },
      { type: "melhoria", text: "Histórico do chamado mostra \"Sistema\" no que foi feito automaticamente." },
      { type: "corrigido", text: "O chat ficava espremido, quase ilegível, quando a pesquisa de satisfação aparecia no chamado." },
      { type: "corrigido", text: "Tempo médio de resolução nos relatórios passou a contar até a resolução, sem somar os dias de espera até o fechamento." },
      { type: "corrigido", text: "Ao mudar o status para Resolvido, o cliente recebia o convite de avaliação duas vezes." },
    ],
  },
  {
    version: "v1.3.0",
    date: "06/08/2026",
    entries: [
      { type: "novidade", text: "Esqueci minha senha: agora dá para criar uma nova senha por um link enviado ao seu e-mail." },
      { type: "novidade", text: "Novos cadastros confirmam o e-mail por um link, garantindo que o endereço é válido." },
      { type: "novidade", text: "Anexos e fotos de perfil voltaram a funcionar: os arquivos agora ficam guardados no servidor." },
      { type: "novidade", text: "Botão de visualizar anexo: imagens, PDF e texto abrem direto no navegador, sem precisar baixar." },
      { type: "novidade", text: "Produto e equipamento do chamado aparecem na lateral e na aba Detalhes." },
      { type: "melhoria", text: "A busca de chamados também encontra pelo número de série do equipamento." },
      { type: "melhoria", text: "Aba Detalhes reúne categoria, prioridade, produto e equipamento, indicando o que não foi informado." },
      { type: "corrigido", text: "Anexos escolhidos ao abrir o chamado eram descartados e nunca chegavam ao ticket." },
      { type: "corrigido", text: "Base de Conhecimento abria em branco em algumas situações." },
      { type: "corrigido", text: "Mensagem de erro ao entrar agora explica quando falta confirmar o e-mail." },
    ],
  },
  {
    version: "v1.2.0",
    date: "05/08/2026",
    entries: [
      { type: "novidade", text: "Artigos da Base de Conhecimento agora indicam a quais produtos se aplicam." },
      { type: "novidade", text: "No chamado, os artigos sugeridos consideram o produto e a categoria do ticket." },
      { type: "novidade", text: "Cliente passa a ver a aba Base de Conhecimento dentro do próprio chamado." },
      { type: "novidade", text: "Filtro por produto na listagem da Base de Conhecimento." },
      { type: "melhoria", text: "Qualquer técnico pode concluir e responder qualquer chamado, sem precisar ser o responsável." },
      { type: "melhoria", text: "Etiquetas do ticket: a selecionada agora fica com a cor cheia, bem mais visível." },
      { type: "melhoria", text: "Agenda com 16 cores padrão, organizadas em duas linhas." },
      { type: "corrigido", text: "Etiquetas com nome comprido não estouram mais a lateral do ticket." },
      { type: "corrigido", text: "Paginação mostrava \"Nenhum registros\" quando a lista estava vazia." },
    ],
  },
  {
    version: "v1.1.0",
    date: "04/08/2026",
    entries: [
      { type: "novidade", text: "Respostas rápidas no chat: digite \"/\" para inserir uma mensagem pronta, como no WhatsApp." },
      { type: "novidade", text: "Nova página Respostas Rápidas, em Gestão, para criar, editar e excluir as mensagens da equipe." },
      { type: "novidade", text: "Técnicos agora podem excluir comentários de clientes na Base de Conhecimento." },
      { type: "melhoria", text: "Agenda: 15 cores padrão para escolher no evento, no lugar do seletor de cor livre." },
      { type: "melhoria", text: "Mensagens de erro explicam o motivo do problema em vez de mostrar um aviso genérico." },
      { type: "melhoria", text: "CNPJ e CEP passaram a ser obrigatórios no cadastro da empresa, com validação dos dígitos." },
      { type: "corrigido", text: "Avaliação de satisfação: relatórios e gráficos mostravam a nota fora de escala e escondiam notas de 6 a 10." },
      { type: "corrigido", text: "Erros de ortografia e acentuação corrigidos em várias telas, incluindo a página de Grupos." },
      { type: "corrigido", text: "Atribuição de ticket agora avisa quando o chamado está fechado ou o técnico está inativo." },
      { type: "corrigido", text: "Formulário da Base de Conhecimento não abre mais em branco ao recarregar a página." },
    ],
  },
  {
    version: "v1.0.0",
    date: "20/05/2026",
    entries: [
      { type: "novidade", text: "Técnicos agora têm acesso completo a Grupos, Usuários, Produtos e Etiquetas." },
      { type: "melhoria", text: "Interface totalmente responsiva para mobile e tablet em todas as páginas." },
      { type: "melhoria", text: "Modais sem scroll indesejado nos formulários de criação e edição." },
      { type: "corrigido", text: "Sidebar mobile não era mais sobreposta pelo painel lateral de Grupos." },
      { type: "novidade", text: "Equipamentos: clique na linha ou no ícone de olho para abrir detalhes completos." },
      { type: "melhoria", text: "Audit Logs: tabela adaptada para tablet com layout em cards." },
    ],
  },
  {
    version: "v0.9.0",
    date: "01/05/2026",
    entries: [
      { type: "novidade", text: "Módulo de Audit Logs com rastreabilidade completa de todas as ações." },
      { type: "novidade", text: "Configuração de SLA por prioridade com alertas automáticos de vencimento." },
      { type: "novidade", text: "Etiquetas coloridas para classificação de tickets com seletor de cor." },
      { type: "melhoria", text: "Performance do dashboard com carregamento assíncrono de métricas." },
      { type: "corrigido", text: "Notificações em tempo real corrigidas no Safari." },
    ],
  },
  {
    version: "v0.8.0",
    date: "15/04/2026",
    entries: [
      { type: "novidade", text: "Base de Conhecimento com artigos, categorias e busca integrada." },
      { type: "novidade", text: "Gestão de grupos e empresas com vinculação de clientes." },
      { type: "novidade", text: "Suporte a modo escuro/claro com preferência salva por usuário." },
      { type: "novidade", text: "Relatórios com gráficos de tickets por período, prioridade e técnico." },
    ],
  },
];
