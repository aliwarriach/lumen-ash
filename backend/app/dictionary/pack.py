"""The whole dictionary for the phone to keep, so searching it works without internet.

The phone asks which version there is, then takes the entries a page at a time in id order. Each
page can be asked for again, so an interrupted download carries on from the last page it stored.
"""

import hashlib
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUserDep
from app.core.database import SessionDep
from app.dictionary.a1 import a1_index
from app.dictionary.models import DictionaryEntry, DictionaryForm
from app.dictionary.router import DictionaryEntryOut, entry_out

router = APIRouter(tags=["dictionary"])

PAGE_SIZE = 1000
MAX_PAGE_SIZE = 2000
# Raise this when the entries sent here change shape, so phones take them again.
FORMAT = 1


class PackInfoOut(BaseModel):
    # Changes when the dictionary is imported again or the A1 words change.
    version: str
    entries: int


class PackEntryOut(DictionaryEntryOut):
    id: int
    # Position in the alphabetical A1 list; null for other words.
    a1: int | None
    # Inflected forms, lower case ("gingst"), that find this entry.
    forms: list[str]


class PackPageOut(BaseModel):
    entries: list[PackEntryOut]
    # Ask for the page after this id next; null when this was the last one.
    next_after: int | None


async def _version(session: AsyncSession) -> PackInfoOut:
    count, imported = (
        await session.execute(select(func.count(), func.max(DictionaryEntry.imported_at)))
    ).one()
    index = await a1_index(session)
    stamp = f"{FORMAT}|{count}|{imported.isoformat() if imported else ''}|{index.ids}"
    return PackInfoOut(version=hashlib.sha256(stamp.encode()).hexdigest()[:16], entries=count)


@router.get("/dictionary/pack")
async def pack_info(user: CurrentUserDep, session: SessionDep) -> PackInfoOut:
    """Which dictionary there is to download."""
    return await _version(session)


@router.get("/dictionary/pack/entries")
async def pack_entries(
    user: CurrentUserDep,
    session: SessionDep,
    after: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = PAGE_SIZE,
) -> PackPageOut:
    """The next entries after this id, with their inflected forms."""
    rows = list(
        await session.scalars(
            select(DictionaryEntry)
            .where(DictionaryEntry.id > after)
            .order_by(DictionaryEntry.id)
            .limit(limit + 1)  # one more tells whether there is another page
        )
    )
    entries = rows[:limit]
    if not entries:
        return PackPageOut(entries=[], next_after=None)
    forms: dict[int, list[str]] = {}
    found = await session.execute(
        select(DictionaryForm.entry_id, DictionaryForm.form_lower)
        .where(DictionaryForm.entry_id.between(entries[0].id, entries[-1].id))
        .order_by(DictionaryForm.entry_id, DictionaryForm.form_lower)
    )
    for entry_id, form in found:
        forms.setdefault(entry_id, []).append(form)
    a1 = {entry_id: position for position, entry_id in enumerate((await a1_index(session)).ids)}
    return PackPageOut(
        entries=[
            PackEntryOut(
                **entry_out(e).model_dump(), id=e.id, a1=a1.get(e.id), forms=forms.get(e.id, [])
            )
            for e in entries
        ],
        next_after=entries[-1].id if len(rows) > limit else None,
    )
