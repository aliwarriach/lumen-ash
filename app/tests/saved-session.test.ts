// Run with `npm test`. Covers staying signed in while Supabase can't be reached.
import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../src/api/errors";
import { parseSavedSession, requestToken, sessionStorageKey } from "../src/auth/savedSession";

test("the saved login is found under supabase-js's own name", () => {
  assert.equal(sessionStorageKey("https://abcd1234.supabase.co"), "sb-abcd1234-auth-token");
  const saved = { access_token: "a", refresh_token: "r", expires_at: 1, user: { id: "u" } };
  assert.equal(parseSavedSession(JSON.stringify(saved))?.refresh_token, "r");
  for (const raw of [null, "", "not json", "null", '{"access_token":"a"}']) {
    assert.equal(parseSavedSession(raw), null, String(raw));
  }
});

test("a request is never sent without a token while there is a saved login", async () => {
  const offline = (e: unknown) => e instanceof ApiError && e.kind === "offline";
  const none = async () => null;
  const never = () => new Promise<null>(() => {});
  assert.equal(await requestToken(async () => "t", async () => true), "t");
  assert.equal(await requestToken(none, async () => false), null); // really signed out
  await assert.rejects(requestToken(none, async () => true), offline);
  await assert.rejects(requestToken(never, async () => true, 20), offline);
});
