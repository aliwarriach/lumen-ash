// Picking practice rounds that don't repeat, as pure functions, without React Native, so `npm test`
// can run them. One picker for every practice round. Plain rules, no AI. The counts it works from
// are the learner's own and stay on the phone.
//
// How a round is picked:
//  1. Cooldown tiers. An item answered in the last `cooldown` rounds is held back while enough
//     other items are left (an open mistake one round less, never the very next round); the round
//     is filled from the freshest tier down, so a new round is new whenever the pool allows it.
//  2. Weight, inside a tier: boost (from the caller, e.g. a weak rule) x exposure (seen less often
//     than the pool's median means more weight, capped both ways so a word saved today doesn't
//     flood every round) x errors (a fading wrong score) x staleness (not seen for a long time).
//  3. A weighted draw without replacement, in two steps: a group (der/die/das, exercise kind,
//     rule), less likely for each of its items already in the round, then an item in it.
//     `maxPerGroup` caps a group outright, but gives way before freshness (step 1) does.
//  4. The round is shuffled, then ordered so the same group doesn't come twice in a row.
import { shuffle } from "@/features/practice/check";

/** What the picker remembers about one item. */
export type ItemStats = {
  /** Times answered (or shown, for items that have no answer). */
  seen: number;
  /** Rises by 1 with each wrong answer, halves with each right one; 0 when it is all forgotten. */
  wrong: number;
  /** The round it was last answered in. */
  lastRound: number;
};

/** Everything the picker remembers for one activity: plain JSON, to be stored as it is. */
export type PickerState = { round: number; items: Record<string, ItemStats> };

export type PickOptions<T> = {
  /** Items in the round. A pool no bigger than this gives every item, in a new order. */
  size: number;
  state: PickerState;
  /** A stable id per item: what its counts are stored under. */
  id: (item: T) => string;
  /** What to balance a round over (der/die/das, exercise kind, rule, Kapitel). */
  group?: (item: T) => string;
  /** At most this many items of one group, unless the pool can't fill the round otherwise. */
  maxPerGroup?: number;
  /** An extra weight from the caller (e.g. 2 for a weak rule). 1 when left out. */
  boost?: (item: T) => number;
  /** Rounds an item is held back after being answered. */
  cooldown?: number;
  /** Injectable for tests and for a pick that must stay the same all day (see seededRandom). */
  random?: () => number;
};

/** Rounds an item is held back after being answered, while enough other items are left. */
export const COOLDOWN_ROUNDS = 2;
/** Exposure moves an item's weight at most this many times up or down. */
export const EXPOSURE_RANGE = 4;
/** The wrong score counts up to this much; it is stored up to WRONG_CAP. */
export const WRONG_WEIGHT_CAP = 3;
/** Weight added per point of wrong score: errors x10 at most, well above exposure's x4, so an
 * item that keeps going wrong beats one that is only seen less often. */
export const WRONG_WEIGHT = 3;
/** From this wrong score on, an item is held back one round less (but never zero), so mistakes
 * come back sooner. */
export const WRONG_SOONER = 1;
const WRONG_CAP = 5;
/** Rounds without an item until its staleness is full (x2). */
export const STALE_ROUNDS = 20;
/** Below this the wrong score is forgotten. */
const WRONG_FLOOR = 0.05;
/** A boost of 0 or less still leaves the item reachable, only very unlikely. */
const MIN_BOOST = 0.01;

export function emptyState(): PickerState {
  return { round: 0, items: {} };
}

/** Call when a new round starts, before picking it: answers are counted under this round. */
export function nextRound(state: PickerState): PickerState {
  return { ...state, round: state.round + 1 };
}

/** Count a first answer. Wrong answers raise the item's weight; right ones let that fade. */
export function recordAnswer(state: PickerState, id: string, correct: boolean): PickerState {
  const prev = state.items[id];
  const wrongBefore = prev?.wrong ?? 0;
  const halved = wrongBefore / 2;
  const wrong = correct ? (halved < WRONG_FLOOR ? 0 : halved) : Math.min(wrongBefore + 1, WRONG_CAP);
  return {
    ...state,
    items: { ...state.items, [id]: { seen: (prev?.seen ?? 0) + 1, wrong, lastRound: state.round } },
  };
}

/** Count an item that is shown but not answered (e.g. Today's words). Its wrong score is kept. */
export function recordShown(state: PickerState, id: string): PickerState {
  const prev = state.items[id];
  return {
    ...state,
    items: {
      ...state.items,
      [id]: { seen: (prev?.seen ?? 0) + 1, wrong: prev?.wrong ?? 0, lastRound: state.round },
    },
  };
}

/**
 * Drop the counts of items that no longer exist (a deleted word). Pass every id the activity can
 * still ask, not a filtered pool, or the counts of filtered-out items are lost.
 */
export function forget(state: PickerState, keep: Iterable<string>): PickerState {
  const ids = new Set(keep);
  const items: Record<string, ItemStats> = {};
  for (const [id, stats] of Object.entries(state.items)) if (ids.has(id)) items[id] = stats;
  return { ...state, items };
}

/** Stored state read back. Anything missing or damaged counts as never seen; it never throws. */
export function restoreState(raw: unknown): PickerState {
  if (!isRecord(raw)) return emptyState();
  const round = count(raw.round);
  const items: Record<string, ItemStats> = {};
  if (isRecord(raw.items)) {
    for (const [id, s] of Object.entries(raw.items)) {
      if (!isRecord(s)) continue;
      const seen = count(s.seen);
      if (seen === 0) continue;
      const wrong = typeof s.wrong === "number" && Number.isFinite(s.wrong) ? clamp(s.wrong, 0, WRONG_CAP) : 0;
      items[id] = { seen, wrong, lastRound: Math.min(count(s.lastRound), round) };
    }
  }
  return { round, items };
}

/**
 * How likely an item is to be drawn, within its cooldown tier. Exported for tests. `median` is the
 * median of `seen` over the pool the item is drawn from.
 */
export function itemWeight(
  stats: ItemStats | undefined,
  median: number,
  round: number,
  cooldown = COOLDOWN_ROUNDS,
  boost = 1,
): number {
  const seen = stats?.seen ?? 0;
  // Asymmetric on purpose. Behind the pool: x2 per view, so stragglers catch up and counts stay
  // even. Ahead of it: only a gentle ratio, so an often-wrong item keeps coming back more often.
  const exposure =
    seen < median
      ? Math.min(2 ** (median - seen), EXPOSURE_RANGE)
      : Math.max((median + 1) / (seen + 1), 1 / EXPOSURE_RANGE);
  const errors = 1 + WRONG_WEIGHT * Math.min(stats?.wrong ?? 0, WRONG_WEIGHT_CAP);
  const idle = stats ? clamp(round - stats.lastRound - cooldown - 1, 0, STALE_ROUNDS) : STALE_ROUNDS;
  const staleness = 1 + idle / STALE_ROUNDS;
  const b = Number.isFinite(boost) && boost > MIN_BOOST ? boost : MIN_BOOST;
  return b * exposure * errors * staleness;
}

type Candidate<T> = { item: T; group: string; tier: number; weight: number };

/** One round from `pool`: see the top of this file for how. Never changes `state`. */
export function pickRound<T>(pool: readonly T[], options: PickOptions<T>): T[] {
  const { state, id, group, maxPerGroup, boost } = options;
  const random = options.random ?? Math.random;
  const cooldown = Math.max(0, Math.floor(options.cooldown ?? COOLDOWN_ROUNDS));
  const size = Math.max(0, Math.floor(options.size));
  if (size === 0) return [];

  const unique: T[] = [];
  const ids = new Set<string>();
  for (const item of pool) {
    const key = id(item);
    if (!ids.has(key)) {
      ids.add(key);
      unique.push(item);
    }
  }
  const median = medianOf(unique.map((item) => state.items[id(item)]?.seen ?? 0));

  const left: Candidate<T>[] = unique.map((item) => {
    const stats = state.items[id(item)];
    const age = stats ? Math.max(state.round - stats.lastRound, 0) : Infinity;
    const heldBack = (stats?.wrong ?? 0) >= WRONG_SOONER ? Math.min(cooldown, Math.max(cooldown - 1, 1)) : cooldown;
    return {
      item,
      group: group ? group(item) : "",
      tier: age > heldBack ? cooldown + 1 : age,
      weight: itemWeight(stats, median, state.round, cooldown, boost ? boost(item) : 1),
    };
  });

  const inRound = new Map<string, number>();
  const picked: Candidate<T>[] = [];
  while (picked.length < size && left.length > 0) {
    // Not repeating comes first: the cap gives way before an item from a recent round is used.
    const freshest = Math.max(...left.map((c) => c.tier));
    const tier = left.filter((c) => c.tier === freshest);
    const underCap = tier.filter(
      (c) => !group || maxPerGroup === undefined || (inRound.get(c.group) ?? 0) < maxPerGroup,
    );
    const chosen = draw(drawGroup(underCap.length > 0 ? underCap : tier, inRound, random), (c) => c.weight, random);
    picked.push(chosen);
    left.splice(left.indexOf(chosen), 1);
    inRound.set(chosen.group, (inRound.get(chosen.group) ?? 0) + 1);
  }

  const order = shuffle(picked, random);
  return (group ? spread(order) : order).map((c) => c.item);
}

/**
 * A random number source that gives the same numbers for the same seed, e.g. `user + date` so
 * Today's words stay the same all day. FNV-1a to turn the seed into a number, then mulberry32.
 */
export function seededRandom(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- helpers ---

/**
 * The candidates of one group, chosen with a chance of sqrt(the group's total weight), divided by
 * (1 + its items already in the round) squared. The square root keeps a big group (30 der nouns
 * against 3 die) from winning by size alone while weak rules and boosts still count; the divisor
 * moves the round towards an even mix.
 */
function drawGroup<T>(
  from: readonly Candidate<T>[],
  inRound: ReadonlyMap<string, number>,
  random: () => number,
): Candidate<T>[] {
  const groups = new Map<string, Candidate<T>[]>();
  for (const c of from) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  if (groups.size === 1) return [...from];
  const [, members] = draw(
    [...groups],
    ([g, cs]) => Math.sqrt(cs.reduce((a, c) => a + c.weight, 0)) / (1 + (inRound.get(g) ?? 0)) ** 2,
    random,
  );
  return members;
}

/** One candidate, with a chance in proportion to its weight. */
function draw<C>(from: readonly C[], weightOf: (c: C) => number, random: () => number): C {
  const weights = from.map((c) => Math.max(0, weightOf(c)));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return from[Math.min(Math.floor(random() * from.length), from.length - 1)]!;
  let r = random() * total;
  for (let i = 0; i < from.length; i++) {
    r -= weights[i]!;
    if (r < 0) return from[i]!;
  }
  return from[from.length - 1]!;
}

/**
 * The same items, ordered so one group doesn't come twice in a row where that can be avoided:
 * each step takes, of the groups other than the last one, the group with the most items left.
 */
function spread<C extends { group: string }>(items: readonly C[]): C[] {
  const left = [...items];
  const out: C[] = [];
  while (left.length > 0) {
    const counts = new Map<string, number>();
    for (const c of left) counts.set(c.group, (counts.get(c.group) ?? 0) + 1);
    const prev = out.at(-1)?.group;
    let best = -1;
    for (let i = 0; i < left.length; i++) {
      const g = left[i]!.group;
      if (g === prev) continue;
      if (best === -1 || counts.get(g)! > counts.get(left[best]!.group)!) best = i;
    }
    out.push(left.splice(best === -1 ? 0 : best, 1)[0]!);
  }
  return out;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** A whole number of 0 or more; anything else is 0. */
function count(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
