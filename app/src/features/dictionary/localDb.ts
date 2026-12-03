// The dictionary kept on the phone: how a downloaded page is stored and how it is searched. The
// answers have the server's shape and order (backend/app/dictionary/browse.py), so the screens
// don't care where they came from. No React Native here: tested with node:test on real SQLite.
import type { components } from "../../api/schema";
import { letterOf } from "./rows";

type Schemas = components["schemas"];
export type PackPage = Schemas["PackPageOut"];
export type PackEntry = Schemas["PackEntryOut"];
type Entry = Schemas["DictionaryEntryOut"];
type ListItem = Schemas["DictionaryListItemOut"];
type A1Page = Schemas["A1PageOut"];
type SearchPage = Schemas["DictionarySearchOut"];
type WordPage = Schemas["DictionaryWordOut"];

export type SqlValue = string | number | null;

/** The part of expo-sqlite's database that is used here. */
export type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

export const ATTRIBUTION = "Word data from Wiktionary (CC BY-SA 4.0), via kaikki.org";

export async function createTables(db: Db): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_id INTEGER NOT NULL, stored INTEGER NOT NULL, complete INTEGER NOT NULL
    );
    INSERT OR IGNORE INTO meta VALUES (1, 0, 0, 0);
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, key TEXT NOT NULL, lemma TEXT NOT NULL, lemma_lower TEXT NOT NULL,
      a1 INTEGER, first_text TEXT NOT NULL, word_text TEXT NOT NULL, sense_text TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS forms (
      form TEXT NOT NULL, entry_id INTEGER NOT NULL, PRIMARY KEY (form, entry_id)
    ) WITHOUT ROWID;
    CREATE VIRTUAL TABLE IF NOT EXISTS meanings USING fts5(
      text, content='', tokenize="unicode61 remove_diacritics 0"
    );
  `);
}

export type Progress = { lastId: number; stored: number; complete: boolean };

export async function readProgress(db: Db): Promise<Progress> {
  const row = await db.getFirstAsync<{ last_id: number; stored: number; complete: number }>(
    "SELECT last_id, stored, complete FROM meta WHERE id = 1",
    [],
  );
  return { lastId: row?.last_id ?? 0, stored: row?.stored ?? 0, complete: row?.complete === 1 };
}

/** ' to go to walk ': the words of a text, so a whole word can be looked for with instr(). */
function wordText(text: string): string {
  return ` ${(text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).join(" ")} `;
}

/** '|to go|go|to walk|walk|': each separate sense, with and without its leading article. */
function senseText(meanings: string[]): string {
  const senses = meanings
    .join("; ")
    .toLowerCase()
    .split(/[;,]/)
    .map((s) => s.trim())
    .flatMap((s) => [s, s.replace(/^(to|a|an|the) /, "")]);
  return `|${senses.join("|")}|`;
}

/** Many rows in few statements: one call per row would take minutes on a phone. */
async function insertRows(db: Db, into: string, rows: SqlValue[][]): Promise<void> {
  const PER_STATEMENT = 100;
  for (let at = 0; at < rows.length; at += PER_STATEMENT) {
    const part = rows.slice(at, at + PER_STATEMENT);
    const marks = `(${part[0].map(() => "?").join(",")})`;
    await db.runAsync(`${into} VALUES ${part.map(() => marks).join(",")}`, part.flat());
  }
}

/** Stores one page and how far the download got, together: it is all kept or none of it. */
export async function savePage(db: Db, page: PackPage): Promise<void> {
  if (page.entries.length === 0) return;
  const entries: SqlValue[][] = [];
  const forms: SqlValue[][] = [];
  const meanings: SqlValue[][] = [];
  for (const { id, a1, forms: inflected, ...entry } of page.entries) {
    entries.push([
      id,
      entry.key,
      entry.lemma,
      entry.lemma.toLowerCase(),
      a1,
      wordText(entry.meanings[0] ?? ""),
      wordText(entry.meanings.join("; ")),
      senseText(entry.meanings),
      JSON.stringify(entry),
    ]);
    for (const form of inflected) forms.push([form, id]);
    meanings.push([id, entry.meanings.join("; ")]);
  }
  await db.withTransactionAsync(async () => {
    await insertRows(db, "INSERT INTO entries", entries);
    await insertRows(db, "INSERT OR IGNORE INTO forms", forms);
    await insertRows(db, "INSERT INTO meanings (rowid, text)", meanings);
    await db.runAsync("UPDATE meta SET last_id = ?, stored = stored + ? WHERE id = 1", [
      page.entries[page.entries.length - 1].id,
      page.entries.length,
    ]);
  });
}

/** The search indexes, built once everything is in. Safe to run again if it was interrupted. */
export async function finishBuild(db: Db): Promise<void> {
  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS entries_key ON entries (key);
    CREATE INDEX IF NOT EXISTS entries_lemma ON entries (lemma_lower);
    CREATE INDEX IF NOT EXISTS entries_a1 ON entries (a1) WHERE a1 IS NOT NULL;
    INSERT INTO meanings (meanings) VALUES ('optimize');
    UPDATE meta SET complete = 1 WHERE id = 1;
  `);
}

type Row = { data: string; a1: number | null };

function listItem(row: Row): ListItem {
  const entry = JSON.parse(row.data) as Entry;
  const noun = entry.kind === "noun";
  return {
    key: entry.key,
    lemma: entry.lemma,
    kind: entry.kind,
    article: noun ? (entry.articles[0] ?? null) : null,
    plural: noun ? (entry.plurals[0] ?? null) : null,
    plural_only: noun && entry.plural_only,
    meaning: entry.meanings.slice(0, 2).join(", "),
    audio_url: entry.audio_url,
    in_a1: row.a1 !== null,
    saved_word_id: null,
  };
}

export async function a1Page(db: Db, offset: number, limit = 50): Promise<A1Page> {
  const all = await db.getAllAsync<{ lemma: string }>(
    "SELECT lemma FROM entries WHERE a1 IS NOT NULL ORDER BY a1",
    [],
  );
  const letters = new Map<string, number>();
  all.forEach(({ lemma }, at) => {
    const letter = letterOf(lemma);
    if (!letters.has(letter)) letters.set(letter, at);
  });
  const rows = await db.getAllAsync<Row>(
    "SELECT data, a1 FROM entries WHERE a1 IS NOT NULL ORDER BY a1 LIMIT ? OFFSET ?",
    [limit, offset],
  );
  const end = offset + rows.length;
  return {
    items: rows.map(listItem),
    offset,
    total: all.length,
    next_offset: end < all.length ? end : null,
    letters: [...letters].map(([letter, at]) => ({ letter, offset: at })),
    attribution: ATTRIBUTION,
  };
}

/** '  der Tisch ' -> 'Tisch'. */
export function normalizeQuery(q: string): string {
  return q.normalize("NFC").trim().replace(/^(der|die|das|ein|eine)\s+/i, "").trim();
}

/** The word itself, a word that begins like it, or the word it is a form of; A1 words first. */
async function german(db: Db, query: string, limit: number, offset: number): Promise<Row[]> {
  const lower = normalizeQuery(query).toLowerCase();
  if (!lower) return [];
  return db.getAllAsync<Row>(
    `SELECT e.data, e.a1 FROM (
       SELECT id, MIN(best) AS best FROM (
         SELECT id, CASE WHEN lemma_lower = ? THEN 0 ELSE 2 END AS best
           FROM entries WHERE lemma_lower >= ? AND lemma_lower < ?
         UNION ALL
         SELECT entry_id, 1 FROM forms WHERE form = ?
       ) GROUP BY id
     ) f JOIN entries e ON e.id = f.id
     ORDER BY e.a1 IS NULL, f.best, length(e.lemma), e.key
     LIMIT ? OFFSET ?`,
    [lower, lower, `${lower}￿`, lower, limit, offset],
  );
}

/** Entries with every typed word in their English meanings; the last may be half typed. */
async function english(db: Db, query: string, limit: number, offset: number): Promise<Row[]> {
  let words: string[] = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  // "to go", "the house": the meaning is the word after it.
  if (words.length > 1 && ["to", "a", "an", "the"].includes(words[0])) words = words.slice(1);
  words = words.slice(0, 6);
  if (words.length === 0) return [];
  const last = words[words.length - 1];
  // A single letter is only itself ("I"): as a beginning it would match most of the dictionary.
  const terms = words.map((w) => `"${w}"`);
  if (last.length > 1) terms[terms.length - 1] += "*";
  const phrase = words.join(" ");
  // First the A1 words whose first meaning says it, then by how closely a meaning matches.
  return db.getAllAsync<Row>(
    `SELECT e.data, e.a1 FROM meanings m JOIN entries e ON e.id = m.rowid
     WHERE meanings MATCH ?
     ORDER BY
       CASE WHEN e.a1 IS NOT NULL AND instr(e.first_text, ?) > 0 THEN 0 ELSE 1 END,
       CASE WHEN instr(e.sense_text, ?) > 0 THEN 0 WHEN instr(e.word_text, ?) > 0 THEN 1 ELSE 2 END,
       CASE WHEN instr(e.first_text, ?) > 0 THEN 0 ELSE 1 END,
       e.a1 IS NULL, length(e.lemma), e.key
     LIMIT ? OFFSET ?`,
    [terms.join(" "), ` ${phrase}`, `|${phrase}|`, ` ${phrase} `, ` ${phrase} `, limit, offset],
  );
}

export async function searchPage(
  db: Db,
  lang: Schemas["SearchLanguage"],
  query: string,
  offset: number,
  limit = 30,
): Promise<SearchPage> {
  const find = lang === "de" ? german : english;
  const rows = await find(db, query, limit + 1, offset); // one more tells whether there is more
  return {
    items: rows.slice(0, limit).map(listItem),
    next_offset: rows.length > limit ? offset + limit : null,
    attribution: ATTRIBUTION,
  };
}

/** One word, or null if the phone's copy doesn't have it. */
export async function wordPage(db: Db, key: string): Promise<WordPage | null> {
  const row = await db.getFirstAsync<Row>("SELECT data, a1 FROM entries WHERE key = ?", [key]);
  if (!row) return null;
  return {
    entry: JSON.parse(row.data) as Entry,
    in_a1: row.a1 !== null,
    saved_word_id: null,
    attribution: ATTRIBUTION,
  };
}

export async function a1Recordings(db: Db): Promise<string[]> {
  const rows = await db.getAllAsync<{ data: string }>(
    "SELECT data FROM entries WHERE a1 IS NOT NULL ORDER BY a1",
    [],
  );
  const urls = rows.map((r) => (JSON.parse(r.data) as Entry).audio_url);
  return [...new Set(urls.filter((u): u is string => u !== null))];
}

type SavedWord = { id: string; dictionary_key: string | null; german: string; kind: string };
type Listed = { key: string; lemma: string; kind: string };

/** The learner's own copy of an entry: saved from it, else typed in with its spelling and type. */
export function savedWordId(entry: Listed, words: readonly SavedWord[]): string | null {
  const mine =
    words.find((w) => w.dictionary_key === entry.key) ??
    words.find((w) => w.dictionary_key === null && w.german === entry.lemma && w.kind === entry.kind);
  return mine?.id ?? null;
}
