"""
A limpeza periódica da Helô pública.

Duas regras do desenho de 23/12/2026, numa rodada só:

1. **"Sem fim".** Conversa sem desfecho e sem mensagem há mais de
   `MINUTOS_SEM_FIM` foi largada: recebe a marca, com `encerrada_em` na hora em
   que foi largada (última mensagem + 30 min), e não na hora da limpeza. O
   motor faz o mesmo quando a pessoa volta depois do prazo; a limpeza pega as
   que nunca voltam.
2. **12 meses de guarda.** O TEXTO some depois de `DIAS_DE_GUARDA`: as
   mensagens e a pergunta que esperava o aparelho. O motivo escrito pelo
   modelo (texto livre da linha ESCALAR:) vira "o modelo escalou". A linha da
   conversa fica, com as datas, o aparelho e a marca, para os números.

O laço roda em todo worker, com trava no Redis (`SET NX EX`) para a rodada não
repetir — o molde de `helo_indexacao.py`.
"""

import asyncio
from datetime import UTC, datetime, timedelta

from loguru import logger
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.models import HeloPublicaConversa, HeloPublicaMensagem
from app.services.helo_publica_regras import (
    DESFECHO_SEM_FIM,
    MINUTOS_SEM_FIM,
    MOTIVO_MODELO_ESCALOU,
    MOTIVO_SEM_FIM,
    MOTIVOS_FIXOS,
)

__all__ = ["DIAS_DE_GUARDA", "MINUTOS_SEM_FIM", "rodada", "start_helo_publica_limpeza_worker"]

DIAS_DE_GUARDA = 365

_LOCK_KEY = "helo_publica_limpeza:lock"


async def rodada(db: AsyncSession, agora: datetime) -> dict[str, int]:
    """Uma rodada de limpeza. Dá commit e devolve quanto mexeu."""
    prazo = timedelta(minutes=MINUTOS_SEM_FIM)
    largadas = await db.execute(
        update(HeloPublicaConversa)
        .where(
            HeloPublicaConversa.desfecho.is_(None),
            HeloPublicaConversa.ultima_mensagem_em < agora - prazo,
        )
        .values(
            desfecho=DESFECHO_SEM_FIM,
            motivo=MOTIVO_SEM_FIM,
            encerrada_em=HeloPublicaConversa.ultima_mensagem_em + prazo,
        )
        .execution_options(synchronize_session=False)
    )

    limite = agora - timedelta(days=DIAS_DE_GUARDA)
    apagadas = await db.execute(
        delete(HeloPublicaMensagem)
        .where(HeloPublicaMensagem.criada_em < limite)
        .execution_options(synchronize_session=False)
    )
    await db.execute(
        update(HeloPublicaConversa)
        .where(
            HeloPublicaConversa.ultima_mensagem_em < limite,
            HeloPublicaConversa.pergunta_pendente.is_not(None),
        )
        .values(pergunta_pendente=None)
        .execution_options(synchronize_session=False)
    )
    await db.execute(
        update(HeloPublicaConversa)
        .where(
            HeloPublicaConversa.ultima_mensagem_em < limite,
            HeloPublicaConversa.motivo.is_not(None),
            HeloPublicaConversa.motivo.not_in(MOTIVOS_FIXOS),
        )
        .values(motivo=MOTIVO_MODELO_ESCALOU)
        .execution_options(synchronize_session=False)
    )
    await db.commit()
    return {
        "sem_fim": largadas.rowcount or 0,
        "mensagens_apagadas": apagadas.rowcount or 0,
    }


async def _rodada_com_trava() -> None:
    from app.core.database import AsyncSessionLocal
    from app.core.redis import get_redis

    settings = get_settings()
    ttl = max(60, settings.helo_publica_limpeza_intervalo_segundos - 60)

    try:
        redis = await get_redis()
        pegou = await redis.set(_LOCK_KEY, "1", nx=True, ex=ttl)
    except Exception as exc:  # noqa: BLE001 — Redis fora do ar não pode derrubar a API
        logger.warning(f"Limpeza da Helô pública pulada (Redis indisponível): {exc}")
        return

    if not pegou:
        return

    async with AsyncSessionLocal() as db:
        contagem = await rodada(db, datetime.now(UTC))

    if any(contagem.values()):
        logger.info(f"Limpeza da Helô pública: {contagem}")


async def helo_publica_limpeza_loop() -> None:
    intervalo = get_settings().helo_publica_limpeza_intervalo_segundos

    # Um respiro depois do boot: migrations e seeds ainda podem estar rodando.
    await asyncio.sleep(min(60, intervalo))

    while True:
        try:
            await _rodada_com_trava()
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.error(f"Rodada de limpeza da Helô pública levantou; o laço segue: {exc}")

        await asyncio.sleep(intervalo)


def start_helo_publica_limpeza_worker() -> asyncio.Task | None:
    """Sobe o laço em background. None com o intervalo em zero."""
    intervalo = get_settings().helo_publica_limpeza_intervalo_segundos
    if intervalo <= 0:
        logger.info("Limpeza da Helô pública desligada (intervalo = 0)")
        return None
    logger.info(f"Limpeza da Helô pública ativa, a cada {intervalo}s")
    return asyncio.create_task(helo_publica_limpeza_loop(), name="helo-publica-limpeza")
