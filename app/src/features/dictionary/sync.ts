// How the dictionary and the A1 recordings get onto the phone. Everything that can be stopped
// half way carries on from what is already stored: the dictionary from its last whole page, the
// recordings from the files that are there. No React Native here: tested with node:test.
import type { components } from "../../api/schema";
import { createTables, finishBuild, readProgress, savePage, type Db, type PackPage } from "./localDb";

export type PackInfo = components["schemas"]["PackInfoOut"];

/** Which dictionary copies are on the phone, by version. */
export type Copies = {
  /** Complete, and what the screens read. */
  active: string | null;
  /** Being downloaded. */
  building: string | null;
  /** Replaced, and still to be deleted. */
  old: string | null;
};

export type SyncDeps = {
  info(): Promise<PackInfo>;
  page(after: number): Promise<PackPage>;
  open(version: string): Promise<Db>;
  remove(version: string): Promise<void>;
  copies(): Copies;
  save(copies: Copies): Promise<void>;
  hasSpace(): boolean;
  shouldStop(): boolean;
  progress(stored: number, total: number): void;
  preparing(): void;
};

export type SyncResult = "current" | "installed" | "stopped" | "empty" | "no-space" | "changed";

/** The file is unusable for good. Any other error may pass, and must not cost the download. */
const DAMAGED = /no such table|malformed|not a database/i;

/** Whether the copy can be built on; one that is damaged, or gone, is deleted and forgotten. */
async function usable(deps: SyncDeps, which: "active" | "building"): Promise<void> {
  const version = deps.copies()[which];
  if (!version) return;
  try {
    const progress = await readProgress(await deps.open(version));
    if (which === "active" && !progress.complete) await drop(deps, which);
  } catch (error) {
    if (!DAMAGED.test(String(error))) throw error;
    await drop(deps, which);
  }
}

async function drop(deps: SyncDeps, which: "active" | "building" | "old"): Promise<void> {
  const version = deps.copies()[which];
  if (!version) return;
  await deps.save({ ...deps.copies(), [which]: null });
  await deps.remove(version);
}

/** Brings the phone's dictionary up to the server's. The old copy serves until the new is whole. */
export async function syncDictionary(deps: SyncDeps): Promise<SyncResult> {
  await drop(deps, "old");
  await usable(deps, "active");
  await usable(deps, "building");

  const info = await deps.info();
  if (info.entries === 0) return "empty"; // the server has no dictionary loaded
  if (deps.copies().building && deps.copies().building !== info.version) {
    await drop(deps, "building"); // the server's dictionary changed since this was started
  }
  if (deps.copies().active === info.version) return "current";

  if (!deps.copies().building) {
    if (!deps.hasSpace()) return "no-space";
    await deps.save({ ...deps.copies(), building: info.version });
  }
  const db = await deps.open(info.version);
  await createTables(db);
  let { lastId, stored, complete } = await readProgress(db);
  while (!complete) {
    if (deps.shouldStop()) return "stopped";
    deps.progress(stored, info.entries);
    const page = await deps.page(lastId);
    await savePage(db, page);
    ({ lastId, stored } = await readProgress(db));
    if (page.next_after === null) break;
  }
  deps.preparing();
  await finishBuild(db);

  // A new import while the pages were coming would leave a mix of both.
  if ((await deps.info()).version !== info.version) {
    await drop(deps, "building");
    return "changed";
  }
  await deps.save({ active: info.version, building: null, old: deps.copies().active });
  await drop(deps, "old");
  return "installed";
}

/** A short, stable file name for a recording's address. */
export function recordingName(url: string): string {
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(16).padStart(8, "0");
  };
  return `${hash(0x811c9dc5)}${hash(0x050c5d1f)}.mp3`;
}

export type RecordingIo = {
  has(url: string): boolean;
  /** Stores the whole recording or nothing. */
  save(url: string): Promise<void>;
  shouldStop(): boolean;
  progress(saved: number, total: number): void;
};

const AT_ONCE = 2;
const GIVE_UP_AFTER = 5;

/** Fetches the recordings that aren't on the phone yet, gently: they come from Wikimedia. */
export async function downloadRecordings(
  urls: readonly string[],
  io: RecordingIo,
): Promise<"complete" | "stopped" | "unfinished"> {
  const missing = urls.filter((url) => !io.has(url));
  let saved = urls.length - missing.length;
  let failedInARow = 0;
  let giveUp = false;
  let next = 0;
  io.progress(saved, urls.length);
  async function worker() {
    while (next < missing.length && !giveUp && !io.shouldStop()) {
      const url = missing[next++];
      try {
        await io.save(url);
        saved += 1;
        failedInARow = 0;
        io.progress(saved, urls.length);
      } catch (error) {
        failedInARow += 1;
        // "Too many requests", or nothing works (no connection): leave the rest for later.
        if (String(error).includes("429") || failedInARow >= GIVE_UP_AFTER) giveUp = true;
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (saved === urls.length) return "complete";
  return io.shouldStop() ? "stopped" : "unfinished";
}

export type Phase =
  | "idle"
  | "dictionary"
  | "preparing"
  | "recordings"
  | "done"
  | "unfinished"
  | "waiting"
  | "error"
  | "no-space";

export type DownloadStatus = { phase: Phase; paused: boolean; done: number; total: number };

/** What to tell the learner, or null when there is nothing to say. */
export function statusText({ phase, paused, done, total }: DownloadStatus): string | null {
  if (phase === "done") return "The dictionary and A1 pronunciations are saved on this phone.";
  if (paused) return "Download paused.";
  const percent = total > 0 ? Math.floor((done / total) * 100) : 0;
  switch (phase) {
    case "dictionary":
      return `Downloading the dictionary: ${percent}%`;
    case "preparing":
      return "Preparing the dictionary for offline search…";
    case "recordings":
      return `Downloading A1 pronunciations: ${done} of ${total}`;
    case "unfinished":
      return `${done} of ${total} A1 pronunciations saved. The rest are tried again later.`;
    case "waiting":
      return "The download is waiting for a connection.";
    case "error":
      return "The download stopped because of a problem.";
    case "no-space":
      return "Not enough free space for the offline dictionary (about 250 MB is needed).";
    default:
      return null;
  }
}
