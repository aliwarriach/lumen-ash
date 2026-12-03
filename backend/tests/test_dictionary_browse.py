"""The Dictionary section: the A1 list in pages, search in German and English, and one word."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, insert

from app.dictionary import a1
from app.dictionary.models import DictionaryEntry, DictionaryForm
from tests.conftest import SwitchUser


@pytest.fixture(autouse=True)
def small_list(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    lines = ["# comment", "der Apfel", "Äpfel | noun", "gehen", "die Bank | noun | bench", "sehr"]
    words = a1.parse_list("\n".join(lines))
    monkeypatch.setattr(a1, "headwords", lambda: tuple(words))
    a1.forget_index()
    yield
    a1.forget_index()


def add(db: Engine, lemma: str, pos: str, meanings: list[str], n: int = 1, **more: object) -> int:
    row = dict(
        source_key=f"{lemma}|{pos}|0|{n}",
        lemma=lemma,
        lemma_lower=lemma.lower(),
        pos=pos,
        genders=[],
        plurals=[],
        plural_only=False,
        meanings=meanings,
    )
    with db.begin() as conn:
        return conn.execute(
            insert(DictionaryEntry).values({**row, **more}).returning(DictionaryEntry.id)
        ).scalar_one()


def seed(db: Engine) -> None:
    add(db, "Apfel", "noun", ["apple"], genders=["m"], plurals=["Äpfel"])
    gehen = add(db, "gehen", "verb", ["to go", "to walk"], audio_url="https://a.example/g.mp3")
    add(db, "Bank", "noun", ["bank", "institution"], 1, genders=["f"], plurals=["Banken"])
    add(db, "Bank", "noun", ["bench", "Bänke are for sitting"], 2, genders=["f"])
    add(db, "sehr", "adv", ["very"])
    add(db, "Gehweg", "noun", ["pavement, a way to go on foot"], genders=["m"])
    add(db, "Haus", "noun", ["house"], genders=["n"])
    add(db, "Haushalt", "noun", ["household"], genders=["m"])
    with db.begin() as conn:
        conn.execute(insert(DictionaryForm), [{"form_lower": "gingst", "entry_id": gehen}])


def lemmas(body: dict[str, Any]) -> list[str]:
    return [item["lemma"] for item in body["items"]]


def test_the_list_file_matches_its_format() -> None:
    words = a1.parse_list(a1.A1_LIST.read_text(encoding="utf-8"))
    assert len(words) > 700
    assert len(set(words)) == len(words)
    assert a1.Headword("Abfahrt", "die") in words


def test_a1_words_come_alphabetically_in_pages_with_letter_positions(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    seed(db)

    first = client.get("/dictionary/a1", params={"limit": 2}).json()
    rest = client.get("/dictionary/a1", params={"offset": first["next_offset"]}).json()

    assert lemmas(first) == ["Apfel", "Bank"]
    assert lemmas(rest) == ["gehen", "sehr"]
    assert rest["next_offset"] is None
    assert first["total"] == 4  # "Äpfel | noun" matches nothing here and is left out
    assert first["letters"] == [
        {"letter": "A", "offset": 0},
        {"letter": "B", "offset": 1},
        {"letter": "G", "offset": 2},
        {"letter": "S", "offset": 3},
    ]
    # The hint picked the bench among the two words spelled "Bank".
    assert first["items"][1]["meaning"] == "bench, Bänke are for sitting"
    assert first["items"][0]["article"] == "der"
    assert rest["items"][0]["audio_url"] == "https://a.example/g.mp3"


def test_german_search_puts_a1_first_and_knows_inflected_forms(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    seed(db)

    begins = client.get("/dictionary/search", params={"q": "Geh"}).json()
    form = client.get("/dictionary/search", params={"q": "gingst"}).json()

    assert lemmas(begins) == ["gehen", "Gehweg"]
    assert [i["in_a1"] for i in begins["items"]] == [True, False]
    assert lemmas(form) == ["gehen"]


def test_english_search_matches_meanings_including_small_words(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    seed(db)

    def english(q: str, **more: int) -> dict[str, Any]:
        return client.get("/dictionary/search", params={"q": q, "lang": "en", **more}).json()

    assert lemmas(english("to go")) == ["gehen", "Gehweg"]
    assert lemmas(english("very")) == ["sehr"]
    assert lemmas(english("house")) == ["Haus", "Haushalt"]
    assert lemmas(english("zzz")) == []
    assert lemmas(english("&|!:*")) == []  # nothing to search for, and nothing breaks
    add(db, "Dach", "noun", ["roof", "the top of a house"], genders=["n"])
    add(db, "hausen", "verb", ["to house"])
    assert lemmas(english("house"))[0] == "Haus"
    page = english("house", limit=1)
    assert (lemmas(page), page["next_offset"]) == (["Haus"], 1)


def test_a_word_says_whether_it_is_saved_and_can_be_saved(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    seed(db)
    key = "gehen|verb|0|1"
    before = client.get("/dictionary/entry", params={"key": key}).json()
    created = client.post(
        "/words",
        json={"dictionary_key": key, "kind": "verb", "german": "gehen", "meaning_en": "to go"},
    )
    after = client.get("/dictionary/entry", params={"key": key}).json()
    listed = client.get("/dictionary/a1").json()

    assert (before["in_a1"], before["saved_word_id"]) == (True, None)
    assert created.status_code == 201
    assert after["saved_word_id"] == created.json()["id"]
    assert [i["saved_word_id"] for i in listed["items"] if i["lemma"] == "gehen"] == [
        created.json()["id"]
    ]
    assert client.get("/dictionary/entry", params={"key": "nein|x|0|1"}).status_code == 404


def test_the_phone_downloads_the_dictionary_page_by_page(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    seed(db)
    info = client.get("/dictionary/pack").json()

    entries: list[dict[str, Any]] = []
    after: int | None = 0
    while after is not None:
        page = client.get("/dictionary/pack/entries", params={"after": after, "limit": 3}).json()
        entries += page["entries"]
        after = page["next_after"]

    assert info["entries"] == len(entries) == 8
    assert [e["id"] for e in entries] == sorted({e["id"] for e in entries})
    gehen = next(e for e in entries if e["lemma"] == "gehen")
    assert (gehen["forms"], gehen["a1"], gehen["kind"]) == (["gingst"], 2, "verb")
    assert next(e for e in entries if e["lemma"] == "Haus")["a1"] is None

    # The same dictionary keeps its version; a changed one gets a new one.
    assert client.get("/dictionary/pack").json() == info
    add(db, "Tisch", "noun", ["table"])
    assert client.get("/dictionary/pack").json()["version"] != info["version"]
    big = client.get("/dictionary/pack/entries")
    assert big.headers["content-encoding"] == "gzip"
