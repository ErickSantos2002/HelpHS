"""Schemas da tela de Configurações (só do admin)."""

from datetime import datetime

from pydantic import StrictBool

from app.schemas.base import AppBaseModel


class InterruptorDaHeloPublica(AppBaseModel):
    # StrictBool: "sim" ou 1 não ligam a Helô para o público por engano.
    ligada: StrictBool


class EstadoDaHeloPublica(AppBaseModel):
    ligada: bool
    atualizado_em: datetime | None
    atualizado_por: str | None
