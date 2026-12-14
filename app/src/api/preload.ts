// Once the server answers, fetches the main screens the learner hasn't opened, so they are saved
// on the phone and open at once next time.
import { useIsRestoring, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { ApiError } from "@/api/errors";
import { chaptersQuery } from "@/features/course/api";
import { dashboardQuery } from "@/features/dashboard/api";
import { a1Query } from "@/features/dictionary/api";
import { examsQuery } from "@/features/exams/api";
import { goetheQuery } from "@/features/goethe/api";
import { patternsQuery, weakPatternsQuery } from "@/features/grammar/api";
import { mistakeSummaryQuery, mistakesQuery } from "@/features/mistakes/api";
import { progressReviewQuery } from "@/features/progress/api";
import { refreshAfterUpload, reviewQueueQuery } from "@/features/review/api";
import { flushOutbox } from "@/features/review/outbox";
import { lessonsQuery } from "@/features/sentences/api";
import { syncNow } from "@/features/sync/run";
import { wordsQuery } from "@/features/vocabulary/api";

/** Not fetched again by this within this long: screens refresh what they show by themselves. */
const MIN_AGE_MS = 5 * 60_000;
const fresh = { staleTime: MIN_AGE_MS };

const MAIN_SCREENS: ((c: QueryClient) => Promise<unknown>)[] = [
  (c) => c.fetchQuery({ ...dashboardQuery, ...fresh }),
  (c) => c.fetchQuery({ ...reviewQueueQuery, ...fresh }),
  (c) => c.fetchQuery({ ...chaptersQuery, ...fresh }),
  (c) => c.fetchQuery({ ...goetheQuery, ...fresh }),
  (c) => c.fetchQuery({ ...wordsQuery(), ...fresh }),
  // Only when nothing is saved: a fetch here would repeat every page ever scrolled to.
  (c) => c.ensureInfiniteQueryData(a1Query(0)),
  (c) => c.fetchQuery({ ...lessonsQuery, ...fresh }),
  (c) => c.fetchQuery({ ...progressReviewQuery, ...fresh }),
  (c) => c.fetchQuery({ ...weakPatternsQuery, ...fresh }),
  (c) => c.fetchQuery({ ...patternsQuery(), ...fresh }),
  (c) => c.fetchQuery({ ...mistakeSummaryQuery, ...fresh }),
  (c) => c.fetchQuery({ ...mistakesQuery(), ...fresh }),
  (c) => c.fetchQuery({ ...examsQuery, ...fresh }),
];

async function preload(queryClient: QueryClient, stopped: () => boolean): Promise<void> {
  // Upload waiting answers first, or the cards already answered would be fetched again.
  // Changes made offline (saved words, progress) go up first, then the answers.
  await syncNow(queryClient).catch(() => undefined);
  const uploaded = await flushOutbox();
  if (uploaded.sent.length || uploaded.rejected.length) await refreshAfterUpload(queryClient);
  // One at a time: the free server is small, and the screen in front should not wait in a queue.
  for (const load of MAIN_SCREENS) {
    if (stopped()) return;
    try {
      await load(queryClient);
    } catch (error) {
      // No answer at all: the rest would fare no better. The next start or return tries again.
      // Anything else (an error answer, or a screen restarting the same fetch) is about this one.
      if (error instanceof ApiError && error.kind !== "http") return;
    }
  }
}

/** Mount once, while signed in. Runs on opening and on coming back to the app. */
export function usePreload(): void {
  const queryClient = useQueryClient();
  // Wait for the saved copy to be read, so that what it holds counts.
  const restoring = useIsRestoring();
  useEffect(() => {
    if (restoring) return;
    let stopped = false;
    let running = false;
    const run = () => {
      if (running) return;
      running = true;
      void preload(queryClient, () => stopped)
        .catch(() => undefined)
        .finally(() => {
          running = false;
        });
    };
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => {
      stopped = true;
      subscription.remove();
    };
  }, [queryClient, restoring]);
}
