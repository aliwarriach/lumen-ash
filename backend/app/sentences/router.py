import random
import re
from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.core.auth import CurrentUserDep
from app.core.database import SessionDep
from app.core.requests import first_time
from app.dictionary.models import DictionaryEntry
from app.sentences.content import (
    BY_ID,
    LESSONS,
    Lesson,
    SentenceExercise,
    SentenceKind,
    SentenceLevel,
)
from app.sentences.models import WHOLE_LESSON, SentenceResult
from app.sentences.schemas import (
    BlankOut,
    LessonOut,
    LessonResultIn,
    LessonSummaryOut,
    SentenceExerciseOut,
    SentenceScopeOut,
    SentenceSectionOut,
)
from app.vocabulary.models import VocabWord

router = APIRouter(tags=["sentences"])

MY_WORDS = "my-words"
MY_WORDS_TITLE = "From my words"
MY_WORDS_TOPIC = "Real sentences with words you have saved"
MY_WORDS_MAX = 10
# A dictionary example becomes a tile exercise only if it is a short, plain sentence.
_PLAIN = re.compile(r"^[^\W\d_][\w'äöüÄÖÜß ,-]*[.?!]?$")
_MIN_WORDS, _MAX_WORDS = 3, 9


def _exercise_out(ex: SentenceExercise) -> SentenceExerciseOut:
    return SentenceExerciseOut(
        id=ex.id,
        kind=ex.kind,
        prompt=ex.prompt,
        english=ex.english,
        options=list(ex.options),
        tiles=list(ex.tiles),
        distractors=list(ex.distractors),
        blanks=[
            BlankOut(
                label=b.label,
                example=b.example,
                rule=b.rule,
                accepted=list(b.accepted),
                ends_with=b.ends_with,
            )
            for b in ex.blanks
        ],
        answers=list(ex.answers),
        end=ex.end,
        hint=ex.hint,
        why=ex.why,
        section=ex.section,
        level=ex.level,
    )


def example_exercise(
    word_id: UUID, german: str, example: str, english: str
) -> SentenceExercise | None:
    """A tile exercise from a dictionary example sentence, or None if it isn't suitable."""
    text = example.strip()
    if not _PLAIN.match(text):
        return None
    end = text[-1] if text[-1] in ".?!" else "."
    sentence = text.rstrip(".?!").strip()
    words = sentence.split(" ")
    if not _MIN_WORDS <= len(words) <= _MAX_WORDS:
        return None
    return SentenceExercise(
        id=f"w-{word_id}",
        kind=SentenceKind.ORDER,
        prompt=english.strip(),
        answers=(sentence,),
        hint=f"It uses your word '{german}'. Find the verb: it is usually second.",
        why=f"A real example sentence for '{german}' (Wiktionary).",
        end=end,
    )


async def _my_words(session: SessionDep, user_id: UUID) -> list[SentenceExercise]:
    rows = await session.execute(
        select(
            VocabWord.id, VocabWord.german, DictionaryEntry.example_de, DictionaryEntry.example_en
        )
        .join(DictionaryEntry, DictionaryEntry.source_key == VocabWord.dictionary_key)
        .where(
            VocabWord.user_id == user_id,
            DictionaryEntry.example_de.is_not(None),
            DictionaryEntry.example_en.is_not(None),
        )
        .order_by(VocabWord.created_at.desc())
        .limit(50)
    )
    out: list[SentenceExercise] = []
    for word_id, german, example_de, example_en in rows:
        if not example_de or not example_en:
            continue
        ex = example_exercise(word_id, german, example_de, example_en)
        if ex is not None:
            out.append(ex)
        if len(out) >= MY_WORDS_MAX:
            break
    return out


Results = dict[tuple[str, str], SentenceResult]  # by (lesson id, scope)


async def _results(session: SessionDep, user_id: UUID) -> Results:
    rows = await session.scalars(select(SentenceResult).where(SentenceResult.user_id == user_id))
    return {(r.lesson_id, r.scope): r for r in rows}


def level_scope(level: SentenceLevel) -> str:
    return f"level:{level}"


def section_scope(key: str) -> str:
    return f"section:{key}"


def _scopes(lesson: Lesson) -> set[str]:
    """The scopes a round of this lesson may be saved under."""
    return {
        WHOLE_LESSON,
        *(level_scope(level) for level in SentenceLevel),
        *(section_scope(s.key) for s in lesson.sections),
    }


def _scope_out(key: str, title: str, scope: str, count: int,
               result: SentenceResult | None) -> SentenceScopeOut:  # fmt: skip
    return SentenceScopeOut(
        key=key,
        title=title,
        scope=scope,
        exercise_count=count,
        best_right=result.best_right if result else None,
        last_right=result.last_right if result else None,
        total=result.total if result else None,
        rounds=result.rounds if result else 0,
    )


def _summary(lesson_id: str, chapter: int | None, title: str, topic: str, count: int,
             result: SentenceResult | None, levels: list[SentenceScopeOut] | None = None,
             sections: list[SentenceScopeOut] | None = None) -> LessonSummaryOut:  # fmt: skip
    return LessonSummaryOut(
        id=lesson_id,
        book_chapter=chapter,
        title=title,
        topic=topic,
        exercise_count=count,
        best_right=result.best_right if result else None,
        last_right=result.last_right if result else None,
        rounds=result.rounds if result else 0,
        levels=levels or [],
        sections=sections or [],
    )


def _lesson_summary(lesson: Lesson, results: Results) -> LessonSummaryOut:
    def scope(scope: str, key: str, title: str, count: int) -> SentenceScopeOut:
        return _scope_out(key, title, scope, count, results.get((lesson.id, scope)))

    levels = [
        scope(level_scope(level), level, level.capitalize(),
              sum(1 for ex in lesson.exercises if ex.level is level))
        for level in SentenceLevel
    ]  # fmt: skip
    sections = [
        scope(section_scope(s.key), s.key, s.title,
              sum(1 for ex in lesson.exercises if ex.section == s.key))
        for s in lesson.sections
    ]  # fmt: skip
    return _summary(
        lesson.id,
        lesson.book_chapter,
        lesson.title,
        lesson.topic,
        len(lesson.exercises),
        results.get((lesson.id, WHOLE_LESSON)),
        levels,
        sections,
    )


@router.get("/sentences/lessons")
async def list_lessons(user: CurrentUserDep, session: SessionDep) -> list[LessonSummaryOut]:
    """The sentence lessons in course order, then the learner's own words (if they have any
    suitable example sentences). A Kapitel lists its levels and its sections, each with the
    number of exercises and the learner's best score in it."""
    results = await _results(session, user.id)
    out = [_lesson_summary(x, results) for x in LESSONS]
    mine = await _my_words(session, user.id)
    out.append(
        _summary(MY_WORDS, None, MY_WORDS_TITLE, MY_WORDS_TOPIC, len(mine),
                 results.get((MY_WORDS, WHOLE_LESSON)))
    )  # fmt: skip
    return out


@router.get("/sentences/lessons/{lesson_id}")
async def get_lesson(lesson_id: str, user: CurrentUserDep, session: SessionDep) -> LessonOut:
    if lesson_id == MY_WORDS:
        mine = await _my_words(session, user.id)
        random.shuffle(mine)
        return LessonOut(
            id=MY_WORDS,
            book_chapter=None,
            title=MY_WORDS_TITLE,
            topic=MY_WORDS_TOPIC,
            sections=[],
            exercises=[_exercise_out(ex) for ex in mine],
        )
    lesson: Lesson | None = BY_ID.get(lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown lesson")
    return LessonOut(
        id=lesson.id,
        book_chapter=lesson.book_chapter,
        title=lesson.title,
        topic=lesson.topic,
        sections=[SentenceSectionOut(key=s.key, title=s.title) for s in lesson.sections],
        exercises=[_exercise_out(ex) for ex in lesson.exercises],
    )


@router.post("/sentences/lessons/{lesson_id}/result")
async def save_result(
    lesson_id: str, body: LessonResultIn, user: CurrentUserDep, session: SessionDep
) -> LessonSummaryOut:
    """Records one finished round in its scope (a level, a section, or the whole lesson): keeps
    the best score and the latest."""
    lesson = BY_ID.get(lesson_id)
    if lesson is None and lesson_id != MY_WORDS:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown lesson")
    allowed = _scopes(lesson) if lesson else {WHOLE_LESSON}
    if body.scope not in allowed:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown scope for this lesson")
    if body.right > body.total:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "More right than asked")
    if await first_time(session, user.id, body.request_id):  # a resent round counts once
        stmt = insert(SentenceResult).values(
            user_id=user.id,
            lesson_id=lesson_id,
            scope=body.scope,
            best_right=body.right,
            last_right=body.right,
            total=body.total,
            rounds=1,
        )
        await session.execute(
            stmt.on_conflict_do_update(
                constraint="uq_sentence_results_scope",
                set_={
                    "best_right": func.greatest(
                        SentenceResult.best_right, stmt.excluded.best_right
                    ),
                    "last_right": stmt.excluded.last_right,
                    "total": stmt.excluded.total,
                    "rounds": SentenceResult.rounds + 1,
                },
            )
        )
    await session.commit()
    results = await _results(session, user.id)
    if lesson is None:
        result = results[(MY_WORDS, WHOLE_LESSON)]
        return _summary(MY_WORDS, None, MY_WORDS_TITLE, MY_WORDS_TOPIC, body.total, result)
    return _lesson_summary(lesson, results)
