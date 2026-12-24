"""tabelas da Helô pública e da configuração geral

Revision ID: h1e2l3o4p5u6
Revises: w1m2a3n4u5a6
Create Date: 2026-12-24

A Helô ganha uma janelinha na página inicial, para quem ainda não entrou no
sistema (decidido em 23/12/2026). Esta revision cria onde guardar as conversas
e o interruptor que diz se a janelinha aparece.

O QUE ESTA REVISION FAZ — e só isto
-----------------------------------
- `configuracoes`: uma linha por ajuste geral, com o valor em JSON. A primeira
  chave é `helo_publica`. NENHUM seed: sem linha, a Helô pública está
  desligada, e é assim que ela nasce em todo ambiente.
- `helo_publica_conversas`: uma conversa anônima, com o aparelho escolhido e o
  desfecho. Sem coluna de IP, nome ou usuário, por desenho.
- `helo_publica_mensagens`: as falas, apagadas junto com a conversa.

Os CHECKs fecham o vocabulário de desfecho, autor e via. O relatório de
números conta por esses valores, e uma grafia nova sumiria da contagem.

Tabelas novas e vazias: nenhum dado existente muda.

DOWNGRADE
---------
Derruba as três tabelas, e com elas as conversas guardadas e o estado do
interruptor. Na volta, a Helô pública nasce desligada de novo.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "h1e2l3o4p5u6"
down_revision: str | None = "w1m2a3n4u5a6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "configuracoes",
        sa.Column("chave", sa.String(80), nullable=False),
        sa.Column("valor", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("atualizado_por_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["atualizado_por_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("chave"),
    )

    op.create_table(
        "helo_publica_conversas",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "iniciada_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "ultima_mensagem_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("aparelho", sa.String(40), nullable=True),
        sa.Column("produto_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("pergunta_pendente", sa.Text(), nullable=True),
        sa.Column("trocas", sa.Integer(), server_default="0", nullable=False),
        sa.Column("desfecho", sa.String(40), nullable=True),
        sa.Column("motivo", sa.String(200), nullable=True),
        sa.Column("encerrada_em", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["produto_id"], ["products.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "desfecho IS NULL OR desfecho IN "
            "('resolvida','foi_para_o_chamado','foi_para_o_email_de_servicos','sem_fim')",
            name="ck_helo_publica_conversas_desfecho",
        ),
    )
    op.create_index(
        "ix_helo_publica_conversas_iniciada_em", "helo_publica_conversas", ["iniciada_em"]
    )
    op.create_index(
        "ix_helo_publica_conversas_ultima_mensagem_em",
        "helo_publica_conversas",
        ["ultima_mensagem_em"],
    )
    op.create_index("ix_helo_publica_conversas_desfecho", "helo_publica_conversas", ["desfecho"])

    op.create_table(
        "helo_publica_mensagens",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("conversa_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("autor", sa.String(10), nullable=False),
        sa.Column("via", sa.String(10), nullable=False),
        sa.Column("conteudo", sa.Text(), nullable=False),
        sa.Column(
            "criada_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["conversa_id"], ["helo_publica_conversas.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("autor IN ('pessoa','helo')", name="ck_helo_publica_mensagens_autor"),
        sa.CheckConstraint(
            "via IN ('botao','texto','pronta','ia')", name="ck_helo_publica_mensagens_via"
        ),
    )
    op.create_index(
        "ix_helo_publica_mensagens_conversa_id", "helo_publica_mensagens", ["conversa_id"]
    )
    op.create_index("ix_helo_publica_mensagens_criada_em", "helo_publica_mensagens", ["criada_em"])


def downgrade() -> None:
    op.drop_table("helo_publica_mensagens")
    op.drop_table("helo_publica_conversas")
    op.drop_table("configuracoes")
