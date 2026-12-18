"""
O texto da base da Helô: como um artigo da Base de Conhecimento vira trecho.

Funções puras — texto entra, texto sai — e por isso num módulo próprio.

SEM REDAÇÃO DE SENHA, DESDE 18/12/2026. Até ali este módulo escondia as senhas
de configuração dos aparelhos, um detector recusava indexar artigo com senha
visível e o trecho que falava de senha fazia a Helô escalar. O dono do produto
decidiu o contrário: as senhas que estão nos manuais são PÚBLICAS — são a trava
de configuração do aparelho, que a Health & Safety entrega ao cliente — e a
Helô precisa consultá-las e passá-las. As três travas saíram juntas; deixar
uma delas seria a Helô ler a senha e ser proibida de dizê-la, ou o artigo
publicado nunca chegar à base dela.

Pelo mesmo motivo saiu a remoção dos links do Google Drive: os que estão nos
manuais em PDF foram confirmados como públicos.

Quem precisar de volta de uma proteção de credencial: o que protege a base
agora é quem publica o artigo, e a marcação `helo_pode_ler`.
"""

import re
from dataclasses import dataclass

_REGUA = re.compile(r"^-{3,}\s*$")


def _titulo_limpo(bruto: str) -> str:
    """Tira a pontuacao de fim que o titulo do manual carrega ('1. Introducao:')."""
    return bruto.strip().rstrip(":;-—– ").strip()


def _primeiro_titulo(bloco: list[str]) -> str:
    for linha in bloco:
        if linha.strip():
            return _titulo_limpo(linha)
    return "(sem título)"


def _fatia(
    linhas: list[str],
    inicios: list[tuple[int, str]],
    titulo_do_preambulo: str | None = None,
) -> list[tuple[str, list[str]]]:
    """
    Corta em trechos, e **não joga fora o que vem antes do primeiro título**.

    O descarte silencioso do preâmbulo custava caro no EBS-010: o primeiro
    `##` está na linha 8, então o título do documento e o bloco de preço
    sumiam sem passar por filtro nenhum — a ficha comercial ficava sem o preço,
    que é justamente o que uma ficha comercial existe para responder.
    """
    if not inicios:
        return []

    saida: list[tuple[str, list[str]]] = []
    if inicios[0][0] > 0:
        cabeca = linhas[: inicios[0][0]]
        saida.append((titulo_do_preambulo or _primeiro_titulo(cabeca), cabeca))

    for pos, (i, titulo) in enumerate(inicios):
        fim = inicios[pos + 1][0] if pos + 1 < len(inicios) else len(linhas)
        saida.append((titulo, linhas[i:fim]))
    return saida


# O que desqualifica um trecho é ser CABEÇALHO, não ser curto.
#
# O piso por tamanho descartava "8.2 Alterar Idioma" (104 caracteres) e
# "8.3 Verificar Contador de Testes" (112) do Titan, com os vizinhos 8.1 (130)
# e 8.4 (137) indexados. A base respondia "como ajusto a data" e ficava muda em
# "como coloco em português" — buraco parcial, e por isso invisível.
#
# O que aqueles dois têm e um cabeçalho não tem é CORPO: linha de conteúdo além
# do título. É isso que se mede agora.
_CORPO_MINIMO = 40


def descarta(titulo: str, conteudo: str) -> str | None:
    """Devolve o motivo do descarte, ou None quando o trecho fica."""
    linhas = [x for x in conteudo.splitlines() if x.strip()]
    corpo = "\n".join(linhas[1:]).strip() if linhas else ""

    if not corpo:
        return "só o título, sem corpo"
    if len(corpo) < _CORPO_MINIMO:
        return f"corpo de {len(corpo)} caracteres, abaixo de {_CORPO_MINIMO}"
    return None


@dataclass
class Trecho:
    secao: str
    conteudo: str
    ordem: int


# ── O artigo da Base de Conhecimento ──────────────────────────
#
# Desde 10/09/2026 a Helô lê artigo, não arquivo. Artigo é markdown — o que o
# suporte escreve na tela, e o formato dos manuais por aparelho —, então um
# corte só serve para todos: título `##` abre seção, `###` abre subseção DENTRO
# da seção corrente.

_TITULO_MD = re.compile(r"^(#{1,6})\s+(\S.*?)\s*#*\s*$")

# Régua de sinais de igual. Nos manuais do Phoebus ela sublinha título; em
# markdown, uma linha de `===` logo abaixo de texto vira título NÍVEL 1 — a
# página renderizaria um cabeçalho gigante no meio da seção. Sai do texto do
# trecho pelo mesmo motivo que a régua de hifens sai: é formatação, não
# conteúdo, e não pode entrar no vetor.
_REGUA_IGUAL = re.compile(r"^={3,}\s*$")


def corta_artigo(titulo: str, conteudo: str) -> tuple[list[Trecho], list[tuple[str, int, str]]]:
    """
    Do artigo em markdown para os trechos que vão para a busca.

    Devolve (trechos, descartes). Todo descarte diz o porquê — o descarte mudo
    foi o defeito de verdade da ingestão por arquivo.

    A seção de nível 3 recebe o nome da de nível 2 que a contém ("7. Config →
    1. Resultado"): sozinho, "1. Resultado" é ambíguo num manual que também tem
    "1. Introdução", e o nome da seção é o que a Helô cita como fonte.

    A primeira linha de cada trecho é o título da seção SEM a marcação `#`. É o
    formato que os trechos tinham quando o teto de distância foi medido — o
    cabeçalho do manual, em texto puro —, e manter o texto igual é o que mantém
    a medição valendo.

    Artigo sem título nenhum vira UM trecho, com o título do artigo. Sem isso,
    um artigo curto escrito na tela sem `##` seria invisível para a Helô, sem
    erro em lugar algum.
    """
    linhas = conteudo.splitlines()

    inicios: list[tuple[int, str]] = []
    folhas: dict[int, str] = {}
    pai: str | None = None
    for i, linha in enumerate(linhas):
        m = _TITULO_MD.match(linha.strip())
        if not m:
            continue
        texto = _titulo_limpo(m.group(2))
        folhas[i] = texto
        if len(m.group(1)) <= 2:
            pai = texto
            inicios.append((i, texto))
        else:
            inicios.append((i, f"{pai} → {texto}" if pai else texto))

    blocos = _fatia(linhas, inicios, titulo_do_preambulo=titulo) if inicios else [(titulo, linhas)]

    # A posição de cada bloco em `linhas`, para saber se ele abre num título.
    posicoes = [i for i, _ in inicios]
    if inicios and inicios[0][0] > 0:
        posicoes = [0] + posicoes
    elif not inicios:
        posicoes = [0]

    trechos: list[Trecho] = []
    descartes: list[tuple[str, int, str]] = []
    for (secao, bloco), inicio in zip(blocos, posicoes, strict=True):
        corpo = [x for x in bloco if not (_REGUA.match(x) or _REGUA_IGUAL.match(x))]
        if inicio in folhas and corpo:
            cabeca, corpo = folhas[inicio], corpo[1:]
        else:
            cabeca = titulo
        texto = "\n".join([cabeca, *corpo]).strip()

        motivo = descarta(secao, texto)
        if motivo:
            descartes.append((secao, len(texto), motivo))
            continue

        trechos.append(Trecho(secao=secao[:255], conteudo=texto, ordem=len(trechos)))

    return trechos, descartes
