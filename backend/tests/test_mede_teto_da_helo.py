"""
O resumo da medição do teto de distância da Helô pública (`scripts/mede_teto_da_helo.py`).

A medição decide o número que separa "o manual responde" de "o manual não
fala disso": um corte alto deixa passar trecho que não responde nada, e o
modelo o recebe como fonte de verdade; um corte baixo barra resposta que
existe. O resumo tem que dizer as duas coisas sem arredondar para o lado bom.
"""

import pytest

from scripts.mede_teto_da_helo import Medida, Pergunta, le_perguntas, resume


def test_resume_separa_os_grupos_e_acha_o_maior_corte_seguro():
    medidas = [
        Medida("titan", True, 0.10),
        Medida("titan", True, 0.20),
        Medida("titan", True, 0.30),
        Medida("titan", False, 0.28),
        Medida("titan", False, 0.40),
        Medida("titan", False, 0.50),
    ]

    r = resume(medidas, 0.25)

    assert r["com_resposta"] == {"n": 3, "minimo": 0.10, "mediana": 0.20, "maximo": 0.30}
    assert r["sem_resposta"] == {"n": 3, "minimo": 0.28, "mediana": 0.40, "maximo": 0.50}
    assert r["barra_todas_sem_resposta"] is True
    # 0.10 e 0.20 passam; 0.30 fica de fora.
    assert r["com_resposta_preservadas"] == 2
    assert r["maior_corte_seguro"] == 0.28
    assert r["sem_trecho"] == 0

    # No corte 0.30 a pergunta sem resposta de 0.28 passaria.
    assert resume(medidas, 0.30)["barra_todas_sem_resposta"] is False
    # E no corte igual à distância ela passa também: a busca usa <=.
    assert resume(medidas, 0.28)["barra_todas_sem_resposta"] is False


def test_resume_conta_aparelho_sem_trecho_a_parte():
    medidas = [
        Medida("deimos", True, None),
        Medida("deimos", False, None),
        Medida("titan", True, 0.12),
    ]

    r = resume(medidas, 0.25)

    assert r["sem_trecho"] == 2
    assert r["com_resposta"] == {"n": 1, "minimo": 0.12, "mediana": 0.12, "maximo": 0.12}
    assert r["sem_resposta"] == {"n": 0, "minimo": None, "mediana": None, "maximo": None}
    # Sem nenhuma pergunta sem resposta medida, nada prova que o corte barra.
    assert r["barra_todas_sem_resposta"] is False
    assert r["maior_corte_seguro"] is None
    assert r["com_resposta_preservadas"] == 1


def test_mediana_de_grupo_par_e_a_media_dos_dois_do_meio():
    medidas = [Medida("titan", True, d) for d in (0.10, 0.30, 0.20, 0.40)]

    assert resume(medidas, 0.25)["com_resposta"]["mediana"] == 0.25


@pytest.mark.parametrize(
    ("entrada", "trecho_do_erro"),
    [
        ("não é json", "não é JSON"),
        ("[]", "pelo menos uma"),
        ('[{"aparelho": "Titan", "pergunta": "x", "tem_resposta": true}]', "item 1: aparelho"),
        ('[{"aparelho": "titan", "pergunta": "  ", "tem_resposta": true}]', "item 1: pergunta"),
        # "sim" no lugar de true viraria "com resposta" num bool() descuidado.
        ('[{"aparelho": "titan", "pergunta": "x", "tem_resposta": "sim"}]', "tem_resposta"),
    ],
)
def test_entrada_errada_para_a_medicao_antes_de_medir(entrada, trecho_do_erro):
    with pytest.raises(ValueError, match=trecho_do_erro):
        le_perguntas(entrada)


def test_entrada_certa_vira_perguntas():
    entrada = '[{"aparelho": "titan", "pergunta": " como ligo? ", "tem_resposta": false}]'

    assert le_perguntas(entrada) == [Pergunta("titan", "como ligo?", False)]
