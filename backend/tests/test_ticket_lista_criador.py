"""O cartão do quadro mostra o primeiro nome de quem abriu o chamado.

A lista passa a trazer `creator_name`, buscado na MESMA consulta em lote que já
trazia o nome do técnico — uma consulta de nomes para a página inteira.
"""

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.models.models import UserRole
from tests.test_tickets import (  # noqa: F401 — fixtures autouse do módulo
    _CREATOR_ID,
    _clear,
    _mock_ticket,
    _mock_user,
    _override_user,
    _sem_numeracao_do_chat,
    patch_redis,
)

_TECNICO_ID = uuid.uuid4()


def _resultado(*, total=None, chamados=None, linhas=None):
    r = MagicMock()
    if total is not None:
        r.scalar_one.return_value = total
    if chamados is not None:
        r.scalars.return_value.all.return_value = chamados
    r.__iter__.return_value = iter(linhas or [])
    return r


def _sessao(chamados, nomes):
    consultas = []
    respostas = [
        _resultado(total=len(chamados)),
        _resultado(chamados=chamados),
        _resultado(linhas=[SimpleNamespace(id=i, name=n) for i, n in nomes.items()]),
    ]

    async def _execute(stmt, *a, **k):
        consultas.append(stmt)
        return respostas[len(consultas) - 1] if len(consultas) <= len(respostas) else _resultado()

    s = AsyncMock()
    s.execute = _execute
    s.get = AsyncMock(return_value=None)
    return s, consultas


@pytest.mark.asyncio
async def test_lista_traz_o_nome_de_quem_abriu_e_do_tecnico(patch_redis):  # noqa: F811
    from app.core.database import get_db

    chamado = _mock_ticket(creator_id=_CREATOR_ID)
    chamado.assignee_id = _TECNICO_ID
    sessao, _ = _sessao(
        [chamado],
        {_CREATOR_ID: "Emanuele Stefane Rodrigues", _TECNICO_ID: "Gabriel Moura"},
    )

    async def _gen():
        yield sessao

    app.dependency_overrides[get_db] = _gen
    _override_user(_mock_user(UserRole.admin))

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/tickets")

    assert resp.status_code == 200, resp.text
    item = resp.json()["items"][0]
    assert item["creator_name"] == "Emanuele Stefane Rodrigues"
    assert item["assignee_name"] == "Gabriel Moura"
    # A sessão de mentira só responde nomes na 3ª consulta: se o nome do
    # criador viesse de uma consulta própria, por chamado, ele sairia vazio.


@pytest.mark.asyncio
async def test_criador_sem_cadastro_vem_sem_nome(patch_redis):  # noqa: F811
    from app.core.database import get_db

    chamado = _mock_ticket(creator_id=_CREATOR_ID)
    sessao, _ = _sessao([chamado], {})

    async def _gen():
        yield sessao

    app.dependency_overrides[get_db] = _gen
    _override_user(_mock_user(UserRole.admin))

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/tickets")

    assert resp.status_code == 200, resp.text
    assert resp.json()["items"][0]["creator_name"] is None
