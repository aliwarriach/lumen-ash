// The pronunciation files kept on the phone.
import { Directory, File, Paths } from "expo-file-system";

import { recordingName } from "./sync";

const TIME_LIMIT_MS = 30_000;
// Wikimedia asks apps to say what they are.
const HEADERS = { "User-Agent": "LumenA1/1.0 (German learning app)" };

const folder = () => new Directory(Paths.document, "recordings");

/** The recording's file on this phone, or null if it isn't saved. */
export function localRecording(url: string): string | null {
  try {
    const file = new File(folder(), recordingName(url));
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

const downloads = new Map<string, Promise<void>>();

/**
 * Saves one recording, unless it is already on the phone. A button and the A1 download asking for
 * the same one share a download: two at once would write the same part file.
 */
export function saveRecording(url: string): Promise<void> {
  if (localRecording(url) !== null) return Promise.resolve();
  let job = downloads.get(url);
  if (!job) {
    job = download(url).finally(() => downloads.delete(url));
    downloads.set(url, job);
  }
  return job;
}

/** The file gets its real name only once it is whole. */
async function download(url: string): Promise<void> {
  folder().create({ idempotent: true, intermediates: true });
  const name = recordingName(url);
  const part = new File(folder(), `${name}.part`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIME_LIMIT_MS);
  try {
    await File.downloadFileAsync(url, part, {
      idempotent: true,
      headers: HEADERS,
      signal: controller.signal,
    });
    await new File(folder(), `${name}.part`).move(new File(folder(), name));
  } catch (error) {
    const leftOver = new File(folder(), `${name}.part`);
    if (leftOver.exists) leftOver.delete();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
