// Run with `npm test`. Covers what is saved on the phone so screens open before the server answers.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  UNREACHABLE_NOTE,
  WAKING_NOTE,
  chunkedStorage,
  isFreshFor,
  savedNote,
  serializeSaved,
  shouldKeep,
  type KeyValueStore,
} from "../src/api/offline";
import { withoutCard } from "../src/features/review/queue";

test("screens' data is saved, also after a failed refresh; searches and the chat are not", () => {
  const keep = (queryKey: unknown[], data: unknown = []) => shouldKeep({ queryKey, state: { data } });
  assert.equal(keep(["chapters"]), true);
  assert.equal(keep(["words", "list", {}]), true);
  assert.equal(keep(["words", "list", { q: "Tisch" }]), false);
  assert.equal(keep(["community", "me"]), false);
  assert.equal(keep(["dictionary", "Tisch"]), false);
  assert.equal(shouldKeep({ queryKey: ["chapters"], state: {} }), false);
});

function saved(queries: { root: string; at: number; status?: string; data?: string }[]) {
  return {
    timestamp: 1,
    buster: "b",
    clientState: {
      mutations: [],
      queries: queries.map(({ root, at, status = "success", data = "x" }) => ({
        queryKey: [root],
        queryHash: root,
        state: { data, dataUpdatedAt: at, status, error: status === "error" ? {} : null },
      })),
    },
  } as unknown as Parameters<typeof serializeSaved>[0];
}

test("a copy whose refresh failed is saved as good, and the oldest go first when too big", () => {
  const good = JSON.parse(serializeSaved(saved([{ root: "words", at: 1, status: "error" }])));
  assert.equal(good.clientState.queries[0].state.status, "success");
  assert.equal(good.clientState.queries[0].state.error, null);

  const big = "y".repeat(400);
  const text = serializeSaved(
    saved([
      { root: "words", at: 1, data: big },
      { root: "mistakes", at: 3, data: big },
      { root: "dashboard", at: 0, data: big },
    ]),
    1200,
  );
  const roots = JSON.parse(text).clientState.queries.map((q: { queryHash: string }) => q.queryHash);
  assert.deepEqual(roots, ["dashboard", "mistakes"]);
});

function memory() {
  const values = new Map<string, string>();
  const store: KeyValueStore = {
    getItem: async (k) => values.get(k) ?? null,
    multiGet: async (keys) => keys.map((k) => [k, values.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => values.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => values.delete(k)),
  };
  return { values, store };
}

test("a long copy is stored in parts, reads back whole, and leaves nothing behind", async () => {
  const { values, store } = memory();
  const chunks = chunkedStorage(store, 4);
  await chunks.setItem("k", "abcdefghij");
  assert.equal(await chunks.getItem("k"), "abcdefghij");
  await chunks.setItem("k", "xy");
  assert.equal(await chunks.getItem("k"), "xy");
  assert.equal(values.size, 2);
  // Sign-out while a longer save is still running.
  await Promise.all([chunks.setItem("k", "abcdefghijklmnop"), chunks.removeItem("k")]);
  assert.equal(values.size, 0);
  values.set("k", '{"old":1}'); // saved by the previous version of the app
  assert.equal(await chunks.getItem("k"), '{"old":1}');
});

test("the learner is told when a screen is drawn from a saved copy", () => {
  const q = { data: 1 as unknown, isError: false, isFetching: false, dataUpdatedAt: 5 };
  assert.equal(savedNote([q], 10), null);
  assert.equal(savedNote([{ ...q, isFetching: true }], 10), WAKING_NOTE);
  assert.equal(savedNote([{ ...q, isError: true }], 10), UNREACHABLE_NOTE);
  assert.equal(savedNote([{ ...q, data: undefined, isError: true }], 10), null);
  assert.equal(isFreshFor(100_000, 5), false); // an edit never starts from an old copy
  assert.equal(isFreshFor(100_000, 100_001), true);
});

test("an answered card leaves the saved queue, so it is not asked again offline", () => {
  const card = (card_id: string, is_new: boolean) => ({ card_id, is_new });
  const queue = { cards: [card("a", false), card("b", true)], due_count: 1, new_count: 1 };
  const after = withoutCard(queue as never, "b");
  assert.deepEqual([after.cards.length, after.due_count, after.new_count], [1, 1, 0]);
  assert.equal(withoutCard(after, "b"), after);
});
