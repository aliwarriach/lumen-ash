// The login saved on the phone. Supabase removes it only on sign-out, or when its server refuses
// to renew it. While it is there the learner is signed in, even if the token has run out and
// Supabase can't be reached to renew it.
import type { Session } from "@supabase/supabase-js";

import { ApiError } from "@/api/errors";

/** The name supabase-js gives the saved login by default. Changing it would sign everyone out. */
export function sessionStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

export function parseSavedSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<Session> | null;
    return saved?.access_token && saved.refresh_token && saved.expires_at && saved.user
      ? (saved as Session)
      : null;
  } catch {
    return null;
  }
}

export const SIGN_IN_UNREACHABLE =
  "Can't reach the sign-in service to renew your login. Try again in a minute.";
const TOKEN_TIMEOUT_MS = 15_000;

/**
 * The token to send with a request, or null when signed out. When there is a saved login but no
 * token can be had, it throws "offline": sending the request without one would get a 401, which
 * tells the learner to sign out.
 */
export async function requestToken(
  current: () => Promise<string | null>,
  hasSavedSession: () => Promise<boolean>,
  timeoutMs: number = TOKEN_TIMEOUT_MS,
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const token = await Promise.race([current(), tooSlow]);
    if (token) return token;
  } finally {
    clearTimeout(timer);
  }
  if (await hasSavedSession()) throw new ApiError(SIGN_IN_UNREACHABLE, "offline");
  return null;
}
