import test from "node:test";
import assert from "node:assert/strict";
import { createAnonymousSessionToken, verifyAnonymousSessionToken } from "../worker/src/anonymous-session.js";
import { handleBlocksRoute } from "../worker/src/blocks-route.js";
import { buildAnonymousAuthMessage, matchStartDelayMs } from "../src/blocks/multiplayer/client.js";

test("anonymous session token carries only private player id and expiry", async () => {
  const issued = await createAnonymousSessionToken("secret", { nowSeconds: 1000, playerId: "player-1" });
  assert.deepEqual(await verifyAnonymousSessionToken(issued.token, "secret", 1100), { playerId: "player-1", expiresAt: 2800 });
  assert.doesNotMatch(JSON.stringify(issued), /email|photo|firebase|google|displayName/i);
});

test("anonymous session rejects tampering and expiry", async () => {
  const issued = await createAnonymousSessionToken("secret", { nowSeconds: 1000, playerId: "player-1" });
  await assert.rejects(() => verifyAnonymousSessionToken(`${issued.token}x`, "secret", 1100));
  await assert.rejects(() => verifyAnonymousSessionToken(issued.token, "secret", 2800));
});

test("session endpoint requires Access Gate and returns no referral code", async () => {
  const createSession = async () => ({ token: "signed-session", playerId: "private-player", expiresAt: 2800 });
  const blocked = await handleBlocksRoute(new Request("https://api/v1/blocks/session", { method: "POST" }), { SESSION_SECRET: "secret" }, { verifyAccess: async () => false, createSession });
  assert.equal(blocked.status, 401);
  const allowed = await handleBlocksRoute(new Request("https://api/v1/blocks/session", { method: "POST", headers: { Authorization: "Bearer access" } }), { SESSION_SECRET: "secret" }, { verifyAccess: async () => true, createSession });
  assert.equal(allowed.status, 201);
  assert.deepEqual(await allowed.json(), { token: "signed-session", playerId: "private-player", expiresAt: 2800 });
});

test("WebSocket authentication sends session and display name in first message", () => {
  assert.deepEqual(buildAnonymousAuthMessage({ token: "signed-session" }, "CHABIN", "join", "ABC123"), { type: "AUTH", payload: { token: "signed-session", displayName: "CHABIN", action: "join", roomCode: "ABC123" } });
});

test("match countdown ignores differing device clocks when the server supplies a relative delay", () => {
  const start = { countdownMs: 1200, startsAt: 31_200 };
  assert.equal(matchStartDelayMs(start, 20_000), 1200);
  assert.equal(matchStartDelayMs(start, 30_000), 1200);
});
