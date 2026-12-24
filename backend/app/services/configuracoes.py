"""
Ajustes gerais do HelpHS guardados no banco, na tabela `configuracoes`.

Hoje há uma chave: o interruptor da Helô pública (decidido em 23/12/2026). Ele
é independente de HELO_ENABLED e de HELO_MODO, que valem para a Helô dentro do
chamado, e nasce DESLIGADO: sem linha no banco, ou com qualquer valor que não
seja exatamente `{"ligada": true}`, a bolinha não aparece. Na dúvida, desligada
— ligar a Helô para o público sem querer é o erro caro; deixá-la desligada só
custa um clique do admin.

Os tetos da Helô pública (respostas da IA por dia, mensagens por hora por IP)
ainda moram em variável de ambiente. Quando a tela de Configurações passar a
editá-los, eles vêm para esta mesma tabela.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import AuditAction, AuditLog, Configuracao, User

CHAVE_HELO_PUBLICA = "helo_publica"


@dataclass(frozen=True)
class EstadoDoInterruptor:
    ligada: bool
    atualizado_em: datetime | None
    # O nome de quem mudou por último, para a tela mostrar sem outra consulta.
    atualizado_por: str | None


def _esta_ligada(linha: Configuracao | None) -> bool:
    return linha is not None and isinstance(linha.valor, dict) and linha.valor.get("ligada") is True


async def helo_publica_ligada(db: AsyncSession) -> bool:
    return _esta_ligada(await db.get(Configuracao, CHAVE_HELO_PUBLICA))


async def le_helo_publica(db: AsyncSession) -> EstadoDoInterruptor:
    linha = await db.get(Configuracao, CHAVE_HELO_PUBLICA)
    if linha is None:
        return EstadoDoInterruptor(ligada=False, atualizado_em=None, atualizado_por=None)
    quem = await db.get(User, linha.atualizado_por_id) if linha.atualizado_por_id else None
    return EstadoDoInterruptor(
        ligada=_esta_ligada(linha),
        atualizado_em=linha.atualizado_em,
        atualizado_por=quem.name if quem is not None else None,
    )


async def define_helo_publica(db: AsyncSession, *, ligada: bool, por: User) -> EstadoDoInterruptor:
    """
    Grava o interruptor e a auditoria com o antes e o depois.

    Não dá commit: quem chama decide, para o ajuste e a auditoria entrarem
    juntos ou não entrarem.
    """
    agora = datetime.now(UTC)
    linha = await db.get(Configuracao, CHAVE_HELO_PUBLICA)
    antes = _esta_ligada(linha)
    if linha is None:
        linha = Configuracao(
            chave=CHAVE_HELO_PUBLICA,
            valor={"ligada": ligada},
            atualizado_em=agora,
            atualizado_por_id=por.id,
        )
        db.add(linha)
    else:
        linha.valor = {"ligada": ligada}
        linha.atualizado_em = agora
        linha.atualizado_por_id = por.id

    db.add(
        AuditLog(
            user_id=por.id,
            action=AuditAction.update,
            entity_type="configuracao",
            entity_id=None,
            old_data={"helo_publica_ligada": antes},
            new_data={"helo_publica_ligada": ligada},
        )
    )
    return EstadoDoInterruptor(ligada=ligada, atualizado_em=agora, atualizado_por=por.name)
