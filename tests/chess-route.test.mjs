import test from "node:test";
import assert from "node:assert/strict";
import { handleChessRoute } from "../worker/src/chess-route.js";
import { MemoryChessRepository } from "../worker/src/chess-repository.js";

const env = { CHESS_GUEST_SECRET: "long-chess-test-secret" };

test("guest creation requires Access Gate and does not expose guest id", async () => {
  const repo = new MemoryChessRepository();
  const blocked = await handleChessRoute(new Request("https://api/v1/chess/guest", { method: "POST" }), env, { repo, verifyAccess: async () => false });
  assert.equal(blocked.status, 401);
  const allowed = await handleChessRoute(new Request("https://api/v1/chess/guest", { method: "POST", headers: { Authorization: "Bearer access" } }), env, { repo, verifyAccess: async () => true });
  const body = await allowed.json();
  assert.equal(allowed.status, 201);
  assert.equal(typeof body.credential, "string");
  assert.equal(body.player.rating, 1000);
  assert.equal("guestId" in body.player, false);
});

test("name and session routes use only the signed guest credential", async () => {
  const repo = new MemoryChessRepository();
  const guestResponse = await handleChessRoute(new Request("https://api/v1/chess/guest", { method: "POST", headers: { Authorization: "Bearer access" } }), env, { repo, verifyAccess: async () => true });
  const guest = await guestResponse.json();
  const named = await handleChessRoute(new Request("https://api/v1/chess/name", { method: "POST", headers: { "X-Chess-Guest": guest.credential, "Content-Type": "application/json" }, body: JSON.stringify({ displayName: "CHABIN" }) }), env, { repo });
  assert.equal(named.status, 200);
  const session = await handleChessRoute(new Request("https://api/v1/chess/session", { method: "POST", headers: { Authorization: "Bearer access", "X-Chess-Guest": guest.credential } }), env, { repo, verifyAccess: async () => true });
  const body = await session.json();
  assert.equal(session.status, 201);
  assert.equal(typeof body.token, "string");
  assert.doesNotMatch(JSON.stringify(body), /guestId/);
});

test("leaderboard is public but contains only safe aggregate fields", async () => {
  const repo = new MemoryChessRepository();
  repo.players.set("g", { guestId: "g", displayName: "NOVA", normalized: "nova", rating: 1234, gamesPlayed: 3, wins: 2, draws: 0, losses: 1 });
  const response = await handleChessRoute(new Request("https://api/v1/chess/leaderboard?limit=10"), env, { repo });
  const body = await response.json();
  assert.deepEqual(body.top[0], { rank: 1, displayName: "NOVA", rating: 1234, gamesPlayed: 3, wins: 2, draws: 0, losses: 1 });
  assert.doesNotMatch(JSON.stringify(body), /guestId|credential|token/);
});
