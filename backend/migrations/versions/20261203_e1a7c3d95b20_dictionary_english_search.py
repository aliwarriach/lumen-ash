"""search the dictionary by its English meanings

Revision ID: e1a7c3d95b20
Revises: c4a8e2f61d93
Create Date: 2026-12-03 18:00:00.000000
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e1a7c3d95b20"
down_revision: str | None = "c4a8e2f61d93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # array_to_string isn't marked immutable, and an index may only be built on a function that
    # is. For a list of text it always gives the same answer.
    op.execute(
        "CREATE FUNCTION dictionary_meanings_text(meanings text[]) RETURNS text "
        "LANGUAGE sql IMMUTABLE PARALLEL SAFE "
        "AS $$ SELECT array_to_string(meanings, '; ') $$"
    )
    op.execute(
        "CREATE INDEX ix_dictionary_entries_meanings ON dictionary_entries "
        "USING gin (to_tsvector('simple', dictionary_meanings_text(meanings)))"
    )


def downgrade() -> None:
    op.execute("DROP INDEX ix_dictionary_entries_meanings")
    op.execute("DROP FUNCTION dictionary_meanings_text(text[])")
