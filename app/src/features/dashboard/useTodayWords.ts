import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";

import type { Dashboard } from "./api";
import { chooseTodayWords, restoreStored, withTodayWords, type PoolWord } from "./todayWords";

const KEY = "today-words:v1";

export async function clearTodayWords(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}

async function choose(date: string, pool: readonly PoolWord[]): Promise<PoolWord[]> {
  let raw: unknown = null;
  try {
    const text = await AsyncStorage.getItem(KEY);
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  const { words, stored } = chooseTodayWords(restoreStored(raw), date, pool);
  await AsyncStorage.setItem(KEY, JSON.stringify(stored)).catch(() => undefined);
  return words;
}

/**
 * The dashboard with its speaking item showing the phone's choice of words, or unchanged until the
 * choice is made (and when the server sent no pool).
 */
export function useTodayWords(data: Dashboard | undefined): Dashboard | undefined {
  const date = data?.date;
  const pool = data?.plan.items.find((i) => i.kind === "speaking")?.word_pool;
  // A refetch gives a new array each time; only a different set of words needs a new choice.
  const poolKey = pool?.map((w) => `${w.id}${w.weak ? "!" : ""}`).join(",") ?? "";
  const [picked, setPicked] = useState<{ key: string; words: PoolWord[] } | null>(null);
  const key = `${date}|${poolKey}`;

  useEffect(() => {
    if (!date || !pool || pool.length === 0) return;
    let live = true;
    void choose(date, pool).then((words) => {
      if (live) setPicked({ key, words });
    });
    return () => {
      live = false;
    };
    // `pool` itself changes identity on every refetch; `key` says when its content did.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useMemo(() => {
    if (!data || !picked || picked.key !== key) return data;
    return {
      ...data,
      plan: {
        ...data.plan,
        items: data.plan.items.map((i) => (i.kind === "speaking" ? withTodayWords(i, picked.words) : i)),
      },
    };
  }, [data, picked, key]);
}
