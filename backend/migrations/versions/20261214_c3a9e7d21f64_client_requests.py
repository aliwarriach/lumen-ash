"""resend protection for writes queued offline

Revision ID: c3a9e7d21f64
Revises: 9f2c6a1d4e78
Create Date: 2026-12-14 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c3a9e7d21f64"
down_revision: str | None = "9f2c6a1d4e78"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "client_requests",
        sa.Column("request_id", sa.Uuid(), nullable=False),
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
        sa.PrimaryKeyConstraint("id", name=op.f("pk_client_requests")),
        sa.UniqueConstraint("user_id", "request_id", name="uq_client_requests_request"),
    )
    op.create_index(
        op.f("ix_client_requests_user_id"), "client_requests", ["user_id"], unique=False
    )
    op.execute("ALTER TABLE client_requests ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(op.f("ix_client_requests_user_id"), table_name="client_requests")
    op.drop_table("client_requests")
