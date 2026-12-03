"""course resources belong to a book (Kursbuch or Übungsbuch)

Revision ID: a4d8f1b6c352
Revises: e1a7c3d95b20
Create Date: 2026-12-03 18:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a4d8f1b6c352"
down_revision: str | None = "e1a7c3d95b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "chapter_resources",
        sa.Column(
            "book",
            sa.Enum(
                "kursbuch",
                "uebungsbuch",
                name="resource_book",
                native_enum=False,
                create_constraint=False,
                length=32,
            ),
            server_default="kursbuch",
            nullable=False,
        ),
    )
    op.create_check_constraint(
        op.f("ck_chapter_resources_resource_book"),
        "chapter_resources",
        "book IN ('kursbuch', 'uebungsbuch')",
    )
    # Rows saved before this: workbook items are marked "AB" (Arbeitsbuch).
    op.execute(
        "UPDATE chapter_resources SET book = 'uebungsbuch' "
        "WHERE kind = 'workbook_exercise' OR title LIKE 'AB %' OR reference LIKE 'AB %'"
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_chapter_resources_resource_book"), "chapter_resources", type_="check"
    )
    op.drop_column("chapter_resources", "book")
