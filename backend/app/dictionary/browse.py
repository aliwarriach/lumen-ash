"""The Dictionary section: the A1 words a page at a time, search in German or English, one word."""

import re
from enum import StrEnum
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import ColumnElement, and_, case, false, func, or_, select, union
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUserDep
from app.core.database import SessionDep
from app.dictionary.a1 import a1_index
from app.dictionary.models import DictionaryEntry, DictionaryForm, meanings_vector
from app.dictionary.router import (
    ATTRIBUTION,
    DictionaryEntryOut,
    _escape_like,
    entry_out,
    normalize_query,
)
from app.vocabulary.forms import Article, WordKind
from app.vocabulary.models import VocabWord

router = APIRouter(tags=["dictionary"])

PAGE_SIZE = 50
MAX_PAGE_SIZE = 100


class SearchLanguage(StrEnum):
    GERMAN = "de"
    ENGLISH = "en"


class DictionaryListItemOut(BaseModel):
    key: str
    lemma: str
    kind: WordKind
    article: Article | None
    plural: str | None
    plural_only: bool
    meaning: str
    audio_url: str | None
    in_a1: bool
    # The learner's own copy of this word, if they saved it.
    saved_word_id: str | None


class A1LetterOut(BaseModel):
    letter: str
    offset: int


class A1PageOut(BaseModel):
    items: list[DictionaryListItemOut]
    offset: int
    total: int
    next_offset: int | None
    letters: list[A1LetterOut]
    attribution: str = ATTRIBUTION


class DictionarySearchOut(BaseModel):
    items: list[DictionaryListItemOut]
    next_offset: int | None
    attribution: str = ATTRIBUTION


class DictionaryWordOut(BaseModel):
    entry: DictionaryEntryOut
    in_a1: bool
    saved_word_id: str | None
    attribution: str = ATTRIBUTION


async def _saved(
    session: AsyncSession, user_id: UUID, entries: list[DictionaryEntry]
) -> dict[str, str]:
    """Which of these entries the learner has saved: entry key -> their word's id."""
    if not entries:
        return {}
    words = list(
        await session.scalars(
            select(VocabWord).where(
                VocabWord.user_id == user_id,
                or_(
                    VocabWord.dictionary_key.in_([e.source_key for e in entries]),
                    func.lower(VocabWord.german).in_([e.lemma_lower for e in entries]),
                ),
            )
        )
    )
    found: dict[str, str] = {}
    for entry in entries:
        kind = entry_out(entry).kind
        # The word saved from this very entry, else one typed in with the same spelling and type.
        mine = next((w for w in words if w.dictionary_key == entry.source_key), None) or next(
            (
                w
                for w in words
                if w.dictionary_key is None and w.german == entry.lemma and w.kind == kind
            ),
            None,
        )
        if mine:
            found[entry.source_key] = str(mine.id)
    return found


async def _items(
    session: AsyncSession, user_id: UUID, entries: list[DictionaryEntry], a1_ids: set[int]
) -> list[DictionaryListItemOut]:
    saved = await _saved(session, user_id, entries)
    items = []
    for entry in entries:
        full = entry_out(entry)
        noun = full.kind == WordKind.NOUN
        items.append(
            DictionaryListItemOut(
                key=full.key,
                lemma=full.lemma,
                kind=full.kind,
                article=full.articles[0] if noun and full.articles else None,
                plural=full.plurals[0] if noun and full.plurals else None,
                plural_only=noun and full.plural_only,
                meaning=", ".join(full.meanings[:2]),
                audio_url=full.audio_url,
                in_a1=entry.id in a1_ids,
                saved_word_id=saved.get(full.key),
            )
        )
    return items


@router.get("/dictionary/a1")
async def a1_words(
    user: CurrentUserDep,
    session: SessionDep,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = PAGE_SIZE,
) -> A1PageOut:
    """The A1 words in alphabetical order, from `offset`, and where each letter begins."""
    index = await a1_index(session)
    ids = index.ids[offset : offset + limit]
    by_id = {
        e.id: e
        for e in await session.scalars(select(DictionaryEntry).where(DictionaryEntry.id.in_(ids)))
    }
    entries = [by_id[i] for i in ids if i in by_id]
    end = offset + len(ids)
    return A1PageOut(
        items=await _items(session, user.id, entries, set(index.ids)),
        offset=offset,
        total=len(index.ids),
        next_offset=end if end < len(index.ids) else None,
        letters=[A1LetterOut(letter=letter, offset=at) for letter, at in index.letters],
    )


def _german(query: str, in_a1: ColumnElement[bool]) -> tuple[ColumnElement[bool], list[Any]]:
    """The word itself, a word that begins like it, or the word it is a form of ("gehst"). A1
    words come first."""
    lower = query.lower()
    form_of = select(DictionaryForm.entry_id).where(DictionaryForm.form_lower == lower)
    begins = select(DictionaryEntry.id).where(
        DictionaryEntry.lemma_lower.like(_escape_like(lower) + "%")
    )
    best = case(
        (DictionaryEntry.lemma_lower == lower, 0),
        (DictionaryEntry.id.in_(form_of), 1),
        else_=2,
    )
    return DictionaryEntry.id.in_(union(begins, form_of)), [case((in_a1, 0), else_=1), best]


def _english_words(query: str) -> list[str]:
    words = re.findall(r"[^\W_]+", query.lower())
    # "to go", "the house": the meaning is the word after it.
    if len(words) > 1 and words[0] in {"to", "a", "an", "the"}:
        words = words[1:]
    return words[:6]


def _english(query: str, in_a1: ColumnElement[bool]) -> tuple[ColumnElement[bool], list[Any]]:
    """Entries with every typed word in their English meanings; the last may be half typed.

    First come the A1 words whose first meaning says it. An A1 word that only mentions it further
    down ("Ecke": "corner of a house") is no better an answer than the rest."""
    words = _english_words(query)
    if not words:
        return false(), []
    # A single letter is only itself ("I"): as a beginning it would match most of the dictionary.
    terms = [*words[:-1], words[-1] + ":*" if len(words[-1]) > 1 else words[-1]]
    wanted = meanings_vector(DictionaryEntry.meanings).op("@@")(
        func.to_tsquery("simple", " & ".join(terms))
    )
    # `words` holds only letters and digits, so it is safe inside a regular expression.
    phrase = " ".join(words)
    text = func.dictionary_meanings_text(DictionaryEntry.meanings)
    whole = rf"\m{phrase}\M"
    closeness = case(
        (text.op("~*")(rf"(^|[;,] )(to |a |an |the )?{phrase}($|[;,])"), 0),
        (text.op("~*")(whole), 1),
        else_=2,
    )
    first = DictionaryEntry.meanings[1]
    leading_a1 = case((and_(in_a1, first.op("~*")(rf"\m{phrase}")), 0), else_=1)
    first_meaning = case((first.op("~*")(whole), 0), else_=1)
    return wanted, [leading_a1, closeness, first_meaning, case((in_a1, 0), else_=1)]


@router.get("/dictionary/search")
async def search(
    q: Annotated[str, Query(min_length=1, max_length=100)],
    user: CurrentUserDep,
    session: SessionDep,
    lang: SearchLanguage = SearchLanguage.GERMAN,
    offset: Annotated[int, Query(ge=0, le=1000)] = 0,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = 30,
) -> DictionarySearchOut:
    """The whole dictionary, the likeliest answers first, which are mostly A1 words."""
    query = normalize_query(q) if lang == SearchLanguage.GERMAN else q.strip()
    if not query:
        return DictionarySearchOut(items=[], next_offset=None)
    a1_ids = set((await a1_index(session)).ids)
    build = _german if lang == SearchLanguage.GERMAN else _english
    wanted, order = build(query, DictionaryEntry.id.in_(a1_ids))
    entries = list(
        await session.scalars(
            select(DictionaryEntry)
            .where(wanted)
            .order_by(
                *order,
                func.length(DictionaryEntry.lemma),
                DictionaryEntry.source_key,
            )
            .offset(offset)
            .limit(limit + 1)  # one more tells whether there is another page
        )
    )
    return DictionarySearchOut(
        items=await _items(session, user.id, entries[:limit], a1_ids),
        next_offset=offset + limit if len(entries) > limit else None,
    )


@router.get("/dictionary/entry")
async def dictionary_word(
    key: Annotated[str, Query(min_length=1, max_length=300)],
    user: CurrentUserDep,
    session: SessionDep,
) -> DictionaryWordOut:
    """Everything the dictionary holds about one word."""
    entry = await session.scalar(select(DictionaryEntry).where(DictionaryEntry.source_key == key))
    if entry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That word is not in the dictionary")
    saved = await _saved(session, user.id, [entry])
    return DictionaryWordOut(
        entry=entry_out(entry),
        in_a1=entry.id in (await a1_index(session)).ids,
        saved_word_id=saved.get(entry.source_key),
    )
