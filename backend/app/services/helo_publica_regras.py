"""
A regra da conversa da Helô pública — função pura, sem banco e sem rede.

`decide` recebe o estado da conversa e o que a pessoa fez (tocou um botão ou
escreveu) e devolve o próximo passo. Quem grava, busca e chama a IA é o
`helo_publica.py`; aqui só se decide, para a tabela inteira ser testável sem
montar nada.

As guardas de palavras (desenho de 23/12/2026, 5.3) rodam antes da trava do
aparelho e antes da IA, nesta ordem: pedido de pessoa, certificado, serviços
(calibração, manutenção, orçamento, preço) e abrir chamado ou criar conta. A
ordem importa: "não acho o certificado de calibração" é certificado, e não
serviço, e quem pede um técnico vai ao chamado mesmo falando de calibração.
"""

import re
import unicodedata
from dataclasses import dataclass
from enum import StrEnum

from app.services.helo import TROCAS_MAXIMAS, quer_humano
from app.services.helo_publica_textos import APARELHOS

DESFECHO_RESOLVIDA = "resolvida"
DESFECHO_CHAMADO = "foi_para_o_chamado"
DESFECHO_SERVICOS = "foi_para_o_email_de_servicos"
DESFECHO_SEM_FIM = "sem_fim"

MOTIVO_CERTIFICADO = "certificado"
MOTIVO_COMO_ABRIR = "como abrir chamado"
MOTIVO_SERVICOS = "serviços do cs@"
MOTIVO_OUTRO_APARELHO = "aparelho fora da lista"
MOTIVO_PEDIU_PESSOA = "pediu pessoa"
MOTIVO_TETO_DE_TROCAS = "teto de trocas"
MOTIVO_TETO_DE_MENSAGENS = "teto de mensagens"
MOTIVO_TETO_DIARIO = "teto diário da IA"
MOTIVO_FORA_DA_BASE = "fora da base"
MOTIVO_IA_FORA = "IA fora"
MOTIVO_IA_OCUPADA = "IA ocupada"
MOTIVO_CONTATO_NA_RESPOSTA = "contato na resposta do modelo"
MOTIVO_MODELO_ESCALOU = "o modelo escalou"
MOTIVO_SEM_MOTIVO = "o modelo escalou sem dizer o motivo"
MOTIVO_RESOLVIDA = "confirmou que resolveu"
MOTIVO_SEM_FIM = "30 minutos sem mensagem"
MOTIVO_TROCOU_DE_APARELHO = "trocou de aparelho"

# Os motivos que o sistema escreve. Fora deles, o motivo é a linha ESCALAR: do
# modelo, texto livre que pode repetir o que a pessoa contou: depois de
# `DIAS_DE_GUARDA` a limpeza troca esse texto por MOTIVO_MODELO_ESCALOU.
MOTIVOS_FIXOS = frozenset(
    {
        MOTIVO_CERTIFICADO,
        MOTIVO_COMO_ABRIR,
        MOTIVO_SERVICOS,
        MOTIVO_OUTRO_APARELHO,
        MOTIVO_PEDIU_PESSOA,
        MOTIVO_TETO_DE_TROCAS,
        MOTIVO_TETO_DE_MENSAGENS,
        MOTIVO_TETO_DIARIO,
        MOTIVO_FORA_DA_BASE,
        MOTIVO_IA_FORA,
        MOTIVO_IA_OCUPADA,
        MOTIVO_CONTATO_NA_RESPOSTA,
        MOTIVO_MODELO_ESCALOU,
        MOTIVO_SEM_MOTIVO,
        MOTIVO_RESOLVIDA,
        MOTIVO_SEM_FIM,
        MOTIVO_TROCOU_DE_APARELHO,
    }
)

# Mensagens da pessoa numa conversa. Uma conversa comum gasta de 4 a 8; passar
# de 40 é alguém usando a janelinha para outra coisa.
MENSAGENS_MAXIMAS = 40

# Sem mensagem por este tempo, a conversa foi largada: vira "sem fim". O motor
# usa ao receber uma mensagem atrasada, e a limpeza periódica, para as que
# nunca mais voltam.
MINUTOS_SEM_FIM = 30

_CHAVES_DE_APARELHO = frozenset(a.chave for a in APARELHOS)


def normaliza(texto: str) -> str:
    """Sem acento, minúsculas e espaços colapsados: "CALIBRAÇÃO" casa com "calibra"."""
    decomposto = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in decomposto if not unicodedata.combining(c))
    return " ".join(sem_acento.lower().split())


class Guarda(StrEnum):
    PESSOA = "pessoa"
    CERTIFICADO = "certificado"
    SERVICOS = "servicos"
    CHAMADO = "chamado"


_TRECHOS: tuple[tuple[Guarda, tuple[str, ...]], ...] = (
    (
        Guarda.PESSOA,
        (
            "falar com um tecnico",
            "falar com o tecnico",
            "falar com tecnico",
            "quero um tecnico",
            "quero o tecnico",
            "chamar um tecnico",
            "falar com o suporte",
            "falar com suporte",
        ),
    ),
    # "certificar" fica de fora: "preciso me certificar que gravou" é dúvida
    # de aparelho, não pedido de certificado.
    (Guarda.CERTIFICADO, ("certificado", "certificacao", "certificacoes")),
    (Guarda.SERVICOS, ("calibra", "manutenc", "orcament", "preco", "quanto custa")),
    (
        Guarda.CHAMADO,
        (
            "criar conta",
            "criar uma conta",
            "criar minha conta",
            # Só o cadastro da pessoa no HelpHS. "cadastro do motorista" e
            # "cadastrar usuário no aparelho" são dúvida de manual e vão ao modelo.
            "meu cadastro",
            "me cadastrar",
            "me cadastro",
            "se cadastrar",
            "cadastro no sistema",
            "cadastrar no sistema",
            "cadastro no help",
            "cadastrar no help",
            "cadastro no site",
            "cadastrar no site",
            "abrir chamado",
            "abrir um chamado",
            "abro um chamado",
            "abro chamado",
            "abrir ticket",
            "novo chamado",
        ),
    ),
)


# O que conta como contato na fala do modelo. Ponto não separa número aqui, de
# propósito: IP (192.168.0.10), versão (2.10.3) e seção (6.2) são da base.
_CONTATO_ESCRITO = ("whatsapp", "whats app", "wa.me")
_CONTATO_EM_NUMERO = re.compile(
    r"\(\d{2}\)\s*9?\s*\d{4,5}[\s-]?\d{4}"  # (11) 91234-5678, (11)3333-4444
    r"|\b\d{4,5}-\d{4}\b"  # 91234-5678, 3333-4444
    r"|\b0800[\s-]?\d{3}[\s-]?\d{4}\b"  # 0800 123 4567
    r"|\+55"  # +55 11 ...
    r"|[\w.+-]+@[\w-]+\.[\w.]+"  # e-mail
)


def tem_contato(texto: str) -> bool:
    """
    A fala do modelo traz telefone, WhatsApp ou e-mail?

    O prompt já proíbe, mas proibição no prompt é pedido, não garantia. Quem
    passa contato na página inicial é o sistema, com o texto fixo.
    """
    limpo = normaliza(texto)
    return any(c in limpo for c in _CONTATO_ESCRITO) or bool(_CONTATO_EM_NUMERO.search(texto))


def guarda_do_texto(texto: str) -> Guarda | None:
    if quer_humano(texto):
        return Guarda.PESSOA
    limpo = normaliza(texto)
    for guarda, trechos in _TRECHOS:
        if any(t in limpo for t in trechos):
            return guarda
    return None


@dataclass(frozen=True)
class Estado:
    aparelho: str | None
    pergunta_pendente: str | None
    trocas: int
    # Já inclui a mensagem que acabou de chegar.
    mensagens_da_pessoa: int


@dataclass(frozen=True)
class Passo:
    # "certificado", "como_abrir_chamado", "servicos", "nao_consigo",
    # "qual_aparelho", "qual_duvida" ou "modelo".
    resposta: str
    desfecho: str | None = None
    motivo: str | None = None
    # O aparelho escolhido NESTE passo (a chave).
    aparelho: str | None = None
    # O que vai ao modelo.
    pergunta: str | None = None
    guardar_pendente: str | None = None
    limpar_pendente: bool = False


_CERTIFICADO = Passo("certificado", DESFECHO_RESOLVIDA, MOTIVO_CERTIFICADO)
_COMO_ABRIR = Passo("como_abrir_chamado", DESFECHO_CHAMADO, MOTIVO_COMO_ABRIR)
_SERVICOS = Passo("servicos", DESFECHO_SERVICOS, MOTIVO_SERVICOS)

_PASSO_DA_GUARDA = {
    Guarda.PESSOA: Passo("nao_consigo", DESFECHO_CHAMADO, MOTIVO_PEDIU_PESSOA),
    Guarda.CERTIFICADO: _CERTIFICADO,
    Guarda.SERVICOS: _SERVICOS,
    Guarda.CHAMADO: _COMO_ABRIR,
}


def _decide_acao(estado: Estado, acao: str) -> Passo:
    if acao == "certificado":
        return _CERTIFICADO
    if acao == "aparelho":
        return Passo("qual_aparelho")
    if acao == "como_abrir_chamado":
        return _COMO_ABRIR
    if acao == "aparelho:outro":
        return Passo("nao_consigo", DESFECHO_CHAMADO, MOTIVO_OUTRO_APARELHO)
    if acao == "trocar_aparelho":
        # O aparelho novo é assunto novo: a conversa do anterior termina aqui e
        # a escolha abre outra, com histórico e contagem do zero (5.5). Sem
        # aparelho (o toque chegou depois de a conversa expirar), só a lista.
        if estado.aparelho is None:
            return Passo("qual_aparelho")
        return Passo("qual_aparelho", DESFECHO_SEM_FIM, MOTIVO_TROCOU_DE_APARELHO)
    chave = acao.removeprefix("aparelho:")
    if acao.startswith("aparelho:") and chave in _CHAVES_DE_APARELHO:
        if estado.pergunta_pendente:
            return Passo(
                "modelo",
                aparelho=chave,
                pergunta=estado.pergunta_pendente,
                limpar_pendente=True,
            )
        return Passo("qual_duvida", aparelho=chave)
    raise ValueError(f"ação desconhecida: {acao!r}")


def decide(estado: Estado, *, acao: str | None, texto: str | None) -> Passo:
    if estado.mensagens_da_pessoa > MENSAGENS_MAXIMAS:
        return Passo("nao_consigo", DESFECHO_CHAMADO, MOTIVO_TETO_DE_MENSAGENS)
    if acao is not None:
        return _decide_acao(estado, acao)
    if texto is None:
        raise ValueError("nem ação nem texto")

    guarda = guarda_do_texto(texto)
    if guarda is not None:
        return _PASSO_DA_GUARDA[guarda]
    if estado.aparelho is None:
        return Passo("qual_aparelho", guardar_pendente=texto)
    if estado.trocas >= TROCAS_MAXIMAS:
        return Passo("nao_consigo", DESFECHO_CHAMADO, MOTIVO_TETO_DE_TROCAS)
    return Passo("modelo", pergunta=texto)
