import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";
import { queueChange } from "@/features/sync/run";

export type GoetheModule = components["schemas"]["GoetheModuleOut"];
export type GoetheItem = components["schemas"]["GoetheItemOut"];

const KEY = ["goethe"] as const;

export const goetheQuery = queryOptions({
  queryKey: KEY,
  queryFn: async () => unwrap(await api.GET("/goethe")),
});

export function useGoethe() {
  return useQuery(goetheQuery);
}

export function useSetGoetheDone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, completed }: { id: string; completed: boolean }): Promise<void> => {
      queryClient.setQueryData<GoetheModule[]>(KEY, (modules) =>
        modules?.map((m) => ({
          ...m,
          items: m.items.map((item) => (item.id === id ? { ...item, done: completed } : item)),
        })),
      );
      await queueChange(queryClient, { kind: "goethe.done", itemId: id, completed });
    },
  });
}
