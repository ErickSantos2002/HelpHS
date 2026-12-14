"""junta o hotfix do SLA (t1c2) com a ECE-01 (o1j2)

Revision ID: u9m8e7r6g5e4
Revises: o1j2k3l4m5n6, t1c2l3o4s5e6
Create Date: 2026-12-07

Revision de merge vazia: a cadeia volta a ter um head só. Nenhuma das duas
é editada.
"""

from collections.abc import Sequence

revision: str = "u9m8e7r6g5e4"
down_revision: str | Sequence[str] | None = ("o1j2k3l4m5n6", "t1c2l3o4s5e6")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
