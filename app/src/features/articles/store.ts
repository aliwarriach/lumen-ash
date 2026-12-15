// The Kapitel the learner ticked on the Articles screen, kept on the phone so the next visit starts
// where this one stopped. Anything missing or damaged counts as everything ticked.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Kapitel } from "@/features/articles/forms";
import { restoreKapitel } from "@/features/articles/round";

const KEY = "articles-kapitel:v1";

export async function loadKapitel(): Promise<Kapitel[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return restoreKapitel(raw ? JSON.parse(raw) : null);
  } catch {
    return restoreKapitel(null);
  }
}

/** On sign-out: the next learner starts with everything ticked. */
export async function clearKapitel(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}

export async function saveKapitel(ticked: readonly Kapitel[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(ticked)).catch(() => undefined);
}
