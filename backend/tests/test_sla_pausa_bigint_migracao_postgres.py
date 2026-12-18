"""
A migration `t1c2l3o4s5e6` (sla_total_paused_ms INTEGER → BIGINT) contra PostgreSQL de verdade.

O que se prende aqui:
- o upgrade a partir do head da API em produção (`n0i1j2k3l4m5`) preserva cada
  valor, inclusive o máximo do INTEGER, e entrega BIGINT NOT NULL sem default;
- depois do upgrade, a coluna aceita o que antes estourava;
- o downgrade RECUSA, sem mudar nada, quando algum valor não cabe em INTEGER;
- o downgrade passa e preserva tudo quando os valores cabem, e o upgrade
  seguinte volta a funcionar;
- a cadeia continua com um único head, e o merge `u9m8e7r6g5e4` junta esta
  revision com a ECE-01 (a convergência nele está em
  `test_reconciliacao_sla_ece01_postgres`).

Banco recriado do zero a cada teste, migration como subprocesso, igual ao `start.sh`.
"""

import shutil
import uuid

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from tests.test_chat_sequencia_migracao_postgres import _chamado, _consulta, _executa, _usuario
from tests.test_dashboard_postgres import _sobe_postgres
from tests.test_ticket_calls_postgres import _alembic

_BANCO = "pausa_bigint_testes"
_ANTES = "n0i1j2k3l4m5"
_REVISION = "t1c2l3o4s5e6"
INT32_MIN = -2_147_483_648
INT32_MAX = 2_147_483_647


@pytest.fixture(scope="module")
def servidor():
    url, recurso = _sobe_postgres()
    if url is None:
        pytest.skip("sem PostgreSQL: defina TEST_POSTGRES_URL ou instale pgserver")
    yield url
    if recurso is not None:
        servidor_pg, pasta = recurso
        try:
            servidor_pg.cleanup()
        except Exception:  # noqa: BLE001
            pass
        shutil.rmtree(pasta, ignore_errors=True)


@pytest_asyncio.fixture
async def banco(servidor):
    admin = create_async_engine(servidor, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    async with admin.connect() as conn:
        await conn.execute(text(f'DROP DATABASE IF EXISTS "{_BANCO}" WITH (FORCE)'))
        await conn.execute(text(f'CREATE DATABASE "{_BANCO}"'))
    await admin.dispose()

    url = servidor.rsplit("/", 1)[0] + f"/{_BANCO}"
    novo = create_async_engine(url, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    async with novo.connect() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    await novo.dispose()

    yield url

    admin = create_async_engine(servidor, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    async with admin.connect() as conn:
        await conn.execute(text(f'DROP DATABASE IF EXISTS "{_BANCO}" WITH (FORCE)'))
    await admin.dispose()


def _ok(proc) -> None:
    assert proc.returncode == 0, proc.stderr[-3000:]


async def _coluna(url: str) -> tuple:
    return (
        await _consulta(
            url,
            "SELECT data_type, is_nullable, column_default FROM information_schema.columns"
            " WHERE table_name = 'tickets' AND column_name = 'sla_total_paused_ms'",
        )
    )[0]


async def _versao(url: str) -> str:
    return (await _consulta(url, "SELECT version_num FROM alembic_version"))[0][0]


async def _valores(url: str) -> dict:
    return dict(await _consulta(url, "SELECT id, sla_total_paused_ms FROM tickets"))


async def _chamados_com(url: str, valores: list[int]) -> dict[uuid.UUID, int]:
    autor = await _usuario(url)
    esperado = {}
    for v in valores:
        tid = await _chamado(url, autor)
        await _executa(url, "UPDATE tickets SET sla_total_paused_ms = :v WHERE id = :i", v=v, i=tid)
        esperado[tid] = v
    return esperado


async def test_upgrade_preserva_valores_e_entrega_bigint(banco):
    _ok(_alembic(banco, "upgrade", _ANTES))
    esperado = await _chamados_com(banco, [0, 1, 123_456_789, INT32_MAX, INT32_MIN])
    assert await _coluna(banco) == ("integer", "NO", None)

    _ok(_alembic(banco, "upgrade", _REVISION))

    assert await _coluna(banco) == ("bigint", "NO", None)
    assert await _valores(banco) == esperado
    assert await _versao(banco) == _REVISION


async def test_depois_do_upgrade_aceita_o_que_estourava(banco):
    _ok(_alembic(banco, "upgrade", _REVISION))
    esperado = await _chamados_com(banco, [INT32_MAX + 1, 60 * 86_400_000, 5_000_000_000_000])
    assert await _valores(banco) == esperado


async def test_downgrade_recusa_valor_que_nao_cabe_e_nao_muda_nada(banco):
    _ok(_alembic(banco, "upgrade", _REVISION))
    esperado = await _chamados_com(banco, [10, INT32_MAX, INT32_MAX + 1])

    proc = _alembic(banco, "downgrade", _ANTES)

    assert proc.returncode != 0
    assert "AcumuladoNaoCabeEmIntegerError" in proc.stderr
    assert "1 chamado(s)" in proc.stderr
    assert await _coluna(banco) == ("bigint", "NO", None)
    assert await _valores(banco) == esperado
    assert await _versao(banco) == _REVISION


async def test_downgrade_recusa_valor_abaixo_do_minimo(banco):
    _ok(_alembic(banco, "upgrade", _REVISION))
    await _chamados_com(banco, [INT32_MIN - 1])
    proc = _alembic(banco, "downgrade", _ANTES)
    assert proc.returncode != 0
    assert "AcumuladoNaoCabeEmIntegerError" in proc.stderr
    assert await _coluna(banco) == ("bigint", "NO", None)


async def test_downgrade_permitido_quando_tudo_cabe_e_upgrade_volta(banco):
    _ok(_alembic(banco, "upgrade", _REVISION))
    esperado = await _chamados_com(banco, [0, 42, INT32_MAX, INT32_MIN])

    _ok(_alembic(banco, "downgrade", _ANTES))
    assert await _coluna(banco) == ("integer", "NO", None)
    assert await _valores(banco) == esperado
    assert await _versao(banco) == _ANTES

    _ok(_alembic(banco, "upgrade", _REVISION))
    assert await _coluna(banco) == ("bigint", "NO", None)
    assert await _valores(banco) == esperado


async def test_upgrade_desiste_com_lock_timeout_e_nao_muda_nada(banco, monkeypatch):
    """O ALTER pede ACCESS EXCLUSIVE: atrás de um leitor, `ALEMBIC_LOCK_TIMEOUT` o faz desistir."""
    _ok(_alembic(banco, "upgrade", _ANTES))
    esperado = await _chamados_com(banco, [7, INT32_MAX])

    leitor = create_async_engine(banco, poolclass=NullPool)
    async with leitor.connect() as conn:
        await conn.execute(text("BEGIN"))
        await conn.execute(text("LOCK TABLE tickets IN ACCESS SHARE MODE"))
        monkeypatch.setenv("ALEMBIC_LOCK_TIMEOUT", "2s")
        proc = _alembic(banco, "upgrade", _REVISION)
        await conn.execute(text("ROLLBACK"))
    await leitor.dispose()

    assert proc.returncode != 0
    assert "lock timeout" in proc.stderr.lower()
    assert await _coluna(banco) == ("integer", "NO", None)
    assert await _valores(banco) == esperado
    assert await _versao(banco) == _ANTES


async def test_cadeia_tem_um_head_so(banco):
    proc = _alembic(banco, "heads", "--verbose")
    _ok(proc)
    linhas = proc.stdout.splitlines()
    heads = [linha for linha in linhas if linha.startswith("Rev:")]
    assert len(heads) == 1, proc.stdout
    # O merge vazio junta esta revision com a ECE-01.
    merge = _alembic(banco, "show", "u9m8e7r6g5e4")
    _ok(merge)
    assert f"Merges: o1j2k3l4m5n6, {_REVISION}" in merge.stdout.splitlines(), merge.stdout
