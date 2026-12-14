from pydantic import BaseModel, Field


class SpeakingCardOut(BaseModel):
    english: str
    german: str
    audio_path: str | None = Field(
        description="A recording we may play, e.g. /speaking/audio/480.mp3; null otherwise "
        "(the phone's German voice is used instead)"
    )
    credit: str | None = Field(description="Who recorded it and under which licence")
    link_url: str | None = Field(description="Where the sentence can be heard or its credit read")
    link_label: str | None


class SpeakingPairOut(BaseModel):
    id: str
    question: SpeakingCardOut
    answer: SpeakingCardOut


class SpeakingTopicSummaryOut(BaseModel):
    id: str
    title: str
    subtitle: str
    pair_count: int


class SpeakingTopicOut(BaseModel):
    id: str
    title: str
    subtitle: str
    pairs: list[SpeakingPairOut]
