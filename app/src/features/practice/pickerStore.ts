// What the round picker remembers about each item (times seen, wrong answers, last round) lives on
// the phone only: one picker state per activity, stored under an id of its own: a sentence lesson's
// id (so the level and section rounds of a Kapitel share it: an exercise just done in an Easy round
// is held back in a section round too), "grammar:<rule>", or "article-quiz".
import AsyncStorage from "@react-native-async-storage/async-storage";

import { restoreState, type PickerState } from "@/features/practice/picker";

const KEY = "sentence-picker:v1";

type Stored = Record<string, unknown>;

let cache: Promise<Stored> | null = null;

function loadAll(): Promise<Stored> {
  cache ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
    })
    .catch(() => ({}));
  return cache;
}

/** The picker state of one activity; a damaged or missing one counts as never seen. */
export async function loadPicker(id: string): Promise<PickerState> {
  return restoreState((await loadAll())[id]);
}

export async function savePicker(id: string, state: PickerState): Promise<void> {
  const all = await loadAll();
  all[id] = state;
  await AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => undefined);
}

export async function clearPickers(): Promise<void> {
  cache = null;
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}
