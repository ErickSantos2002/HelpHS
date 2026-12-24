"""
Endpoints públicos — sem login, para quem está na página inicial.

  GET  /publico/helo           — a bolinha aparece? E os textos que ela usa
  POST /publico/helo/mensagens — um toque ou uma mensagem para a Helô

Nenhum dos dois lê o cabeçalho de sessão: um token vencido no navegador não
pode derrubar a janelinha nem mandar a pessoa para o login.

O POST tem o limite por IP do slowapi (`RATE_LIMIT_HELO_PUBLICA`, 30 por hora).
O IP vive só no balde do limiter, no Redis; as tabelas da Helô pública não têm
coluna para ele (decidido em 23/12/2026).
"""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.schemas.helo_publica import (
    EstadoDaHeloPublicaSchema,
    FalaSchema,
    PedidoDaPessoa,
    RespostaDaHeloSchema,
)
from app.services.configuracoes import helo_publica_ligada
from app.services.helo_publica import abertura, conversa, reserva

router = APIRouter(prefix="/publico", tags=["Público"])


@router.get("/helo", response_model=EstadoDaHeloPublicaSchema)
async def estado_da_helo(db: AsyncSession = Depends(get_db)) -> EstadoDaHeloPublicaSchema:
    if not await helo_publica_ligada(db):
        return EstadoDaHeloPublicaSchema(ligada=False, abertura=None, reserva=None)
    return EstadoDaHeloPublicaSchema(
        ligada=True,
        abertura=FalaSchema.da_fala(abertura()),
        reserva=FalaSchema.da_fala(reserva()),
    )


@router.post("/helo/mensagens", response_model=RespostaDaHeloSchema)
@limiter.limit(get_settings().rate_limit_helo_publica)
async def mensagem_para_a_helo(
    request: Request,
    pedido: PedidoDaPessoa,
    db: AsyncSession = Depends(get_db),
) -> RespostaDaHeloSchema:
    # Desligada no meio da conversa: 404, e a janelinha mostra a reserva.
    if not await helo_publica_ligada(db):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="A Helô não está disponível agora."
        )
    resposta = await conversa(
        db, conversa_id=pedido.conversa_id, acao=pedido.acao, texto=pedido.texto
    )
    return RespostaDaHeloSchema(
        conversa_id=resposta.conversa_id, fala=FalaSchema.da_fala(resposta.fala)
    )
