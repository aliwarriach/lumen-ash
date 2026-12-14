from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field

from app.sentences.content import BlankRule, SentenceKind, SentenceLevel
from app.sentences.models import WHOLE_LESSON


class BlankOut(BaseModel):
    label: str
    example: str
    rule: BlankRule
    accepted: list[str]
    ends_with: str | None


class SentenceExerciseOut(BaseModel):
    id: str
    kind: SentenceKind
    prompt: str = Field(description="order/bank: the English; choice/fill/frame: German with ___")
    english: str | None
    options: list[str] = Field(description="choice only")
    tiles: list[str] = Field(description="order/bank: the sentence's words, then any extras")
    distractors: list[str] = Field(description="bank only: the tiles that don't belong")
    blanks: list[BlankOut] = Field(description="frame only: one per ___")
    answers: list[str] = Field(description="Accepted answers (frame: a model answer)")
    exact_case: bool = False
    end: str
    hint: str
    why: str
    section: str | None = Field(description="The section key; null for the learner's own words")
    level: SentenceLevel | None = Field(description="Null for the learner's own words")


class SentenceSectionOut(BaseModel):
    key: str
    title: str


class SentenceScopeOut(BaseModel):
    """One way to practise a Kapitel (a level or a section) with the learner's score in it."""

    key: str = Field(description="The level or the section key")
    title: str
    scope: str = Field(
        description="Send this with a round's result: level:<level> or section:<key>"
    )
    exercise_count: int
    best_right: int | None = Field(description="null until a round in this scope is done")
    last_right: int | None
    total: int | None = Field(description="Exercises in the latest round")
    rounds: int


class LessonSummaryOut(BaseModel):
    id: str
    book_chapter: int | None = Field(description="null for the learner's own words")
    title: str
    topic: str
    exercise_count: int
    best_right: int | None = Field(
        description="Whole-lesson score: rounds saved before levels and sections, and my words"
    )
    last_right: int | None
    rounds: int
    levels: list[SentenceScopeOut] = Field(description="Easy, Medium, Hard; empty for my words")
    sections: list[SentenceScopeOut] = Field(description="In book order; empty for my words")


class LessonOut(BaseModel):
    id: str
    book_chapter: int | None
    title: str
    topic: str
    sections: list[SentenceSectionOut] = Field(description="In book order; empty for my words")
    exercises: list[SentenceExerciseOut]


class LessonResultIn(BaseModel):
    right: Annotated[int, Field(ge=0, le=100)]
    total: Annotated[int, Field(ge=1, le=100)]
    scope: str = Field(
        default=WHOLE_LESSON,
        max_length=40,
        description="level:<level> or section:<key> (from the lesson list); older app versions "
        "send none and are saved as the whole lesson",
    )
    request_id: UUID | None = Field(
        default=None, description="Made by the app; a resent round with the same id counts once"
    )
