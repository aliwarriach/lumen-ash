from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, OwnedMixin


class GoetheDone(OwnedMixin, Base):
    """A Goethe practice item the learner has ticked. No row means not done."""

    __tablename__ = "goethe_done"
    __table_args__ = (UniqueConstraint("user_id", "item_id", name="uq_goethe_done_item"),)

    item_id: Mapped[str] = mapped_column(String(30))
