"""kb_articles ganha library_file_id: o manual em PDF que o cliente abre e baixa

Revision ID: w1m2a3n4u5a6
Revises: v0s1e2n3h4a5
Create Date: 2026-12-18

O artigo da Base de Conhecimento passa a apontar, opcionalmente, para UM
arquivo da Biblioteca (`library_files`) — o manual em PDF do aparelho. O
arquivo continua guardado uma vez só, na Biblioteca; o artigo só aponta.

O QUE ESTA REVISION FAZ — e só isto
-----------------------------------
Cria a coluna nulável `kb_articles.library_file_id`, com chave estrangeira para
`library_files.id` e `ON DELETE SET NULL`: apagar o arquivo da Biblioteca tira o
botão do artigo, e não apaga o artigo. Nenhum artigo existente muda (a coluna
nasce nula). É acréscimo de coluna nulável sem default: o PostgreSQL não
reescreve a tabela.

DOWNGRADE
---------
Remove a coluna (e com ela a ligação de cada artigo ao seu PDF). Os arquivos
da Biblioteca não são tocados.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "w1m2a3n4u5a6"
down_revision: str | None = "v0s1e2n3h4a5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "kb_articles",
        sa.Column("library_file_id", sa.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_kb_articles_library_file_id",
        "kb_articles",
        "library_files",
        ["library_file_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_kb_articles_library_file_id", "kb_articles", type_="foreignkey")
    op.drop_column("kb_articles", "library_file_id")
