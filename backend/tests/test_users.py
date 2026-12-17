"""
Tests for User CRUD endpoints.
DB and Redis fully mocked.
"""

import threading
import uuid
from datetime import UTC
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.security import create_access_token
from app.main import app
from app.models.models import UserRole, UserStatus

# ── Fake Redis ────────────────────────────────────────────────


class _FakeRedis:
    def __init__(self):
        self._store: dict = {}

    async def setex(self, k, t, v):
        self._store[k] = v

    async def get(self, k):
        return self._store.get(k)

    async def delete(self, k):
        self._store.pop(k, None)

    async def exists(self, k):
        return 1 if k in self._store else 0


_redis = _FakeRedis()


async def _get_redis():
    return _redis


# ── Mock user builders ────────────────────────────────────────


def _user(role=UserRole.admin, uid=None, status=UserStatus.active):
    u = MagicMock()
    u.id = uid or uuid.uuid4()
    u.email = f"{role.value}@test.com"
    u.name = f"Test {role.value.capitalize()}"
    u.role = role
    u.status = status
    u.phone = None
    u.department = None
    u.avatar_url = None
    u.last_login = None
    u.lgpd_consent = True
    u.lgpd_consent_at = None
    # Dados de empresa preenchidos no onboarding do cliente — fazem parte do
    # UserResponse, então precisam existir no mock
    u.company_name = None
    u.cnpj = None
    u.company_cep = None
    u.company_address = None
    u.company_city = None
    u.company_state = None
    u.onboarding_completed = True
    # Campo novo do `UserResponse` (Fase 2C.1a). Sem valor explícito o
    # MagicMock devolve um objeto e o `model_validate` recusa — mesma
    # armadilha que os campos de empresa acima já registram.
    u.api4com_extension = None
    u.ai_enabled = True
    from datetime import datetime

    u.created_at = datetime.now(UTC)
    u.updated_at = datetime.now(UTC)
    return u


_ADMIN = _user(UserRole.admin)
_TECH = _user(UserRole.technician)
_CLIENT = _user(UserRole.client)


# ── DB mock helpers ───────────────────────────────────────────


def _db_returning(users_map: dict):
    """
    users_map: {email_or_id: User | None}
    Each execute() call pops the first entry in order.
    """
    calls = list(users_map.values())
    call_iter = iter(calls)

    async def _execute(*args, **kwargs):
        val = next(call_iter, None)
        result = MagicMock()
        result.scalar_one_or_none.return_value = val
        result.scalars.return_value.all.return_value = [val] if val else []
        result.scalar_one.return_value = 1 if val else 0
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()

    async def _gen():
        yield session

    return _gen


def _simple_db(user_for_lookup=None):
    """Returns the same user for any execute call."""

    async def _execute(*args, **kwargs):
        result = MagicMock()
        result.scalar_one_or_none.return_value = user_for_lookup
        result.scalars.return_value.all.return_value = [user_for_lookup] if user_for_lookup else []
        result.scalar_one.return_value = 1 if user_for_lookup else 0
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()

    async def _gen():
        yield session

    return _gen


# ── Client fixture factory ────────────────────────────────────


def _make_client(actor: MagicMock, db_override):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = db_override
    token = create_access_token(actor.id, actor.role.value, actor.email)
    headers = {"Authorization": f"Bearer {token}"}
    return headers


# ── Tests ─────────────────────────────────────────────────────


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()


@pytest.fixture()
def patch_redis():
    with patch("app.core.security.get_redis", new=_get_redis):
        yield


# POST /users


@pytest.mark.asyncio
async def test_create_user_as_admin(patch_redis):
    db = _simple_db(None)  # email not found → can create
    from app.core.database import get_db

    app.dependency_overrides[get_db] = db

    # Override get_current_user to return admin
    from app.core.security import get_current_user

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            "/api/v1/users",
            json={
                "name": "New Client",
                "email": "newclient@test.com",
                "password": "Secret1234",
                "role": "client",
                # Cliente nasce ativo, e cliente ativo precisa de telefone —
                # ver tests/test_telefone.py. Sem isto, 422 antes de chegar
                # ao que estes testes medem.
                "phone": "(81) 99999-9999",
                "lgpd_consent": True,
            },
        )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_user_as_client_forbidden(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(None)

    async def _client_user():
        return _CLIENT

    app.dependency_overrides[get_current_user] = _client_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            "/api/v1/users",
            json={
                "name": "Hacker",
                "email": "hacker@test.com",
                "password": "Secret1234",
                "role": "admin",
                "lgpd_consent": True,
            },
        )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_user_duplicate_email(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    # email check returns existing user → conflict
    app.dependency_overrides[get_db] = _simple_db(_CLIENT)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            "/api/v1/users",
            json={
                "name": "Dup",
                "email": "dup@test.com",
                "password": "Secret1234",
                # Sem `role`, o default é cliente — e cliente ativo precisa de
                # telefone. O 409 de e-mail duplicado é o que se mede aqui.
                "phone": "(81) 99999-9999",
                "lgpd_consent": True,
            },
        )
    assert resp.status_code == 409


# GET /users/me


@pytest.mark.asyncio
async def test_get_me(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user, get_current_user_sem_exigir_aceite

    app.dependency_overrides[get_db] = _simple_db(_ADMIN)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin
    # `GET /users/me` não exige o aceite da Política: usa a variante.
    app.dependency_overrides[get_current_user_sem_exigir_aceite] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/users/me")
    assert resp.status_code == 200
    assert resp.json()["role"] == "admin"


# GET /users/{id}


@pytest.mark.asyncio
async def test_get_user_admin_sees_anyone(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/users/{target.id}")
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_get_user_client_blocked_from_other(patch_redis):
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _client_user():
        return _CLIENT  # different id from target

    app.dependency_overrides[get_current_user] = _client_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/users/{target.id}")
    assert resp.status_code == 403


# PATCH /users/{id}/status


@pytest.mark.asyncio
async def test_update_status_as_admin(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/users/{target.id}/status",
            json={"status": "inactive"},
        )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_admin_cannot_deactivate_self(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(_ADMIN)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/users/{_ADMIN.id}/status",
            json={"status": "inactive"},
        )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_client_cannot_change_status(patch_redis):
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _client_user():
        return _CLIENT

    app.dependency_overrides[get_current_user] = _client_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/users/{target.id}/status",
            json={"status": "inactive"},
        )
    assert resp.status_code == 403


# GET /users (list)


@pytest.mark.asyncio
async def test_list_users_as_admin(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(_CLIENT)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/users")
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_list_users_as_client_forbidden(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(None)

    async def _client_user():
        return _CLIENT

    app.dependency_overrides[get_current_user] = _client_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/users")
    assert resp.status_code == 403


# ── Helper: two-step DB (user lookup + scalar count) ─────────


def _e_trava_do_quadro_de_admins(stmt) -> bool:
    """A trava dos admins ativos (F1-A) é `SELECT users.id ... FOR UPDATE`.

    Ela não lê nada que a rota use: o dublê sequencial não gasta resposta com
    ela, senão a próxima consulta receberia o valor errado.
    """
    colunas = [c.key for c in getattr(stmt, "selected_columns", [])]
    return getattr(stmt, "_for_update_arg", None) is not None and colunas == ["id"]


def _db_two_step(first_user, count_value: int = 0):
    """First execute returns a user; second returns a scalar count."""
    calls = iter([first_user, count_value])

    async def _execute(*args, **kwargs):
        if args and _e_trava_do_quadro_de_admins(args[0]):
            return MagicMock()
        val = next(calls, None)
        result = MagicMock()
        if isinstance(val, int):
            result.scalar_one_or_none.return_value = None
            result.scalar_one.return_value = val
        else:
            result.scalar_one_or_none.return_value = val
            result.scalar_one.return_value = 1 if val else 0
        result.scalars.return_value.all.return_value = (
            [val] if val and not isinstance(val, int) else []
        )
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.delete = AsyncMock()

    async def _gen():
        yield session

    return _gen


# GET /users/{id} — 404


@pytest.mark.asyncio
async def test_get_user_not_found(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(None)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/users/{uuid.uuid4()}")
    assert resp.status_code == 404


# PATCH /users/{id}/status — 404


@pytest.mark.asyncio
async def test_update_status_user_not_found(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    target_id = uuid.uuid4()
    app.dependency_overrides[get_db] = _simple_db(None)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/users/{target_id}/status", json={"status": "inactive"})
    assert resp.status_code == 404


# PATCH /users/me/lgpd-consent


@pytest.mark.asyncio
async def test_update_lgpd_consent(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user_sem_exigir_aceite

    app.dependency_overrides[get_db] = _simple_db(_CLIENT)

    async def _client_user():
        return _CLIENT

    app.dependency_overrides[get_current_user_sem_exigir_aceite] = _client_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch("/api/v1/users/me/lgpd-consent", json={"lgpd_consent": True})
    assert resp.status_code == 200


# PATCH /users/{id} — admin updates another user


@pytest.mark.asyncio
async def test_update_user_as_admin(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/users/{target.id}", json={"name": "Nome Atualizado"})
    assert resp.status_code == 200


# POST /users/{id}/anonymize — success


@pytest.mark.asyncio
async def test_anonymize_user(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{target.id}/anonymize")
    assert resp.status_code == 200


# POST /users/{id}/anonymize — cannot anonymize self


@pytest.mark.asyncio
async def test_anonymize_self_blocked(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(_ADMIN)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{_ADMIN.id}/anonymize")
    assert resp.status_code == 400


# POST /users/{id}/anonymize — already anonymized → 409


@pytest.mark.asyncio
async def test_anonymize_already_anonymized(patch_redis):
    target = _user(UserRole.client, status=UserStatus.anonymized)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{target.id}/anonymize")
    assert resp.status_code == 409


# POST /users/{id}/anonymize — libera o ramal da API4COM
#
# `api4com_extension` tem índice ÚNICO (`uq_users_api4com_extension`). Antes
# da Correção 2, anonimizar não tocava o campo, e o ramal ficava preso a uma
# conta sem nome, sem e-mail e sem telefone — mas ainda "dona" do número, para
# sempre. Os quatro casos abaixo são exatamente os quatro que a Correção 2
# promete: técnico com ramal pode ser anonimizado; o ramal fica NULL; um
# OUTRO usuário consegue recebê-lo depois (provado contra Postgres real em
# `test_ramal_api4com_postgres.py::test_anonimizar_libera_o_ramal_para_outra_pessoa`,
# porque é o índice do banco que decide isso, não a aplicação); e os demais
# campos da anonimização continuam corretos — a correção acrescenta um campo à
# limpeza, não troca a limpeza que já existia.


@pytest.mark.asyncio
async def test_tecnico_com_ramal_pode_ser_anonimizado(patch_redis):
    target = _user(UserRole.technician)
    target.api4com_extension = "3001"
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{target.id}/anonymize")
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_anonimizar_zera_o_ramal(patch_redis):
    target = _user(UserRole.technician)
    target.api4com_extension = "3001"
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{target.id}/anonymize")

    assert resp.status_code == 200
    assert target.api4com_extension is None, "o ramal continuou preso à conta anonimizada"


@pytest.mark.asyncio
async def test_apos_anonimizar_o_ramal_pode_ser_reatribuido(patch_redis):
    """A prova AUTORITATIVA de que o ramal fica livre é a de Postgres real —
    é o índice único quem decide, não esta função. Aqui confere-se só que o
    CAMINHO de código que a rota de edição usa (`_guarda_de_ramal_unico`)
    concorda: sem ninguém ocupando o ramal no banco, ele não acusa conflito
    para um OUTRO usuário que peça o mesmo número.
    """
    from app.routers.users import _guarda_de_ramal_unico

    outro_id = uuid.uuid4()
    resultado = MagicMock()
    resultado.scalar_one_or_none.return_value = None  # ninguém mais tem "3001"
    db = AsyncMock()
    db.execute = AsyncMock(return_value=resultado)

    # Não pode levantar HTTPException 409 — é a ausência de exceção que se
    # confere; não há o que "assert" além de ela não subir.
    await _guarda_de_ramal_unico(db, "3001", outro_id)


@pytest.mark.asyncio
async def test_anonimizar_continua_limpando_os_demais_campos(patch_redis):
    """A Correção 2 acrescenta `api4com_extension` à limpeza — não troca o
    que já era limpo. Confere os oito campos de uma vez, no mesmo alvo."""
    target = _user(UserRole.technician)
    target.name = "Nome Real"
    target.email = "real@empresa.com"
    target.phone = "+5581999999999"
    target.department = "Suporte"
    target.avatar_url = "https://exemplo.com/foto.png"
    target.lgpd_consent = True
    target.lgpd_consent_at = "2026-01-01T00:00:00Z"
    target.api4com_extension = "3001"
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(target)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{target.id}/anonymize")

    assert resp.status_code == 200
    assert target.name.startswith("Usuário Anonimizado")
    assert target.email.startswith("anon_") and target.email.endswith("@anonymized.invalid")
    assert target.phone is None
    assert target.department is None
    assert target.avatar_url is None
    assert target.lgpd_consent is False
    assert target.lgpd_consent_at is None
    assert target.api4com_extension is None
    assert target.status is UserStatus.anonymized


# DELETE /users/{id} — success (no tickets)


@pytest.mark.asyncio
async def test_delete_user_success(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    # First execute: returns user; second: count = 0 tickets
    app.dependency_overrides[get_db] = _db_two_step(target, count_value=0)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")
    assert resp.status_code == 204


# DELETE /users/{id} — cannot delete self


@pytest.mark.asyncio
async def test_delete_self_blocked(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(_ADMIN)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{_ADMIN.id}")
    assert resp.status_code == 400


# DELETE /users/{id} — user has tickets → 409


@pytest.mark.asyncio
async def test_delete_user_has_tickets(patch_redis):
    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    # First execute: returns user; second: count = 3 tickets
    app.dependency_overrides[get_db] = _db_two_step(target, count_value=3)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")
    assert resp.status_code == 409


# PATCH /users/me/onboarding — CNPJ e CEP obrigatórios


def _onboarding_body(**overrides):
    body = {
        "company_name": "Health & Safety LTDA",
        "cnpj": "08.857.492/0001-48",
        "company_cep": "50070-000",
        "company_address": "Rua Viscondessa do Livramento, 54",
        "company_city": "Recife",
        "company_state": "PE",
    }
    body.update(overrides)
    return body


def _override_client(user):
    from app.core.security import get_current_user

    async def _current():
        return user

    app.dependency_overrides[get_current_user] = _current


@pytest.mark.asyncio
async def test_onboarding_completo_salva_dados(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch("/api/v1/users/me/onboarding", json=_onboarding_body())

    assert resp.status_code == 200
    # A máscara é removida antes de gravar
    assert client_user.cnpj == "08857492000148"
    assert client_user.company_cep == "50070000"


@pytest.mark.asyncio
async def test_onboarding_de_cliente_sem_empresa_avisa_a_equipe_pelo_sino(patch_redis):
    """
    Cliente sem empresa vinculada vira solicitação em Grupos, e a equipe é
    avisada na hora, só pelo sino: sem `settings` não sai e-mail nenhum.
    """
    from app.core.database import get_db
    from app.models.models import NotificationType

    client_user = _user(UserRole.client)
    client_user.company_id = None
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)
    equipe = [_user(UserRole.admin), _user(UserRole.technician)]

    with (
        patch("app.routers.users.audiencia_operacional", AsyncMock(return_value=equipe)),
        patch("app.routers.users.notifica_audiencia", AsyncMock()) as notifica,
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await c.patch("/api/v1/users/me/onboarding", json=_onboarding_body())

    assert resp.status_code == 200
    notifica.assert_awaited_once()
    args, kwargs = notifica.await_args
    assert args[1] == equipe
    assert args[2] == NotificationType.system
    assert "Health & Safety LTDA" in args[4]
    assert kwargs["data"] == {"rota": "/grupos?solicitacoes=1"}
    assert "settings" not in kwargs, "sem settings: só sino, nunca e-mail"


@pytest.mark.asyncio
async def test_onboarding_de_cliente_ja_vinculado_nao_avisa_ninguem(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    client_user.company_id = uuid.uuid4()
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    with patch("app.routers.users.notifica_audiencia", AsyncMock()) as notifica:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await c.patch("/api/v1/users/me/onboarding", json=_onboarding_body())

    assert resp.status_code == 200
    notifica.assert_not_awaited()


@pytest.mark.asyncio
async def test_onboarding_sem_cnpj_e_rejeitado(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    body = _onboarding_body()
    body.pop("cnpj")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch("/api/v1/users/me/onboarding", json=body)

    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_onboarding_sem_cep_e_rejeitado(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    body = _onboarding_body()
    body.pop("company_cep")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch("/api/v1/users/me/onboarding", json=body)

    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_onboarding_com_cnpj_incompleto_e_rejeitado(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch("/api/v1/users/me/onboarding", json=_onboarding_body(cnpj="123"))

    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_onboarding_com_cep_incompleto_e_rejeitado(patch_redis):
    from app.core.database import get_db

    client_user = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(client_user)
    _override_client(client_user)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            "/api/v1/users/me/onboarding", json=_onboarding_body(company_cep="5007")
        )

    assert resp.status_code == 422


# ═══════════════════════════════════════════════════════════════
# BCRYPT FORA DO EVENT LOOP
# ═══════════════════════════════════════════════════════════════
#
# hash_password e verify_password são síncronos e custam ~250 ms cada. Rodando
# direto no endpoint async, travam o event loop e com ele todas as requisições
# em voo. Os testes comparam a thread do bcrypt com a do event loop — medir
# tempo seria instável.


@pytest.mark.asyncio
async def test_create_user_hashes_password_off_the_event_loop(patch_redis):
    from app.core.database import get_db
    from app.core.security import get_current_user
    from tests.conftest import EspiaDeThread

    app.dependency_overrides[get_db] = _simple_db(None)  # e-mail livre

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    espia = EspiaDeThread(retorno="hash-falso")
    thread_do_loop = threading.get_ident()

    with patch("app.routers.users.hash_password", new=espia):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await c.post(
                "/api/v1/users",
                json={
                    "name": "New Client",
                    "email": "newclient@test.com",
                    "password": "Secret1234",
                    "role": "client",
                    # Cliente ativo precisa de telefone — ver
                    # tests/test_telefone.py. O que se mede aqui é a thread
                    # em que o bcrypt roda.
                    "phone": "(81) 99999-9999",
                    "lgpd_consent": True,
                },
            )

    assert resp.status_code == 201, resp.text
    assert espia.rodou_fora_da_thread(
        thread_do_loop
    ), "o hash da senha rodou na thread do event loop — cada cadastro trava a API"


@pytest.mark.asyncio
async def test_change_password_runs_bcrypt_off_the_event_loop(patch_redis):
    """Troca de senha faz duas operações de bcrypt: conferir a atual e hashear a nova."""
    from app.core.database import get_db
    from app.core.security import get_current_user
    from tests.conftest import EspiaDeThread

    alvo = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(alvo)

    async def _actor():
        return alvo

    app.dependency_overrides[get_current_user] = _actor

    espia_verify = EspiaDeThread(retorno=True)
    espia_hash = EspiaDeThread(retorno="hash-novo")
    thread_do_loop = threading.get_ident()

    with (
        patch("app.routers.users.verify_password", new=espia_verify),
        patch("app.routers.users.hash_password", new=espia_hash),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await c.post(
                "/api/v1/users/me/change-password",
                json={"current_password": "Secret1234", "new_password": "NovaSenha1"},
            )

    assert resp.status_code == 204, resp.text
    assert espia_verify.rodou_fora_da_thread(thread_do_loop), "verify_password no event loop"
    assert espia_hash.rodou_fora_da_thread(thread_do_loop), "hash_password no event loop"


@pytest.mark.asyncio
async def test_change_password_audita_com_ip_e_navegador(patch_redis):
    """A troca de senha pelo perfil deixa o mesmo rastro da redefinição por e-mail.

    A seção 6 da Política de Privacidade (versão C4) promete que, "nos eventos
    de autenticação e de conta — como cadastro, login, logout e troca de
    senha —", ficam gravados o IP e o navegador. A redefinição por e-mail
    (`auth.py`) já gravava; a troca pelo perfil gravava um `update` genérico,
    sem nenhum dos dois.
    """
    from app.core.database import get_db
    from app.core.security import get_current_user
    from app.models.models import AuditAction, AuditLog

    alvo = _user(UserRole.client)
    gerador = _simple_db(alvo)
    sessao = await gerador().__anext__()

    async def _db():
        yield sessao

    app.dependency_overrides[get_db] = _db

    async def _actor():
        return alvo

    app.dependency_overrides[get_current_user] = _actor

    with (
        patch("app.routers.users.verify_password", return_value=True),
        patch("app.routers.users.hash_password", return_value="hash-novo"),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await c.post(
                "/api/v1/users/me/change-password",
                json={"current_password": "Secret1234", "new_password": "NovaSenha1"},
                headers={"User-Agent": "Navegador-de-Teste/1.0"},
            )

    assert resp.status_code == 204, resp.text
    registros = [
        chamada.args[0]
        for chamada in sessao.add.call_args_list
        if isinstance(chamada.args[0], AuditLog)
    ]
    assert len(registros) == 1
    registro = registros[0]
    assert registro.action == AuditAction.password_change
    assert registro.user_id == alvo.id
    assert registro.entity_id == alvo.id
    assert registro.user_agent == "Navegador-de-Teste/1.0"
    # O ASGITransport do httpx apresenta o cliente como 127.0.0.1.
    assert registro.ip_address == "127.0.0.1"


# ═══════════════════════════════════════════════════════════════
# DELETE /users/{id} — a guarda precisa cobrir o que o banco recusa
# ═══════════════════════════════════════════════════════════════


def _db_contagens(user, *contagens, erro_no_delete=None):
    """Sessão que devolve o usuário e depois uma sequência de COUNTs."""
    valores = iter(contagens)

    async def _execute(*args, **kwargs):
        result = MagicMock()
        if args and _e_trava_do_quadro_de_admins(args[0]):
            return result
        if not hasattr(_execute, "_deu_usuario"):
            _execute._deu_usuario = True
            result.scalar_one_or_none.return_value = user
            result.scalar_one.return_value = 1
            return result
        result.scalar_one_or_none.return_value = None
        result.scalar_one.return_value = next(valores, 0)
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.delete = AsyncMock()
    if erro_no_delete is not None:
        session.commit = AsyncMock(side_effect=erro_no_delete)
    return session


def _override(session):
    async def _gen():
        yield session

    return _gen


@pytest.mark.asyncio
async def test_delete_bloqueia_tecnico_com_chamados_atribuidos(patch_redis):
    """
    A guarda contava só Ticket.creator_id. Um técnico que nunca abriu chamado,
    mas tem dez atribuídos, passava pela verificação e ia bater na FK — que não
    tem ondelete. Sem except, isso vira 500, e um 500 num DELETE não diz ao
    admin o que fazer.
    """
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    # criador: 0 chamados; atribuído: 3
    app.dependency_overrides[get_db] = _override(_db_contagens(target, 0, 3))

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")

    assert resp.status_code == 409
    detalhe = resp.json()["detail"]
    assert "anonimiz" in detalhe.lower(), f"a mensagem não diz o que fazer: {detalhe}"


@pytest.mark.asyncio
async def test_delete_devolve_409_legivel_quando_o_banco_recusa(patch_redis):
    """
    Rede de segurança: mesmo que a contagem não cubra alguma referência nova,
    o IntegrityError precisa virar 409 explicado, não 500.
    """
    from sqlalchemy.exc import IntegrityError

    target = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    erro = IntegrityError("DELETE", {}, Exception("violates foreign key constraint"))
    app.dependency_overrides[get_db] = _override(
        _db_contagens(target, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, erro_no_delete=erro)
    )

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")

    assert resp.status_code == 409
    assert "anonimiz" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_delete_diz_quantos_e_de_que_tipo(patch_redis):
    """A mensagem tem de servir para agir, não só para recusar."""
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _override(_db_contagens(target, 2, 0, 0, 0, 0, 0, 0, 5))

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")

    assert resp.status_code == 409
    detalhe = resp.json()["detail"]
    assert "2" in detalhe and "5" in detalhe, f"não diz quantos: {detalhe}"


# DELETE /users/{id} — as duas referências que faltavam na pré-checagem
#
# `library_files` (10/09/2026) e `ticket_sla_extensions` (23/09/2026) nasceram
# DEPOIS de `_REFERENCIAS_QUE_BLOQUEIAM` (25/08/2026) e nunca entraram na
# lista. O `except IntegrityError` cobria o caso — 409 genérico, não 500 —,
# mas sem dizer QUANTAS linhas nem de QUE tipo. Estes dois provam a contagem
# explícita nova, no mesmo padrão dos onze itens antigos: os zeros que vêm
# ANTES na tupla continuam zero, e é o valor na posição das duas novas
# entradas que aparece na mensagem.


def test_a_pre_checagem_usa_as_colunas_certas():
    """Guarda estrutural: confere a IDENTIDADE da coluna, não só a contagem.

    Um teste que só provasse "409 quando o count é 4" passaria mesmo se a
    entrada apontasse para outra coluna do mesmo modelo — o mock de
    `_db_contagens` não sabe qual coluna a query real usaria, então mutar
    `LibraryFile.uploaded_by` para `LibraryFile.id` na tupla não derrubaria
    nenhum teste puramente mockado. Foi achado por mutação, não por revisão.
    """
    from app.models.models import LibraryFile, TicketSlaExtension
    from app.routers.users import _REFERENCIAS_QUE_BLOQUEIAM

    mapa = {modelo: coluna for _, modelo, coluna in _REFERENCIAS_QUE_BLOQUEIAM}
    assert mapa[LibraryFile] is LibraryFile.uploaded_by
    assert mapa[TicketSlaExtension] is TicketSlaExtension.user_id


@pytest.mark.asyncio
async def test_delete_bloqueia_por_arquivo_da_biblioteca(patch_redis):
    """`library_files.uploaded_by` — a Biblioteca de Arquivos, sem `ondelete`."""
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    # 11 zeros para as referências antigas, 4 para `library_files`, 0 para
    # `ticket_sla_extensions` — a ordem é a de `_REFERENCIAS_QUE_BLOQUEIAM`.
    app.dependency_overrides[get_db] = _override(
        _db_contagens(target, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0)
    )

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")

    assert resp.status_code == 409
    detalhe = resp.json()["detail"]
    assert "4" in detalhe and "biblioteca" in detalhe.lower(), f"não aponta a biblioteca: {detalhe}"


@pytest.mark.asyncio
async def test_delete_bloqueia_por_extensao_de_sla(patch_redis):
    """`ticket_sla_extensions.user_id` — quem concedeu uma prorrogação, sem `ondelete`."""
    target = _user(UserRole.technician)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _override(
        _db_contagens(target, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7)
    )

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/users/{target.id}")

    assert resp.status_code == 409
    detalhe = resp.json()["detail"]
    assert "7" in detalhe and "sla" in detalhe.lower(), f"não aponta a extensão de SLA: {detalhe}"


@pytest.mark.asyncio
async def test_lista_de_tecnicos_nao_mente_o_limit(patch_redis):
    """
    A resposta trazia limit=100, offset=0 fixos sobre uma query SEM limit.
    Com mais de 100 técnicos, o cliente leria "100 de N" e concluiria que há
    outra página — que não existe, porque a rota devolve tudo.
    """
    from app.core.database import get_db
    from app.core.security import get_current_user

    tecnicos = [_user(UserRole.technician) for _ in range(3)]

    async def _execute(*args, **kwargs):
        result = MagicMock()
        result.scalars.return_value.all.return_value = tecnicos
        return result

    session = AsyncMock()
    session.execute = _execute

    async def _gen():
        yield session

    app.dependency_overrides[get_db] = _gen

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/users/technicians")

    assert resp.status_code == 200
    corpo = resp.json()
    assert corpo["total"] == 3
    assert corpo["offset"] == 0
    assert corpo["limit"] == 3, "limit precisa refletir o que a resposta traz"
    assert (
        corpo["offset"] + len(corpo["items"]) >= corpo["total"]
    ), "não pode sugerir próxima página"


# ═══════════════════════════════════════════════════════════════
# Anonimizar admin é privilégio de admin
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_tecnico_nao_anonimiza_admin(patch_redis):
    """
    Anonimizar é o único dos quatro que NÃO tem volta: reescreve nome e e-mail
    e não há caminho de desfazer. Editar e desativar são reversíveis e fazem
    parte do dia a dia de uma equipe pequena; excluir já é barrado pelas FKs.

    Sem técnico externo na empresa, o que sobra é o clique errado e a conta
    comprometida — e não há MFA no sistema.
    """
    alvo = _user(UserRole.admin)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(alvo)

    async def _tecnico():
        return _TECH

    app.dependency_overrides[get_current_user] = _tecnico

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{alvo.id}/anonymize")

    assert resp.status_code == 403
    assert alvo.status is not UserStatus.anonymized, "o alvo não pode ter sido tocado"


@pytest.mark.asyncio
async def test_tecnico_continua_anonimizando_cliente(patch_redis):
    """Não-regressão: este é o uso legítimo e mais comum do endpoint (LGPD)."""
    alvo = _user(UserRole.client)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(alvo)

    async def _tecnico():
        return _TECH

    app.dependency_overrides[get_current_user] = _tecnico

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{alvo.id}/anonymize")

    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_admin_anonimiza_admin(patch_redis):
    """A guarda é de papel, não de identidade: outro admin continua podendo."""
    alvo = _user(UserRole.admin)
    from app.core.database import get_db
    from app.core.security import get_current_user

    app.dependency_overrides[get_db] = _simple_db(alvo)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(f"/api/v1/users/{alvo.id}/anonymize")

    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_admin_desliga_a_ia_para_um_cliente(patch_redis):
    """
    Há empresa que não quer robô.

    A alternativa — pedir ao atendente para lembrar de calar a IA em cada
    chamado daquele cliente — não é alternativa.
    """
    from app.core.database import get_db
    from app.core.security import get_current_user

    cliente = _user(UserRole.client)
    cliente.ai_enabled = True

    app.dependency_overrides[get_db] = _simple_db(cliente)

    async def _admin():
        return _ADMIN

    app.dependency_overrides[get_current_user] = _admin

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/users/{cliente.id}/ai", json={"enabled": False})

    assert resp.status_code == 200, resp.text
    assert cliente.ai_enabled is False


@pytest.mark.asyncio
async def test_cliente_nao_desliga_a_ia_de_outro(patch_redis):
    """Perfil cliente não mexe em preferência de ninguém."""
    from app.core.database import get_db
    from app.core.security import get_current_user

    alvo = _user(UserRole.client)
    app.dependency_overrides[get_db] = _simple_db(alvo)

    async def _cliente():
        return _user(UserRole.client)

    app.dependency_overrides[get_current_user] = _cliente

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/users/{alvo.id}/ai", json={"enabled": False})

    assert resp.status_code == 403
