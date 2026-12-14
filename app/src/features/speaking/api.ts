import { queryOptions, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";
import { env } from "@/lib/env";

type Schemas = components["schemas"];
export type SpeakingTopicSummary = Schemas["SpeakingTopicSummaryOut"];
export type SpeakingTopic = Schemas["SpeakingTopicOut"];
export type SpeakingCard = Schemas["SpeakingCardOut"];

const keys = {
  topics: ["speaking", "topics"] as const,
  topic: (id: string) => ["speaking", "topic", id] as const,
};

export const topicsQuery = queryOptions({
  queryKey: keys.topics,
  queryFn: async () => unwrap(await api.GET("/speaking/topics")),
  // The topics are fixed content that changes only with a new app version.
  staleTime: Infinity,
});

export function useSpeakingTopics() {
  return useQuery(topicsQuery);
}

export function useSpeakingTopic(id: string) {
  return useQuery({
    queryKey: keys.topic(id),
    queryFn: async () =>
      unwrap(await api.GET("/speaking/topics/{topic_id}", { params: { path: { topic_id: id } } })),
    staleTime: Infinity,
  });
}

/** The full address of a recording the server gave as a path. */
export function recordingUrl(path: string): string {
  return `${env.apiUrl}${path}`;
}
