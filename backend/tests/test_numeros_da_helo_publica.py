"""
O que o script de números imprime no terminal de quem administra.

As perguntas da lista "fora da base" foram escritas por qualquer visitante da
landing. Um caractere de controle nelas (ESC de sequência ANSI, BEL, quebra de
linha) chegaria cru ao terminal: pode pintar, apagar ou reescrever linhas da
saída, e o número que a equipe lê deixaria de ser o que o banco tem.
"""

from scripts.numeros_da_helo_publica import _limpo


def test_caractere_de_controle_vira_espaco():
    assert _limpo("\x1b[2J\x1b[31mvermelho\x07") == " [2J [31mvermelho "


def test_quebra_de_linha_nao_inventa_linha_nova_na_lista():
    assert _limpo("primeira\nlinha falsa\r\tfim") == "primeira linha falsa  fim"


def test_texto_comum_com_acento_passa_igual():
    assert _limpo("o Titan imprime o resultado? ção") == "o Titan imprime o resultado? ção"
