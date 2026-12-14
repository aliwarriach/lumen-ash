"""sentence results are kept per scope: the whole lesson, one level or one section

Revision ID: d5b2f8a3e417
Revises: c3a9e7d21f64
Create Date: 2026-12-14 18:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d5b2f8a3e417"
down_revision: str | None = "c3a9e7d21f64"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Rows saved before this were whole-lesson rounds: they keep the neutral scope "lesson".
    op.add_column(
        "sentence_results",
        sa.Column("scope", sa.String(length=40), server_default="lesson", nullable=False),
    )
    op.drop_constraint("uq_sentence_results_lesson", "sentence_results", type_="unique")
    op.create_unique_constraint(
        "uq_sentence_results_scope", "sentence_results", ["user_id", "lesson_id", "scope"]
    )


def downgrade() -> None:
    # Only the whole-lesson rows fit the old one-row-per-lesson rule.
    op.execute("DELETE FROM sentence_results WHERE scope <> 'lesson'")
    op.drop_constraint("uq_sentence_results_scope", "sentence_results", type_="unique")
    op.create_unique_constraint(
        "uq_sentence_results_lesson", "sentence_results", ["user_id", "lesson_id"]
    )
    op.drop_column("sentence_results", "scope")
