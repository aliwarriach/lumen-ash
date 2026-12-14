// Run with `npm test`. Sentence rounds: a level or a section of a Kapitel, filtered on the phone,
// picked without repeats, and the score kept per choice.
import assert from "node:assert/strict";
import { test } from "node:test";

import type { components } from "../src/api/schema";
import { emptyState, nextRound, recordAnswer, seededRandom } from "../src/features/practice/picker";
import {
  ROUND_SIZE,
  isStarted,
  parseScope,
  pickSentenceRound,
  roundsDone,
  scopePool,
  scopeTitle,
  withRoundResult,
} from "../src/features/sentences/rounds";

type Schemas = components["schemas"];
type Exercise = Schemas["SentenceExerciseOut"];
type Level = Schemas["SentenceLevel"];

const LEVELS: Level[] = ["easy", "medium", "hard"];
const KINDS: Exercise["kind"][] = ["order", "bank", "choice", "fill", "frame"];

function exercise(i: number, section: string, level: Level): Exercise {
  return {
    id: `k4-${i}`, kind: KINDS[i % KINDS.length]!, prompt: "p", english: null, options: [], tiles: [],
    distractors: [], blanks: [], answers: ["a"], exact_case: false, end: ".", hint: "h", why: "w",
    section, level,
  };
}

// 40 exercises over 4 sections, levels in turn: about 13 per level, 10 per section.
const SECTIONS = ["kommt-ihr", "supermarkt", "grillparty", "mahlzeiten"];
const lesson: Schemas["LessonOut"] = {
  id: "k4-essen", book_chapter: 4, title: "Guten Appetit!", topic: "Food",
  sections: SECTIONS.map((key) => ({ key, title: key === "grillparty" ? "Die Grillparty" : key })),
  exercises: Array.from({ length: 40 }, (_, i) => exercise(i, SECTIONS[i % 4]!, LEVELS[i % 3]!)),
};

const choice = (scope: string, key: string, count: number): Schemas["SentenceScopeOut"] => ({
  key, title: key, scope, exercise_count: count, best_right: null, last_right: null, total: null, rounds: 0,
});
const summary: Schemas["LessonSummaryOut"] = {
  id: "k4-essen", book_chapter: 4, title: "Guten Appetit!", topic: "Food", exercise_count: 40,
  best_right: 9, last_right: 9, rounds: 2, // a whole-lesson score from before levels and sections
  levels: LEVELS.map((l) => choice(`level:${l}`, l, 13)),
  sections: SECTIONS.map((s) => choice(`section:${s}`, s, 10)),
};

test("scopes are read as the server writes them, anything else is refused", () => {
  assert.deepEqual(parseScope("level:easy"), { kind: "level", level: "easy" });
  assert.deepEqual(parseScope("section:grillparty"), { kind: "section", key: "grillparty" });
  assert.deepEqual(parseScope("lesson"), { kind: "lesson" });
  for (const bad of ["level:expert", "level:", "section:", "grillparty", "", undefined, "section:a:b"]) {
    assert.equal(parseScope(bad), null, String(bad));
  }
});

test("a level takes every section at one difficulty; a section takes every level", () => {
  const hard = scopePool(lesson, { kind: "level", level: "hard" });
  assert.ok(hard.length > 0 && hard.every((ex) => ex.level === "hard"));
  assert.equal(new Set(hard.map((ex) => ex.section)).size, SECTIONS.length);

  const grill = scopePool(lesson, { kind: "section", key: "grillparty" });
  assert.ok(grill.every((ex) => ex.section === "grillparty"));
  assert.equal(new Set(grill.map((ex) => ex.level)).size, 3);

  assert.deepEqual(scopePool(lesson, { kind: "section", key: "nope" }), []);
  assert.equal(scopeTitle(lesson, { kind: "section", key: "grillparty" }), "Die Grillparty");
  assert.equal(scopeTitle(lesson, { kind: "level", level: "medium" }), "Medium");
});

test("rounds of a level don't repeat while the pool allows it, and come from the level only", () => {
  const scope = { kind: "level", level: "easy" } as const;
  const pool = scopePool(lesson, scope);
  let state = emptyState();
  let previous = new Set<string>();
  const random = seededRandom("easy");
  for (let r = 0; r < 6; r++) {
    state = nextRound(state);
    const round = pickSentenceRound(pool, scope, state, random);
    assert.equal(round.length, ROUND_SIZE);
    assert.equal(new Set(round.map((ex) => ex.id)).size, ROUND_SIZE, "no exercise twice in a round");
    assert.ok(round.every((ex) => ex.level === "easy"));
    // 14 easy exercises, 10 a round: the 4 not in the round just done always come, so only the
    // 6 still needed come back from it.
    const back = round.filter((ex) => previous.has(ex.id)).length;
    assert.equal(back, r === 0 ? 0 : ROUND_SIZE - (pool.length - ROUND_SIZE), `round ${r}`);
    for (const ex of round) state = recordAnswer(state, ex.id, true);
    previous = new Set(round.map((ex) => ex.id));
  }
});

test("a section round goes from easy to hard", () => {
  const scope = { kind: "section", key: "supermarkt" } as const;
  const round = pickSentenceRound(scopePool(lesson, scope), scope, nextRound(emptyState()), seededRandom("s"));
  const ranks = round.map((ex) => LEVELS.indexOf(ex.level!));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  assert.equal(round.length, 10, "a section smaller than a round gives every exercise");
});

test("a round's score goes to its own choice only, with the server's best-and-latest rule", () => {
  let s = withRoundResult(summary, "level:easy", 6, 10);
  s = withRoundResult(s, "level:easy", 4, 10);
  s = withRoundResult(s, "section:grillparty", 3, 3);
  const easy = s.levels[0]!;
  assert.deepEqual([easy.best_right, easy.last_right, easy.total, easy.rounds], [6, 4, 10, 2]);
  assert.equal(s.levels[1]!.rounds, 0);
  const grill = s.sections.find((x) => x.key === "grillparty")!;
  assert.deepEqual([grill.best_right, grill.total, grill.rounds], [3, 3, 1]);
  assert.deepEqual([s.best_right, s.rounds], [9, 2], "the whole-lesson score is untouched");

  const mine = withRoundResult({ ...summary, id: "my-words", book_chapter: null, levels: [], sections: [] }, "lesson", 7, 8);
  assert.deepEqual([mine.best_right, mine.last_right, mine.rounds], [9, 7, 3]);
});

test("only level and section rounds start a Kapitel; old whole-lesson scores are not shown", () => {
  assert.equal(isStarted(summary), false);
  assert.equal(roundsDone(summary), 0);
  const after = withRoundResult(withRoundResult(summary, "level:hard", 2, 10), "section:kommt-ihr", 5, 10);
  assert.equal(isStarted(after), true);
  assert.equal(roundsDone(after), 2);

  const mine = { ...summary, id: "my-words", book_chapter: null, levels: [], sections: [] };
  assert.equal(isStarted(mine), true, "my words keep their whole-lesson score");
  assert.equal(isStarted({ ...mine, rounds: 0 }), false);
});
