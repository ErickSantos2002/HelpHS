"""
O filtro `?priority=` de `GET /tickets` recusa valor desconhecido com 422 (#2740).

`priority` chegava como `str` cru e era comparado com a coluna do enum
`ticketpriority`. Valor fora do enum (`xyz`, `alta`, `High`) derrubava a
consulta no PostgreSQL: **500**, com `invalid input value for enum` no log. É o
mesmo defeito do `?category=` (INC-01, `test_filtro_de_categoria.py`), e a
correção segue o mesmo desenho: o valor é validado no tipo, antes de qualquer
consulta, e o erro sai no formato de sempre,
`{"detail": [{"field": "priority", ...}]}`.

Ausente ou vazio continua sendo "sem filtro" (200).

Os testes de rota usam sessão de mentira, que só registra as consultas: basta
para provar que o 422 sai ANTES do banco. O último bloco roda contra PostgreSQL
real, porque só ele recusa o literal do enum — é o que reproduz o 500 de antes.
"""

import asyncio
import shutil
import tempfile
import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.main import app
from app.models.models import Base, TicketPriority, UserRole, UserStatus
from app.utils.prioridade import prioridade_do_filtro

ROTA = "/api/v1/tickets"


@pytest.fixture(autouse=True)
def _limpa_overrides():
    yield
    app.dependency_overrides.clear()


def _usuario(papel: UserRole) -> MagicMock:
    u = MagicMock()
    u.id = uuid.uuid4()
    u.role = papel
    u.status = UserStatus.active
    u.company_id = None
    return u


def _sessao() -> MagicMock:
    """Responde 0 linhas e guarda cada consulta, já compilada para o PostgreSQL."""
    sessao = MagicMock()
    sessao.consultas = []

    async def _execute(stmt, *a, **kw):
        sessao.consultas.append(
            stmt.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
        )
        resultado = MagicMock()
        resultado.scalar_one.return_value = 0
        resultado.scalars.return_value.all.return_value = []
        resultado.all.return_value = []
        return resultado

    sessao.execute = AsyncMock(side_effect=_execute)
    return sessao


async def _get(papel: UserRole, params: dict, *, sessao=None):
    from app.core.database import get_db
    from app.core.security import get_current_user

    sessao = sessao if sessao is not None else _sessao()

    async def _db():
        yield sessao

    async def _eu():
        return _usuario(papel)

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_current_user] = _eu
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(ROTA, params=params)
    return resp, sessao


# ── O tipo ─────────────────────────────────────────────────────


@pytest.mark.parametrize("valor", [None, "", "   "])
def test_ausente_ou_vazio_e_sem_filtro(valor) -> None:
    assert prioridade_do_filtro(valor) is None


@pytest.mark.parametrize("prioridade", list(TicketPriority))
def test_toda_prioridade_do_enum_passa(prioridade: TicketPriority) -> None:
    assert prioridade_do_filtro(prioridade.value) is prioridade


@pytest.mark.parametrize("valor", ["xyz", "alta", "High", " high"])
def test_valor_fora_do_enum_e_recusado(valor: str) -> None:
    with pytest.raises(ValueError, match="Valor inválido. Opções: critical"):
        prioridade_do_filtro(valor)


# ── A rota ─────────────────────────────────────────────────────


@pytest.mark.asyncio
@pytest.mark.parametrize("papel", [UserRole.admin, UserRole.technician, UserRole.client])
@pytest.mark.parametrize("valor", ["xyz", "alta", "High"])
async def test_prioridade_invalida_e_422_antes_do_banco(papel, valor) -> None:
    resp, sessao = await _get(papel, {"priority": valor})

    assert resp.status_code == 422, resp.text
    (erro,) = resp.json()["detail"]
    assert erro["field"] == "priority"
    assert erro["message"] == "Valor inválido. Opções: critical, high, medium, low"
    assert sessao.consultas == []


@pytest.mark.asyncio
@pytest.mark.parametrize("params", [{}, {"priority": ""}])
async def test_sem_prioridade_lista_sem_filtrar(params) -> None:
    resp, sessao = await _get(UserRole.admin, params)

    assert resp.status_code == 200, resp.text
    assert sessao.consultas
    filtrando = [str(q) for q in sessao.consultas if "priority =" in str(q)]
    assert not filtrando, filtrando


@pytest.mark.asyncio
@pytest.mark.parametrize("prioridade", list(TicketPriority))
async def test_prioridade_valida_filtra(prioridade: TicketPriority) -> None:
    resp, sessao = await _get(UserRole.admin, {"priority": prioridade.value})

    assert resp.status_code == 200, resp.text
    assert any(f"tickets.priority = '{prioridade.value}'" in str(q) for q in sessao.consultas)


@pytest.mark.asyncio
async def test_cliente_continua_restrito_aos_proprios_chamados_com_filtro() -> None:
    """O filtro novo não mexe no isolamento: o cliente só vê o que abriu."""
    resp, sessao = await _get(UserRole.client, {"priority": "high"})

    assert resp.status_code == 200, resp.text
    # A listagem também lê `sla_configs`; o que importa são as consultas de chamados.
    de_chamados = [str(q) for q in sessao.consultas if "FROM tickets" in str(q)]
    assert de_chamados
    assert all("tickets.creator_id =" in q for q in de_chamados)
    assert all("tickets.priority = 'high'" in q for q in de_chamados)


# ── O que não pode mudar ───────────────────────────────────────


@pytest.mark.asyncio
async def test_sem_sessao_continua_401_mesmo_com_prioridade_invalida() -> None:
    """A autenticação vem antes da validação: quem não entrou não descobre nada."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(ROTA, params={"priority": "xyz"})
    assert resp.status_code == 401, resp.text


def test_openapi_mantem_o_tipo_e_lista_os_valores() -> None:
    (param,) = [
        p for p in app.openapi()["paths"][ROTA]["get"]["parameters"] if p["name"] == "priority"
    ]
    assert param["required"] is False
    assert param["schema"]["anyOf"] == [{"type": "string"}, {"type": "null"}]
    for prioridade in list(TicketPriority):
        assert prioridade.value in param["description"]


# ── Contra PostgreSQL real ─────────────────────────────────────


_BANCO = "filtro_de_prioridade_testes"


@pytest.fixture(scope="module")
def url_do_banco():
    import os

    recurso = None
    servidor_url = os.environ.get("TEST_POSTGRES_URL")
    if servidor_url:
        servidor_url = servidor_url.replace("postgresql://", "postgresql+asyncpg://")
    else:
        try:
            import pgserver
        except ImportError:
            pytest.skip("sem PostgreSQL à mão")
        pasta = tempfile.mkdtemp(prefix="helphs-testes-pg-")
        servidor = pgserver.get_server(pasta, cleanup_mode=None)
        servidor_url = servidor.get_uri(database="postgres").replace(
            "postgresql://", "postgresql+asyncpg://"
        )
        recurso = (servidor, pasta)

    url = servidor_url.rsplit("/", 1)[0] + f"/{_BANCO}"

    async def _monta() -> None:
        admin = create_async_engine(servidor_url, isolation_level="AUTOCOMMIT", poolclass=NullPool)
        async with admin.connect() as conn:
            await conn.execute(text(f'DROP DATABASE IF EXISTS "{_BANCO}" WITH (FORCE)'))
            await conn.execute(text(f'CREATE DATABASE "{_BANCO}"'))
        await admin.dispose()
        motor = create_async_engine(url, poolclass=NullPool)
        async with motor.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await conn.run_sync(Base.metadata.create_all)
        await motor.dispose()

    async def _desmonta() -> None:
        admin = create_async_engine(servidor_url, isolation_level="AUTOCOMMIT", poolclass=NullPool)
        async with admin.connect() as conn:
            await conn.execute(text(f'DROP DATABASE IF EXISTS "{_BANCO}" WITH (FORCE)'))
        await admin.dispose()

    asyncio.run(_monta())
    yield url
    asyncio.run(_desmonta())

    if recurso is not None:
        servidor, pasta = recurso
        try:
            servidor.cleanup()
        except Exception:  # noqa: BLE001
            pass
        shutil.rmtree(pasta, ignore_errors=True)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("valor", "esperado"),
    [("xyz", 422), ("High", 422), ("high", 200), ("", 200)],
)
async def test_postgres_prioridade_invalida_nao_e_500(url_do_banco, valor, esperado) -> None:
    """Antes da correção, `xyz` e `High` levantavam `invalid input value for enum`."""
    motor = create_async_engine(url_do_banco, poolclass=NullPool)
    fabrica = async_sessionmaker(motor, expire_on_commit=False)
    try:
        async with fabrica() as sessao:
            resp, _ = await _get(UserRole.admin, {"priority": valor}, sessao=sessao)
    finally:
        await motor.dispose()

    assert resp.status_code == esperado, resp.text
    if esperado == 200:
        assert resp.json()["total"] == 0
