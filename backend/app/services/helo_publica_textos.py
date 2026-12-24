"""
Textos e botões da Helô pública — só dado, nenhuma lógica.

Literais do desenho de 23/12/2026 (`docs/superpowers/specs/2026-12-23-helo-
publica-design.md`): abertura (5.1), respostas prontas (5.2) e a mensagem de
quando ela não resolve (5.5). Mudou o texto lá, muda aqui.

Os nomes de botão citados nos textos ("Entrar", "Registre-se", "Abrir chamado")
são os das telas de hoje. O desenho dizia "Criar conta", mas na tela de entrar
o link é "Registre-se" ("Criar conta" é o botão da tela seguinte); vale a regra
do desenho, "se mudarem lá, mudam aqui". O teste `heloTextos.test.ts` do front confere que
eles existem e que o link, o WhatsApp e o e-mail daqui batem com os do rodapé.

Uma fala é uma tupla de `Parte`. A parte com `href` vira link na janelinha; as
listas numeradas vão com `\\n` dentro do texto, e o front desenha com
`whitespace-pre-wrap`.

O WhatsApp só aparece em `NAO_CONSIGO`, para quem tiver problema ao abrir o
chamado. Nunca como alternativa ao chamado (decidido em 23/12/2026).
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Parte:
    texto: str
    href: str | None = None


@dataclass(frozen=True)
class Botao:
    acao: str
    rotulo: str
    # Atalho, não resposta à pergunta da Helô: a janelinha desenha discreto e
    # não põe o foco nele.
    secundario: bool = False


@dataclass(frozen=True)
class Aparelho:
    # A chave é o que viaja e fica gravado; o nome é o que a tela mostra.
    chave: str
    nome: str


CONSULTA_CERTIFICADOS_URL = "https://gestorhs.healthsafetytech.com/consulta"
WHATSAPP_DO_SUPORTE = "(81) 9 9118-9612"
EMAIL_DE_SERVICOS = "cs@healthsafety.com.br"

# Nesta ordem, a dos mais usados (desenho, 5.2).
APARELHOS: tuple[Aparelho, ...] = (
    Aparelho("phoebus", "Phoebus"),
    Aparelho("iblow10-pro", "iBlow10 PRO"),
    Aparelho("mark-x", "Mark X"),
    Aparelho("mercury", "Mercury"),
    Aparelho("ebs-010", "EBS-010"),
    Aparelho("titan", "Titan"),
    Aparelho("deimos", "Deimos"),
    Aparelho("alcotorch-v11", "AlcoTorch V11"),
)

BOTOES_INICIAIS: tuple[Botao, ...] = (
    Botao("certificado", "Quero meu certificado"),
    Botao("aparelho", "Dúvida sobre meu aparelho"),
    Botao("como_abrir_chamado", "Como abro um chamado?"),
)

# O 9º botão existe para ninguém ficar preso na lista: leva direto ao chamado,
# e o técnico descobre o aparelho lá.
BOTOES_DE_APARELHO: tuple[Botao, ...] = (
    *(Botao(f"aparelho:{a.chave}", a.nome) for a in APARELHOS),
    Botao("aparelho:outro", "Outro aparelho ou não sei"),
)

# Embaixo de cada resposta enquanto há um aparelho escolhido. Decidido em
# 24/12/2026: sem ele, quem quer perguntar de outro aparelho fica preso no
# primeiro até a conversa terminar.
TROCAR_DE_APARELHO = Botao("trocar_aparelho", "Trocar de aparelho", secundario=True)

ACOES_VALIDAS: frozenset[str] = frozenset(
    b.acao for b in (*BOTOES_INICIAIS, *BOTOES_DE_APARELHO, TROCAR_DE_APARELHO)
)


ABERTURA: tuple[Parte, ...] = (
    Parte("Oi! Eu sou a Helô, assistente virtual da Health & Safety. Posso te ajudar com:"),
)

DEPOIS_DOS_BOTOES_DA_ABERTURA = "Ou, se preferir, escreva sua dúvida aqui embaixo."

CERTIFICADO: tuple[Parte, ...] = (
    Parte("Você mesmo consulta o certificado de calibração, a qualquer hora, pela "),
    Parte("consulta de certificados", CONSULTA_CERTIFICADOS_URL),
    Parte(
        ". A busca é pelo CNPJ da empresa ou pelo número de série do aparelho. "
        "Se não encontrar, abra um chamado que a nossa equipe verifica."
    ),
)

QUAL_APARELHO: tuple[Parte, ...] = (Parte("Qual é o seu aparelho?"),)


def qual_duvida(nome: str) -> tuple[Parte, ...]:
    return (Parte(f"Certo, {nome}. Qual é a sua dúvida?"),)


COMO_ABRIR_CHAMADO: tuple[Parte, ...] = (
    Parte(
        "É rapidinho:\n"
        "1. Toque em Entrar, no alto da página.\n"
        "2. Se ainda não tem conta, toque em Registre-se e preencha seus dados.\n"
        "3. Dentro do HelpHS, toque em Abrir chamado, escolha o aparelho e conte o "
        "que está acontecendo. Se ajudar, anexe fotos ou vídeos.\n"
        "\n"
        "Um técnico da Health & Safety assume o seu caso e responde pelo próprio chamado."
    ),
)

SERVICOS: tuple[Parte, ...] = (
    Parte(
        "Calibração, manutenção e orçamentos são com o nosso time de serviços, pelo "
        f"e-mail {EMAIL_DE_SERVICOS}. É só escrever para eles por lá."
    ),
)

NAO_CONSIGO: tuple[Parte, ...] = (
    Parte(
        "Essa eu não consigo resolver por aqui, mas um técnico da nossa equipe "
        "consegue. É só abrir um chamado no HelpHS:\n"
        "1. Toque em Entrar, no alto da página.\n"
        "2. Se ainda não tem conta, toque em Registre-se e preencha seus dados.\n"
        "3. Dentro do HelpHS, toque em Abrir chamado e conte o que está acontecendo.\n"
        "\n"
        "O técnico responde pelo próprio chamado. Se tiver algum problema para abrir "
        f"o chamado, fale com o suporte pelo WhatsApp {WHATSAPP_DO_SUPORTE}. Para "
        f"calibração, manutenção ou orçamento, o e-mail é {EMAIL_DE_SERVICOS}."
    ),
)

RESOLVIDA_PADRAO: tuple[Parte, ...] = (
    Parte("Que bom que deu certo! Se precisar de mais alguma coisa, é só escrever aqui."),
)
