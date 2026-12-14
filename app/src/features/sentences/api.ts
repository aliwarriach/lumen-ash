import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";
import { queueChange } from "@/features/sync/run";

type Schemas = components["schemas"];
export type LessonSummary = Schemas["LessonSummaryOut"];
export type Lesson = Schemas["LessonOut"];

const keys = {
  all: ["sentences"] as const,
  lessons: ["sentences", "lessons"] as const,
  lesson: (id: string) => ["sentences", "lesson", id] as const,
};

export const lessonsQuery = queryOptions({
  queryKey: keys.lessons,
  queryFn: async () => unwrap(await api.GET("/sentences/lessons")),
});

export function useLessons() {
  return useQuery(lessonsQuery);
}

export function useLesson(id: string) {
  return useQuery({
    queryKey: keys.lesson(id),
    queryFn: async () =>
      unwrap(await api.GET("/sentences/lessons/{lesson_id}", { params: { path: { lesson_id: id } } })),
    // The chapter lessons never change; "From my words" changes when words are added.
    staleTime: id === "my-words" ? 0 : Infinity,
  });
}

/** Saved on the phone and uploaded in the background, so a round finished offline still counts. */
export function useSaveLessonResult(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { right: number; total: number }): Promise<void> => {
      // The same rule as the server's: the best round and the latest, one more round.
      queryClient.setQueryData<LessonSummary[]>(keys.lessons, (lessons) =>
        lessons?.map((l) =>
          l.id === id
            ? { ...l, best_right: Math.max(l.best_right ?? 0, body.right), last_right: body.right, rounds: l.rounds + 1 }
            : l,
        ),
      );
      await queueChange(queryClient, { kind: "lesson.result", lessonId: id, body });
    },
  });
}
