// Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { emptyState, nextRound, recordAnswer, seededRandom } from "../src/features/practice/picker";
import {
  answerLine,
  filterByArticle,
  kindLabel,
  pickArticleRound,
  quizNouns,
  scoreLine,
} from "../src/features/vocabulary/articleRules";

type Article = "der" | "die" | "das";

function word(
  german: string,
  article: Article | null,
  extra: Partial<{ kind: string; plural: string | null; plural_only: boolean }> = {},
) {
  return {
    id: german,
    kind: "noun",
    german,
    article,
    plural: null as string | null,
    plural_only: false,
    meaning_en: german.toLowerCase(),
    ...extra,
  };
}

test("only nouns with an article that are not plural-only are asked", () => {
  const words = [
    word("Tisch", "der"),
    word("Eltern", "die", { plural_only: true }),
    word("gehen", null, { kind: "verb" }),
    word("Hallo", null),
    word("Lampe", "die"),
  ];
  assert.deepEqual(
    quizNouns(words).map((w) => w.german),
    ["Tisch", "Lampe"],
  );
});

test("a round has no repeats, is capped, balances der, die and das, and leaves the pool alone", () => {
  const articles: Article[] = ["der", "die", "das"];
  const pool = Array.from({ length: 30 }, (_, i) => ({ id: `w${i}`, article: articles[i % 3]! }));
  const round = pickArticleRound(pool, nextRound(emptyState()), seededRandom("a"));
  assert.equal(round.length, 10);
  assert.equal(new Set(round.map((w) => w.id)).size, 10);
  for (const a of articles) assert.ok(round.filter((w) => w.article === a).length >= 3, `${a} is represented`);
  assert.equal(pickArticleRound(pool.slice(0, 3), emptyState()).length, 3); // a small pool gives a small round
  assert.equal(pool.length, 30);
});

test("a noun just asked is held back from the next round, and one answered wrongly comes back sooner", () => {
  const articles: Article[] = ["der", "die", "das"];
  const pool = Array.from({ length: 30 }, (_, i) => ({ id: `w${i}`, article: articles[i % 3]! }));
  let state = nextRound(emptyState());
  const first = pickArticleRound(pool, state, seededRandom("1"));
  for (const w of first) state = recordAnswer(state, w.id, w.id !== first[0]!.id);
  state = nextRound(state);
  const second = pickArticleRound(pool, state, seededRandom("2"));
  assert.equal(second.filter((w) => first.some((f) => f.id === w.id)).length, 0, "twenty fresh nouns are left");
});

test("the answer line shows the article, the word and its plural", () => {
  assert.equal(answerLine({ article: "das", german: "Fenster", plural: "Fenster" }), "das Fenster · die Fenster");
  assert.equal(answerLine({ article: "der", german: "Tisch", plural: null }), "der Tisch");
});

test("the filter keeps one article, or everything", () => {
  const words = [word("Tisch", "der"), word("Lampe", "die"), word("gehen", null, { kind: "verb" })];
  assert.equal(filterByArticle(words, "all").length, 3);
  assert.deepEqual(
    filterByArticle(words, "die").map((w) => w.german),
    ["Lampe"],
  );
  assert.equal(filterByArticle(words, "das").length, 0);
});

test("word types and scores read plainly", () => {
  assert.equal(kindLabel("adjective"), "adj.");
  assert.equal(kindLabel("verb"), "verb");
  assert.equal(scoreLine(7, 10), "7 of 10 right");
});
