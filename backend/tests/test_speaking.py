"""Speaking cards: the content's licence rules and the three endpoints (no database needed)."""

import re
import uuid
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.core.auth import CurrentUser, get_current_user
from app.main import app
from app.speaking.content import AUDIO_DIR, BY_ID, EMBEDDABLE, TOPICS, Card

CARDS = [c for t in TOPICS for p in t.pairs for c in (p.question, p.answer)]
RECORDINGS = [c.recording for c in CARDS if c.recording is not None]


@pytest.fixture
def logged_in() -> Iterator[None]:
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(), email="learner@example.com"
    )
    yield
    app.dependency_overrides.pop(get_current_user, None)


def test_topics_and_pairs_have_unique_ids_and_every_card_has_english_and_german() -> None:
    pair_ids = [p.id for t in TOPICS for p in t.pairs]
    assert len(set(pair_ids)) == len(pair_ids) and len({t.id for t in TOPICS}) == len(TOPICS)
    for t in TOPICS:
        assert t.title and t.subtitle and len(t.pairs) >= 1, t.id
    for card in CARDS:
        assert card.english.strip() and card.german.strip()


def test_a_recording_is_copied_only_when_its_speaker_chose_a_licence_we_may_use() -> None:
    for rec in RECORDINGS:
        assert rec.embedded == (rec.licence in EMBEDDABLE), rec
        assert rec.file.is_file() == rec.embedded, f"{rec}: copy it if allowed, never otherwise"
    # Every file kept is used by a card, so nothing unlicensed or unused is shipped.
    used = {rec.file for rec in RECORDINGS if rec.embedded}
    assert set(AUDIO_DIR.glob("*.mp3")) == used


def test_every_recording_file_is_an_mp3_under_the_size_a_phone_should_fetch() -> None:
    for file in AUDIO_DIR.glob("*.mp3"):
        data = file.read_bytes()
        assert data[:3] == b"ID3" or data[:2] == b"\xff\xfb", file.name
        assert 1_000 < len(data) < 100_000, file.name


def test_a_card_without_a_copied_recording_says_where_to_hear_it_or_has_nothing_to_link() -> None:
    for card in CARDS:
        if card.recording is not None and not card.recording.embedded:
            assert card.recording.licence is None


def test_du_and_sie_questions_are_separate_cards_marked_in_the_english() -> None:
    for topic in TOPICS:
        for pair in topic.pairs:
            q = pair.question
            sie = bool({"Sie", "Ihnen"} & set(re.findall(r"\w+", q.german)))
            assert ("(Sie)" in q.english) == sie, (pair.id, q.english, q.german)


def test_topics_are_listed_then_opened(client: TestClient, logged_in: None) -> None:
    topics = client.get("/speaking/topics").json()
    assert [t["id"] for t in topics] == [t.id for t in TOPICS]
    assert topics[0]["pair_count"] == len(TOPICS[0].pairs)

    opened = client.get(f"/speaking/topics/{TOPICS[0].id}").json()
    assert len(opened["pairs"]) == len(TOPICS[0].pairs)
    first = opened["pairs"][0]
    assert first["question"]["german"] == "Wie heißt du?"
    # No licence was set for this recording: no file, a link to hear it, the phone voice plays.
    assert first["question"]["audio_path"] is None
    assert first["question"]["link_url"] == "https://tatoeba.org/en/sentences/show/451378"
    assert first["answer"]["audio_path"] == "/speaking/audio/1935119.mp3"
    assert first["answer"]["credit"] == "Recorded by Yeti on Tatoeba, CC BY 4.0"


def test_a_card_with_no_recording_may_link_to_where_it_can_be_heard(
    client: TestClient, logged_in: None
) -> None:
    pair = next(p for p in BY_ID["introductions"].pairs if p.id == "intro-from-du")
    out = next(
        p
        for p in client.get("/speaking/topics/introductions").json()["pairs"]
        if p["id"] == pair.id
    )["question"]
    assert out["audio_path"] is None and out["credit"] is None
    assert out["link_url"].startswith("https://coerll.utexas.edu/dib/")

    bare = next(p for p in BY_ID["introductions"].pairs if p.id == "intro-job-du").question
    assert bare == Card("What do you do for a living? (du)", "Was bist du von Beruf?")


def test_unknown_topic_is_404_and_the_topics_need_a_login(client: TestClient) -> None:
    assert client.get("/speaking/topics").status_code == 401
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id=uuid.uuid4(), email=None)
    try:
        assert client.get("/speaking/topics/nope").status_code == 404
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_a_recording_downloads_without_a_login_but_only_the_ones_we_may_copy(
    client: TestClient,
) -> None:
    ok = client.get("/speaking/audio/1935119.mp3")
    assert ok.status_code == 200 and ok.headers["content-type"] == "audio/mpeg"
    assert ok.content == (AUDIO_DIR / "1935119.mp3").read_bytes()
    assert "immutable" in ok.headers["cache-control"]
    # Oblomov's recording has no licence: nothing to serve. Neither is an unknown id.
    assert client.get("/speaking/audio/451378.mp3").status_code == 404
    assert client.get("/speaking/audio/999999999.mp3").status_code == 404
    assert client.get("/speaking/audio/..%2Fcontent.mp3").status_code in (404, 422)
