import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";

type Schemas = components["schemas"];
export type DictionaryListItem = Schemas["DictionaryListItemOut"];
export type A1Letter = Schemas["A1LetterOut"];
export type DictionaryWord = Schemas["DictionaryWordOut"];
export type SearchLanguage = Schemas["SearchLanguage"];

// "dictionary-words" is saved on the phone (see api/offline.ts); searches, under "dictionary",
// are not. Saving or deleting a word refreshes both (see features/vocabulary/api.ts).
const keys = {
  a1: (start: number) => ["dictionary-words", "a1", start] as const,
  word: (key: string) => ["dictionary-words", "word", key] as const,
  search: (lang: SearchLanguage, q: string) => ["dictionary", "search", lang, q] as const,
};

/** The A1 words from position `start` of the alphabetical list, a page at a time. */
export function a1Query(start: number) {
  return infiniteQueryOptions({
    queryKey: keys.a1(start),
    queryFn: async ({ pageParam }) =>
      unwrap(await api.GET("/dictionary/a1", { params: { query: { offset: pageParam } } })),
    initialPageParam: start,
    getNextPageParam: (last) => last.next_offset,
  });
}

export function useA1Words(start: number) {
  return useInfiniteQuery(a1Query(start));
}

export function useDictionarySearch(lang: SearchLanguage, q: string) {
  return useInfiniteQuery({
    queryKey: keys.search(lang, q),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/dictionary/search", { params: { query: { q, lang, offset: pageParam } } }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset,
    enabled: q.length > 0,
    staleTime: 5 * 60_000, // dictionary data rarely changes
  });
}

export function dictionaryWordQuery(key: string) {
  return queryOptions({
    queryKey: keys.word(key),
    queryFn: async () =>
      unwrap(await api.GET("/dictionary/entry", { params: { query: { key } } })),
  });
}

export function useDictionaryWord(key: string) {
  return useQuery(dictionaryWordQuery(key));
}
