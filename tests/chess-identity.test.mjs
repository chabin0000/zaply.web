import test from "node:test";
import assert from "node:assert/strict";
import { createChessSession, createGuestCredential, verifyChessSession, verifyGuestCredential } from "../worker/src/chess-credential.js";
import { normalizeChessDisplayName, validateChessDisplayName } from "../worker/src/chess-display-name.js";

test("server-generated persistent guest credentials reject tampering", async () => {
  const issued = await createGuestCredential("guest-secret", { nowSeconds: 1000 });
  assert.match(issued.guestId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(await verifyGuestCredential(issued.credential, "guest-secret", 1100), { guestId: issued.guestId, expiresAt: issued.expiresAt });
  await assert.rejects(() => verifyGuestCredential(`${issued.credential}x`, "guest-secret", 1100));
  assert.doesNotMatch(JSON.stringify(issued), /password|email|google/i);
});

test("short chess session is bound to the persistent guest", async () => {
  const session = await createChessSession("guest-1", "guest-secret", { nowSeconds: 1000 });
  assert.deepEqual(await verifyChessSession(session.token, "guest-secret", 1100), { guestId: "guest-1", expiresAt: 2800 });
  await assert.rejects(() => verifyChessSession(session.token, "guest-secret", 2800));
});

test("display names allow only 3-16 Korean, Latin, number, underscore characters", () => {
  for (const valid of ["CHABIN", "기사_7", "Abc123"]) assert.equal(validateChessDisplayName(valid), null);
  for (const invalid of ["ab", "a".repeat(17), "bad name", "<script>", "abc\n"]) assert.equal(validateChessDisplayName(invalid), "invalid_display_name");
  assert.equal(normalizeChessDisplayName(" ChAbIn "), "chabin");
});
