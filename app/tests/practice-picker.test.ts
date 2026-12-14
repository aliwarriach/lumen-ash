// Run with `npm test`. The practice round picker: no repeats while the pool allows it, less-seen
// and often-wrong items first, balanced groups, and state that survives being stored.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  EXPOSURE_RANGE,
  emptyState,
  forget,
  itemWeight,
  nextRound,
  pickRound,
  recordAnswer,
  recordShown,
  restoreState,
  seededRandom,
  type PickOptions,
  type PickerState,
} from "../src/features/practice/picker";

type Item = { id: string; group: string };

const items = (n: number, group = (i: number) => "g"): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `i${i}`, group: group(i) }));

const opts = (state: PickerState, size: number, seed: string, extra: Partial<PickOptions<Item>> = {}) => ({
  size,
  state,
  id: (x: Item) => x.id,
  random: seededRandom(seed),
  ...extra,
});

/** Plays `rounds` rounds: start a round, pick it, answer every item (right unless `wrong` says). */
function play(
  pool: Item[],
  size: number,
  rounds: number,
  seed: string,
  wrong: (id: string) => boolean = () => false,
  start: PickerState = emptyState(),
) {
  let state = start;
  const history: string[][] = [];
  for (let r = 0; r < rounds; r++) {
    state = nextRound(state);
    const round = pickRound(pool, opts(state, size, `${seed}-${r}`));
    for (const x of round) state = recordAnswer(state, x.id, !wrong(x.id));
    history.push(round.map((x) => x.id));
  }
  return { state, history };
}

test("a new round shares nothing with the last two while the pool is big enough", () => {
  for (const seed of ["a", "b", "c"]) {
    const { history } = play(items(30), 10, 12, seed);
    for (let r = 1; r < history.length; r++) {
      const recent = new Set([...history[r - 1]!, ...(history[r - 2] ?? [])]);
      assert.deepEqual(history[r]!.filter((id) => recent.has(id)), [], `round ${r}, seed ${seed}`);
    }
  }
});

test("a pool no bigger than the round gives every item once, in a new order", () => {
  const pool = items(7);
  const state = emptyState();
  const a = pickRound(pool, opts(state, 10, "x")).map((x) => x.id);
  const b = pickRound(pool, opts(state, 10, "y")).map((x) => x.id);
  assert.deepEqual([...a].sort(), pool.map((x) => x.id).sort());
  assert.equal(new Set(a).size, 7);
  assert.notDeepEqual(a, b);
});

test("a pool just bigger than the round always includes the items left out last time", () => {
  for (const seed of ["a", "b", "c", "d"]) {
    const pool = items(12);
    const { state, history } = play(pool, 10, 1, seed);
    const leftOut = pool.map((x) => x.id).filter((id) => !history[0]!.includes(id));
    const next = pickRound(pool, opts(nextRound(state), 10, `${seed}-next`)).map((x) => x.id);
    for (const id of leftOut) assert.ok(next.includes(id), `${id} missing, seed ${seed}`);
  }
});

test("over many rounds every item is asked about equally often", () => {
  const { state } = play(items(50), 10, 25, "fair");
  const seen = Object.values(state.items).map((s) => s.seen);
  assert.equal(seen.length, 50);
  // 250 answers over 50 items is 5 each; a random draw stays within one view of that.
  assert.ok(Math.max(...seen) - Math.min(...seen) <= 2, `seen ranges ${Math.min(...seen)}..${Math.max(...seen)}`);
});

test("items answered wrong come back more often than items answered right", () => {
  const pool = items(100);
  const hard = new Set(["i0", "i1", "i2", "i3", "i4"]);
  const { state } = play(pool, 10, 60, "wrong", (id) => hard.has(id));
  const mean = (ids: string[]) => ids.reduce((a, id) => a + (state.items[id]?.seen ?? 0), 0) / ids.length;
  const others = pool.map((x) => x.id).filter((id) => !hard.has(id));
  assert.ok(mean([...hard]) > mean(others) * 2, `hard ${mean([...hard])}, others ${mean(others)}`);
});

test("in a small pool, an always-wrong item comes back every other round", () => {
  const { state, history } = play(items(40), 10, 60, "small", (id) => id === "i0");
  assert.ok(state.items.i0!.seen >= 27, `seen ${state.items.i0!.seen} of at most 30`);
  // ...but never in the very next round.
  for (let r = 1; r < history.length; r++) {
    assert.ok(!(history[r]!.includes("i0") && history[r - 1]!.includes("i0")), `round ${r}`);
  }
});

test("a mistake answered right again goes back to the normal two-round hold-back", () => {
  let state = nextRound(emptyState());
  state = recordAnswer(state, "i0", false);
  state = recordAnswer(state, "i0", true); // wrong score 0.5: no longer an open mistake
  state = nextRound(nextRound(state));
  const round = pickRound(items(30), opts(state, 10, "healed")).map((x) => x.id);
  assert.ok(!round.includes("i0"));
});

test("a never-seen item is far more likely than an often-seen one, but only within limits", () => {
  const often = { seen: 20, wrong: 0, lastRound: 0 };
  const fresh = itemWeight(undefined, 20, 100);
  const veteran = itemWeight(often, 20, 100);
  const recentVeteran = itemWeight({ ...often, lastRound: 97 }, 20, 100);
  assert.ok(fresh > veteran);
  // Exposure is capped, so a word saved today doesn't flood every round: at most x4 exposure, x2 staleness.
  assert.ok(fresh / recentVeteran <= EXPOSURE_RANGE * 2 + 1e-9);
});

test("a word added to a well-practised pool joins rounds but doesn't take over", () => {
  const pool = items(40);
  let { state } = play(pool, 10, 40, "old");
  const withNew = [...pool, { id: "new", group: "g" }];
  let times = 0;
  for (let r = 0; r < 30; r++) {
    state = nextRound(state);
    const round = pickRound(withNew, opts(state, 10, `new-${r}`));
    if (round.some((x) => x.id === "new")) times++;
    for (const x of round) state = recordAnswer(state, x.id, true);
  }
  assert.ok(times >= 3, `asked ${times} times`);
  assert.ok(times <= 10, `asked ${times} times`); // the cooldown allows at most every third round
});

test("maxPerGroup keeps a mixed round spread over rules", () => {
  const pool = items(50, (i) => `rule${i % 5}`);
  for (const seed of ["a", "b", "c"]) {
    const round = pickRound(pool, opts(emptyState(), 10, seed, { group: (x) => x.group, maxPerGroup: 2 }));
    assert.equal(round.length, 10);
    const per = new Map<string, number>();
    for (const x of round) per.set(x.group, (per.get(x.group) ?? 0) + 1);
    assert.ok([...per.values()].every((n) => n <= 2), JSON.stringify([...per]));
  }
});

test("maxPerGroup gives way when the round can't be filled otherwise", () => {
  const round = pickRound(items(8), opts(emptyState(), 5, "cap", { group: (x) => x.group, maxPerGroup: 2 }));
  assert.equal(round.length, 5);
});

test("not repeating comes before maxPerGroup", () => {
  const pool = items(6, (i) => (i < 3 ? "A" : "B"));
  let state = nextRound(emptyState());
  for (const id of ["i3", "i4", "i5"]) state = recordAnswer(state, id, true);
  state = nextRound(state);
  const round = pickRound(pool, opts(state, 3, "fresh", { group: (x) => x.group, maxPerGroup: 1 }));
  assert.deepEqual(round.map((x) => x.id).sort(), ["i0", "i1", "i2"]);
});

test("groups are balanced even when one group is much bigger", () => {
  const pool = items(36, (i) => (i < 30 ? "der" : i < 33 ? "die" : "das"));
  let small = 0;
  for (let s = 0; s < 50; s++) {
    const round = pickRound(pool, opts(emptyState(), 9, `bal-${s}`, { group: (x) => x.group }));
    small += round.filter((x) => x.group !== "der").length;
  }
  // A plain shuffle averages 1.5 die/das nouns in 9; the picker should give about 4 or more.
  assert.ok(small / 50 >= 4, `average ${small / 50}`);
});

test("the same group doesn't come twice in a row when that can be avoided", () => {
  const pool = items(30, (i) => ["der", "die", "das"][i % 3]!);
  for (const seed of ["a", "b", "c", "d"]) {
    const round = pickRound(pool, opts(emptyState(), 9, seed, { group: (x) => x.group }));
    for (let i = 1; i < round.length; i++) assert.notEqual(round[i]!.group, round[i - 1]!.group, seed);
  }
});

test("a boost makes an item more likely, and a boost of 0 still leaves it reachable", () => {
  const pool = items(20);
  let boosted = 0;
  for (let s = 0; s < 100; s++) {
    const round = pickRound(pool, opts(emptyState(), 2, `boost-${s}`, { boost: (x) => (x.id === "i5" ? 5 : 1) }));
    if (round.some((x) => x.id === "i5")) boosted++;
  }
  assert.ok(boosted > 30, `picked ${boosted} of 100`); // about 10 without the boost
  const all = pickRound(pool, opts(emptyState(), 20, "zero", { boost: () => 0 }));
  assert.equal(all.length, 20);
});

test("the same seed gives the same round, e.g. Today's words for the whole day", () => {
  const pool = items(40);
  const a = pickRound(pool, opts(emptyState(), 5, "user1|2026-12-14")).map((x) => x.id);
  const b = pickRound(pool, opts(emptyState(), 5, "user1|2026-12-14")).map((x) => x.id);
  const c = pickRound(pool, opts(emptyState(), 5, "user1|2026-12-15")).map((x) => x.id);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const r = seededRandom("s");
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test("picking never changes the state, ignores duplicate ids and handles empty input", () => {
  const state = recordAnswer(nextRound(emptyState()), "i1", false);
  const before = JSON.stringify(state);
  const pool = [...items(5), { id: "i1", group: "g" }];
  const round = pickRound(pool, opts(state, 10, "dup"));
  assert.equal(JSON.stringify(state), before);
  assert.equal(round.length, 5);
  assert.deepEqual(pickRound([], opts(state, 10, "e")), []);
  assert.deepEqual(pickRound(items(5), opts(state, 0, "e")), []);
});

test("answers: seen counts up, a wrong answer adds 1, a right one halves it until it is gone", () => {
  let s = nextRound(emptyState());
  s = recordAnswer(s, "a", false);
  s = recordAnswer(s, "a", false);
  assert.deepEqual(s.items.a, { seen: 2, wrong: 2, lastRound: 1 });
  s = nextRound(s);
  s = recordAnswer(s, "a", true);
  assert.deepEqual(s.items.a, { seen: 3, wrong: 1, lastRound: 2 });
  for (let i = 0; i < 6; i++) s = recordAnswer(s, "a", true);
  assert.equal(s.items.a!.wrong, 0);
  for (let i = 0; i < 10; i++) s = recordAnswer(s, "b", false);
  assert.equal(s.items.b!.wrong, 5); // capped
  s = recordShown(s, "b");
  assert.equal(s.items.b!.seen, 11);
  assert.equal(s.items.b!.wrong, 5);
});

test("forget drops deleted items and keeps the rest", () => {
  let s = recordAnswer(recordAnswer(emptyState(), "a", true), "b", true);
  s = forget(s, ["b", "c"]);
  assert.deepEqual(Object.keys(s.items), ["b"]);
});

test("stored state survives a round trip, and damaged state reads as never seen", () => {
  const { state } = play(items(20), 10, 3, "store", (id) => id === "i3");
  assert.deepEqual(restoreState(JSON.parse(JSON.stringify(state))), state);
  assert.deepEqual(restoreState(null), emptyState());
  assert.deepEqual(restoreState("oops"), emptyState());
  assert.deepEqual(restoreState({ round: "x", items: [] }), emptyState());
  const fixed = restoreState({
    round: 4,
    items: {
      ok: { seen: 2, wrong: 1.5, lastRound: 3 },
      future: { seen: 1, wrong: 0, lastRound: 99 },
      bad: { seen: -1 },
      weird: { seen: 3, wrong: Infinity, lastRound: "?" },
      junk: 7,
    },
  });
  assert.deepEqual(fixed, {
    round: 4,
    items: {
      ok: { seen: 2, wrong: 1.5, lastRound: 3 },
      future: { seen: 1, wrong: 0, lastRound: 4 },
      weird: { seen: 3, wrong: 0, lastRound: 0 },
    },
  });
});
