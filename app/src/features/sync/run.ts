// Queues a change and uploads whatever is waiting, quietly. The learner sees no sign of it unless
// something they created was refused for good.
import type { QueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { Alert } from "react-native";

import { enqueueChange, flushChanges, type Change, type SyncResult } from "@/features/sync/outbox";

/** What a change touches: these screens are refreshed once it reaches the server. */
const REFRESH: Record<Change["kind"], string[]> = {
  "word.create": ["words", "chapters", "dictionary", "dictionary-words", "reviews"],
  "word.update": ["words", "chapters", "dictionary", "dictionary-words", "reviews"],
  "word.delete": ["words", "chapters", "dictionary", "dictionary-words", "reviews"],
  "lesson.result": ["sentences", "progress", "dashboard"],
  "practice.answer": ["grammar"],
  "goethe.done": ["goethe"],
  "resource.done": ["chapters", "dashboard"],
};

/** Uploads waiting changes, then refreshes the screens they touched. Safe to call often. */
export async function syncNow(queryClient: QueryClient): Promise<SyncResult> {
  const result = await flushChanges();
  const roots = new Set(
    [...result.sent, ...result.rejected.map((r) => r.change)].flatMap((c) => REFRESH[c.kind]),
  );
  await Promise.all([...roots].map((root) => queryClient.invalidateQueries({ queryKey: [root] })));

  // Only something the learner made is worth an interruption; a changed word that was deleted
  // meanwhile, or a tick on a removed exercise, needs nothing from them.
  const lost = result.rejected.filter((r) => r.change.kind === "word.create");
  if (lost.length > 0) {
    const names = lost
      .map((r) => (r.change.kind === "word.create" ? r.change.body.german : ""))
      .filter(Boolean)
      .join(", ");
    Alert.alert("A word could not be saved", `${names}: ${lost[0]!.message}`);
  }
  return result;
}

/**
 * Saves a change on the phone and starts uploading it. Resolves once it is saved, which is
 * immediate; the screen has already been updated by the caller. Returns the change's id.
 */
export async function queueChange(queryClient: QueryClient, change: Change): Promise<string> {
  const qid = randomUUID();
  await enqueueChange(change, qid);
  void syncNow(queryClient).catch(() => undefined);
  return qid;
}
