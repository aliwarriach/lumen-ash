"""Resend protection for writes the app queues while offline.

A write that adds to a count (a lesson round, a practice answer) must not be applied twice when
the app resends it after a lost reply. The app gives each such write an id; the first time the id
is seen the write is applied, and any later time it is skipped. The id is stored in the same
transaction as the write, so a write that fails leaves no id behind and can be retried.
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import UniqueConstraint, delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped

from app.core.database import Base, OwnedMixin

# Longer than the app keeps a queued write, so a resend never outlives its id.
KEEP_FOR = timedelta(days=60)


class ClientRequest(OwnedMixin, Base):
    __tablename__ = "client_requests"
    __table_args__ = (UniqueConstraint("user_id", "request_id", name="uq_client_requests_request"),)

    request_id: Mapped[UUID]


async def first_time(session: AsyncSession, user_id: UUID, request_id: UUID | None) -> bool:
    """True if this write should be applied: it has no id, or its id was not seen before."""
    if request_id is None:
        return True
    await session.execute(
        delete(ClientRequest).where(
            ClientRequest.user_id == user_id,
            ClientRequest.created_at < datetime.now(UTC) - KEEP_FOR,
        )
    )
    inserted = await session.scalar(
        insert(ClientRequest)
        .values(user_id=user_id, request_id=request_id)
        .on_conflict_do_nothing(constraint="uq_client_requests_request")
        .returning(ClientRequest.id)
    )
    return inserted is not None
