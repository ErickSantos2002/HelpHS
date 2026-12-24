"""
A limpeza periódica da Helô pública, contra PostgreSQL de verdade.

Duas regras do desenho de 23/12/2026:

- conversa sem mensagem há mais de 30 minutos foi largada: vira "sem fim",
  com a hora em que foi largada, e não a da limpeza;
- o TEXTO some depois de 12 meses (as mensagens e a pergunta que esperava o
  aparelho). A linha da conversa fica, com as datas e a marca, para os números.
"""

import asyncio
import shutil
import uuid
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models.models import Base, HeloPublicaConversa, HeloPublicaMensagem
from app.services import helo_publica_limpeza
from app.services import helo_publica_regras as regras
from app.services.helo_publica_limpeza import rodada
from app.services.helo_publica_regras import (
    DESFECHO_CHAMADO,
    DESFECHO_RESOLVIDA,
    DESFECHO_SEM_FIM,
    MOTIVO_MODELO_ESCALOU,
    MOTIVO_SEM_FIM,
)
from tests.test_dashboard_postgres import _sobe_postgres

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


async def _conversa(db, *, ultima, desfecho=None, pendente=None, mensagens=()):
    c = HeloPublicaConversa(
        id=uuid.uuid4(),
        iniciada_em=ultima - timedelta(minutes=2),
        ultima_mensagem_em=ultima,
        desfecho=desfecho,
        pergunta_pendente=pendente,
        trocas=0,
        encerrada_em=ultima if desfecho else None,
        motivo="como abrir chamado" if desfecho else None,
    )
    db.add(c)
    await db.flush()
    for criada_em in mensagens:
        db.add(
            HeloPublicaMensagem(
                conversa_id=c.id, autor="pessoa", via="texto", conteudo="oi", criada_em=criada_em
            )
        )
    await db.flush()
    return c


@pytest.mark.asyncio
async def test_conversa_parada_ha_31_minutos_vira_sem_fim_e_a_de_29_nao(db):
    parada = await _conversa(db, ultima=_AGORA - timedelta(minutes=31))
    viva = await _conversa(db, ultima=_AGORA - timedelta(minutes=29))

    contagem = await rodada(db, _AGORA)

    assert contagem["sem_fim"] == 1
    await db.refresh(parada)
    await db.refresh(viva)
    assert (parada.desfecho, parada.motivo) == (DESFECHO_SEM_FIM, MOTIVO_SEM_FIM)
    assert parada.encerrada_em == parada.ultima_mensagem_em + timedelta(minutes=30)
    assert (viva.desfecho, viva.encerrada_em) == (None, None)


@pytest.mark.asyncio
async def test_conversa_terminada_nao_vira_sem_fim(db):
    terminada = await _conversa(db, ultima=_AGORA - timedelta(hours=3), desfecho=DESFECHO_CHAMADO)

    contagem = await rodada(db, _AGORA)

    assert contagem["sem_fim"] == 0
    await db.refresh(terminada)
    assert terminada.desfecho == DESFECHO_CHAMADO
    assert terminada.motivo == "como abrir chamado"


@pytest.mark.asyncio
async def test_mensagem_de_366_dias_some_e_a_conversa_fica_com_datas_e_marca(db):
    velha = _AGORA - timedelta(days=366)
    recente = _AGORA - timedelta(days=364)
    antiga = await _conversa(
        db, ultima=velha, desfecho=DESFECHO_RESOLVIDA, mensagens=(velha, velha)
    )
    nova = await _conversa(db, ultima=recente, desfecho=DESFECHO_RESOLVIDA, mensagens=(recente,))

    contagem = await rodada(db, _AGORA)

    assert contagem["mensagens_apagadas"] == 2
    restantes = (await db.execute(select(HeloPublicaMensagem.conversa_id))).scalars().all()
    assert restantes == [nova.id]
    await db.refresh(antiga)
    assert (antiga.desfecho, antiga.ultima_mensagem_em) == (DESFECHO_RESOLVIDA, velha)
    assert antiga.iniciada_em is not None


@pytest.mark.asyncio
async def test_pergunta_pendente_antiga_e_apagada(db):
    velha = await _conversa(
        db,
        ultima=_AGORA - timedelta(days=366),
        desfecho=DESFECHO_SEM_FIM,
        pendente="o visor não acende",
    )
    recente = await _conversa(
        db,
        ultima=_AGORA - timedelta(days=10),
        desfecho=DESFECHO_SEM_FIM,
        pendente="o bocal não encaixa",
    )

    await rodada(db, _AGORA)

    await db.refresh(velha)
    await db.refresh(recente)
    assert velha.pergunta_pendente is None
    assert recente.pergunta_pendente == "o bocal não encaixa"


@pytest.mark.asyncio
async def test_motivo_escrito_pelo_modelo_vira_texto_fixo_depois_de_12_meses(db):
    """
    O motivo do ESCALAR: é texto livre do modelo e pode repetir o que a pessoa
    contou. Passados os 12 meses, só sobra o fato de que o modelo escalou.
    """
    livre = "a pessoa contou que o aparelho caiu no pátio"
    velha = await _conversa(db, ultima=_AGORA - timedelta(days=366), desfecho=DESFECHO_CHAMADO)
    velha_fixa = await _conversa(db, ultima=_AGORA - timedelta(days=366), desfecho=DESFECHO_CHAMADO)
    recente = await _conversa(db, ultima=_AGORA - timedelta(days=10), desfecho=DESFECHO_CHAMADO)
    velha.motivo = livre
    recente.motivo = livre
    await db.flush()

    await rodada(db, _AGORA)

    for c in (velha, velha_fixa, recente):
        await db.refresh(c)
    assert velha.motivo == MOTIVO_MODELO_ESCALOU
    assert velha_fixa.motivo == "como abrir chamado"
    assert recente.motivo == livre


def test_motivos_fixos_tem_todos_os_motivos_das_regras():
    """Motivo novo nas regras que ficar fora da lista seria trocado na limpeza."""
    constantes = {v for k, v in vars(regras).items() if k.startswith("MOTIVO_")}
    assert regras.MOTIVOS_FIXOS == constantes


@pytest.mark.asyncio
async def test_rodada_sem_nada_a_fazer(db):
    assert await rodada(db, _AGORA) == {"sem_fim": 0, "mensagens_apagadas": 0}


# ── O laço ────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_rodada_que_levanta_nao_mata_o_laco():
    """Sem o `except` em volta da rodada, uma exceção encerra a task e a limpeza
    para até o próximo restart — calada."""
    chamadas: list[int] = []
    segunda = asyncio.Event()

    async def _rodada_falsa():
        chamadas.append(len(chamadas))
        if len(chamadas) == 1:
            raise RuntimeError("banco respondeu bobagem no meio da rodada")
        segunda.set()

    settings = MagicMock(helo_publica_limpeza_intervalo_segundos=0)
    with (
        patch.object(helo_publica_limpeza, "_rodada_com_trava", new=_rodada_falsa),
        patch.object(helo_publica_limpeza, "get_settings", return_value=settings),
    ):
        tarefa = asyncio.create_task(helo_publica_limpeza.helo_publica_limpeza_loop())
        try:
            await asyncio.wait_for(segunda.wait(), timeout=5)
        finally:
            tarefa.cancel()
            with suppress(asyncio.CancelledError):
                await tarefa

    assert len(chamadas) >= 2


def test_intervalo_zero_desliga_a_limpeza():
    settings = MagicMock(helo_publica_limpeza_intervalo_segundos=0)
    with patch.object(helo_publica_limpeza, "get_settings", return_value=settings):
        assert helo_publica_limpeza.start_helo_publica_limpeza_worker() is None
