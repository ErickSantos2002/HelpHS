"""Contrato do tipo de `sla_total_paused_ms` (TICKET-CLOSE-01), sem banco.

A prova de verdade está em `test_sla_pausa_bigint_postgres.py`, que só roda com
PostgreSQL. Este teste existe para que a regressão também apareça onde não há
banco: voltar a coluna para INTEGER faz o acumulado de pausa estourar em
24 d 20 h 31 min, e o chamado deixa de poder ser concluído.
"""

from sqlalchemy import BigInteger

from app.models.models import Ticket


def test_acumulado_de_pausa_e_bigint_not_null():
    coluna = Ticket.__table__.c.sla_total_paused_ms
    assert isinstance(coluna.type, BigInteger)
    assert coluna.nullable is False
    assert coluna.server_default is None
