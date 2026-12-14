// Run with `npm test`. Today's spoken words: chosen on the phone from the server's pool, the same
// all day, different on the next day.
import assert from "node:assert/strict";
import { test } from "node:test";

import type { Dashboard } from "../src/features/dashboard/api";
import {
  TODAY_WORDS,
  chooseTodayWords,
  restoreStored,
  withTodayWords,
  type PoolWord,
} from "../src/features/dashboard/todayWords";
import { seededRandom } from "../src/features/practice/picker";

type PlanItem = Dashboard["plan"]["items"][number];

const word = (i: number, weak = false): PoolWord => ({ id: `w${i}`, text: `Wort ${i}`, weak });
const pool = (n: number, weak = 0) => Array.from({ length: n }, (_, i) => word(i, i < weak));

const item: PlanItem = {
  id: "speaking",
  kind: "speaking",
  title: "Say these aloud: der Tisch",
  why: "Your newest words.",
  minutes: 5,
  done: null,
  pattern_key: null,
  chapter_id: null,
  resource_id: null,
  task_id: null,
  class_task_id: null,
  url: null,
  words: ["der Tisch"],
  word_pool: [],
};

test("five different words are drawn from the pool, all of it when it is smaller", () => {
  const { words } = chooseTodayWords(null, "2026-12-14", pool(30), seededRandom("a"));
  assert.equal(words.length, TODAY_WORDS);
  assert.equal(new Set(words.map((w) => w.id)).size, TODAY_WORDS);
  assert.equal(chooseTodayWords(null, "2026-12-14", pool(3)).words.length, 3);
  assert.deepEqual(chooseTodayWords(null, "2026-12-14", []).words, []);
});

test("asked again on the same day, it gives the same words, even if the pool is re-sent", () => {
  const first = chooseTodayWords(null, "2026-12-14", pool(30), seededRandom("a"));
  const again = chooseTodayWords(first.stored, "2026-12-14", [...pool(30)].reverse(), seededRandom("zzz"));
  assert.deepEqual(again.words.map((w) => w.id), first.words.map((w) => w.id));
  assert.deepEqual(again.stored, first.stored);
});

test("the next day holds back the words just shown while others are left", () => {
  const p = pool(30);
  let stored = null as ReturnType<typeof chooseTodayWords>["stored"] | null;
  let previous: string[] = [];
  for (let day = 1; day <= 4; day++) {
    const r = chooseTodayWords(stored, `2026-12-${10 + day}`, p, seededRandom(`day${day}`));
    const ids = r.words.map((w) => w.id);
    assert.equal(ids.filter((id) => previous.includes(id)).length, 0, `day ${day} is all new words`);
    previous = ids;
    stored = r.stored;
  }
});

test("a word dropped from the pool leaves the day's words, and an empty choice is drawn again", () => {
  const first = chooseTodayWords(null, "2026-12-14", pool(30), seededRandom("a"));
  const gone = first.words[0]!.id;
  const rest = chooseTodayWords(first.stored, "2026-12-14", pool(30).filter((w) => w.id !== gone));
  assert.equal(rest.words.length, TODAY_WORDS - 1);
  const none = chooseTodayWords(first.stored, "2026-12-14", pool(30).map((w) => ({ ...w, id: `n${w.id}` })), seededRandom("b"));
  assert.equal(none.words.length, TODAY_WORDS);
});

test("words you got wrong lately are drawn more often than the others", () => {
  let weak = 0;
  let strong = 0;
  for (let s = 0; s < 80; s++) {
    // 5 weak and 25 other words: unweighted, a weak word is in a day's five 1 time in 6.
    for (const w of chooseTodayWords(null, "2026-12-14", pool(30, 5), seededRandom(`s${s}`)).words) {
      if (w.weak) weak++;
      else strong++;
    }
  }
  assert.ok(weak / (weak + strong) > 5 / 30 + 0.1, `weak share ${(weak / (weak + strong)).toFixed(2)}`);
});

test("damaged stored text counts as nothing stored", () => {
  assert.equal(restoreStored(null), null);
  assert.equal(restoreStored("x"), null);
  assert.equal(restoreStored({ date: 5, ids: [] }), null);
  const ok = restoreStored({ date: "2026-12-14", ids: ["w1", 7], picker: "junk" });
  assert.deepEqual(ok?.ids, ["w1"]);
  assert.deepEqual(ok?.picker, { round: 0, items: {} });
});

test("the speaking item reads with the chosen words and says whether any were wrong lately", () => {
  const weak = withTodayWords(item, [word(1, true), word(2)]);
  assert.equal(weak.title, "Say these aloud: Wort 1, Wort 2");
  assert.deepEqual(weak.words, ["Wort 1", "Wort 2"]);
  assert.match(weak.why, /^Includes words you got wrong in the last 30 days\./);
  const fresh = withTodayWords(item, [word(3)]);
  assert.match(fresh.why, /^A different pick from your words each day\./);
  assert.equal(withTodayWords(item, []), item, "no words: the server's item is left as it is");
});
