// Run with `npm test`. The same cases as backend/tests/test_grammar_practice.py, so the instant
// check on the phone and the stored check on the server agree.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  GRAMMAR_ROUND_SIZE,
  filled,
  isCorrect,
  nearMiss,
  pickGrammarRound,
  scrambleTiles,
  shuffle,
  type Exercise,
} from "../src/features/grammar/practice";
import { emptyState, nextRound, recordAnswer, seededRandom } from "../src/features/practice/picker";

function ex(over: Partial<Exercise>): Exercise {
  return {
    id: "x",
    kind: "fill",
    prompt: "Ich ___ aus Pakistan. (kommen)",
    english: null,
    options: [],
    tiles: [],
    answers: ["komme"],
    exact_case: false,
    end: ".",
    hint: "h",
    why: "w",
    ...over,
  };
}

test("typed answers ignore spaces, the full stop and (usually) capitals", () => {
  const fill = ex({});
  assert.equal(isCorrect(fill, "komme"), true);
  assert.equal(isCorrect(fill, "  Komme. "), true);
  assert.equal(isCorrect(fill, "kommen"), false);
  assert.equal(isCorrect(fill, ""), false);
});

test("when the capital is the point, it must match", () => {
  const noun = ex({ prompt: "Ich trinke gern ___. (milk)", answers: ["Milch"], exact_case: true });
  assert.equal(isCorrect(noun, "Milch"), true);
  assert.equal(isCorrect(noun, "milch"), false);
  assert.match(nearMiss(noun, "milch") ?? "", /capital/);
});

test("choices must match exactly, capitals included", () => {
  const choice = ex({
    kind: "choice",
    options: ["Ich habe einen hund.", "Ich habe einen Hund."],
    answers: ["Ich habe einen Hund."],
  });
  assert.equal(isCorrect(choice, "Ich habe einen Hund."), true);
  assert.equal(isCorrect(choice, "Ich habe einen hund."), false);
});

test("a missing umlaut is wrong, with a tip that says so", () => {
  const plural = ex({ prompt: "ein Apfel, zwei ___", answers: ["Äpfel"], exact_case: true });
  assert.equal(isCorrect(plural, "Apfel"), false);
  assert.match(nearMiss(plural, "Apfel") ?? "", /ä, ö, ü/);
  assert.equal(nearMiss(plural, "Äpfel"), null);
});

test("word order accepts every listed order, whatever the tiles' capitals", () => {
  const order = ex({
    kind: "order",
    prompt: "Today I'm learning German.",
    tiles: ["Heute", "lerne", "ich", "Deutsch"],
    answers: ["Heute lerne ich Deutsch", "Ich lerne heute Deutsch"],
  });
  assert.equal(isCorrect(order, "Heute lerne ich Deutsch"), true);
  assert.equal(isCorrect(order, "ich lerne Heute Deutsch"), true);
  assert.equal(isCorrect(order, "Heute ich lerne Deutsch"), false);
});

test("scrambled tiles are never already a right answer, when another order exists", () => {
  const order = ex({ kind: "order", tiles: ["Wo", "wohnst", "du"], answers: ["Wo wohnst du"] });
  let seed = 0;
  const notRandom = () => [0.99, 0.99, 0.99, 0.1, 0.5][seed++ % 5]; // first shuffle = unchanged
  for (let i = 0; i < 20; i++) {
    const tiles = scrambleTiles(order, notRandom);
    assert.deepEqual([...tiles].sort(), [...order.tiles].sort());
    assert.equal(isCorrect(order, tiles.join(" ")), false);
  }
});

test("shuffle keeps every item and does not change the original", () => {
  const items = [1, 2, 3, 4, 5];
  const out = shuffle(items);
  assert.deepEqual([...out].sort(), items);
  assert.deepEqual(items, [1, 2, 3, 4, 5]);
});

test("the answer is shown inside the sentence", () => {
  assert.equal(filled("Ich ___ aus Pakistan. (kommen)", "komme"), "Ich komme aus Pakistan. (kommen)");
  assert.equal(filled("Which sentence is right?", "Ich habe einen Hund."), "Ich habe einen Hund.");
});

const KINDS: Exercise["kind"][] = ["choice", "fill", "order", "bank", "frame"];
const pool = (n: number) => Array.from({ length: n }, (_, i) => ex({ id: `g-${i}`, kind: KINDS[i % KINDS.length]! }));

test("a rule with up to ten exercises gives every one of them, in a new order each round", () => {
  const exercises = pool(9);
  let state = emptyState();
  const orders: string[] = [];
  for (let r = 0; r < 4; r++) {
    state = nextRound(state);
    const round = pickGrammarRound(exercises, state, seededRandom(`r${r}`));
    assert.deepEqual(round.map((e) => e.id).sort(), exercises.map((e) => e.id).sort());
    orders.push(round.map((e) => e.id).join());
    for (const e of round) state = recordAnswer(state, e.id, true);
  }
  assert.ok(new Set(orders).size > 1, "the order changes between rounds");
});

test("a bigger pool gives a round of ten that holds back what was just done", () => {
  const exercises = pool(25);
  let state = nextRound(emptyState());
  const first = pickGrammarRound(exercises, state, seededRandom("a"));
  assert.equal(first.length, GRAMMAR_ROUND_SIZE);
  for (const e of first) state = recordAnswer(state, e.id, true);
  state = nextRound(state);
  const second = pickGrammarRound(exercises, state, seededRandom("b"));
  const again = second.filter((e) => first.some((f) => f.id === e.id));
  assert.equal(again.length, 0, "fifteen fresh exercises are left, so none repeats");
});

test("an exercise answered wrongly comes back sooner than one answered right", () => {
  const exercises = pool(25);
  const hits = { wrong: 0, right: 0 };
  for (let seed = 0; seed < 60; seed++) {
    let state = nextRound(emptyState());
    state = recordAnswer(state, "g-0", false);
    state = recordAnswer(state, "g-1", true);
    for (let r = 0; r < 4; r++) state = nextRound(state);
    const round = pickGrammarRound(exercises, state, seededRandom(`s${seed}`));
    if (round.some((e) => e.id === "g-0")) hits.wrong++;
    if (round.some((e) => e.id === "g-1")) hits.right++;
  }
  assert.ok(hits.wrong >= hits.right, `wrong ${hits.wrong} vs right ${hits.right}`);
});
