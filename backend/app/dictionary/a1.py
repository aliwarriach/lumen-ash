"""The A1 words the Dictionary shows first: which dictionary entry each line of the list means.

The list (data/a1_words.txt) holds headwords only. They are matched to entries here, when first
asked for, so importing the dictionary needs no second step.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dictionary.models import DictionaryEntry

A1_LIST = Path(__file__).parent / "data" / "a1_words.txt"

_GENDER_BY_ARTICLE = {"der": "m", "die": "f", "das": "n"}
# For a line that names no word type: the first of these the word has. Never a noun: those are
# written with their article.
_POS_PREFERENCE = [
    "verb",
    "adj",
    "adv",
    "pron",
    "prep",
    "conj",
    "det",
    "article",
    "num",
    "particle",
    "intj",
    "phrase",
    "prep_phrase",
    "contraction",
]


@dataclass(frozen=True)
class Headword:
    lemma: str
    article: str | None = None
    pos: str | None = None
    hint: str | None = None


def parse_list(text: str) -> list[Headword]:
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        word, pos, hint = ([*(part.strip() for part in line.split("|")), "", ""])[:3]
        first, _, rest = word.partition(" ")
        article = first if first in _GENDER_BY_ARTICLE and rest else None
        out.append(Headword(rest if article else word, article, pos or None, hint or None))
    return out


@lru_cache
def headwords() -> tuple[Headword, ...]:
    return tuple(parse_list(A1_LIST.read_text(encoding="utf-8")))


def sort_key(lemma: str) -> tuple[str, str]:
    """German alphabetical order: ä sorts as a, ö as o, ü as u, ß as ss, whatever the case."""
    folded = lemma.lower().translate(str.maketrans("äöü", "aou")).replace("ß", "ss")
    return folded, lemma


def letter_of(lemma: str) -> str:
    return sort_key(lemma)[0][:1].upper()


def pick(word: Headword, candidates: Sequence[DictionaryEntry]) -> DictionaryEntry | None:
    """The entry a line of the list means, among those spelled exactly like it."""
    found = [e for e in candidates if e.lemma == word.lemma]
    if word.pos:
        found = [e for e in found if e.pos == word.pos]
    elif word.article:
        nouns = [e for e in found if e.pos == "noun"]
        gender = _GENDER_BY_ARTICLE[word.article]
        fitting = [
            e for e in nouns if gender in e.genders or (word.article == "die" and e.plural_only)
        ]
        found = fitting or nouns
    else:
        for pos in _POS_PREFERENCE:
            of_type = [e for e in found if e.pos == pos]
            if of_type:
                found = of_type
                break
        else:
            found = []
    if word.hint:
        hint = re.compile(rf"\b{re.escape(word.hint)}", re.IGNORECASE)
        found = [e for e in found if any(hint.search(m) for m in e.meanings)] or found
    if not found:
        return None
    # Several words spelled alike ("die Bank"): the everyday one tends to have the most meanings.
    return min(found, key=lambda e: (-len(e.meanings), e.source_key))


async def match(session: AsyncSession) -> list[tuple[Headword, DictionaryEntry | None]]:
    words = headwords()
    entries = await session.scalars(
        select(DictionaryEntry).where(
            DictionaryEntry.lemma_lower.in_({w.lemma.lower() for w in words})
        )
    )
    by_lemma: dict[str, list[DictionaryEntry]] = {}
    for entry in entries:
        by_lemma.setdefault(entry.lemma, []).append(entry)
    return [(w, pick(w, by_lemma.get(w.lemma, []))) for w in words]


@dataclass(frozen=True)
class A1Index:
    ids: tuple[int, ...]  # dictionary entry ids, in alphabetical order
    letters: tuple[tuple[str, int], ...]  # each first letter and where it starts in `ids`


# One server process (see the Dockerfile). A re-import keeps the ids of words that stay, and the
# free server restarts often, so a new word in the dictionary shows up soon enough.
_index: A1Index | None = None


def forget_index() -> None:
    global _index
    _index = None


async def a1_index(session: AsyncSession) -> A1Index:
    global _index
    if _index is not None:
        return _index
    entries = {e.id: e for _, e in await match(session) if e is not None}
    ordered = sorted(entries.values(), key=lambda e: (sort_key(e.lemma), e.pos))
    letters: dict[str, int] = {}
    for position, entry in enumerate(ordered):
        letters.setdefault(letter_of(entry.lemma), position)
    index = A1Index(tuple(e.id for e in ordered), tuple(letters.items()))
    if ordered:  # an empty dictionary is not remembered: it may be loaded a minute from now
        _index = index
    return index
