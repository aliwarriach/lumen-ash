from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, OwnedMixin

# The scope of rounds saved before levels and sections, and of every "my words" round.
WHOLE_LESSON = "lesson"


class SentenceResult(OwnedMixin, Base):
    """A learner's score on one sentence lesson in one scope (the whole lesson, one level, or one
    section): the best round and the latest."""

    __tablename__ = "sentence_results"
    __table_args__ = (
        UniqueConstraint("user_id", "lesson_id", "scope", name="uq_sentence_results_scope"),
    )

    lesson_id: Mapped[str] = mapped_column(String(30))
    # "lesson", "level:<easy|medium|hard>" or "section:<section key>"
    scope: Mapped[str] = mapped_column(
        String(40), default=WHOLE_LESSON, server_default=WHOLE_LESSON
    )
    best_right: Mapped[int]
    last_right: Mapped[int]
    total: Mapped[int]
    rounds: Mapped[int]
