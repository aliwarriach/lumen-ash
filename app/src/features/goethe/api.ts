import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { unwrap } from "@/api/errors";
import type { components } from "@/api/schema";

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
    mutationFn: async ({ id, completed }: { id: string; completed: boolean }) =>
      unwrap(
        await api.PUT("/goethe/{item_id}", {
          params: { path: { item_id: id } },
          body: { completed },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
