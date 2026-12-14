"""
Pausa longa do SLA contra PostgreSQL de verdade (TICKET-CLOSE-01).

`sla_total_paused_ms` guarda a pausa acumulada em MILISSEGUNDOS. Enquanto a
coluna era INTEGER, retomar um chamado que passou mais de 24 d 20 h 31 min
pausado estourava o tipo: o UPDATE era recusado (`value out of int32 range`),
tudo voltava atrás e o chamado não podia ser concluído, retomado nem atribuído.

Por que contra banco de verdade
-------------------------------
O estouro é do BANCO (o codec do asyncpg recusa o valor para um parâmetro
INTEGER). Uma sessão simulada aceita qualquer `int` do Python, e por isso a
suíte nunca viu o defeito. Aqui o schema vem do `Base.metadata`, e as rotas são
chamadas por HTTP com uma sessão que COMITA de verdade. Assim, "nada foi
gravado" e "foi gravado exatamente isto" são lidos do banco, numa conexão
separada.
"""

import asyncio
import shutil
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.models.models import (
    AuditLog,
    Base,
    Notification,
    Ticket,
    TicketCategory,
    TicketHistory,
    TicketPriority,
    TicketStatus,
    User,
    UserRole,
    UserStatus,
)
from app.utils.sla import resume_sla
from tests.test_dashboard_postgres import _sobe_postgres

INT32_MAX = 2_147_483_647
DIA_MS = 86_400_000
_AGORA = datetime.now(UTC)


class _FakeRedis:
    async def get(self, k):
        return None

    async def exists(self, k):
        return 0


async def _get_redis():
    return _FakeRedis()


@pytest.fixture(scope="module")
def url_do_banco():
    url, recurso = _sobe_postgres()
    if url is None:
        pytest.skip("sem PostgreSQL: defina TEST_POSTGRES_URL ou instale pgserver")

    async def _monta() -> None:
        motor = create_async_engine(url)
        async with motor.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await conn.run_sync(Base.metadata.create_all)
        await motor.dispose()

    asyncio.run(_monta())
    yield url

    if recurso is not None:
        servidor, pasta = recurso
        try:
            servidor.cleanup()
        except Exception:  # noqa: BLE001
            pass
        shutil.rmtree(pasta, ignore_errors=True)


# Este módulo COMITA (é o que ele prova), e com `TEST_POSTGRES_URL` o banco da
# suíte é um só: o que ficasse aqui entraria nas contagens e ordenações de
# outros módulos (`test_tickets_postgres` viu 15 chamados a mais). A limpeza
# tira SÓ o que este módulo criou — os ids registrados em `_cenario` — e o que
# as rotas gravaram apontando para eles, achado pelas chaves estrangeiras do
# próprio banco. Sem TRUNCATE: o banco compartilhado tem dado de outros módulos.
_CRIADOS: dict[str, set[uuid.UUID]] = {"tickets": set(), "users": set()}

_REFERENCIAS = text(
    "SELECT c.conrelid::regclass::text, a.attname"
    " FROM pg_constraint c"
    " JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)"
    " WHERE c.contype = 'f' AND c.confrelid = CAST(:alvo AS regclass)"
    " AND c.conrelid <> ALL (ARRAY['tickets'::regclass, 'users'::regclass])"
)


async def _remove_criados(motor) -> None:
    """Chamados antes de pessoas: `tickets` aponta para `users`."""
    async with motor.begin() as conn:
        for alvo in ("tickets", "users"):
            ids = list(_CRIADOS[alvo])
            if not ids:
                continue
            for tabela, coluna in (await conn.execute(_REFERENCIAS, {"alvo": alvo})).all():
                await conn.execute(
                    text(f'DELETE FROM {tabela} WHERE "{coluna}" = ANY(:ids)'), {"ids": ids}
                )
            if alvo == "tickets":
                # `audit_logs.entity_id` aponta para o chamado sem chave estrangeira.
                await conn.execute(
                    text("DELETE FROM audit_logs WHERE entity_id = ANY(:ids)"), {"ids": ids}
                )
            await conn.execute(text(f"DELETE FROM {alvo} WHERE id = ANY(:ids)"), {"ids": ids})
    for ids in _CRIADOS.values():
        ids.clear()


@pytest_asyncio.fixture
async def fabrica(url_do_banco):
    """Sessões que comitam de verdade: o rollback que se quer provar é o da rota."""
    motor = create_async_engine(url_do_banco, poolclass=NullPool)
    try:
        yield async_sessionmaker(motor, expire_on_commit=False)
    finally:
        try:
            await _remove_criados(motor)
        finally:
            await motor.dispose()


@pytest.fixture(autouse=True)
def _limpa_overrides():
    with patch("app.core.security.get_redis", new=_get_redis):
        yield
    app.dependency_overrides.clear()


# ── Dados sintéticos ──────────────────────────────────────────


def _usuario(papel: UserRole) -> User:
    return User(
        id=uuid.uuid4(),
        name=f"Pessoa {papel.value}",
        email=f"{uuid.uuid4().hex[:10]}@test.invalid",
        password="x",
        role=papel,
        status=UserStatus.active,
        phone="+5581999999999",
        lgpd_consent=True,
        email_verified=True,
        onboarding_completed=True,
        created_at=_AGORA,
        updated_at=_AGORA,
    )


async def _cenario(
    fabrica,
    *,
    status: TicketStatus,
    pausa_ms: int | None,
    acumulado_ms: int = 0,
    vencido: bool = True,
    agora: datetime | None = None,
):
    """Admin, cliente, técnico e um chamado pausado há `pausa_ms`."""
    agora = agora or datetime.now(UTC)
    admin, cliente, tecnico = (
        _usuario(UserRole.admin),
        _usuario(UserRole.client),
        _usuario(UserRole.technician),
    )
    criado = agora - timedelta(days=120)
    chamado = Ticket(
        id=uuid.uuid4(),
        protocol=f"HS-T{uuid.uuid4().hex[:10]}",
        title="Chamado sintético",
        description="sintético",
        status=status,
        priority=TicketPriority.medium,
        category=TicketCategory.general,
        creator_id=cliente.id,
        assignee_id=admin.id,
        created_at=criado,
        updated_at=criado,
        sla_response_due_at=criado + timedelta(hours=4),
        sla_first_response=criado + timedelta(hours=1),
        sla_resolve_due_at=(criado + timedelta(days=3)) if vencido else agora + timedelta(days=5),
        sla_paused_at=(agora - timedelta(milliseconds=pausa_ms)) if pausa_ms is not None else None,
        sla_total_paused_ms=acumulado_ms,
    )
    async with fabrica() as s:
        s.add_all([admin, cliente, tecnico])
        await s.flush()
        s.add(chamado)
        await s.commit()
    _CRIADOS["users"].update((admin.id, cliente.id, tecnico.id))
    _CRIADOS["tickets"].add(chamado.id)
    return admin, cliente, tecnico, chamado.id


async def _estado(fabrica, ticket_id, cliente_id) -> dict:
    """Lido numa sessão nova: o que o banco tem, não o que a rota achou."""
    async with fabrica() as s:
        t = (await s.execute(select(Ticket).where(Ticket.id == ticket_id))).scalar_one()
        conta = lambda modelo, cond: s.execute(  # noqa: E731
            select(func.count()).select_from(modelo).where(cond)
        )
        return {
            "status": t.status,
            "pausado": t.sla_paused_at is not None,
            "acumulado": t.sla_total_paused_ms,
            "nota": t.resolution_note,
            "justificativa": t.sla_breach_justification,
            "resolvido_em": t.resolved_at,
            "historico": (
                await conta(TicketHistory, TicketHistory.ticket_id == ticket_id)
            ).scalar_one(),
            "auditoria": (await conta(AuditLog, AuditLog.entity_id == ticket_id)).scalar_one(),
            "notificacoes": (
                await conta(Notification, Notification.user_id == cliente_id)
            ).scalar_one(),
        }


async def _chama(fabrica, ator: User, metodo: str, rota: str, corpo: dict):
    async def _sessao():
        async with fabrica() as s:
            yield s

    async def _ator():
        return ator

    app.dependency_overrides[get_db] = _sessao
    app.dependency_overrides[get_current_user] = _ator
    transporte = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transporte, base_url="http://test") as c:
        return await c.request(metodo, f"/api/v1{rota}", json=corpo)


def _faixa(pausa_ms: int, acumulado_ms: int, antes: datetime, depois: datetime) -> tuple[int, int]:
    """Acumulado esperado: a pausa cresce enquanto a requisição corre."""
    folga = int((depois - antes).total_seconds() * 1000) + 1
    return acumulado_ms + pausa_ms, acumulado_ms + pausa_ms + folga


# ── Limites numéricos: a retomada grava o valor EXATO ─────────


@pytest.mark.parametrize(
    "acumulado_ms, pausa_ms",
    [
        pytest.param(0, int(24.8 * DIA_MS), id="24,8 d"),
        pytest.param(0, INT32_MAX, id="exatamente 2.147.483.647 ms"),
        pytest.param(0, INT32_MAX + 1, id="1 ms acima do INTEGER"),
        pytest.param(0, 25 * DIA_MS, id="25 d"),
        pytest.param(0, 60 * DIA_MS, id="60 d"),
        pytest.param(12 * DIA_MS, 15 * DIA_MS, id="15 d em curso + 12 d acumulados"),
    ],
)
async def test_retomada_grava_acumulado_exato(fabrica, acumulado_ms, pausa_ms):
    agora = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
    _, _, _, tid = await _cenario(
        fabrica,
        status=TicketStatus.awaiting_client,
        pausa_ms=pausa_ms,
        acumulado_ms=acumulado_ms,
        agora=agora,
    )
    async with fabrica() as s:
        t = await s.get(Ticket, tid)
        resume_sla(t, agora)
        await s.commit()

    async with fabrica() as s:
        gravado = (
            await s.execute(
                text("SELECT sla_total_paused_ms FROM tickets WHERE id = :i"), {"i": tid}
            )
        ).scalar_one()
        pausado = (await s.get(Ticket, tid)).sla_paused_at
    assert gravado == acumulado_ms + pausa_ms
    assert pausado is None


async def test_pausas_sucessivas_somam_sem_perder_milissegundo(fabrica):
    """Três ciclos de pausa de 10 d cada: o acumulado passa do INTEGER no 3º."""
    inicio = datetime(2026, 9, 1, 12, 0, tzinfo=UTC)
    _, _, _, tid = await _cenario(fabrica, status=TicketStatus.in_progress, pausa_ms=None)
    for ciclo in range(3):
        pausa_em = inicio + timedelta(days=20 * ciclo)
        retoma_em = pausa_em + timedelta(days=10)
        async with fabrica() as s:
            t = await s.get(Ticket, tid)
            t.sla_paused_at = pausa_em
            resume_sla(t, retoma_em)
            await s.commit()

    async with fabrica() as s:
        assert (await s.get(Ticket, tid)).sla_total_paused_ms == 30 * DIA_MS
    assert 30 * DIA_MS > INT32_MAX


# ── Fluxos funcionais com pausa de 60 d ──────────────────────


async def test_concluir_em_aguardando_cliente_com_pausa_longa(fabrica):
    pausa = 60 * DIA_MS
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=pausa
    )
    antes = datetime.now(UTC)
    r = await _chama(
        fabrica,
        admin,
        "POST",
        f"/tickets/{tid}/resolve",
        {"resolution_note": "Solução aplicada", "sla_breach_justification": "Aguardou o cliente"},
    )
    depois = datetime.now(UTC)

    assert r.status_code == 200, r.text
    e = await _estado(fabrica, tid, cliente.id)
    minimo, maximo = _faixa(pausa, 0, antes, depois)
    assert minimo <= e["acumulado"] <= maximo
    assert e["acumulado"] > INT32_MAX
    assert e["status"] == TicketStatus.resolved
    assert e["pausado"] is False
    assert e["nota"] == "Solução aplicada"
    assert e["justificativa"] == "Aguardou o cliente"
    assert e["resolvido_em"] is not None
    # status + justificativa; uma auditoria; "resolvido" + pesquisa de satisfação
    assert (e["historico"], e["auditoria"], e["notificacoes"]) == (2, 1, 2)


async def test_concluir_em_aguardando_tecnico_com_pausa_longa(fabrica):
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_technical, pausa_ms=60 * DIA_MS
    )
    r = await _chama(
        fabrica,
        admin,
        "POST",
        f"/tickets/{tid}/resolve",
        {"resolution_note": "Feito", "sla_breach_justification": "Motivo"},
    )
    assert r.status_code == 200, r.text
    e = await _estado(fabrica, tid, cliente.id)
    assert e["status"] == TicketStatus.resolved and e["acumulado"] > INT32_MAX


@pytest.mark.parametrize(
    "corpo, esperado",
    [
        pytest.param({"status": "in_progress"}, TicketStatus.in_progress, id="retomar atendimento"),
        pytest.param(
            {"status": "resolved", "sla_breach_justification": "Motivo"},
            TicketStatus.resolved,
            id="alterar status para resolvido",
        ),
    ],
)
async def test_alterar_status_com_pausa_longa(fabrica, corpo, esperado):
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    r = await _chama(fabrica, admin, "PATCH", f"/tickets/{tid}/status", corpo)
    assert r.status_code == 200, r.text
    e = await _estado(fabrica, tid, cliente.id)
    assert e["status"] == esperado
    assert e["pausado"] is False
    assert e["acumulado"] > INT32_MAX
    assert e["auditoria"] == 1


async def test_atribuir_responsavel_com_pausa_longa(fabrica):
    """Atribuir leva a "em atendimento" e retoma a pausa (`_auto_transition`)."""
    admin, cliente, tecnico, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    r = await _chama(
        fabrica, admin, "PATCH", f"/tickets/{tid}/assign", {"assignee_id": str(tecnico.id)}
    )
    assert r.status_code == 200, r.text
    e = await _estado(fabrica, tid, cliente.id)
    assert e["status"] == TicketStatus.in_progress
    assert e["pausado"] is False
    assert e["acumulado"] > INT32_MAX


async def test_trocar_entre_aguardandos_nao_retoma_a_pausa(fabrica):
    """Controle: cliente → técnico é pausa → pausa; o relógio segue parado."""
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    r = await _chama(
        fabrica, admin, "PATCH", f"/tickets/{tid}/status", {"status": "awaiting_technical"}
    )
    assert r.status_code == 200, r.text
    e = await _estado(fabrica, tid, cliente.id)
    assert e["pausado"] is True and e["acumulado"] == 0


# ── Validação dos campos: comportamento atual preservado ─────


@pytest.mark.parametrize(
    "corpo, http",
    [
        pytest.param(
            {"resolution_note": "Nota", "sla_breach_justification": "Motivo"}, 200, id="validos"
        ),
        pytest.param({"resolution_note": ".", "sla_breach_justification": "."}, 200, id="so ponto"),
        pytest.param({"sla_breach_justification": "Motivo"}, 422, id="nota ausente"),
        pytest.param(
            {"resolution_note": "", "sla_breach_justification": "Motivo"}, 422, id="nota vazia"
        ),
        pytest.param(
            {"resolution_note": "   ", "sla_breach_justification": "Motivo"}, 422, id="nota espacos"
        ),
        pytest.param({"resolution_note": "Nota"}, 422, id="motivo ausente com SLA vencido"),
        pytest.param(
            {"resolution_note": "Nota", "sla_breach_justification": ""}, 422, id="motivo vazio"
        ),
        pytest.param(
            {"resolution_note": "Nota", "sla_breach_justification": "   "}, 422, id="motivo espacos"
        ),
    ],
)
async def test_validacao_da_conclusao_com_pausa_longa(fabrica, corpo, http):
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    antes = await _estado(fabrica, tid, cliente.id)
    r = await _chama(fabrica, admin, "POST", f"/tickets/{tid}/resolve", corpo)
    assert r.status_code == http, r.text
    depois = await _estado(fabrica, tid, cliente.id)
    if http == 200:
        assert depois["status"] == TicketStatus.resolved
        assert (depois["historico"], depois["auditoria"], depois["notificacoes"]) == (2, 1, 2)
    else:
        assert depois == antes


# ── Integridade: falha controlada desfaz tudo ────────────────


async def test_falha_controlada_na_notificacao_desfaz_a_conclusao(fabrica):
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    antes = await _estado(fabrica, tid, cliente.id)

    async def _quebra(*a, **k):
        raise RuntimeError("falha controlada de teste")

    with patch("app.routers.tickets.notify", new=_quebra):
        r = await _chama(
            fabrica,
            admin,
            "POST",
            f"/tickets/{tid}/resolve",
            {"resolution_note": "Nota", "sla_breach_justification": "Motivo"},
        )
    assert r.status_code == 500
    assert await _estado(fabrica, tid, cliente.id) == antes


async def test_concluir_duas_vezes_nao_duplica(fabrica):
    admin, cliente, _, tid = await _cenario(
        fabrica, status=TicketStatus.awaiting_client, pausa_ms=60 * DIA_MS
    )
    corpo = {"resolution_note": "Nota", "sla_breach_justification": "Motivo"}
    assert (
        await _chama(fabrica, admin, "POST", f"/tickets/{tid}/resolve", corpo)
    ).status_code == 200
    primeira = await _estado(fabrica, tid, cliente.id)
    assert (
        await _chama(fabrica, admin, "POST", f"/tickets/{tid}/resolve", corpo)
    ).status_code == 409
    assert await _estado(fabrica, tid, cliente.id) == primeira
