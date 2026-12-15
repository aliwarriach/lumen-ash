// Drawing a round of the Articles section: the fixed exercises and the learner's own nouns in one
// pool, cut to the ticked Kapitel, through the shared picker. Pure functions, no AI.
import { KAPITEL, type Kapitel } from "@/features/articles/forms";
import type { ArticleItem } from "@/features/articles/items";
import { shuffle } from "@/features/practice/check";
import { pickRound, type PickerState } from "@/features/practice/picker";

/** Exercises in one round. */
export const ARTICLES_ROUND_SIZE = 10;

/** Saved nouns one round is drawn from: each gives up to 18 exercises, and drawing must feel instant. */
export const SAVED_NOUNS_PER_ROUND = 60;

/** Stored text read back: only known Kapitel, at least one. Pure, so `npm test` can run it. */
export function restoreKapitel(raw: unknown): Kapitel[] {
  const ticked = Array.isArray(raw) ? KAPITEL.filter((k) => raw.includes(k)) : [];
  return ticked.length > 0 ? ticked : [...KAPITEL];
}

/** "2,3" in the address of the Learn and Practice screens. */
export function parseKapitel(param: string | undefined): Kapitel[] {
  return restoreKapitel((param ?? "").split(",").map(Number));
}

export const formatKapitel = (ticked: readonly Kapitel[]) => ticked.join(",");

/** "Everything up to Kapitel 4": 2, 3 and 4. */
export function upToKapitel(last: Kapitel): Kapitel[] {
  return KAPITEL.filter((k) => k <= last);
}

/** Only what belongs to the ticked Kapitel. Works for exercises and Learn cards. */
export function inKapitel<T extends { kapitel: Kapitel }>(items: readonly T[], ticked: readonly Kapitel[]): T[] {
  return items.filter((i) => ticked.includes(i.kapitel));
}

/**
 * With a long word list, a random part of the saved nouns, different every round. Exercises that
 * went wrong always stay in, so they can come back.
 */
function thin(
  pool: readonly ArticleItem[],
  state: PickerState,
  random?: () => number,
): ArticleItem[] {
  const saved = new Set(pool.filter((i) => i.source === "saved").map((i) => i.target?.noun));
  if (saved.size <= SAVED_NOUNS_PER_ROUND) return [...pool];
  const keep = new Set(shuffle([...saved], random).slice(0, SAVED_NOUNS_PER_ROUND));
  return pool.filter(
    (i) => i.source === "fixed" || keep.has(i.target?.noun) || (state.items[i.id]?.wrong ?? 0) > 0,
  );
}

/**
 * One round: balanced over the exercise types, recent exercises held back, mistakes back sooner, and
 * each noun once while the pool allows it. One saved noun gives many exercises, so within a type the
 * fixed ones and the learner's own are weighted to come up equally often.
 */
export function pickArticlesRound(
  all: readonly ArticleItem[],
  state: PickerState,
  random?: () => number,
  size = ARTICLES_ROUND_SIZE,
): ArticleItem[] {
  const pool = thin(all, state, random);
  const counts = new Map<string, number>();
  const key = (i: ArticleItem) => `${i.type}:${i.source}`;
  for (const i of pool) counts.set(key(i), (counts.get(key(i)) ?? 0) + 1);
  const pick = (from: readonly ArticleItem[], n: number) =>
    pickRound(from, {
      size: n,
      state,
      id: (i) => i.id,
      group: (i) => i.type,
      boost: (i) => 100 / counts.get(key(i))!,
      random,
    });

  const round: ArticleItem[] = [];
  const nouns = new Set<string>();
  let left = [...pool];
  while (round.length < size && left.length > 0) {
    for (const i of pick(left, size - round.length)) {
      if (i.target && nouns.has(i.target.noun)) continue;
      if (i.target) nouns.add(i.target.noun);
      round.push(i);
    }
    left = left.filter((i) => !round.includes(i) && !(i.target && nouns.has(i.target.noun)));
  }
  // Too few different nouns: then a noun may come twice.
  if (round.length < size) round.push(...pick(pool.filter((i) => !round.includes(i)), size - round.length));
  // Once more through the picker, only to keep the same type from coming twice in a row.
  return pick(round, round.length);
}
