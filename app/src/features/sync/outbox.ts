// Changes made while offline are saved on the phone first, then uploaded in the order they were
// made. Each change carries its own id: a word made offline keeps it as its id, and a counted
// change (a lesson round, a practice answer) sends it as a request id, so an upload that is
// retried after a dropped connection is recognised by the server and never doubled.
// (Review answers have their own queue of the same kind: features/review/outbox.ts.)
import AsyncStorage from "@react-native-async-storage/async-storage";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { WHOLE_LESSON } from "@/features/sentences/rounds";
import { createQueue, type FlushResult } from "@/features/sync/queue";

type Schemas = components["schemas"];

/** Every change that can wait for a connection. Add a case to `send` for each new kind. */
export type Change =
  | { kind: "word.create"; body: Schemas["WordCreate"] & { id: string } }
  | { kind: "word.update"; id: string; body: Schemas["WordUpdate"] }
  | { kind: "word.delete"; id: string }
  // Rounds queued by older app versions have no scope: the server saves them as the whole lesson.
  | { kind: "lesson.result"; lessonId: string; body: { right: number; total: number; scope?: string } }
  | { kind: "practice.answer"; body: { exercise_id: string; given: string } }
  | { kind: "goethe.done"; itemId: string; completed: boolean }
  | { kind: "resource.done"; id: string; completed: boolean };

/** `qid` is the change's own id; `at` is when it was made. */
export type Queued = Change & { qid: string; at: string };

const queue = createQueue<Queued>(AsyncStorage, "sync-outbox:v1", (change) => send(change));

export function enqueueChange(change: Change, qid: string): Promise<void> {
  return queue.add({ ...change, qid, at: new Date().toISOString() });
}

/** Changes still waiting (for the checks on start and sign-out). */
export const waitingChanges = queue.waiting;
export const clearChanges = queue.clear;

export type SyncResult = FlushResult<Queued>;

/** Uploads waiting changes in order. Safe to call often; concurrent calls share one upload. */
export const flushChanges = queue.flush;

type Sent = { error?: unknown; response: Response };

/** One change as a request. The server treats each as safe to repeat (see the plan). */
async function send(c: Queued): Promise<Sent> {
  switch (c.kind) {
    case "word.create":
      return api.POST("/words", { body: c.body });
    case "word.update":
      return api.PATCH("/words/{word_id}", { params: { path: { word_id: c.id } }, body: c.body });
    case "word.delete":
      return api.DELETE("/words/{word_id}", { params: { path: { word_id: c.id } } });
    case "lesson.result":
      return api.POST("/sentences/lessons/{lesson_id}/result", {
        params: { path: { lesson_id: c.lessonId } },
        body: { ...c.body, scope: c.body.scope ?? WHOLE_LESSON, request_id: c.qid },
      });
    case "practice.answer":
      return api.POST("/grammar/practice/answers", { body: { ...c.body, request_id: c.qid } });
    case "goethe.done":
      return api.PUT("/goethe/{item_id}", {
        params: { path: { item_id: c.itemId } },
        body: { completed: c.completed },
      });
    case "resource.done":
      return api.PATCH("/resources/{resource_id}", {
        params: { path: { resource_id: c.id } },
        body: { completed: c.completed },
      });
  }
}
