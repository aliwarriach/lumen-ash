// Today's "say these aloud" words. The server sends a pool (the words you got wrong lately first,
// then your newest); the phone chooses five with the shared picker, so the words change from day
// to day instead of repeating, and the choice stays the same all day. What the picker remembers
// stays on the phone. Plain rules, no AI. Pure functions here, so `npm test` can run them.
import { forget, nextRound, pickRound, recordShown, restoreState, type PickerState } from "@/features/practice/picker";

import type { PlanItem } from "./api";

export type PoolWord = PlanItem["word_pool"][number];

/** Words in today's item. */
export const TODAY_WORDS = 5;
/** A word the learner got wrong lately is this many times as likely to be drawn. */
export const WEAK_BOOST = 3;

/** What is kept on the phone: the day's choice, and the picker's counts across days. */
export type StoredToday = { date: string; ids: string[]; picker: PickerState };

/** Stored text read back; anything damaged counts as nothing stored. */
export function restoreStored(raw: unknown): StoredToday | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.date !== "string" || !Array.isArray(r.ids)) return null;
  return { date: r.date, ids: r.ids.filter((x): x is string => typeof x === "string"), picker: restoreState(r.picker) };
}

/**
 * The day's words. Asked again on the same day it gives the same words (those still in the pool);
 * on a new day it draws five, holding back what was shown in the last rounds.
 */
export function chooseTodayWords(
  stored: StoredToday | null,
  date: string,
  pool: readonly PoolWord[],
  random?: () => number,
): { words: PoolWord[]; stored: StoredToday } {
  if (stored && stored.date === date) {
    const kept = stored.ids.map((id) => pool.find((w) => w.id === id)).filter((w): w is PoolWord => w !== undefined);
    if (kept.length > 0) return { words: kept, stored };
  }
  let state = nextRound(forget(stored?.picker ?? restoreState(null), pool.map((w) => w.id)));
  const words = pickRound(pool, {
    size: TODAY_WORDS,
    state,
    id: (w) => w.id,
    boost: (w) => (w.weak ? WEAK_BOOST : 1),
    random,
  });
  for (const w of words) state = recordShown(state, w.id);
  return { words, stored: { date, ids: words.map((w) => w.id), picker: state } };
}

/** The speaking item as it reads with the phone's choice of words. */
export function withTodayWords(item: PlanItem, words: readonly PoolWord[]): PlanItem {
  if (words.length === 0) return item;
  const weak = words.some((w) => w.weak);
  return {
    ...item,
    title: `Say these aloud: ${words.map((w) => w.text).join(", ")}`,
    why: `${weak ? "Includes words you got wrong in the last 30 days." : "A different pick from your words each day."} Speaking isn't tracked yet: tick it off yourself.`,
    words: words.map((w) => w.text),
  };
}
