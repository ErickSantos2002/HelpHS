"""Contrato das tabelas da Helô pública, sem banco.

A conversa da página inicial é anônima por desenho (decidido em 23/12/2026):
nada de IP, nome ou dado de quem conversa. Estes testes pegam a coluna que
alguém acrescente "só para ajudar" e a regra de vocabulário que o relatório de
números depende para contar desfechos.
"""

from sqlalchemy import CheckConstraint

from app.models.models import Configuracao, HeloPublicaConversa, HeloPublicaMensagem


def test_nenhuma_tabela_da_helo_publica_tem_coluna_de_ip_nem_de_pessoa():
    proibidas = {"ip", "ip_address", "user_id", "nome", "email", "cnpj", "telefone"}
    for tabela in (HeloPublicaConversa.__table__, HeloPublicaMensagem.__table__):
        assert not proibidas & {c.name for c in tabela.columns}


def test_desfechos_e_autores_aceitos_estao_no_check():
    checks = " ".join(
        str(c.sqltext)
        for t in (HeloPublicaConversa.__table__, HeloPublicaMensagem.__table__)
        for c in t.constraints
        if isinstance(c, CheckConstraint)
    )
    for valor in (
        "resolvida",
        "foi_para_o_chamado",
        "foi_para_o_email_de_servicos",
        "sem_fim",
        "pessoa",
        "helo",
        "botao",
        "texto",
        "pronta",
        "ia",
    ):
        assert f"'{valor}'" in checks


def test_apagar_a_conversa_apaga_as_mensagens():
    fk = next(iter(HeloPublicaMensagem.__table__.c.conversa_id.foreign_keys))
    assert fk.ondelete == "CASCADE"


def test_apagar_quem_mudou_a_configuracao_nao_apaga_a_configuracao():
    fk = next(iter(Configuracao.__table__.c.atualizado_por_id.foreign_keys))
    assert fk.ondelete == "SET NULL"
    assert Configuracao.__table__.c.valor.nullable is False
