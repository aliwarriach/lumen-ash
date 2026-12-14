// The ordered queue behind the outbox, with the phone's storage and the upload injected so the
// rules (order, stop when offline, drop what the server refuses for good) can be tested alone.
import { keepForRetry } from "@/api/errors";

export type Entry = { qid: string; at: string };

export type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export type Sent = { error?: unknown; response: { ok: boolean; status: number } };

export type FlushResult<T extends Entry> = {
  sent: T[];
  /** Refused for good (e.g. the chapter was deleted). Dropped, not retried. */
  rejected: { change: T; message: string }[];
  /** True if uploading stopped early: no connection, a busy server or a sign-in to renew. */
  offline: boolean;
};

export function createQueue<T extends Entry>(
  storage: Storage,
  key: string,
  send: (entry: T) => Promise<Sent>,
) {
  async function load(): Promise<T[]> {
    try {
      const raw = await storage.getItem(key);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }

  async function save(items: T[]): Promise<void> {
    await storage.setItem(key, JSON.stringify(items));
  }

  // Saving is one read then one write: two at once would lose a change.
  let writing: Promise<unknown> = Promise.resolve();
  function exclusive<R>(job: () => Promise<R>): Promise<R> {
    const run = writing.then(job, job);
    writing = run.catch(() => undefined);
    return run;
  }

  let inFlight: Promise<FlushResult<T>> | null = null;

  async function doFlush(): Promise<FlushResult<T>> {
    const result: FlushResult<T> = { sent: [], rejected: [], offline: false };
    for (;;) {
      const next = (await load())[0];
      if (!next) return result;
      let sent: Sent;
      try {
        sent = await send(next);
      } catch {
        result.offline = true; // no connection: keep everything for later
        return result;
      }
      if (!sent.response.ok && keepForRetry(sent.response.status)) {
        result.offline = true; // waking up, busy, or the sign-in needs renewing: try again later
        return result;
      }
      if (sent.response.ok) result.sent.push(next);
      else result.rejected.push({ change: next, message: describe(sent.error, sent.response.status) });
      // Drop it by id, so a change made while this one was uploading is not lost.
      await exclusive(async () => save((await load()).filter((q) => q.qid !== next.qid)));
    }
  }

  return {
    add: (entry: T) => exclusive(async () => save([...(await load()), entry])),
    waiting: load,
    clear: () => exclusive(() => storage.removeItem(key)),
    /** Uploads in order. Safe to call often; concurrent calls share one upload. */
    flush(): Promise<FlushResult<T>> {
      inFlight ??= doFlush().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}

function describe(error: unknown, status: number): string {
  if (error && typeof error === "object" && "detail" in error) {
    const detail = (error as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
  }
  return `Rejected (${status})`;
}
