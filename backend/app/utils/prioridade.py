"""
A prioridade recebida como filtro de listagem (`?priority=`), validada no tipo.

`GET /tickets` recebia `priority: str` e o comparava com a coluna do enum
`ticketpriority`. Valor fora do enum (um erro de digitação, `Alta` em português
ou `High` com maiúscula) chegava ao PostgreSQL e virava **500** (`invalid input
value for enum`), não 422 (#2740). É o mesmo defeito do `?category=`, corrigido
em `categoria.py` (INC-01), e a correção segue o mesmo desenho.

Por que não `TicketPriority | None` direto no `Query`: o front manda `""` quando
a pessoa limpa o menu, e o enum recusaria a string vazia. O tipo abaixo trata
vazio (ou só espaço) como ausência e recusa o resto. O `ValueError` vira o 422
de sempre pelo handler central: `{"detail": [{"field": "priority", ...}]}`.
"""

from typing import Annotated

from pydantic import AfterValidator

from app.models.models import TicketPriority

_OPCOES = ", ".join(p.value for p in TicketPriority)

# Para o OpenAPI: o tipo do parâmetro continua `string | null`, e esta frase diz
# o que ele aceita.
DESCRICAO_DO_FILTRO_DE_PRIORIDADE = (
    f"Uma de: {_OPCOES}. Vazio ou ausente = sem filtro. Outro valor = 422."
)


def prioridade_do_filtro(valor: str | None) -> TicketPriority | None:
    """`None` para ausente ou vazio; o membro do enum para valor válido.

    A comparação é exata, como em `categoria_do_filtro`: `High` não é `high`.
    """
    if valor is None or not valor.strip():
        return None
    try:
        return TicketPriority(valor)
    except ValueError:
        raise ValueError(f"Valor inválido. Opções: {_OPCOES}") from None


PrioridadeDoFiltro = Annotated[str | None, AfterValidator(prioridade_do_filtro)]
