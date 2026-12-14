import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";
import { queueChange } from "@/features/sync/run";

type Schemas = components["schemas"];
export type Word = Schemas["WordOut"];
export type WordInput = Schemas["WordCreate"];
export type WordKind = Schemas["WordKind"];
export type WordStage = Schemas["WordStage"];
export type Article = Schemas["Article"];
export type VerbForms = Schemas["VerbForms"];
export type DictionaryEntry = Schemas["DictionaryEntryOut"];
export type Lookup = Schemas["LookupOut"];

export const KIND_LABELS: Record<WordKind, string> = {
  noun: "Noun",
  verb: "Verb",
  adjective: "Adjective",
  adverb: "Adverb",
  phrase: "Phrase",
  other: "Other",
};

export const STAGE_LABELS: Record<WordStage, string> = {
  new: "New",
  learning: "Learning",
  familiar: "Familiar",
  usable: "Usable",
  mastered: "Mastered",
};

export const PERSONS: { key: keyof Schemas["PresentTense"]; label: string }[] = [
  { key: "ich", label: "ich" },
  { key: "du", label: "du" },
  { key: "er_sie_es", label: "er/sie/es" },
  { key: "wir", label: "wir" },
  { key: "ihr", label: "ihr" },
  { key: "sie_Sie", label: "sie/Sie" },
];

/** "der Tisch", "die Eltern", or just the word. */
export function headword(word: { german: string; article?: Article | null }): string {
  return word.article ? `${word.article} ${word.german}` : word.german;
}

const keys = {
  words: ["words"] as const,
  list: (filters: WordFilters) => ["words", "list", filters] as const,
  word: (id: string) => ["words", id] as const,
  lookup: (q: string) => ["dictionary", q] as const,
};

type WordFilters = { chapterId?: string; q?: string };

export function wordsQuery({ chapterId, q }: WordFilters = {}) {
  // An empty search is no search: both must be the same saved list.
  const filters = { chapterId, q: q || undefined };
  return queryOptions({
    queryKey: keys.list(filters),
    queryFn: async () =>
      unwrap(
        await api.GET("/words", {
          params: { query: { chapter_id: filters.chapterId, q: filters.q } },
        }),
      ),
  });
}

export function useWords(filters: WordFilters = {}) {
  return useQuery({ ...wordsQuery(filters), placeholderData: keepPreviousData });
}

export function useWord(id: string) {
  return useQuery({
    queryKey: keys.word(id),
    queryFn: async () =>
      unwrap(await api.GET("/words/{word_id}", { params: { path: { word_id: id } } })),
    enabled: id.length > 0,
  });
}

export function useLookup(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: keys.lookup(query),
    queryFn: async () =>
      unwrap(await api.GET("/dictionary/lookup", { params: { query: { q: query } } })),
    enabled: query.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000, // dictionary data rarely changes
  });
}

// Saving, editing and deleting a word work with no connection: the change is saved on the phone,
// the saved lists are updated at once, and the change is uploaded in the background (see
// features/sync). When it reaches the server, the lists and the course map's word counts refresh.

/** The saved lists on screen: every filter the learner has used (a chapter, a search) is its own. */
function patchLists(queryClient: QueryClient, change: (list: Word[], filters: WordFilters) => Word[]) {
  for (const [key, list] of queryClient.getQueriesData<Word[]>({ queryKey: ["words", "list"] })) {
    if (list) queryClient.setQueryData(key, change(list, key[2] as WordFilters));
  }
}

/** Whether a word belongs in a list: the same two filters the server applies. */
function listHolds(word: Word, { chapterId, q }: WordFilters): boolean {
  if (chapterId && word.chapter_id !== chapterId) return false;
  const text = q?.trim().toLowerCase();
  return !text || word.german.toLowerCase().includes(text) || word.meaning_en.toLowerCase().includes(text);
}

/** The word as the server will return it, for showing before it has been uploaded. */
function savedWord(id: string, body: WordInput): Word {
  return {
    id,
    chapter_id: body.chapter_id ?? null,
    dictionary_key: body.dictionary_key ?? null,
    kind: body.kind,
    german: body.german,
    article: body.article ?? null,
    plural: body.plural ?? null,
    plural_only: body.plural_only ?? false,
    meaning_en: body.meaning_en,
    meaning_ur: body.meaning_ur ?? null,
    example_sentence: body.example_sentence ?? null,
    personal_sentence: body.personal_sentence ?? null,
    sentence_pattern: body.sentence_pattern ?? null,
    verb_forms: body.verb_forms ?? null,
    source: body.source ?? null,
    ipa: body.ipa ?? null,
    audio_url: body.audio_url ?? null,
    stage: "new",
    created_at: new Date().toISOString(),
  };
}

export function useCreateWord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: WordInput): Promise<Word> => {
      const id = randomUUID();
      const word = savedWord(id, body);
      queryClient.setQueryData(keys.word(id), word);
      // Newest first, like the server's list.
      patchLists(queryClient, (list, filters) => (listHolds(word, filters) ? [word, ...list] : list));
      await queueChange(queryClient, { kind: "word.create", body: { ...body, id } });
      return word;
    },
  });
}

export function useUpdateWord(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["WordUpdate"]): Promise<void> => {
      const changed = (word: Word): Word => ({ ...word, ...definedOnly(body) }) as Word;
      queryClient.setQueryData<Word>(keys.word(id), (old) => (old ? changed(old) : old));
      patchLists(queryClient, (list, filters) =>
        list.flatMap((w) => {
          if (w.id !== id) return [w];
          const next = changed(w);
          return listHolds(next, filters) ? [next] : [];
        }),
      );
      await queueChange(queryClient, { kind: "word.update", id, body });
    },
  });
}

export function useDeleteWord(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      patchLists(queryClient, (list) => list.filter((w) => w.id !== id));
      await queueChange(queryClient, { kind: "word.delete", id });
    },
  });
}

/** The fields a change actually sets (a field left out is not touched; null clears it). */
function definedOnly<T extends object>(body: T): Partial<T> {
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Pre-fills a new word from a dictionary entry: first meaning and example included. */
export function fromDictionary(
  entry: DictionaryEntry,
  chapterId?: string,
): Partial<WordInput> & Pick<WordInput, "kind" | "german" | "meaning_en" | "plural_only"> {
  const isNoun = entry.kind === "noun";
  const isVerb = entry.kind === "verb";
  return {
    dictionary_key: entry.key,
    kind: entry.kind,
    german: entry.lemma,
    article: isNoun ? (entry.articles[0] ?? null) : null,
    plural: isNoun && !entry.plural_only ? (entry.plurals[0] ?? null) : null,
    plural_only: isNoun && entry.plural_only,
    verb_forms: isVerb ? entry.verb_forms : null,
    meaning_en: entry.meanings[0] ?? "",
    example_sentence: entry.example_de ?? null,
    ipa: entry.ipa,
    audio_url: entry.audio_url,
    chapter_id: chapterId ?? null,
  };
}

export function useWordReviews(id: string) {
  return useQuery({
    queryKey: ["words", id, "reviews"],
    queryFn: async () =>
      unwrap(await api.GET("/words/{word_id}/reviews", { params: { path: { word_id: id } } })),
  });
}
