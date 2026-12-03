import { infiniteQueryOptions, useInfiniteQuery, useQuery, type InfiniteData } from "@tanstack/react-query";
import { useCallback } from "react";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";
import { wordsQuery } from "@/features/vocabulary/api";

import { phoneDictionary, useDownloadState } from "./download";
import { a1Page, savedWordId, searchPage, wordPage, type Db } from "./localDb";

type Schemas = components["schemas"];
export type DictionaryListItem = Schemas["DictionaryListItemOut"];
export type A1Letter = Schemas["A1LetterOut"];
export type DictionaryWord = Schemas["DictionaryWordOut"];
export type SearchLanguage = Schemas["SearchLanguage"];

// Once the dictionary is on the phone (see download.ts) it is read from there, under
// "dictionary-local". Until then the server answers: "dictionary-words" is saved on the phone
// (see api/offline.ts); searches, under "dictionary", are not. Saving or deleting a word refreshes
// both (see features/vocabulary/api.ts).
const keys = {
  a1: (start: number) => ["dictionary-words", "a1", start] as const,
  word: (key: string) => ["dictionary-words", "word", key] as const,
  search: (lang: SearchLanguage, q: string) => ["dictionary", "search", lang, q] as const,
  local: (version: string, ...rest: (string | number)[]) =>
    ["dictionary-local", version, ...rest] as const,
};

/** Reading the phone needs no connection, and the answer only changes with the version. */
const LOCAL = { networkMode: "always", staleTime: Infinity, retry: false } as const;

/** From the phone's copy; from the server if there is none, or it can't answer. */
async function fromPhone<T>(read: (db: Db) => Promise<T | null>, server: () => Promise<T>): Promise<T> {
  try {
    const db = await phoneDictionary();
    const found = db ? await read(db) : null;
    if (found !== null) return found;
  } catch (error) {
    if (__DEV__) console.log("[dictionary] reading the phone's copy", error);
  }
  return server();
}

async function serverA1(offset: number) {
  return unwrap(await api.GET("/dictionary/a1", { params: { query: { offset } } }));
}

/** The server's A1 words from position `start` of the alphabetical list, a page at a time. */
export function a1Query(start: number) {
  return infiniteQueryOptions({
    queryKey: keys.a1(start),
    queryFn: async ({ pageParam }) => serverA1(pageParam),
    initialPageParam: start,
    getNextPageParam: (last) => last.next_offset,
  });
}

/**
 * Which of the listed words the learner has saved. The server marks its own answers; answers from
 * the phone are marked from the learner's word list.
 */
function useSavedWords(version: string | null) {
  return useQuery({ ...wordsQuery(), enabled: version !== null });
}

type Pages<P> = InfiniteData<P, number>;

function useMarked<P extends { items: DictionaryListItem[] }>(version: string | null) {
  const words = useSavedWords(version).data;
  return useCallback(
    (data: Pages<P>): Pages<P> => {
      if (version === null || !words) return data;
      return {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => ({ ...item, saved_word_id: savedWordId(item, words) })),
        })),
      };
    },
    [version, words],
  );
}

export function useA1Words(start: number) {
  const { loaded, version } = useDownloadState();
  const select = useMarked<Schemas["A1PageOut"]>(version);
  return useInfiniteQuery({
    queryKey: version ? keys.local(version, "a1", start) : keys.a1(start),
    queryFn: async ({ pageParam }: { pageParam: number }) =>
      version ? fromPhone((db) => a1Page(db, pageParam), () => serverA1(pageParam)) : serverA1(pageParam),
    initialPageParam: start,
    getNextPageParam: (last) => last.next_offset,
    ...(version ? LOCAL : {}),
    enabled: loaded,
    select,
  });
}

export function useDictionarySearch(lang: SearchLanguage, q: string) {
  const { loaded, version } = useDownloadState();
  const select = useMarked<Schemas["DictionarySearchOut"]>(version);
  const server = async (offset: number) =>
    unwrap(await api.GET("/dictionary/search", { params: { query: { q, lang, offset } } }));
  return useInfiniteQuery({
    queryKey: version ? keys.local(version, "search", lang, q) : keys.search(lang, q),
    queryFn: async ({ pageParam }: { pageParam: number }) =>
      version
        ? fromPhone((db) => searchPage(db, lang, q, pageParam), () => server(pageParam))
        : server(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset,
    ...(version ? LOCAL : { staleTime: 5 * 60_000 }), // dictionary data rarely changes
    enabled: loaded && q.length > 0,
    select,
  });
}

export function useDictionaryWord(key: string) {
  const { loaded, version } = useDownloadState();
  const words = useSavedWords(version);
  const server = async () =>
    unwrap(await api.GET("/dictionary/entry", { params: { query: { key } } }));
  const list = words.data;
  const select = useCallback(
    (data: DictionaryWord): DictionaryWord => {
      if (version === null || !list) return data;
      const entry = data.entry;
      return { ...data, saved_word_id: savedWordId(entry, list) };
    },
    [version, list],
  );
  const word = useQuery({
    queryKey: version ? keys.local(version, "word", key) : keys.word(key),
    queryFn: async () => (version ? fromPhone((db) => wordPage(db, key), server) : server()),
    ...(version ? LOCAL : {}),
    enabled: loaded,
    select,
  });
  return {
    ...word,
    // When what is shown was last checked against the learner's words.
    dataUpdatedAt: version ? Math.max(word.dataUpdatedAt, words.dataUpdatedAt) : word.dataUpdatedAt,
    // The word list is still on its way: whether this word is saved isn't known yet.
    savedUnknown: version !== null && !words.data && words.isFetching,
  };
}
