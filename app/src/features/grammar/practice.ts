// The checking logic lives in the shared practice engine; grammar re-uses it unchanged.
import { pickRound, type PickerState } from "@/features/practice/picker";

export {
  filled,
  isCorrect,
  nearMiss,
  scrambleTiles,
  shuffle,
  type PracticeItem as Exercise,
} from "@/features/practice/check";

/** Exercises in one grammar round. A rule with no more than this many gives every exercise. */
export const GRAMMAR_ROUND_SIZE = 10;

/**
 * One round of a rule's exercises, from the shared picker: balanced over exercise kinds, with
 * what was just done held back and what went wrong coming back sooner. Plain rules, no AI.
 */
export function pickGrammarRound<T extends { id: string; kind: string }>(
  pool: readonly T[],
  state: PickerState,
  random?: () => number,
): T[] {
  return pickRound(pool, { size: GRAMMAR_ROUND_SIZE, state, id: (ex) => ex.id, group: (ex) => ex.kind, random });
}
