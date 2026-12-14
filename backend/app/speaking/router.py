from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse

from app.core.auth import CurrentUserDep
from app.speaking.content import BY_ID, EMBEDDED_FILES, TOPICS, Card
from app.speaking.schemas import (
    SpeakingCardOut,
    SpeakingPairOut,
    SpeakingTopicOut,
    SpeakingTopicSummaryOut,
)

router = APIRouter(tags=["speaking"])

# The recordings never change: a phone may keep one for a year.
_CACHE = "public, max-age=31536000, immutable"


def _card_out(card: Card) -> SpeakingCardOut:
    rec = card.recording
    audio_path = f"/speaking/audio/{rec.sentence_id}.mp3" if rec and rec.embedded else None
    credit: str | None = None
    link_url: str | None = None
    link_label: str | None = None
    if rec is not None:
        licence = rec.licence or "no licence set by the speaker"
        credit = f"Recorded by {rec.speaker} on Tatoeba, {licence}"
        link_url = rec.page
        link_label = "Tatoeba" if rec.embedded else "Hear the recording on Tatoeba"
    elif card.elsewhere is not None:
        link_url, link_label = card.elsewhere.url, card.elsewhere.label
    return SpeakingCardOut(
        english=card.english,
        german=card.german,
        audio_path=audio_path,
        credit=credit,
        link_url=link_url,
        link_label=link_label,
    )


@router.get("/speaking/topics")
async def list_topics(user: CurrentUserDep) -> list[SpeakingTopicSummaryOut]:
    """The speaking topics, each with how many question and answer pairs it has."""
    return [
        SpeakingTopicSummaryOut(
            id=t.id, title=t.title, subtitle=t.subtitle, pair_count=len(t.pairs)
        )
        for t in TOPICS
    ]


@router.get("/speaking/topics/{topic_id}")
async def get_topic(topic_id: str, user: CurrentUserDep) -> SpeakingTopicOut:
    """One topic with all its pairs: the English, the German and where each sound comes from."""
    topic = BY_ID.get(topic_id)
    if topic is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such topic")
    return SpeakingTopicOut(
        id=topic.id,
        title=topic.title,
        subtitle=topic.subtitle,
        pairs=[
            SpeakingPairOut(id=p.id, question=_card_out(p.question), answer=_card_out(p.answer))
            for p in topic.pairs
        ],
    )


@router.get("/speaking/audio/{sentence_id}.mp3")
async def get_audio(sentence_id: int) -> FileResponse:
    """A recording we may copy, unaltered. Public, like the Tatoeba page it comes from: the phone
    saves the file with a plain download that carries no login. Only the recordings named in the
    topics can be asked for, never a path."""
    file = EMBEDDED_FILES.get(sentence_id)
    if file is None or not file.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such recording")
    return FileResponse(file, media_type="audio/mpeg", headers={"Cache-Control": _CACHE})
