"""
Os números da Helô pública (`scripts/numeros_da_helo_publica.py`), contra
PostgreSQL de verdade.

O script só lê. Os números são o que diz se a Helô pública está resolvendo ou
só empurrando para o chamado, e a lista "fora da base" é o que falta nos
manuais da Base de Conhecimento.
"""

import asyncio
import shutil
import uuid
from contextlib import suppress
from datetime import UTC, datetime, timedelta

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models.models import Base, HeloPublicaConversa, HeloPublicaMensagem
from app.services.helo_publica_regras import (
    DESFECHO_CHAMADO,
    DESFECHO_RESOLVIDA,
    DESFECHO_SEM_FIM,
    MOTIVO_CERTIFICADO,
    MOTIVO_FORA_DA_BASE,
    MOTIVO_MODELO_ESCALOU,
    MOTIVO_PEDIU_PESSOA,
    MOTIVO_SEM_FIM,
    MOTIVO_SEM_MOTIVO,
)
from scripts.numeros_da_helo_publica import numeros
from tests.test_dashboard_postgres import _sobe_postgres

# 24/12/2026 15:00 em São Paulo.
_AGORA = datetime(2026, 12, 24, 18, 0, tzinfo=UTC)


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
        with suppress(Exception):
            servidor.cleanup()
        shutil.rmtree(pasta, ignore_errors=True)


@pytest_asyncio.fixture
async def db(url_do_banco):
    """Sessão numa transação revertida no fim — isolamento por teste."""
    motor = create_async_engine(url_do_banco)
    async with motor.connect() as conn:
        transacao = await conn.begin()
        async with async_sessionmaker(bind=conn, expire_on_commit=False)() as sessao:
            yield sessao
        await transacao.rollback()
    await motor.dispose()


async def _conversa(db, *, iniciada, desfecho=None, motivo=None, aparelho=None, falas=()):
    """`falas`: (autor, via, conteúdo, criada_em)."""
    c = HeloPublicaConversa(
        id=uuid.uuid4(),
        iniciada_em=iniciada,
        ultima_mensagem_em=iniciada + timedelta(minutes=1),
        aparelho=aparelho,
        desfecho=desfecho,
        motivo=motivo,
        trocas=0,
        encerrada_em=iniciada + timedelta(minutes=1) if desfecho else None,
    )
    db.add(c)
    await db.flush()
    for autor, via, conteudo, criada_em in falas:
        db.add(
            HeloPublicaMensagem(
                conversa_id=c.id, autor=autor, via=via, conteudo=conteudo, criada_em=criada_em
            )
        )
    await db.flush()
    return c


@pytest.mark.asyncio
async def test_numeros_conta_por_desfecho_e_motivo(db):
    ontem = _AGORA - timedelta(days=1)
    await _conversa(db, iniciada=ontem, desfecho=DESFECHO_RESOLVIDA, motivo=MOTIVO_CERTIFICADO)
    await _conversa(db, iniciada=ontem, desfecho=DESFECHO_RESOLVIDA, motivo=MOTIVO_CERTIFICADO)
    await _conversa(
        db, iniciada=ontem, desfecho=DESFECHO_CHAMADO, motivo=MOTIVO_PEDIU_PESSOA, aparelho="titan"
    )
    await _conversa(
        db, iniciada=ontem, desfecho=DESFECHO_SEM_FIM, motivo=MOTIVO_SEM_FIM, aparelho="titan"
    )
    await _conversa(db, iniciada=_AGORA - timedelta(minutes=5), aparelho="phoebus")
    # Fora da janela de 30 dias: não entra em conta nenhuma.
    await _conversa(
        db,
        iniciada=_AGORA - timedelta(days=31),
        desfecho=DESFECHO_RESOLVIDA,
        motivo=MOTIVO_CERTIFICADO,
    )

    n = await numeros(db, agora=_AGORA, dias=30)

    assert n["conversas"] == 5
    assert n["por_desfecho"] == {
        DESFECHO_RESOLVIDA: 2,
        DESFECHO_CHAMADO: 1,
        DESFECHO_SEM_FIM: 1,
        "em andamento": 1,
    }
    assert n["por_motivo"] == {
        MOTIVO_CERTIFICADO: 2,
        MOTIVO_PEDIU_PESSOA: 1,
        MOTIVO_SEM_FIM: 1,
        "em andamento": 1,
    }
    assert n["por_aparelho"] == {"titan": 2, "phoebus": 1, "nenhum": 2}
    assert "fora_da_base" not in n


@pytest.mark.asyncio
async def test_respostas_da_ia_contam_pelo_dia_de_sao_paulo(db):
    # 01:00 UTC do dia 24 ainda é 22:00 do dia 23 em São Paulo.
    noite_de_23 = datetime(2026, 12, 24, 1, 0, tzinfo=UTC)
    tarde_de_24 = datetime(2026, 12, 24, 17, 0, tzinfo=UTC)
    await _conversa(
        db,
        iniciada=noite_de_23 - timedelta(minutes=1),
        aparelho="titan",
        falas=[
            ("pessoa", "texto", "como ligo", noite_de_23),
            ("helo", "ia", "assim", noite_de_23),
            ("helo", "pronta", "não sei", noite_de_23),
            ("helo", "ia", "assim", tarde_de_24),
            ("helo", "ia", "e assim", tarde_de_24),
        ],
    )

    n = await numeros(db, agora=_AGORA, dias=30)

    assert n["ia_por_dia"] == {"2026-12-23": 1, "2026-12-24": 2}


@pytest.mark.asyncio
async def test_fora_da_base_lista_a_pergunta_escrita_com_aparelho_e_data(db):
    quando = datetime(2026, 12, 22, 15, 0, tzinfo=UTC)
    await _conversa(
        db,
        iniciada=quando,
        desfecho=DESFECHO_CHAMADO,
        motivo=MOTIVO_FORA_DA_BASE,
        aparelho="titan",
        falas=[
            # A pergunta veio antes do aparelho; o toque no botão não é ela.
            ("pessoa", "texto", "o titan imprime o resultado?", quando),
            ("helo", "pronta", "Qual é o seu aparelho?", quando + timedelta(seconds=1)),
            ("pessoa", "botao", "Titan", quando + timedelta(seconds=20)),
            ("helo", "pronta", "não consigo", quando + timedelta(seconds=21)),
        ],
    )
    await _conversa(
        db,
        iniciada=quando,
        desfecho=DESFECHO_CHAMADO,
        motivo=MOTIVO_PEDIU_PESSOA,
        aparelho="titan",
        falas=[("pessoa", "texto", "quero falar com alguém", quando)],
    )

    n = await numeros(db, agora=_AGORA, dias=30, fora_da_base=True)

    assert n["fora_da_base"] == [
        {
            "aparelho": "titan",
            "data": "2026-12-22",
            "pergunta": "o titan imprime o resultado?",
            "motivo": MOTIVO_FORA_DA_BASE,
        }
    ]


@pytest.mark.asyncio
async def test_motivos_livres_do_modelo_contam_numa_linha_so(db):
    """Cada ESCALAR: do modelo tem um texto; a contagem não pode virar uma linha por frase."""
    ontem = _AGORA - timedelta(days=1)
    for motivo in (
        "a pessoa disse que o aparelho caiu",
        "a base não fala de impressão",
        MOTIVO_SEM_MOTIVO,
        MOTIVO_FORA_DA_BASE,
    ):
        await _conversa(db, iniciada=ontem, desfecho=DESFECHO_CHAMADO, motivo=motivo)

    n = await numeros(db, agora=_AGORA, dias=30)

    assert n["por_motivo"] == {
        MOTIVO_MODELO_ESCALOU: 2,
        MOTIVO_SEM_MOTIVO: 1,
        MOTIVO_FORA_DA_BASE: 1,
    }


@pytest.mark.asyncio
async def test_fora_da_base_lista_tambem_o_que_o_modelo_escalou_com_o_motivo_dele(db):
    quando = datetime(2026, 12, 22, 15, 0, tzinfo=UTC)
    await _conversa(
        db,
        iniciada=quando,
        desfecho=DESFECHO_CHAMADO,
        motivo="a base não fala de impressão",
        aparelho="titan",
        falas=[("pessoa", "texto", "o titan imprime?", quando)],
    )
    await _conversa(
        db,
        iniciada=quando,
        desfecho=DESFECHO_CHAMADO,
        motivo=MOTIVO_SEM_MOTIVO,
        aparelho="mercury",
        falas=[("pessoa", "texto", "o mercury tem bluetooth?", quando)],
    )
    await _conversa(
        db,
        iniciada=quando,
        desfecho=DESFECHO_CHAMADO,
        motivo=MOTIVO_PEDIU_PESSOA,
        aparelho="titan",
        falas=[("pessoa", "texto", "quero falar com alguém", quando)],
    )

    n = await numeros(db, agora=_AGORA, dias=30, fora_da_base=True)

    assert sorted(n["fora_da_base"], key=lambda item: item["pergunta"]) == [
        {
            "aparelho": "mercury",
            "data": "2026-12-22",
            "pergunta": "o mercury tem bluetooth?",
            "motivo": MOTIVO_SEM_MOTIVO,
        },
        {
            "aparelho": "titan",
            "data": "2026-12-22",
            "pergunta": "o titan imprime?",
            "motivo": "a base não fala de impressão",
        },
    ]
