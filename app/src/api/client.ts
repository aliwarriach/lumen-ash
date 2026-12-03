import createClient, { type Middleware } from "openapi-fetch";

import { apiFetch } from "@/api/fetch";
import type { paths } from "@/api/schema";
import { requestToken } from "@/auth/savedSession";
import { env } from "@/lib/env";
import { readSavedSession, supabase } from "@/lib/supabase";

// Attaches the current Supabase access token to every backend request.
const authMiddleware: Middleware = {
  async onRequest({ request }) {
    const token = await requestToken(
      async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
      async () => (await readSavedSession()) !== null,
    );
    if (token) {
      request.headers.set("Authorization", `Bearer ${token}`);
    }
    return request;
  },
};

// Typed client generated from the backend's OpenAPI schema (`npm run gen:api`).
export const api = createClient<paths>({ baseUrl: env.apiUrl, fetch: (request) => apiFetch(request) });
api.use(authMiddleware);
