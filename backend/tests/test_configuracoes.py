"""
Interruptor da Helô pública, guardado na tabela `configuracoes`.

Decidido em 23/12/2026: a bolinha da página inicial tem interruptor próprio,
independente de HELO_ENABLED e HELO_MODO, e nasce DESLIGADA — sem linha no
banco, desligada. Só o admin vê e muda, e cada mudança fica na auditoria com o
antes e o depois.
"""

import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.models.models import AuditLog, Configuracao, User, UserRole
from app.services.configuracoes import (
    CHAVE_HELO_PUBLICA,
    helo_publica_ligada,
    le_helo_publica,
)

_URL = "/api/v1/configuracoes/helo-publica"


def _sessao(linha: Configuracao | None = None, quem_mudou: User | None = None):
    """Sessão falsa: `get` devolve a linha de configuração e o usuário que mudou."""

    async def _get(modelo, chave):
        if modelo is Configuracao:
            return linha if chave == CHAVE_HELO_PUBLICA else None
        if modelo is User:
            return quem_mudou if quem_mudou is not None and quem_mudou.id == chave else None
        return None

    session = AsyncMock()
    session.get = AsyncMock(side_effect=_get)
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


def _usuario(papel: UserRole, nome: str = "Ana Admin"):
    u = MagicMock()
    u.id = uuid.uuid4()
    u.name = nome
    u.role = papel
    return u


async def _chama(metodo: str, sessao, usuario=None, **kwargs):
    from app.core.database import get_db
    from app.core.security import get_current_user
    from app.main import app

    async def _db():
        yield sessao

    app.dependency_overrides[get_db] = _db
    if usuario is not None:

        async def _quem():
            return usuario

        app.dependency_overrides[get_current_user] = _quem
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            return await c.request(metodo, _URL, **kwargs)
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_sem_linha_no_banco_a_helo_publica_esta_desligada():
    assert await helo_publica_ligada(_sessao(None)) is False
    estado = await le_helo_publica(_sessao(None))
    assert estado.ligada is False
    assert estado.atualizado_em is None
    assert estado.atualizado_por is None


@pytest.mark.asyncio
async def test_valor_estranho_conta_como_desligada():
    for valor in ({"ligada": "sim"}, {"ligada": 1}, {}, {"outra": True}):
        linha = Configuracao(chave=CHAVE_HELO_PUBLICA, valor=valor)
        assert await helo_publica_ligada(_sessao(linha)) is False, valor


@pytest.mark.asyncio
async def test_ligada_no_banco_conta_como_ligada():
    linha = Configuracao(chave=CHAVE_HELO_PUBLICA, valor={"ligada": True})
    assert await helo_publica_ligada(_sessao(linha)) is True


@pytest.mark.asyncio
async def test_leitura_traz_quando_e_quem_mudou_por_ultimo():
    quem = _usuario(UserRole.admin, nome="Bruno Admin")
    quando = datetime(2026, 12, 23, 15, 30, tzinfo=UTC)
    linha = Configuracao(
        chave=CHAVE_HELO_PUBLICA,
        valor={"ligada": True},
        atualizado_em=quando,
        atualizado_por_id=quem.id,
    )
    resp = await _chama("GET", _sessao(linha, quem), _usuario(UserRole.admin))
    assert resp.status_code == 200, resp.text
    corpo = resp.json()
    assert corpo["ligada"] is True
    assert corpo["atualizado_por"] == "Bruno Admin"
    assert corpo["atualizado_em"].startswith("2026-12-23T15:30")


@pytest.mark.asyncio
async def test_admin_liga_e_a_auditoria_registra_antes_e_depois():
    sessao = _sessao(None)
    admin = _usuario(UserRole.admin, nome="Ana Admin")

    resp = await _chama("PUT", sessao, admin, json={"ligada": True})

    assert resp.status_code == 200, resp.text
    corpo = resp.json()
    assert corpo["ligada"] is True
    assert corpo["atualizado_por"] == "Ana Admin"
    assert corpo["atualizado_em"] is not None

    adicionados = [c.args[0] for c in sessao.add.call_args_list]
    linhas = [a for a in adicionados if isinstance(a, Configuracao)]
    assert len(linhas) == 1
    assert linhas[0].chave == CHAVE_HELO_PUBLICA
    assert linhas[0].valor == {"ligada": True}
    assert linhas[0].atualizado_por_id == admin.id

    logs = [a for a in adicionados if isinstance(a, AuditLog)]
    assert len(logs) == 1
    assert logs[0].entity_type == "configuracao"
    assert logs[0].entity_id is None
    assert logs[0].user_id == admin.id
    assert logs[0].old_data == {"helo_publica_ligada": False}
    assert logs[0].new_data == {"helo_publica_ligada": True}
    sessao.commit.assert_awaited()


@pytest.mark.asyncio
async def test_admin_desliga_a_linha_que_ja_existe_sem_criar_outra():
    linha = Configuracao(chave=CHAVE_HELO_PUBLICA, valor={"ligada": True})
    sessao = _sessao(linha)
    admin = _usuario(UserRole.admin)

    resp = await _chama("PUT", sessao, admin, json={"ligada": False})

    assert resp.status_code == 200, resp.text
    assert resp.json()["ligada"] is False
    assert linha.valor == {"ligada": False}
    assert linha.atualizado_por_id == admin.id
    adicionados = [c.args[0] for c in sessao.add.call_args_list]
    assert not [a for a in adicionados if isinstance(a, Configuracao)]
    logs = [a for a in adicionados if isinstance(a, AuditLog)]
    assert logs[0].old_data == {"helo_publica_ligada": True}
    assert logs[0].new_data == {"helo_publica_ligada": False}


@pytest.mark.asyncio
@pytest.mark.parametrize("papel", [UserRole.technician, UserRole.client])
@pytest.mark.parametrize("metodo", ["GET", "PUT"])
async def test_tecnico_e_cliente_recebem_403(papel, metodo):
    sessao = _sessao(None)
    resp = await _chama(metodo, sessao, _usuario(papel), json={"ligada": True})
    assert resp.status_code == 403, resp.text
    sessao.add.assert_not_called()
    sessao.commit.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("metodo", ["GET", "PUT"])
async def test_sem_sessao_recebe_401(metodo):
    resp = await _chama(metodo, _sessao(None), json={"ligada": True})
    assert resp.status_code == 401, resp.text


@pytest.mark.asyncio
async def test_corpo_sem_ligada_ou_com_texto_da_422():
    admin = _usuario(UserRole.admin)
    for corpo in ({}, {"ligada": "sim"}):
        resp = await _chama("PUT", _sessao(None), admin, json=corpo)
        assert resp.status_code == 422, corpo
