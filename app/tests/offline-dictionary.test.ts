// Run with `npm test`. Covers the dictionary kept on the phone: downloading it in pieces, carrying
// on after an interruption, and searching it. Uses Node's own SQLite in place of the phone's.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import {
  a1Page,
  a1Recordings,
  savedWordId,
  searchPage,
  wordPage,
  type Db,
  type PackEntry,
  type SqlValue,
} from "../src/features/dictionary/localDb";
import {
  downloadRecordings,
  recordingName,
  syncDictionary,
  type Copies,
  type SyncDeps,
} from "../src/features/dictionary/sync";

function database(): Db {
  const db = new DatabaseSync(":memory:");
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params: SqlValue[]) => db.prepare(sql).run(...params),
    getAllAsync: async <T>(sql: string, params: SqlValue[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, params: SqlValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    withTransactionAsync: async (task) => {
      db.exec("BEGIN");
      try {
        await task();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function entry(id: number, lemma: string, meanings: string[], more: Partial<PackEntry> = {}): PackEntry {
  return {
    id,
    key: `${lemma}|x|0|${id}`,
    lemma,
    pos: "noun",
    kind: "noun",
    articles: ["das"],
    plurals: [],
    plural_only: false,
    meanings,
    ipa: null,
    audio_url: null,
    verb_forms: null,
    example_de: null,
    example_en: null,
    wiktionary_url: "https://en.wiktionary.org/wiki/x",
    a1: null,
    forms: [],
    ...more,
  };
}

const ENTRIES = [
  entry(1, "Apfel", ["apple"], { a1: 0, plurals: ["Äpfel"], articles: ["der"] }),
  entry(2, "gehen", ["to go", "to walk"], {
    a1: 2,
    kind: "verb",
    forms: ["gingst"],
    audio_url: "https://a.example/g.mp3",
  }),
  entry(3, "Bank", ["bench", "Bänke are for sitting"], { a1: 1 }),
  entry(4, "Gehweg", ["pavement, a way to go on foot"]),
  entry(5, "Haus", ["house"]),
  entry(6, "Haushalt", ["household"]),
  entry(7, "Heim", ["a home, house"]),
];

/** A server with those entries, three to a page, and a phone that starts empty. */
function phone() {
  const files = new Map<string, Db>();
  const asked: number[] = [];
  const server = { version: "v1", fail: false, stopAfter: Infinity, space: true };
  let copies: Copies = { active: null, building: null, old: null };
  const deps: SyncDeps = {
    info: async () => ({ version: server.version, entries: ENTRIES.length }),
    page: async (after) => {
      if (server.fail) throw new Error("offline");
      asked.push(after);
      const rest = ENTRIES.filter((e) => e.id > after);
      const entries = rest.slice(0, 3);
      return { entries, next_after: rest.length > 3 ? entries[2].id : null };
    },
    open: async (version) => {
      if (!files.has(version)) files.set(version, database());
      const db = files.get(version)!;
      return db;
    },
    remove: async (version) => void files.delete(version),
    copies: () => copies,
    save: async (next) => void (copies = next),
    hasSpace: () => server.space,
    shouldStop: () => asked.length >= server.stopAfter,
    progress: () => {},
    preparing: () => {},
  };
  const active = () => files.get(copies.active!)!;
  return { deps, server, asked, files, active, copies: () => copies };
}

test("an interrupted download carries on from the last whole page", async () => {
  const p = phone();
  p.server.stopAfter = 1; // the app is closed after the first page
  assert.equal(await syncDictionary(p.deps), "stopped");
  assert.deepEqual(p.copies(), { active: null, building: "v1", old: null });

  p.server.stopAfter = Infinity;
  p.server.fail = true;
  await assert.rejects(syncDictionary(p.deps), /offline/);

  p.server.fail = false;
  assert.equal(await syncDictionary(p.deps), "installed");
  assert.deepEqual(p.asked, [0, 3, 6]); // no page was fetched twice
  assert.equal((await searchPage(p.active(), "de", "h", 0)).items.length, 3);
  assert.equal(await syncDictionary(p.deps), "current");
});

test("a new version replaces the old one only once it is whole", async () => {
  const p = phone();
  await syncDictionary(p.deps);
  p.server.version = "v2";
  p.server.stopAfter = p.asked.length + 1;
  assert.equal(await syncDictionary(p.deps), "stopped");
  assert.equal(p.copies().active, "v1");

  p.server.stopAfter = Infinity;
  assert.equal(await syncDictionary(p.deps), "installed");
  assert.deepEqual(p.copies(), { active: "v2", building: null, old: null });
  assert.deepEqual([...p.files.keys()], ["v2"]);
});

test("a dictionary imported again during the download is started over", async () => {
  const p = phone();
  const page = p.deps.page;
  p.deps.page = async (after) => {
    if (after === 3) p.server.version = "v2";
    return page(after);
  };
  assert.equal(await syncDictionary(p.deps), "changed");
  assert.deepEqual(p.copies(), { active: null, building: null, old: null });
  assert.equal(await syncDictionary(p.deps), "installed");
  assert.equal(p.copies().active, "v2");
});

test("nothing is started without room for it", async () => {
  const p = phone();
  p.server.space = false;
  assert.equal(await syncDictionary(p.deps), "no-space");
  assert.equal(p.files.size, 0);
});

test("a passing error never deletes the dictionary; a missing file is downloaded again", async () => {
  const p = phone();
  await syncDictionary(p.deps);
  const open = p.deps.open;
  p.deps.open = async () => {
    throw new Error("database is locked");
  };
  await assert.rejects(syncDictionary(p.deps), /locked/);
  assert.equal(p.copies().active, "v1");

  p.deps.open = open;
  p.files.delete("v1"); // opening it again gives a new, empty file
  assert.equal(await syncDictionary(p.deps), "installed");
  assert.equal((await wordPage(p.active(), ENTRIES[4].key))?.entry.lemma, "Haus");
});

test("the phone's search answers in the server's order", async () => {
  const p = phone();
  await syncDictionary(p.deps);
  const db = p.active();
  const find = async (lang: "de" | "en", q: string) =>
    (await searchPage(db, lang, q, 0)).items.map((i) => i.lemma);

  assert.deepEqual(await find("de", "der Geh"), ["gehen", "Gehweg"]); // A1 first
  assert.deepEqual(await find("de", "gingst"), ["gehen"]); // an inflected form
  assert.deepEqual(await find("de", "haus"), ["Haus", "Haushalt"]);
  assert.deepEqual(await find("en", "to go"), ["gehen", "Gehweg"]);
  assert.deepEqual(await find("en", "house"), ["Haus", "Heim", "Haushalt"]); // the last half typed
  assert.deepEqual(await find("en", "xyz"), []);

  const first = await searchPage(db, "en", "house", 0, 2);
  assert.equal(first.next_offset, 2);
  assert.deepEqual((await searchPage(db, "en", "house", 2, 2)).items.map((i) => i.lemma), ["Haushalt"]);
});

test("the A1 list comes alphabetically with its letters, and names its recordings", async () => {
  const p = phone();
  await syncDictionary(p.deps);
  const page = await a1Page(p.active(), 0, 2);
  assert.deepEqual(page.items.map((i) => `${i.article ?? ""} ${i.lemma}`), ["der Apfel", "das Bank"]);
  assert.equal(page.next_offset, 2);
  assert.deepEqual(page.letters, [
    { letter: "A", offset: 0 },
    { letter: "B", offset: 1 },
    { letter: "G", offset: 2 },
  ]);
  assert.deepEqual(await a1Recordings(p.active()), ["https://a.example/g.mp3"]);
  assert.equal(await wordPage(p.active(), "nothing"), null);
});

test("only missing recordings are fetched, and a refusal leaves the rest for later", async () => {
  const urls = ["a", "b", "c", "d"];
  const have = new Set(["a"]);
  const fetched: string[] = [];
  let refuse = true;
  const io = {
    has: (url: string) => have.has(url),
    save: async (url: string) => {
      if (refuse) throw new Error("UnableToDownload: 429");
      fetched.push(url);
      have.add(url);
    },
    shouldStop: () => false,
    progress: () => {},
  };
  assert.equal(await downloadRecordings(urls, io), "unfinished");
  refuse = false;
  assert.equal(await downloadRecordings(urls, io), "complete");
  assert.deepEqual(fetched.sort(), ["b", "c", "d"]);
  assert.notEqual(recordingName("a"), recordingName("b"));
});

test("a saved word is recognised by its entry, else by spelling and type", () => {
  const listed = { key: "k", lemma: "Haus", kind: "noun" };
  const word = { id: "1", dictionary_key: "k", german: "x", kind: "noun" };
  assert.equal(savedWordId(listed, [word]), "1");
  assert.equal(savedWordId(listed, [{ ...word, id: "2", dictionary_key: null, german: "Haus" }]), "2");
  assert.equal(savedWordId(listed, [{ ...word, dictionary_key: "other", german: "Haus" }]), null);
});
