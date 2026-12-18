"""
O merge `u9m8e7r6g5e4` (TICKET-CLOSE-01 + ECE-01) contra PostgreSQL de verdade.

A `t1c2l3o4s5e6` (pausa de SLA em BIGINT) nasceu sobre a `n0i1j2k3l4m5`, que é
onde a API de produção está; a `o1j2k3l4m5n6` (ECE-01) também. O merge vazio
junta as duas. O que se prende aqui:

- os três pontos de partida possíveis em produção convergem no merge:
  `n0i1` (hoje), `t1c2` (depois do hotfix) e `o1j2` (só a ECE-01);
- nenhuma revision já aplicada roda de novo, e os valores da pausa sobrevivem;
- `downgrade -1` no merge é RECUSADO (o caminho é ambíguo) e não muda nada;
- o downgrade nomeado até a `o1j2` deixa as duas pontas no banco, a coluna
  continua BIGINT, e o upgrade seguinte volta ao merge.

Os upgrades daqui vão até o MERGE, e não até o head: desde 18/12/2026 há
revision acima dele (`v0s1e2n3h4a5`), e o que se prova aqui é a convergência
no merge.

Banco recriado do zero a cada teste, migration como subprocesso, igual ao `start.sh`.
"""

import pytest

from tests import test_sla_pausa_bigint_migracao_postgres as _mig
from tests.test_chat_sequencia_migracao_postgres import _consulta
from tests.test_sla_pausa_bigint_migracao_postgres import (
    INT32_MAX,
    _chamados_com,
    _coluna,
    _ok,
    _valores,
)
from tests.test_ticket_calls_postgres import _alembic

servidor = _mig.servidor
banco = _mig.banco

_SEQUENCIA_CHAT = "n0i1j2k3l4m5"
_ECE = "o1j2k3l4m5n6"
_SLA_BIGINT = "t1c2l3o4s5e6"
_MERGE = "u9m8e7r6g5e4"


async def _versoes(url: str) -> list[str]:
    return sorted(v for (v,) in await _consulta(url, "SELECT version_num FROM alembic_version"))


def _aplicadas(proc) -> list[str]:
    """As revisions que o `upgrade` rodou, na ordem, lidas do log do alembic."""
    saida = proc.stdout + proc.stderr
    return [
        linha.rsplit("-> ", 1)[1].split(",")[0].strip()
        for linha in saida.splitlines()
        if "Running upgrade" in linha
    ]


@pytest.mark.parametrize(
    ("partida", "esperadas"),
    [
        (_SEQUENCIA_CHAT, {_ECE, _SLA_BIGINT, _MERGE}),
        (_SLA_BIGINT, {_ECE, _MERGE}),
        (_ECE, {_SLA_BIGINT, _MERGE}),
    ],
    ids=["R-A_n0i1", "R-B_t1c2", "R-C_o1j2"],
)
async def test_cada_ponto_de_partida_converge_no_merge(banco, partida, esperadas):
    _ok(_alembic(banco, "upgrade", partida))
    valores = await _chamados_com(banco, [0, 1, INT32_MAX])

    proc = _alembic(banco, "upgrade", _MERGE)

    _ok(proc)
    aplicadas = _aplicadas(proc)
    assert set(aplicadas) == esperadas, aplicadas
    assert len(aplicadas) == len(esperadas), f"revision aplicada duas vezes: {aplicadas}"
    assert aplicadas[-1] == _MERGE
    assert await _versoes(banco) == [_MERGE]
    assert (await _coluna(banco))[:2] == ("bigint", "NO")
    assert await _valores(banco) == valores


async def test_downgrade_menos_um_no_merge_e_recusado_e_nao_muda_nada(banco):
    _ok(_alembic(banco, "upgrade", _MERGE))
    valores = await _chamados_com(banco, [INT32_MAX])

    proc = _alembic(banco, "downgrade", "-1")

    assert proc.returncode != 0, "downgrade -1 no merge deveria ser recusado"
    assert "Ambiguous walk" in proc.stdout + proc.stderr, proc.stderr[-3000:]
    assert await _versoes(banco) == [_MERGE]
    assert (await _coluna(banco))[0] == "bigint"
    assert await _valores(banco) == valores


async def test_downgrade_nomeado_ate_a_ece_deixa_as_duas_pontas_e_o_upgrade_volta(banco):
    _ok(_alembic(banco, "upgrade", _MERGE))
    valores = await _chamados_com(banco, [INT32_MAX + 1])

    _ok(_alembic(banco, "downgrade", _ECE))

    assert await _versoes(banco) == sorted([_ECE, _SLA_BIGINT])
    assert (await _coluna(banco))[0] == "bigint", "a t1c2 continua aplicada"
    assert await _valores(banco) == valores

    _ok(_alembic(banco, "upgrade", _MERGE))

    assert await _versoes(banco) == [_MERGE]
    assert await _valores(banco) == valores
