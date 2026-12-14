// Sentence rounds, as pure functions without React Native so `npm test` can run them. A Kapitel is
// practised either by level (one difficulty, every section) or by section (one book sub-topic,
// every level), never both. The phone has the Kapitel's full exercise set and filters it; the
// picker (features/practice/picker.ts) chooses a round that doesn't repeat. Plain rules, no AI.
import type { components } from "@/api/schema";
import { pickRound, type PickerState } from "@/features/practice/picker";

type Schemas = components["schemas"];
type Lesson = Schemas["LessonOut"];
type Exercise = Schemas["SentenceExerciseOut"];
type Summary = Schemas["LessonSummaryOut"];
type Level = Schemas["SentenceLevel"];

/** Exercises in one sentence round. */
export const ROUND_SIZE = 10;

/** The scope of "From my words" rounds, and of rounds saved before levels and sections. */
export const WHOLE_LESSON = "lesson";

const LEVELS: readonly Level[] = ["easy", "medium", "hard"];

export type Scope =
  | { kind: "lesson" }
  | { kind: "level"; level: Level }
  | { kind: "section"; key: string };

/** A scope as the server writes it ("level:easy", "section:grillparty", "lesson"), or null. */
export function parseScope(raw: string | undefined): Scope | null {
  if (raw === WHOLE_LESSON) return { kind: "lesson" };
  const [kind, value, ...rest] = (raw ?? "").split(":");
  if (rest.length > 0 || !value) return null;
  if (kind === "level") return (LEVELS as readonly string[]).includes(value) ? { kind, level: value as Level } : null;
  if (kind === "section") return { kind, key: value };
  return null;
}

/** The exercises a scope draws from. An unknown section has none. */
export function scopePool(lesson: Lesson, scope: Scope): Exercise[] {
  switch (scope.kind) {
    case "lesson":
      return lesson.exercises;
    case "level":
      return lesson.exercises.filter((ex) => ex.level === scope.level);
    case "section":
      return lesson.exercises.filter((ex) => ex.section === scope.key);
  }
}

/** What the round is called on screen: "Easy", or the book's section title. */
export function scopeTitle(lesson: Lesson, scope: Scope): string {
  switch (scope.kind) {
    case "lesson":
      return lesson.title;
    case "level":
      return scope.level.charAt(0).toUpperCase() + scope.level.slice(1);
    case "section":
      return lesson.sections.find((s) => s.key === scope.key)?.title ?? lesson.title;
  }
}

/**
 * One round from the pool. Balanced over exercise kinds. A level round keeps the picker's mixed
 * order; a section round goes from easy to hard, as the book does.
 */
export function pickSentenceRound(
  pool: readonly Exercise[],
  scope: Scope,
  state: PickerState,
  random?: () => number,
): Exercise[] {
  const round = pickRound(pool, { size: ROUND_SIZE, state, id: (ex) => ex.id, group: (ex) => ex.kind, random });
  if (scope.kind !== "section") return round;
  const rank = (ex: Exercise) => (ex.level ? LEVELS.indexOf(ex.level) : 0);
  return round.map((ex, i) => ({ ex, i })).sort((a, b) => rank(a.ex) - rank(b.ex) || a.i - b.i).map((x) => x.ex);
}

/** The lesson list after one round, with the server's rule (best and latest; one more round). */
export function withRoundResult(lesson: Summary, scope: string, right: number, total: number): Summary {
  if (scope === WHOLE_LESSON) {
    return {
      ...lesson,
      best_right: Math.max(lesson.best_right ?? 0, right),
      last_right: right,
      rounds: lesson.rounds + 1,
    };
  }
  const update = (s: Schemas["SentenceScopeOut"]) =>
    s.scope === scope
      ? { ...s, best_right: Math.max(s.best_right ?? 0, right), last_right: right, total, rounds: s.rounds + 1 }
      : s;
  return { ...lesson, levels: lesson.levels.map(update), sections: lesson.sections.map(update) };
}

/**
 * Whether the learner has done a round of this lesson. For a Kapitel only level and section rounds
 * count: whole-lesson scores from before levels and sections are kept but not shown.
 */
export function isStarted(lesson: Summary): boolean {
  if (lesson.book_chapter === null) return lesson.rounds > 0;
  return [...lesson.levels, ...lesson.sections].some((s) => s.rounds > 0);
}

/** Rounds done in a Kapitel by level or section. */
export function roundsDone(lesson: Summary): number {
  if (lesson.book_chapter === null) return lesson.rounds;
  // A round is saved under one scope only, so the level and section counts never overlap.
  return [...lesson.levels, ...lesson.sections].reduce((n, s) => n + s.rounds, 0);
}
