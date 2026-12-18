"""
O texto da base da Helô: o corte do artigo da Base de Conhecimento em trechos.

Todo texto daqui é SINTÉTICO. Nenhum trecho de manual real entra neste arquivo.

Até 18/12/2026 este arquivo também testava a redação de senha, o detector largo
e o corte dos manuais em TXT numerado. As senhas dos manuais passaram a ser
públicas e a fonte passou a ser um artigo em markdown por aparelho; as duas
coisas saíram, e os testes de regressão no fim deste arquivo garantem que a
senha e o link do manual chegam inteiros à Helô.
"""

from app.services.helo_texto import corta_artigo, descarta


def test_bloco_curto_com_corpo_fica():
    """
    O conserto do piso: 8.2 e 8.3 do Titan tinham 104 e 112 caracteres.

    O piso por tamanho descartava os dois com os vizinhos 8.1 (130) e 8.4
    (137) indexados. A base respondia "como ajusto a data" e ficava muda em
    "como coloco em português" — buraco parcial, e por isso invisível. O que
    desqualifica um bloco é não ter corpo, não ser curto.
    """
    # Corpo do tamanho do 8.2 de verdade — o trecho inteiro tinha 104
    # caracteres, dos quais uns 18 eram o título.
    curto_mas_com_corpo = (
        "8.2 Alterar Idioma\n"
        "Acesse Menu > Sistema > Idioma e escolha Português do Brasil.\n"
        "Confirme com OK."
    )

    assert descarta("8.2 Alterar Idioma", curto_mas_com_corpo) is None


def test_bloco_que_e_so_titulo_e_descartado_com_motivo():
    """O descarte mudo era o defeito de verdade: todo descarte diz o porquê."""
    assert descarta("8. Configurações", "8. Configurações") == "só o título, sem corpo"
    assert "abaixo de" in descarta("💸 Preço", "💸 Preço\nR$ 1,00")


def test_o_artigo_corta_por_secao_e_a_subsecao_leva_o_nome_do_pai():
    """
    Sozinho, "1. Resultado" é ambíguo num manual que também tem "1. Introdução".

    O nome da seção é o que a Helô cita como fonte, e fonte ambígua não se
    confere.
    """
    artigo = (
        "## 1. Introdução\n"
        "O aparelho mede o teor alcoólico no ar expirado pelo sopro.\n\n"
        "## 7. Configurações\n"
        "Os ajustes abaixo ficam no menu de configuração do aparelho.\n\n"
        "### 1. Resultado na tela\n"
        "Escolha entre exibir o valor numérico ou apenas aprovado e reprovado.\n"
    )

    trechos, _ = corta_artigo("Manual do Teste", artigo)

    assert [t.secao for t in trechos] == [
        "1. Introdução",
        "7. Configurações",
        "7. Configurações → 1. Resultado na tela",
    ]
    assert [t.ordem for t in trechos] == [0, 1, 2]


def test_a_primeira_linha_do_trecho_e_o_titulo_sem_a_marcacao():
    """
    O texto do trecho é o que vira vetor, e o teto de distância foi MEDIDO com
    trechos que começavam pelo cabeçalho do manual em texto puro. Deixar o
    `###` no texto mudaria o vetor de todo trecho, e a medição deixaria de
    valer sem nada quebrar visivelmente.
    """
    trechos, _ = corta_artigo(
        "X", "## 8.1 Ajustar Data e Hora\nMenu, Settings, Date e Time, e confirme.\n"
    )

    assert trechos[0].conteudo.splitlines()[0] == "8.1 Ajustar Data e Hora"
    assert "#" not in trechos[0].conteudo


def test_artigo_sem_titulo_nenhum_vira_um_trecho_so():
    """
    Artigo curto escrito na tela, sem `##`, não pode ficar invisível.

    Sem este caso o corte devolveria lista vazia — nenhum título, nenhum
    trecho —, e o artigo publicado nunca chegaria às respostas, sem erro em
    lugar nenhum. Vira um trecho só, com o título do artigo.
    """
    trechos, _ = corta_artigo(
        "Como higienizar o bocal",
        "Lave o bocal com água morna e sabão neutro, e deixe secar à sombra antes de usar.",
    )

    assert len(trechos) == 1
    assert trechos[0].secao == "Como higienizar o bocal"


def test_o_preambulo_antes_do_primeiro_titulo_leva_o_nome_do_artigo():
    """Texto antes do primeiro `##` é do artigo, e não some — a lição do EBS-010."""
    trechos, _ = corta_artigo(
        "Manual do Teste",
        "Este manual cobre a operação diária do aparelho e seus cuidados.\n\n"
        "## 1. Ligar\nPressione o botão lateral por três segundos até acender.\n",
    )

    assert trechos[0].secao == "Manual do Teste"
    assert "operação diária" in trechos[0].conteudo


def test_a_regua_de_iguais_nao_entra_no_trecho():
    """
    Em markdown, `===` abaixo de texto vira título NÍVEL 1. No trecho, é
    formatação e não conteúdo — não pode entrar no vetor.
    """
    trechos, _ = corta_artigo(
        "X", "## 7. Configurações\n===========\nOs ajustes abaixo ficam no menu do aparelho.\n"
    )

    assert "===" not in trechos[0].conteudo


def test_secao_sem_corpo_e_descartada_com_o_motivo():
    """Todo descarte diz o porquê — o descarte mudo foi o defeito da ingestão por arquivo."""
    trechos, descartes = corta_artigo(
        "X",
        "## 8. Configurações\n\n## 9. Bateria\nCarregue pelo cabo USB-C até a tela mostrar cem.\n",
    )

    assert [t.secao for t in trechos] == ["9. Bateria"]
    assert descartes[0][0] == "8. Configurações"
    assert descartes[0][2] == "só o título, sem corpo"


# ── Senha e link do manual chegam inteiros (decisão de 18/12/2026) ──


def test_a_senha_do_manual_chega_inteira_ao_trecho():
    """
    As senhas de configuração dos manuais são públicas e a Helô as passa ao
    cliente. Se alguém religar uma redação, a Helô voltaria a ler o
    procedimento sem a senha e a mandar o cliente esperar um técnico à toa.
    """
    trechos, _ = corta_artigo(
        "X", "## Menu avançado\nPara entrar, digite a senha 246810 e confirme com OK.\n"
    )

    assert "246810" in trechos[0].conteudo


def test_o_link_do_drive_do_manual_chega_inteiro_ao_trecho():
    """Os links do Google Drive que estão nos manuais em PDF são públicos."""
    link = "https://drive.google.com/file/d/abc123/view?usp=sharing"
    trechos, _ = corta_artigo("X", f"## Troca do bocal\nVeja o vídeo da troca em {link} .\n")

    assert link in trechos[0].conteudo
