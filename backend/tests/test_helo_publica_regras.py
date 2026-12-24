"""
A regra da conversa da Helô pública, sem banco e sem rede.

`decide` é uma tabela: dado o estado da conversa e o que a pessoa fez (tocou um
botão ou escreveu), diz qual é o próximo passo. As guardas de palavras pegam,
sem gastar IA, o que já tem resposta pronta ou tem de ir ao chamado
(desenho de 23/12/2026, seções 5.2, 5.3 e 5.5).
"""

import pytest

from app.services.helo_publica_regras import (
    DESFECHO_CHAMADO,
    DESFECHO_RESOLVIDA,
    DESFECHO_SEM_FIM,
    DESFECHO_SERVICOS,
    MENSAGENS_MAXIMAS,
    MOTIVO_CERTIFICADO,
    MOTIVO_COMO_ABRIR,
    MOTIVO_OUTRO_APARELHO,
    MOTIVO_PEDIU_PESSOA,
    MOTIVO_SERVICOS,
    MOTIVO_TETO_DE_MENSAGENS,
    MOTIVO_TETO_DE_TROCAS,
    MOTIVO_TROCOU_DE_APARELHO,
    Estado,
    Guarda,
    Passo,
    decide,
    guarda_do_texto,
    normaliza,
    tem_contato,
)
from app.services.helo_publica_textos import (
    ACOES_VALIDAS,
    APARELHOS,
    BOTOES_DE_APARELHO,
    BOTOES_INICIAIS,
    CERTIFICADO,
    COMO_ABRIR_CHAMADO,
    NAO_CONSIGO,
    QUAL_APARELHO,
    RESOLVIDA_PADRAO,
    SERVICOS,
    TROCAR_DE_APARELHO,
    Botao,
    qual_duvida,
)


def _estado(aparelho=None, pendente=None, trocas=0, mensagens=1):
    return Estado(
        aparelho=aparelho,
        pergunta_pendente=pendente,
        trocas=trocas,
        mensagens_da_pessoa=mensagens,
    )


def _texto(fala) -> str:
    return "".join(p.texto for p in fala)


# ── normaliza e guardas ────────────────────────────────────────


def test_normaliza_tira_acento_caixa_e_espaco_repetido():
    assert normaliza("  CALIBRAÇÃO   do  Aparelho ") == "calibracao do aparelho"


@pytest.mark.parametrize(
    ("frase", "guarda"),
    [
        ("Quero falar com um técnico", Guarda.PESSOA),
        ("quero falar com uma pessoa, por favor", Guarda.PESSOA),
        ("posso falar com o suporte?", Guarda.PESSOA),
        ("não acho o certificado de calibração", Guarda.CERTIFICADO),
        ("quanto custa a calibração?", Guarda.SERVICOS),
        ("CALIBRAÇÃO", Guarda.SERVICOS),
        ("preciso de manutenção", Guarda.SERVICOS),
        ("queria um orçamento", Guarda.SERVICOS),
        ("qual o preço?", Guarda.SERVICOS),
        ("como faço meu cadastro", Guarda.CHAMADO),
        ("como abro um chamado?", Guarda.CHAMADO),
        ("quero criar uma conta", Guarda.CHAMADO),
        ("o visor não acende", None),
        ("como troco o bocal", None),
        # Cadastro e certificado no aparelho são dúvida de manual, não guarda.
        ("como cadastro um motorista no Titan?", None),
        ("o cadastro do usuário no aparelho sumiu", None),
        ("preciso me certificar que o teste foi gravado", None),
        ("quero me cadastrar", Guarda.CHAMADO),
        ("como faço o cadastro no sistema?", Guarda.CHAMADO),
        ("onde vejo a certificação do aparelho?", Guarda.CERTIFICADO),
    ],
)
def test_guarda_do_texto(frase, guarda):
    assert guarda_do_texto(frase) == guarda


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("Liga no (11) 91234-5678 que a gente resolve.", True),
        ("Liga no (11)3333-4444.", True),
        ("o número é 91234-5678", True),
        ("Ligue 0800 123 4567", True),
        ("+55 11 3333 4444", True),
        ("chama a gente no WhatsApp", True),
        ("manda no whats app", True),
        ("escreve para suporte@exemplo.com.br", True),
        ("1. Segure o botão por três segundos.", False),
        ("Configure o IP 192.168.0.10 na tela de rede.", False),
        ("Fonte: Manual do Titan, seção 6.2", False),
        ("A senha de configuração é 1234.", False),
        ("Atualize para a versão 2.10.3 e reinicie.", False),
        ("O teste leva de 3 a 5 segundos.", False),
    ],
)
def test_tem_contato(texto, esperado):
    assert tem_contato(texto) is esperado


def test_pedido_de_pessoa_vence_as_outras_guardas():
    # "técnico" e "calibração" na mesma frase: quem pede gente vai para o
    # chamado na hora, sem resposta pronta no meio.
    assert guarda_do_texto("quero falar com um técnico sobre a calibração") == Guarda.PESSOA


# ── decide: botões ─────────────────────────────────────────────


def test_botao_do_certificado_termina_resolvida():
    assert decide(_estado(), acao="certificado", texto=None) == Passo(
        resposta="certificado", desfecho=DESFECHO_RESOLVIDA, motivo=MOTIVO_CERTIFICADO
    )


def test_botao_de_duvida_sobre_aparelho_mostra_a_lista():
    assert decide(_estado(), acao="aparelho", texto=None) == Passo(resposta="qual_aparelho")


def test_botao_como_abrir_chamado_termina_no_chamado():
    assert decide(_estado(), acao="como_abrir_chamado", texto=None) == Passo(
        resposta="como_abrir_chamado", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_COMO_ABRIR
    )


def test_outro_aparelho_vai_direto_ao_chamado():
    assert decide(_estado(), acao="aparelho:outro", texto=None) == Passo(
        resposta="nao_consigo", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_OUTRO_APARELHO
    )


def test_trocar_de_aparelho_encerra_a_conversa_e_mostra_a_lista():
    """O assunto novo é outra conversa: histórico e contagem recomeçam (5.5)."""
    assert decide(_estado(aparelho="titan", trocas=3), acao="trocar_aparelho", texto=None) == (
        Passo(
            resposta="qual_aparelho",
            desfecho=DESFECHO_SEM_FIM,
            motivo=MOTIVO_TROCOU_DE_APARELHO,
        )
    )


def test_trocar_de_aparelho_sem_aparelho_escolhido_so_mostra_a_lista():
    """Toque atrasado, depois de a conversa expirar: nada a encerrar."""
    assert decide(_estado(), acao="trocar_aparelho", texto=None) == Passo(resposta="qual_aparelho")


def test_escolher_aparelho_sem_duvida_pendente_pergunta_a_duvida():
    assert decide(_estado(), acao="aparelho:titan", texto=None) == Passo(
        resposta="qual_duvida", aparelho="titan"
    )


def test_escolher_aparelho_com_duvida_pendente_vai_ao_modelo_com_ela():
    estado = _estado(pendente="o visor não acende")
    assert decide(estado, acao="aparelho:phoebus", texto=None) == Passo(
        resposta="modelo",
        aparelho="phoebus",
        pergunta="o visor não acende",
        limpar_pendente=True,
    )


@pytest.mark.parametrize("acao", ["aparelho:xyz", "qualquer", "aparelho:", ""])
def test_acao_desconhecida_levanta_value_error(acao):
    with pytest.raises(ValueError):
        decide(_estado(), acao=acao, texto=None)


def test_sem_acao_e_sem_texto_levanta_value_error():
    with pytest.raises(ValueError):
        decide(_estado(), acao=None, texto=None)


# ── decide: texto ──────────────────────────────────────────────


def test_pedido_de_pessoa_por_texto_vai_ao_chamado_mesmo_com_aparelho():
    assert decide(_estado(aparelho="titan"), acao=None, texto="quero falar com um técnico") == (
        Passo(resposta="nao_consigo", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_PEDIU_PESSOA)
    )


def test_certificado_por_texto_recebe_a_resposta_pronta():
    assert decide(_estado(), acao=None, texto="cadê meu certificado?") == Passo(
        resposta="certificado", desfecho=DESFECHO_RESOLVIDA, motivo=MOTIVO_CERTIFICADO
    )


def test_servicos_por_texto_com_aparelho_nao_vai_ao_modelo():
    assert decide(_estado(aparelho="mercury"), acao=None, texto="quanto custa a calibração?") == (
        Passo(resposta="servicos", desfecho=DESFECHO_SERVICOS, motivo=MOTIVO_SERVICOS)
    )


def test_cadastro_por_texto_recebe_como_abrir_chamado():
    assert decide(_estado(), acao=None, texto="como faço meu cadastro") == Passo(
        resposta="como_abrir_chamado", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_COMO_ABRIR
    )


def test_duvida_sem_aparelho_guarda_a_pergunta_e_mostra_a_lista():
    assert decide(_estado(), acao=None, texto="o visor não acende") == Passo(
        resposta="qual_aparelho", guardar_pendente="o visor não acende"
    )


def test_duvida_com_aparelho_vai_ao_modelo():
    assert decide(_estado(aparelho="deimos"), acao=None, texto="o visor não acende") == Passo(
        resposta="modelo", pergunta="o visor não acende"
    )


def test_teto_de_trocas_leva_ao_chamado():
    estado = _estado(aparelho="deimos", trocas=6)
    assert decide(estado, acao=None, texto="ainda não funcionou") == Passo(
        resposta="nao_consigo", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_TETO_DE_TROCAS
    )


def test_uma_troca_antes_do_teto_ainda_vai_ao_modelo():
    estado = _estado(aparelho="deimos", trocas=5)
    assert decide(estado, acao=None, texto="ainda não funcionou").resposta == "modelo"


def test_teto_de_mensagens_vence_ate_os_botoes():
    estado = _estado(mensagens=MENSAGENS_MAXIMAS + 1)
    esperado = Passo(
        resposta="nao_consigo", desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_TETO_DE_MENSAGENS
    )
    assert decide(estado, acao="certificado", texto=None) == esperado
    assert decide(estado, acao=None, texto="o visor não acende") == esperado


def test_a_quadragesima_mensagem_ainda_e_atendida():
    estado = _estado(mensagens=40)
    assert decide(estado, acao="certificado", texto=None).resposta == "certificado"


# ── textos e botões ────────────────────────────────────────────


def test_aparelhos_na_ordem_do_desenho():
    assert [(a.chave, a.nome) for a in APARELHOS] == [
        ("phoebus", "Phoebus"),
        ("iblow10-pro", "iBlow10 PRO"),
        ("mark-x", "Mark X"),
        ("mercury", "Mercury"),
        ("ebs-010", "EBS-010"),
        ("titan", "Titan"),
        ("deimos", "Deimos"),
        ("alcotorch-v11", "AlcoTorch V11"),
    ]
    assert [b.rotulo for b in BOTOES_DE_APARELHO] == [
        "Phoebus",
        "iBlow10 PRO",
        "Mark X",
        "Mercury",
        "EBS-010",
        "Titan",
        "Deimos",
        "AlcoTorch V11",
        "Outro aparelho ou não sei",
    ]
    assert BOTOES_DE_APARELHO[-1].acao == "aparelho:outro"


def test_botoes_iniciais_sao_os_tres_do_desenho():
    assert [(b.acao, b.rotulo) for b in BOTOES_INICIAIS] == [
        ("certificado", "Quero meu certificado"),
        ("aparelho", "Dúvida sobre meu aparelho"),
        ("como_abrir_chamado", "Como abro um chamado?"),
    ]


def test_trocar_de_aparelho_e_um_botao_secundario():
    assert TROCAR_DE_APARELHO == Botao("trocar_aparelho", "Trocar de aparelho", secundario=True)
    assert not any(b.secundario for b in (*BOTOES_INICIAIS, *BOTOES_DE_APARELHO))


def test_toda_acao_dos_botoes_e_valida_e_so_elas():
    acoes = {b.acao for b in (*BOTOES_INICIAIS, *BOTOES_DE_APARELHO, TROCAR_DE_APARELHO)}
    assert acoes == ACOES_VALIDAS
    for acao in ACOES_VALIDAS:
        decide(_estado(), acao=acao, texto=None)  # nenhuma levanta


def test_certificado_tem_o_link_da_consulta():
    links = [p for p in CERTIFICADO if p.href]
    assert len(links) == 1
    assert links[0].texto == "consulta de certificados"
    assert links[0].href == "https://gestorhs.healthsafetytech.com/consulta"
    assert _texto(CERTIFICADO).startswith("Você mesmo consulta o certificado de calibração")


def test_textos_nao_oferecem_whatsapp_fora_da_mensagem_de_5_5():
    outras = (CERTIFICADO, QUAL_APARELHO, COMO_ABRIR_CHAMADO, SERVICOS, RESOLVIDA_PADRAO)
    for fala in (*outras, qual_duvida("Titan")):
        texto = _texto(fala).lower()
        assert "whatsapp" not in texto
        assert "9118" not in texto
    assert "WhatsApp (81) 9 9118-9612" in _texto(NAO_CONSIGO)


def test_servicos_e_a_mensagem_de_5_5_trazem_o_email_de_servicos():
    assert "cs@healthsafety.com.br" in _texto(SERVICOS)
    assert "cs@healthsafety.com.br" in _texto(NAO_CONSIGO)


def test_qual_duvida_usa_o_nome_do_aparelho():
    assert _texto(qual_duvida("Mark X")) == "Certo, Mark X. Qual é a sua dúvida?"
