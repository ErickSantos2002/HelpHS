"""helo_chunks perde exige_credencial_admin: as senhas dos manuais são públicas

Revision ID: v0s1e2n3h4a5
Revises: u9m8e7r6g5e4
Create Date: 2026-12-18

A coluna nasceu na a7v8w9x0y1z2 para a Helô escalar, sem dar a senha, quando
o procedimento dependia da senha de configuração de um aparelho. Em 18/12/2026
o dono do produto decidiu o contrário: as senhas que estão nos manuais são a
trava de configuração do aparelho e a Health & Safety as entrega ao cliente.
A Helô passa a consultá-las e a passá-las, então a redação, o detector que
recusava indexar e esta marca saíram juntos (ver `app/services/helo_texto.py`).

O QUE ESTA REVISION FAZ — e só isto
-----------------------------------
Remove a coluna. Não há índice nem constraint sobre ela. O valor era derivado
do texto do trecho, então nada se perde: a próxima varredura da indexação
recalcula todos os trechos, porque o hash do corte deixou de incluir a marca.

DOWNGRADE
---------
Recria a coluna com `false` em todas as linhas. Não reconstrói a marca: depois
de 18/12 os artigos trazem a senha em texto aberto e não há mais redação.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "v0s1e2n3h4a5"
down_revision: str | None = "u9m8e7r6g5e4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("helo_chunks", "exige_credencial_admin")


def downgrade() -> None:
    op.add_column(
        "helo_chunks",
        sa.Column(
            "exige_credencial_admin",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
