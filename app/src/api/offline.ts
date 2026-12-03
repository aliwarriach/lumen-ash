// What is kept on the phone, so a screen can be drawn at once while the free server wakes (or
// can't be reached): which answers are saved, how they are written, and what to tell the learner.
import type { PersistedClient } from "@tanstack/react-query-persist-client";

/** Saved data is thrown away after this long without the app saving anything. */
export const KEEP_FOR_MS = 3 * 24 * 60 * 60_000;

/**
 * The first part of every query key that is saved. Left out on purpose: the chat and the person's
 * name in it, dictionary lookups and searches, the dictionary's own offline copy (kept in a database,
 * see features/dictionary), the AI allowance and the server and permission checks.
 */
export const KEPT_ROOTS = [
  "dashboard",
  "reviews",
  "chapters",
  "words",
  "dictionary-words",
  "grammar",
  "mistakes",
  "exams",
  "class-tasks",
  "sentences",
  "progress",
  "coach",
] as const;

/** When this run of the app began: anything older came from the phone, not from the server. */
export const APP_STARTED_AT = Date.now();

type KeptQuery = { queryKey: readonly unknown[]; state: { data?: unknown } };

/**
 * Whether a query is written to the phone. Judged by having data, not by status: a refresh that
 * fails (server asleep, no connection) must not drop the copy saved earlier.
 */
export function shouldKeep({ queryKey, state }: KeptQuery): boolean {
  const [root, kind, filters] = queryKey;
  if (!(KEPT_ROOTS as readonly unknown[]).includes(root)) return false;
  // A word search is typed and thrown away: keeping each one would only fill the phone.
  if (root === "words" && kind === "list" && (filters as { q?: string } | undefined)?.q) {
    return false;
  }
  return state.data !== undefined;
}

/** Android's storage holds 6 MB in all by default: leave room for everything else. */
export const MAX_SAVED_CHARS = 3_000_000;

/** Thrown away last when the saved data is too big: the app opens on these. */
const FIRST_NEEDED: readonly unknown[] = ["dashboard", "reviews"];

type SavedQuery = PersistedClient["clientState"]["queries"][number];

/** A query whose last refresh failed is saved as the good copy it still holds. */
function asGoodCopy(query: SavedQuery): SavedQuery {
  if (query.state.status !== "error") return query;
  return {
    ...query,
    state: {
      ...query.state,
      status: "success",
      error: null,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
    },
  };
}

/** The text written to the phone. If it is too big, the oldest answers are left out. */
export function serializeSaved(client: PersistedClient, maxChars = MAX_SAVED_CHARS): string {
  const need = (q: SavedQuery) => (FIRST_NEEDED.includes(q.queryKey[0]) ? 1 : 0);
  const queries = client.clientState.queries
    .map(asGoodCopy)
    .sort((a, b) => need(b) - need(a) || b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  const write = (kept: SavedQuery[]) =>
    JSON.stringify({ ...client, clientState: { ...client.clientState, queries: kept } });
  let text = write(queries);
  while (text.length > maxChars && queries.length > 0) {
    queries.pop();
    text = write(queries);
  }
  return text;
}

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  multiGet(keys: string[]): Promise<readonly (readonly [string, string | null])[]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
};

/** Android can't read back a stored value much over 2 MB (up to 3 bytes a character). */
const CHUNK_CHARS = 500_000;
const HEADER = "chunks:";

/** Stores one long text as several values, written together. */
export function chunkedStorage(store: KeyValueStore, chunkChars = CHUNK_CHARS) {
  const partKeys = (key: string, header: string | null) =>
    header?.startsWith(HEADER)
      ? Array.from({ length: Number(header.slice(HEADER.length)) }, (_, i) => `${key}:${i}`)
      : [];

  async function read(key: string): Promise<string | null> {
    const header = await store.getItem(key);
    // A copy saved by an earlier version of the app is one plain value.
    if (!header?.startsWith(HEADER)) return header;
    const parts = await store.multiGet(partKeys(key, header));
    if (parts.some(([, value]) => value === null)) return null;
    return parts.map(([, value]) => value).join("");
  }
  async function write(key: string, text: string): Promise<void> {
    const before = partKeys(key, await store.getItem(key));
    const pairs: [string, string][] = [];
    for (let at = 0; at < text.length; at += chunkChars) {
      pairs.push([`${key}:${pairs.length}`, text.slice(at, at + chunkChars)]);
    }
    const count = pairs.length;
    await store.multiSet([[key, `${HEADER}${count}`], ...pairs]);
    const leftOver = before.slice(count);
    if (leftOver.length > 0) await store.multiRemove(leftOver);
  }
  async function remove(key: string): Promise<void> {
    await store.multiRemove([key, ...partKeys(key, await store.getItem(key))]);
  }

  // One at a time: removing on sign-out while a save is half done would leave parts behind.
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = last.then(work);
    last = next.catch(() => undefined);
    return next;
  }

  return {
    getItem: (key: string) => inTurn(() => read(key)),
    setItem: (key: string, text: string) => inTurn(() => write(key, text)),
    removeItem: (key: string) => inTurn(() => remove(key)),
  };
}

export const UNREACHABLE_NOTE = "Can't reach the server. Showing what was saved on this phone.";
export const WAKING_NOTE = "Showing saved data while the server wakes up.";

export type ShownQuery = {
  data: unknown;
  isError: boolean;
  isFetching: boolean;
  dataUpdatedAt: number;
};

/** What to say above a screen drawn from saved data, or null when it is up to date. */
export function savedNote(queries: ShownQuery[], startedAt = APP_STARTED_AT): string | null {
  const shown = queries.filter((q) => q.data !== undefined);
  if (shown.some((q) => q.isError)) return UNREACHABLE_NOTE;
  if (shown.some((q) => q.isFetching && q.dataUpdatedAt < startedAt)) return WAKING_NOTE;
  return null;
}

/** How old an answer may be for a form to start from it (the client's own `staleTime`). */
export const FRESH_FOR_MS = 30_000;

/**
 * Whether an edit may start from this answer. Saving a form writes every field back, so it must
 * not start from an old copy: only from one fetched around or after the screen opened.
 */
export function isFreshFor(openedAt: number, dataUpdatedAt: number): boolean {
  return dataUpdatedAt >= openedAt - FRESH_FOR_MS;
}
