"""
Schemas dos endpoints públicos da Helô (página inicial, sem login).

O pedido aceita exatamente um de `acao` (o botão tocado) ou `texto` (o que a
pessoa escreveu). O texto vai de 1 a 1000 caracteres depois de tirar os
caracteres de controle e os espaços das pontas: a janelinha já limita a 1000, e
o que passar disso é alguém mandando direto para a API.
"""

import re
import uuid
from typing import Self

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.base import AppBaseModel
from app.services.helo_publica import Fala
from app.services.helo_publica_textos import ACOES_VALIDAS

TEXTO_MAXIMO = 1000
# Os caracteres de controle C0 e o DEL, menos tab, quebra de linha e retorno.
_CONTROLE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class PedidoDaPessoa(AppBaseModel):
    conversa_id: uuid.UUID | None = None
    acao: str | None = None
    texto: str | None = Field(default=None, min_length=1, max_length=TEXTO_MAXIMO)

    @field_validator("texto", mode="before")
    @classmethod
    def _sem_caractere_de_controle(cls, valor: object) -> object:
        # O PostgreSQL recusa NUL num texto, e caractere de controle não é fala
        # de ninguém. Tab e quebra de linha ficam. Roda antes do tamanho mínimo:
        # um texto só de controle vira vazio e dá 422.
        if isinstance(valor, str):
            return _CONTROLE.sub("", valor)
        return valor

    @field_validator("acao")
    @classmethod
    def _acao_conhecida(cls, valor: str | None) -> str | None:
        if valor is not None and valor not in ACOES_VALIDAS:
            raise ValueError("ação desconhecida")
        return valor

    @model_validator(mode="after")
    def _um_dos_dois(self) -> Self:
        if (self.acao is None) == (self.texto is None):
            raise ValueError("mande o botão tocado ou o texto, um dos dois")
        return self


class ParteSchema(BaseModel):
    texto: str
    href: str | None


class BotaoSchema(BaseModel):
    acao: str
    rotulo: str
    # Atalho (o "Trocar de aparelho"): o front desenha discreto e não foca.
    secundario: bool = False


class FalaSchema(BaseModel):
    mensagens: list[list[ParteSchema]]
    botoes: list[BotaoSchema]
    depois_dos_botoes: str | None

    @classmethod
    def da_fala(cls, fala: Fala) -> "FalaSchema":
        return cls(
            mensagens=[
                [ParteSchema(texto=p.texto, href=p.href) for p in partes]
                for partes in fala.mensagens
            ],
            botoes=[
                BotaoSchema(acao=b.acao, rotulo=b.rotulo, secundario=b.secundario)
                for b in fala.botoes
            ],
            depois_dos_botoes=fala.depois_dos_botoes,
        )


class EstadoDaHeloPublicaSchema(BaseModel):
    ligada: bool
    # Nulos com a Helô desligada: a página não recebe texto nenhum dela.
    abertura: FalaSchema | None
    reserva: FalaSchema | None


class RespostaDaHeloSchema(BaseModel):
    # Nulo quando a conversa terminou: o próximo toque começa outra.
    conversa_id: uuid.UUID | None
    fala: FalaSchema
