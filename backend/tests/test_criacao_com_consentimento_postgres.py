"""
Criar conta pela equipe (#2751) — contra PostgreSQL real.

O defeito
---------
`POST /users` com `lgpd_consent: true` respondia **500**
(`ForeignKeyViolationError lgpd_consents_user_id_fkey`). O router fazia
`db.add(user)` e logo depois `registra_aceite(...)`, que faz `db.add` de um
`LgpdConsent` apontando para o usuário, e só então o commit. Não há
`relationship` entre `User` e `LgpdConsent`, então o unit of work não sabe que
um depende do outro e pode inserir o aceite ANTES do usuário. A `UsersPage`
manda `lgpd_consent: true` SEMPRE, logo criar conta pela tela caía nisso.

A correção
----------
1. `await db.flush()` depois do `db.add(user)`, como no `register`: o usuário
   vai ao banco antes de qualquer linha que aponte para ele.
2. Opção B (decisão do Rickelme): a equipe não afirma consentimento pelo
   titular. A conta nasce sem consentimento e o `lgpd_consent` do corpo é
   ignorado; o titular concede pelo perfil.

O que estes testes prendem
--------------------------
- admin e técnico criam conta mesmo com `lgpd_consent: true` no corpo (o front
  publicado ainda manda): 201, usuário gravado sem consentimento, nenhum aceite,
  e a auditoria da criação;
- sem o campo, o mesmo resultado;
- falha depois do flush não deixa usuário pela metade: a transação é uma só;
- aceites históricos `criado_por_terceiro` não são tocados;
- controle: o cadastro público com consentimento segue 201 `auto_cadastro`.
"""

import asyncio
import shutil
import tempfile
import uuid
from datetime import UTC, datetime

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.models.models import (
    AuditAction,
    AuditLog,
    Base,
    LgpdConsent,
    User,
    UserRole,
    UserStatus,
)
from app.services import consentimento

_BANCO = "criacao_com_consentimento_testes"
_AGORA = datetime.now(UTC)


# ── Infraestrutura ────────────────────────────────────────────


def _url_do_servidor() -> tuple[str | None, object]:
    import os

    do_ambiente = os.environ.get("TEST_POSTGRES_URL")
    if do_ambiente:
        return do_ambiente.replace("postgresql://", "postgresql+asyncpg://"), None
    try:
        import pgserver
    except ImportError:
        return None, None
    pasta = tempfile.mkdtemp(prefix="helphs-testes-pg-")
    servidor = pgserver.get_server(pasta, cleanup_mode=None)
    url = servidor.get_uri(database="postgres")
    return url.replace("postgresql://", "postgresql+asyncpg://"), (servidor, pasta)


@pytest.fixture(scope="module")
def url_do_banco():
    """Banco PRÓPRIO, criado do zero para este módulo."""
    servidor_url, recurso = _url_do_servidor()
    if servidor_url is None:
        pytest.skip("sem PostgreSQL à mão")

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


@pytest_asyncio.fixture
async def fabrica(url_do_banco):
    motor = create_async_engine(url_do_banco, poolclass=NullPool)
    async with motor.begin() as conn:
        await conn.execute(text("TRUNCATE users, lgpd_consents, audit_logs CASCADE"))
    yield async_sessionmaker(motor, expire_on_commit=False)
    await motor.dispose()


async def _pessoa(fabrica, papel: UserRole) -> User:
    pessoa = User(
        id=uuid.uuid4(),
        name=f"Equipe {papel.value}",
        email=f"{uuid.uuid4().hex[:12]}@test.invalid",
        password="x",
        role=papel,
        status=UserStatus.active,
        lgpd_consent=True,
        email_verified=True,
        onboarding_completed=True,
        created_at=_AGORA,
        updated_at=_AGORA,
    )
    async with fabrica() as s:
        s.add(pessoa)
        await s.commit()
    return pessoa


@pytest_asyncio.fixture
async def http(fabrica):
    async def _get_db():
        async with fabrica() as s:
            yield s

    estado: dict = {}

    async def _get_current_user():
        return estado["ator"]

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _get_current_user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        c.estado = estado  # type: ignore[attr-defined]
        yield c
    app.dependency_overrides.clear()


def _corpo(**extra) -> dict:
    # Dados sintéticos. `.invalid` não serve aqui: o validador de e-mail recusa
    # domínio de uso especial, e o 422 esconderia o caso.
    return {
        "name": "Cliente Sintético",
        "email": f"{uuid.uuid4().hex[:12]}@exemplo.com",
        "password": "SenhaForte1",
        "role": "client",
        "phone": "+5511987654321",
        **extra,
    }


async def _usuario_por_email(fabrica, email: str) -> User | None:
    async with fabrica() as s:
        return (await s.execute(select(User).where(User.email == email))).scalar_one_or_none()


async def _aceites(fabrica) -> list[LgpdConsent]:
    async with fabrica() as s:
        return list((await s.execute(select(LgpdConsent))).scalars())


# ── Testes ────────────────────────────────────────────────────


async def _criacoes_auditadas(fabrica) -> int:
    async with fabrica() as s:
        return (
            await s.execute(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == AuditAction.create)
            )
        ).scalar_one()


@pytest.mark.asyncio
@pytest.mark.parametrize("papel", [UserRole.admin, UserRole.technician])
async def test_equipe_cria_conta_sem_afirmar_consentimento(http, fabrica, papel):
    """O front publicado manda `lgpd_consent: true` fixo: a conta sai, sem aceite."""
    ator = await _pessoa(fabrica, papel)
    http.estado["ator"] = ator
    corpo = _corpo(lgpd_consent=True)

    resp = await http.post("/api/v1/users", json=corpo)

    assert resp.status_code == 201, resp.text
    assert resp.json()["lgpd_consent"] is False

    criado = await _usuario_por_email(fabrica, corpo["email"])
    assert criado is not None
    assert criado.lgpd_consent is False
    assert criado.lgpd_consent_at is None
    assert await _aceites(fabrica) == []

    async with fabrica() as s:
        auditoria = (
            await s.execute(
                select(AuditLog).where(
                    AuditLog.action == AuditAction.create, AuditLog.entity_id == criado.id
                )
            )
        ).scalar_one()
    assert auditoria.user_id == ator.id


@pytest.mark.asyncio
async def test_sem_o_campo_tambem_nasce_sem_consentimento(http, fabrica):
    http.estado["ator"] = await _pessoa(fabrica, UserRole.admin)
    corpo = _corpo()

    resp = await http.post("/api/v1/users", json=corpo)

    assert resp.status_code == 201, resp.text
    criado = await _usuario_por_email(fabrica, corpo["email"])
    assert criado is not None
    assert criado.lgpd_consent is False
    assert criado.lgpd_consent_at is None
    assert await _aceites(fabrica) == []


@pytest.mark.asyncio
async def test_falha_depois_do_flush_nao_deixa_usuario_pela_metade(http, fabrica):
    """O flush grava o usuário cedo, mas na MESMA transação.

    Um ator que não existe no banco faz o INSERT da auditoria falhar (FK de
    `audit_logs.user_id`) no commit, DEPOIS do flush: o usuário precisa sumir junto.
    """
    fantasma = User(id=uuid.uuid4(), role=UserRole.admin, status=UserStatus.active)
    http.estado["ator"] = fantasma
    corpo = _corpo(lgpd_consent=True)

    with pytest.raises(IntegrityError):
        await http.post("/api/v1/users", json=corpo)

    assert await _usuario_por_email(fabrica, corpo["email"]) is None
    assert await _aceites(fabrica) == []
    assert await _criacoes_auditadas(fabrica) == 0


@pytest.mark.asyncio
async def test_aceite_historico_da_equipe_nao_e_tocado(http, fabrica):
    """Registros `criado_por_terceiro` de antes ficam como estão: nada os reescreve."""
    # Técnico: cliente ativo exigiria telefone, e o papel não importa aqui.
    antigo = await _pessoa(fabrica, UserRole.technician)
    async with fabrica() as s:
        consentimento.registra_aceite(
            s,
            user_id=antigo.id,
            origem=consentimento.ORIGEM_CRIADO_POR_TERCEIRO,
            ip=None,
            agora=_AGORA,
        )
        await s.commit()
    (antes,) = await _aceites(fabrica)
    http.estado["ator"] = await _pessoa(fabrica, UserRole.admin)

    resp = await http.post("/api/v1/users", json=_corpo(lgpd_consent=True))

    assert resp.status_code == 201, resp.text
    (depois,) = await _aceites(fabrica)
    assert depois.id == antes.id
    assert depois.user_id == antigo.id
    assert depois.origem == consentimento.ORIGEM_CRIADO_POR_TERCEIRO
    assert depois.revogado_em is None


@pytest.mark.asyncio
async def test_cadastro_publico_com_consentimento_continua_201(http, fabrica):
    """Controle: o titular que marca a caixa no cadastro público segue gravando o aceite.

    Prende os dois caminhos de criação de conta no mesmo banco real: a opção B
    vale para a equipe, não para o titular.
    """
    corpo = {k: v for k, v in _corpo(lgpd_consent=True).items() if k != "role"}

    resp = await http.post("/api/v1/auth/register", json=corpo)

    assert resp.status_code == 201, resp.text
    criado = await _usuario_por_email(fabrica, corpo["email"])
    assert criado is not None
    (aceite,) = await _aceites(fabrica)
    assert aceite.user_id == criado.id
    assert aceite.origem == consentimento.ORIGEM_AUTO_CADASTRO
