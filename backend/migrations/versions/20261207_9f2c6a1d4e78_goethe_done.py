"""goethe practice ticks

Revision ID: 9f2c6a1d4e78
Revises: a4d8f1b6c352
Create Date: 2026-12-07 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "9f2c6a1d4e78"
down_revision: str | None = "a4d8f1b6c352"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "goethe_done",
        sa.Column("item_id", sa.String(length=30), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_goethe_done")),
        sa.UniqueConstraint("user_id", "item_id", name="uq_goethe_done_item"),
    )
    op.create_index(op.f("ix_goethe_done_user_id"), "goethe_done", ["user_id"], unique=False)
    op.execute("ALTER TABLE goethe_done ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(op.f("ix_goethe_done_user_id"), table_name="goethe_done")
    op.drop_table("goethe_done")
