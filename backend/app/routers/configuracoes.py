"""
Configurações gerais do HelpHS — só o admin.

  GET /configuracoes/helo-publica — o interruptor da Helô pública e quem mudou
  PUT /configuracoes/helo-publica — liga ou desliga, com auditoria
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import authorize
from app.models.models import User, UserRole
from app.schemas.configuracoes import EstadoDaHeloPublica, InterruptorDaHeloPublica
from app.services.configuracoes import define_helo_publica, le_helo_publica

router = APIRouter(prefix="/configuracoes", tags=["Configurações"])


@router.get("/helo-publica", response_model=EstadoDaHeloPublica)
async def ler_helo_publica(
    _: User = Depends(authorize(UserRole.admin)),
    db: AsyncSession = Depends(get_db),
) -> EstadoDaHeloPublica:
    estado = await le_helo_publica(db)
    return EstadoDaHeloPublica(**estado.__dict__)


@router.put("/helo-publica", response_model=EstadoDaHeloPublica)
async def mudar_helo_publica(
    pedido: InterruptorDaHeloPublica,
    admin: User = Depends(authorize(UserRole.admin)),
    db: AsyncSession = Depends(get_db),
) -> EstadoDaHeloPublica:
    estado = await define_helo_publica(db, ligada=pedido.ligada, por=admin)
    await db.commit()
    return EstadoDaHeloPublica(**estado.__dict__)
