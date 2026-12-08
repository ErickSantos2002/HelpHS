"""sla_total_paused_ms passa de INTEGER para BIGINT

Revision ID: t1c2l3o4s5e6
Revises: n0i1j2k3l4m5
Create Date: 2026-12-07

TICKET-CLOSE-01. O acumulado de pausa do SLA é guardado em MILISSEGUNDOS, e
o INTEGER do PostgreSQL vai até 2.147.483.647, ou seja, 24 d 20 h 31 min 23,647 s.
Quando um chamado ficava mais que isso em "Aguardando cliente" ou "Aguardando
técnico", a retomada (`resume_sla`) somava a pausa e o UPDATE era recusado com
`value out of int32 range`. Isso derrubava concluir, alterar o status para
resolvido ou para em atendimento, e atribuir. Tudo voltava atrás, e o
navegador só via "Não foi possível falar com o servidor".

O QUE ESTA REVISION FAZ — e só isto
-----------------------------------
Troca o tipo da coluna. Nada além:
- os valores existentes são preservados exatamente (todo INTEGER cabe em BIGINT);
- `NOT NULL` continua; não havia `server_default` (o 0 vem do modelo) e continua sem;
- não há índice nem constraint sobre a coluna;
- nenhuma regra de SLA muda, e nenhum valor é recalculado, limitado ou zerado.

CUSTO OPERACIONAL
-----------------
INTEGER → BIGINT NÃO é uma troca só de catálogo: o PostgreSQL REESCREVE a
tabela `tickets` (e reconstrói os índices dela) sob `ACCESS EXCLUSIVE`.
Enquanto isso, nada lê nem escreve em chamados. A duração depende do tamanho de
`tickets` e dos índices dela, e esta revision não a estima. Rode com
`ALEMBIC_LOCK_TIMEOUT` (ver `app/utils/migrations.py`) para desistir em vez de
enfileirar atrás de uma transação longa: em caso de desistência, tudo volta
atrás e a coluna fica como estava.

DOWNGRADE
---------
Recusa, com mensagem, quando algum chamado já acumulou pausa que não cabe em
INTEGER, em vez de deixar o cast falhar no meio (ou, pior, truncar). Recusar é
o certo: o valor é a pausa real do chamado, e perdê-lo muda o prazo dele. Antes
de conferir, a tabela é travada no mesmo modo que o ALTER vai pedir, para que
nenhum valor novo entre entre a conferência e a troca.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "t1c2l3o4s5e6"
down_revision: str | None = "n0i1j2k3l4m5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INT32_MIN = -2_147_483_648
INT32_MAX = 2_147_483_647


class AcumuladoNaoCabeEmIntegerError(RuntimeError):
    """O downgrade perderia pausa real de chamado: recusado."""


def upgrade() -> None:
    op.alter_column(
        "tickets",
        "sla_total_paused_ms",
        existing_type=sa.Integer(),
        type_=sa.BigInteger(),
        existing_nullable=False,
    )


def downgrade() -> None:
    conexao = op.get_bind()
    conexao.execute(sa.text("LOCK TABLE tickets IN ACCESS EXCLUSIVE MODE"))
    fora = conexao.execute(
        sa.text(
            "SELECT count(*) FROM tickets "
            "WHERE sla_total_paused_ms NOT BETWEEN :minimo AND :maximo"
        ),
        {"minimo": INT32_MIN, "maximo": INT32_MAX},
    ).scalar_one()
    if fora:
        raise AcumuladoNaoCabeEmIntegerError(
            f"{fora} chamado(s) têm sla_total_paused_ms fora do intervalo de INTEGER. "
            "Voltar a coluna para INTEGER perderia a pausa real deles: downgrade recusado, "
            "nada foi alterado."
        )
    op.alter_column(
        "tickets",
        "sla_total_paused_ms",
        existing_type=sa.BigInteger(),
        type_=sa.Integer(),
        existing_nullable=False,
    )
