"""Sentence lessons: the fixed content, the learner's own words, and saved scores."""

import uuid
from collections import Counter
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, insert

from app.dictionary.models import DictionaryEntry
from app.review.grading import normalize
from app.sentences.content import (
    LESSONS,
    BlankRule,
    SentenceExercise,
    SentenceKind,
    SentenceLevel,
    blank_problem,
    is_correct,
    same_tiles,
)
from app.sentences.router import example_exercise
from tests.conftest import SwitchUser

ALL = [ex for lesson in LESSONS for ex in lesson.exercises]


def test_one_lesson_per_chapter_with_every_kind() -> None:
    assert [lesson.book_chapter for lesson in LESSONS] == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    assert len({ex.id for ex in ALL}) == len(ALL), "exercise ids must be unique"
    assert len({lesson.id for lesson in LESSONS}) == len(LESSONS)
    for lesson in LESSONS:
        assert len(lesson.exercises) >= 8, lesson.id
        assert {ex.kind for ex in lesson.exercises} == set(SentenceKind), lesson.id
        assert lesson.exercises[-1].kind is SentenceKind.FRAME, "guided writing comes last"


def test_every_kapitel_exercise_has_one_section_of_its_lesson_and_one_level() -> None:
    for lesson in LESSONS:
        keys = [s.key for s in lesson.sections]
        assert len(lesson.sections) >= 3 and len(set(keys)) == len(keys), lesson.id
        assert len({s.title for s in lesson.sections}) == len(keys), lesson.id
        assert len(lesson.exercises) <= 40, "at most 40 exercises per Kapitel"
        assert {ex.level for ex in lesson.exercises} == set(SentenceLevel), lesson.id
        for ex in lesson.exercises:
            assert ex.section in keys, ex.id
            assert lesson.section(ex.section or "") is not None
            # Guided writing is always hard; typing a word is never easy.
            if ex.kind is SentenceKind.FRAME:
                assert ex.level is SentenceLevel.HARD, ex.id
            if ex.kind is SentenceKind.FILL:
                assert ex.level is not SentenceLevel.EASY, ex.id


@pytest.mark.parametrize("ex", ALL, ids=lambda ex: ex.id)
def test_each_exercise_is_answerable_by_its_own_rules(ex: SentenceExercise) -> None:
    assert ex.answers and ex.hint and ex.why and ex.prompt
    if ex.kind is SentenceKind.FRAME:
        assert ex.prompt.count("___") == len(ex.blanks) >= 1
        for blank in ex.blanks:
            assert blank_problem(blank, blank.example) is None, blank
            assert blank_problem(blank, "") is not None
            assert blank.example in ex.answers[0], "the model answer uses the examples"
        return

    for answer in ex.answers:
        assert is_correct(ex, answer), answer
    assert not is_correct(ex, "")

    if ex.kind is SentenceKind.CHOICE:
        assert ex.answers[0] in ex.options and len(set(ex.options)) == len(ex.options) >= 2
        assert not any(is_correct(ex, o) for o in ex.options if o != ex.answers[0])
    if ex.kind is SentenceKind.FILL:
        assert "___" in ex.prompt and ex.english
    if ex.kind in (SentenceKind.ORDER, SentenceKind.BANK):
        assert ex.end in {".", "?"} and len(ex.tiles) >= 3
        words = Counter(t.casefold() for t in ex.answers[0].split(" "))
        for answer in ex.answers:
            assert not answer.endswith((".", "?"))
            # Each accepted order uses exactly the sentence's words, never an extra tile.
            assert Counter(w.casefold() for w in normalize(answer).split(" ")) == words, answer
            assert same_tiles(answer, ex.tiles)
        assert not is_correct(ex, " ".join(reversed(ex.answers[0].split(" "))))
    if ex.kind is SentenceKind.BANK:
        assert len(ex.distractors) >= 2
        assert not set(d.casefold() for d in ex.distractors) & {
            w.casefold() for w in ex.answers[0].split(" ")
        }, "an extra tile must not also be a real word of the sentence"
        assert not is_correct(ex, f"{ex.answers[0]} {ex.distractors[0]}")


def test_frame_gaps_are_checked_by_simple_rules() -> None:
    k1 = next(ex for ex in ALL if ex.id == "k1-10")
    name = k1.blanks[0]
    assert name.rule is BlankRule.CAPITAL
    assert blank_problem(name, "Sara") is None
    assert "capital" in (blank_problem(name, "sara") or "")

    verb = next(ex for ex in ALL if ex.id == "k2-10").blanks[1]
    assert blank_problem(verb, "lese") is None
    assert "-e" in (blank_problem(verb, "lesen") or "")
    assert "small letter" in (blank_problem(verb, "Lese") or "")

    month = next(ex for ex in ALL if ex.id == "k6-10").blanks[1]
    assert blank_problem(month, "März") is None and blank_problem(month, "mai") is not None
    assert "isn't one of" in (blank_problem(month, "Montag") or "")


def test_dictionary_examples_become_tile_exercises_only_when_plain_and_short() -> None:
    wid = uuid.uuid4()
    ex = example_exercise(wid, "Tisch", "Kommt, der Tisch ist gedeckt!", "Come, the table is set!")
    assert ex is not None and ex.kind is SentenceKind.ORDER
    assert ex.answers == ("Kommt, der Tisch ist gedeckt",) and ex.end == "!"
    assert ex.tiles == ("Kommt,", "der", "Tisch", "ist", "gedeckt")

    assert example_exercise(wid, "x", "Zu kurz.", "Too short.") is None
    assert example_exercise(wid, "x", "Er sagte: »Ja«.", "He said yes.") is None
    long = "Das ist ein sehr langer Satz mit viel zu vielen Wörtern darin."
    assert example_exercise(wid, "x", long, "A long sentence.") is None


# --- The API ------------------------------------------------------------------------------------


def test_lessons_are_listed_in_course_order_with_no_scores_yet(
    client: TestClient, as_user: SwitchUser
) -> None:
    lessons = client.get("/sentences/lessons").json()

    assert [x["book_chapter"] for x in lessons] == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, None]
    assert lessons[0]["title"] == "Guten Tag!" and lessons[0]["best_right"] is None
    assert lessons[-1]["id"] == "my-words" and lessons[-1]["exercise_count"] == 0

    k4 = lessons[3]
    assert [s["title"] for s in k4["sections"]] == [
        "Guten Appetit!", "Kommt ihr?", "Einkaufen im Supermarkt", "Die Grillparty",
        "Frühstück, Mittagessen, Abendessen", "Wörter lernen", "Berufe rund ums Essen",
    ]  # fmt: skip
    assert [x["key"] for x in k4["levels"]] == ["easy", "medium", "hard"]
    assert k4["levels"][0]["scope"] == "level:easy" and k4["levels"][0]["title"] == "Easy"
    assert k4["sections"][3]["scope"] == "section:grillparty"
    for x in lessons[:-1]:  # every exercise is counted once by level and once by section
        assert sum(s["exercise_count"] for s in x["levels"]) == x["exercise_count"]
        assert sum(s["exercise_count"] for s in x["sections"]) == x["exercise_count"]
        assert all(
            s["best_right"] is None and s["rounds"] == 0 for s in x["levels"] + x["sections"]
        )
    assert lessons[-1]["levels"] == lessons[-1]["sections"] == []

    lesson = client.get("/sentences/lessons/k1-hallo").json()
    assert lesson["exercises"][0]["kind"] == "order"
    assert lesson["sections"][1] == {"key": "hallo", "title": "Hallo! Tschüs!"}
    first = lesson["exercises"][0]
    assert (first["id"], first["section"], first["level"]) == ("k1-1", "hallo", "easy")
    frame = lesson["exercises"][-1]
    assert frame["kind"] == "frame" and len(frame["blanks"]) == 3
    assert frame["blanks"][0]["rule"] == "capital"
    bank = next(e for e in lesson["exercises"] if e["kind"] == "bank")
    assert set(bank["distractors"]) <= set(bank["tiles"])

    assert client.get("/sentences/lessons/nope").status_code == 404


def test_my_words_uses_the_dictionary_examples_of_saved_words(
    client: TestClient, as_user: SwitchUser, db: Engine
) -> None:
    with db.begin() as conn:
        conn.execute(
            insert(DictionaryEntry),
            [
                {
                    "source_key": "Tisch|noun|0|1",
                    "lemma": "Tisch",
                    "lemma_lower": "tisch",
                    "pos": "noun",
                    "genders": ["m"],
                    "plurals": ["Tische"],
                    "plural_only": False,
                    "meanings": ["table"],
                    "example_de": "Der Tisch ist gedeckt.",
                    "example_en": "The table is set.",
                }
            ],
        )
    word = {"kind": "noun", "german": "Tisch", "article": "der", "meaning_en": "table"}
    assert (
        client.post("/words", json={**word, "dictionary_key": "Tisch|noun|0|1"}).status_code == 201
    )
    assert (
        client.post("/words", json={**word, "german": "Stuhl", "meaning_en": "chair"}).status_code
        == 201
    )

    summary = client.get("/sentences/lessons").json()[-1]
    assert summary["exercise_count"] == 1  # only the word with a dictionary example
    mine = client.get("/sentences/lessons/my-words").json()
    assert mine["sections"] == []
    exercise = mine["exercises"][0]
    assert exercise["prompt"] == "The table is set."
    assert exercise["section"] is None and exercise["level"] is None
    assert exercise["tiles"] == ["Der", "Tisch", "ist", "gedeckt"]

    as_user(uuid.uuid4())  # someone else sees none of it
    assert client.get("/sentences/lessons").json()[-1]["exercise_count"] == 0


def test_a_result_keeps_the_best_round_and_the_latest(
    client: TestClient, as_user: SwitchUser
) -> None:
    def save(right: int, total: int = 10) -> dict[str, object]:
        response = client.post(
            "/sentences/lessons/k1-hallo/result", json={"right": right, "total": total}
        )
        assert response.status_code == 200, response.text
        return response.json()

    assert save(6)["best_right"] == 6
    after = save(4)
    assert (after["best_right"], after["last_right"], after["rounds"]) == (6, 4, 2)
    assert save(9)["best_right"] == 9

    listed = client.get("/sentences/lessons").json()[0]
    assert (listed["best_right"], listed["rounds"]) == (9, 3)

    assert (
        client.post("/sentences/lessons/nope/result", json={"right": 1, "total": 2}).status_code
        == 404
    )
    assert (
        client.post("/sentences/lessons/k1-hallo/result", json={"right": 5, "total": 2}).status_code
        == 422
    )

    as_user(uuid.uuid4())
    assert client.get("/sentences/lessons").json()[0]["best_right"] is None


def test_a_resent_round_counts_once(client: TestClient, as_user: SwitchUser) -> None:
    """The app resends a queued round after a lost reply: the same request id counts once."""
    round_id = str(uuid.uuid4())
    body = {"right": 7, "total": 10, "request_id": round_id}
    first = client.post("/sentences/lessons/k1-hallo/result", json=body)
    again = client.post("/sentences/lessons/k1-hallo/result", json=body)
    assert first.status_code == again.status_code == 200
    assert again.json()["rounds"] == 1

    other = client.post(
        "/sentences/lessons/k1-hallo/result",
        json={"right": 4, "total": 10, "request_id": str(uuid.uuid4())},
    )
    assert other.json()["rounds"] == 2  # a different round still counts

    # Two learners may meet the same id: it is only a repeat for the learner who used it.
    as_user(uuid.uuid4())
    theirs = client.post("/sentences/lessons/k1-hallo/result", json=body)
    assert theirs.json()["rounds"] == 1


def test_scores_are_kept_per_level_and_per_section(client: TestClient, as_user: SwitchUser) -> None:
    def save(right: int, total: int, scope: str | None, lesson: str = "k4-essen") -> dict[str, Any]:
        body: dict[str, object] = {"right": right, "total": total}
        if scope is not None:
            body["scope"] = scope
        return client.post(f"/sentences/lessons/{lesson}/result", json=body).json()

    save(5, 10, "level:easy")
    after = save(8, 10, "level:easy")
    save(3, 10, "level:hard")
    save(2, 3, "section:grillparty")
    save(9, 10, None)  # an older app version: the whole lesson

    k4 = client.get("/sentences/lessons").json()[3]
    easy, medium, hard = k4["levels"]
    assert (easy["best_right"], easy["last_right"], easy["total"], easy["rounds"]) == (8, 8, 10, 2)
    assert medium["best_right"] is None and medium["rounds"] == 0
    assert (hard["best_right"], hard["rounds"]) == (3, 1)
    grill = next(s for s in k4["sections"] if s["key"] == "grillparty")
    assert (grill["best_right"], grill["total"]) == (2, 3)
    assert all(s["rounds"] == 0 for s in k4["sections"] if s["key"] != "grillparty")
    assert (k4["best_right"], k4["rounds"]) == (9, 1)  # whole-lesson rounds stay apart
    assert after["levels"][0]["best_right"] == 8  # the reply is the updated lesson summary

    # A round only counts for its own Kapitel.
    assert client.get("/sentences/lessons").json()[0]["levels"][0]["rounds"] == 0


def test_a_round_needs_a_scope_of_its_own_lesson(client: TestClient, as_user: SwitchUser) -> None:
    def status_of(lesson: str, scope: str) -> int:
        body = {"right": 1, "total": 2, "scope": scope}
        return client.post(f"/sentences/lessons/{lesson}/result", json=body).status_code

    assert status_of("k4-essen", "section:grillparty") == 200
    assert status_of("k4-essen", "section:hallo") == 422  # a Kapitel 1 section
    assert status_of("k4-essen", "level:expert") == 422
    assert status_of("k4-essen", "grillparty") == 422
    assert status_of("my-words", "level:easy") == 422  # my words have no levels
    assert status_of("my-words", "lesson") == 200
