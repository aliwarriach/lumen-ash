import { useState } from "react";

import { isFreshFor } from "@/api/offline";

/** The query's data once it is fresh enough to edit, otherwise undefined (see `isFreshFor`). */
export function useFresh<T>(query: { data: T | undefined; dataUpdatedAt: number }): T | undefined {
  const [openedAt] = useState(() => Date.now());
  return isFreshFor(openedAt, query.dataUpdatedAt) ? query.data : undefined;
}
