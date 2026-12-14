// Run with `npm test`. The queue behind changes made offline: order, retry and what is dropped.
import assert from "node:assert/strict";
import { test } from "node:test";

import { createQueue, type Entry, type Sent, type Storage } from "../src/features/sync/queue";

type Item = Entry & { name: string };

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

const item = (name: string): Item => ({ qid: `id-${name}`, at: "2026-12-14T00:00:00Z", name });
const ok: Sent = { response: { ok: true, status: 200 } };
const status = (code: number, error?: unknown): Sent => ({
  error,
  response: { ok: code < 400, status: code },
});

test("changes upload in the order they were made, and the queue empties", async () => {
  const seen: string[] = [];
  const queue = createQueue<Item>(memoryStorage(), "k", async (e) => {
    seen.push(e.name);
    return ok;
  });
  for (const n of ["save", "edit", "delete"]) await queue.add(item(n));
  const result = await queue.flush();
  assert.deepEqual(seen, ["save", "edit", "delete"]);
  assert.equal(result.sent.length, 3);
  assert.equal(result.offline, false);
  assert.deepEqual(await queue.waiting(), []);
});

test("with no connection nothing is lost and nothing after it is tried", async () => {
  let tries = 0;
  const queue = createQueue<Item>(memoryStorage(), "k", async () => {
    tries += 1;
    throw new TypeError("Network request failed");
  });
  await queue.add(item("a"));
  await queue.add(item("b"));
  const result = await queue.flush();
  assert.equal(result.offline, true);
  assert.equal(tries, 1); // stopped at the first
  assert.deepEqual((await queue.waiting()).map((e) => e.name), ["a", "b"]);
});

test("a sleeping, busy or signed-out server keeps the change for later", async () => {
  for (const code of [401, 403, 408, 429, 500, 503]) {
    const queue = createQueue<Item>(memoryStorage(), "k", async () => status(code));
    await queue.add(item("a"));
    const result = await queue.flush();
    assert.equal(result.offline, true, String(code));
    assert.equal((await queue.waiting()).length, 1, String(code));
  }
});

test("a change the server refuses for good is dropped and the rest go on", async () => {
  const seen: string[] = [];
  const queue = createQueue<Item>(memoryStorage(), "k", async (e) => {
    seen.push(e.name);
    return e.name === "gone" ? status(404, { detail: "Word not found" }) : ok;
  });
  for (const n of ["gone", "next"]) await queue.add(item(n));
  const result = await queue.flush();
  assert.deepEqual(seen, ["gone", "next"]);
  assert.deepEqual(result.rejected.map((r) => [r.change.name, r.message]), [["gone", "Word not found"]]);
  assert.deepEqual(result.sent.map((e) => e.name), ["next"]);
  assert.deepEqual(await queue.waiting(), []);
});

test("a change made while another is uploading is kept", async () => {
  let release: () => void = () => undefined;
  const queue = createQueue<Item>(memoryStorage(), "k", (e) =>
    e.name === "first"
      ? new Promise((resolve) => {
          release = () => resolve(ok);
        })
      : Promise.resolve(ok),
  );
  await queue.add(item("first"));
  const flushing = queue.flush();
  await new Promise((r) => setTimeout(r, 5));
  await queue.add(item("second")); // made while "first" is on its way
  release();
  const result = await flushing;
  assert.deepEqual(result.sent.map((e) => e.name), ["first", "second"]);
  assert.deepEqual(await queue.waiting(), []);
});

test("two flushes at once share one upload: a change is never sent twice", async () => {
  let sends = 0;
  const queue = createQueue<Item>(memoryStorage(), "k", async () => {
    sends += 1;
    return ok;
  });
  await queue.add(item("a"));
  await Promise.all([queue.flush(), queue.flush(), queue.flush()]);
  assert.equal(sends, 1);
});

test("clearing empties the queue (sign-out)", async () => {
  const queue = createQueue<Item>(memoryStorage(), "k", async () => ok);
  await queue.add(item("a"));
  await queue.clear();
  assert.deepEqual(await queue.waiting(), []);
});
