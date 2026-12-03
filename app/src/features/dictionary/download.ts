// Runs the download while the app is open and keeps track of what is on the phone. Leaving the
// app stops it after the piece in hand; coming back carries on (see sync.ts).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Paths } from "expo-file-system";
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { api } from "@/api/client";
import { ApiError, unwrap } from "@/api/errors";

import { a1Recordings, type Db } from "./localDb";
import { localRecording, saveRecording } from "./recordings";
import { downloadRecordings, syncDictionary, type Copies, type DownloadStatus, type SyncDeps } from "./sync";

const KEY = "offline-dictionary:v1";
const PAGE_SIZE = 1000;
const SPACE_NEEDED = 250_000_000;
const RETRY_AFTER_MS = [10_000, 30_000, 90_000];

type Saved = Copies & { paused: boolean };
export type State = DownloadStatus & { loaded: boolean; version: string | null };

let saved: Saved = { active: null, building: null, old: null, paused: false };
let state: State = { loaded: false, version: null, phase: "idle", paused: false, done: 0, total: 0 };
const listeners = new Set<() => void>();

function publish(change: Partial<State>): void {
  state = { ...state, ...change, version: saved.active, paused: saved.paused };
  listeners.forEach((listener) => listener());
}

let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const text = await AsyncStorage.getItem(KEY);
      if (text) saved = { ...saved, ...(JSON.parse(text) as Partial<Saved>) };
    } catch {
      // Unreadable: start over. The search uses the server meanwhile.
    }
    publish({ loaded: true });
  })();
  return loading;
}

async function persist(change: Partial<Saved>): Promise<void> {
  saved = { ...saved, ...change };
  await AsyncStorage.setItem(KEY, JSON.stringify(saved));
  publish({});
}

const open = new Map<string, Promise<SQLiteDatabase>>();
const fileName = (version: string) => `dictionary-${version}.db`;

function openCopy(version: string): Promise<SQLiteDatabase> {
  let db = open.get(version);
  if (!db) {
    db = openDatabaseAsync(fileName(version));
    open.set(version, db);
    db.catch(() => open.delete(version));
  }
  return db;
}

async function removeCopy(version: string): Promise<void> {
  try {
    const db = open.get(version);
    open.delete(version);
    if (db) await (await db).closeAsync();
    await deleteDatabaseAsync(fileName(version));
  } catch {
    // Already gone, or never created.
  }
}

/** The complete dictionary on this phone, or null while there is none. */
export async function phoneDictionary(): Promise<Db | null> {
  await load();
  return saved.active ? openCopy(saved.active) : null;
}

let mounted = false;
let running = false;
let failures = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

const allowed = () => mounted && !saved.paused && AppState.currentState !== "background";

const deps: SyncDeps = {
  info: async () => unwrap(await api.GET("/dictionary/pack")),
  page: async (after) =>
    unwrap(
      await api.GET("/dictionary/pack/entries", { params: { query: { after, limit: PAGE_SIZE } } }),
    ),
  open: openCopy,
  remove: removeCopy,
  copies: () => ({ active: saved.active, building: saved.building, old: saved.old }),
  save: persist,
  hasSpace: () => Paths.availableDiskSpace > SPACE_NEEDED,
  shouldStop: () => !allowed(),
  progress: (done, total) => publish({ phase: "dictionary", done, total }),
  preparing: () => publish({ phase: "preparing" }),
};

async function recordings(): Promise<"complete" | "stopped" | "unfinished" | "none"> {
  const db = await phoneDictionary();
  if (!db) return "none";
  return downloadRecordings(await a1Recordings(db), {
    has: (url) => localRecording(url) !== null,
    save: saveRecording,
    shouldStop: () => !allowed(),
    progress: (done, total) => publish({ phase: "recordings", done, total }),
  });
}

async function run(): Promise<void> {
  await load();
  if (running || !allowed()) return;
  running = true;
  clearTimeout(retry);
  let again = false;
  try {
    let failed: unknown = null;
    let result: Awaited<ReturnType<typeof syncDictionary>> | null = null;
    try {
      result = await syncDictionary(deps);
      if (result === "changed") result = await syncDictionary(deps);
    } catch (error) {
      failed = error;
    }
    if (result === "stopped") {
      again = true;
      return;
    }
    // The recordings don't come from our server: carry on with them even if it can't be reached.
    const audio = await recordings();
    if (audio === "stopped") {
      again = true;
    } else if (failed && (audio !== "complete" || saved.building)) {
      if (__DEV__) console.log("[dictionary] download", failed);
      const unreached = failed instanceof ApiError && failed.kind !== "http";
      publish({ phase: unreached ? "waiting" : "error" });
      scheduleRetry();
    } else if (result === "no-space") {
      publish({ phase: "no-space" });
    } else if (audio === "complete") {
      failures = 0;
      publish({ phase: "done" });
    } else if (audio === "unfinished") {
      publish({ phase: "unfinished" });
      scheduleRetry();
    } else {
      publish({ phase: "idle" });
    }
  } catch (error) {
    if (__DEV__) console.log("[dictionary] download", error);
    publish({ phase: "error" });
    scheduleRetry();
  } finally {
    running = false;
    // Stopped for leaving or pausing, and already back: carry on.
    if (again && allowed()) void run();
  }
}

function scheduleRetry(): void {
  if (failures >= RETRY_AFTER_MS.length) return; // the next return to the app tries again
  retry = setTimeout(() => void run(), RETRY_AFTER_MS[failures]);
  failures += 1;
}

export async function pauseDownload(): Promise<void> {
  clearTimeout(retry);
  await persist({ paused: true });
}

export async function resumeDownload(): Promise<void> {
  failures = 0;
  await persist({ paused: false });
  await run();
}

/** Mount once, while signed in. Downloads on opening and on coming back to the app. */
export function useDictionaryDownload(): void {
  useEffect(() => {
    mounted = true;
    failures = 0;
    void run();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      failures = 0;
      void run();
    });
    return () => {
      mounted = false;
      clearTimeout(retry);
      subscription.remove();
    };
  }, []);
}

function subscribe(listener: () => void): () => void {
  void load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDownloadState(): State {
  return useSyncExternalStore(subscribe, () => state);
}
