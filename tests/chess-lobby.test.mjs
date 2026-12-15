import test from "node:test";
import assert from "node:assert/strict";
import { ChessLobbyState } from "../worker/src/chess-lobby-state.js";

const player = (guestId, rating) => ({ guestId, displayName: guestId.toUpperCase(), rating });

test("FIFO matchmaking ignores rating, rejects duplicates and self-match", async () => {
  const lobby = new ChessLobbyState({ id: "global", random: () => 0 });
  assert.deepEqual(await lobby.joinQueue(player("high", 1750)), []);
  assert.deepEqual(await lobby.joinQueue(player("high", 1750)), []);
  const events = await lobby.joinQueue(player("low", 920));
  assert.equal(events.length, 2);
  assert.equal(events.every((event) => event.message.type === "MATCH_FOUND"), true);
  assert.deepEqual(new Set(events.map((event) => event.to)), new Set(["high", "low"]));
  assert.equal(events[0].message.payload.white.displayName, "HIGH");
  assert.equal(events[0].message.payload.black.displayName, "LOW");
});

test("server starts 10+0 after both ready and validates move turn and sequence", async () => {
  let now = 1_000;
  const lobby = new ChessLobbyState({ random: () => 0, now: () => now });
  await lobby.joinQueue(player("w", 1000));
  const found = await lobby.joinQueue(player("b", 1000));
  const matchId = found[0].message.payload.matchId;
  assert.equal((await lobby.ready("w", matchId)).length, 0);
  const started = await lobby.ready("b", matchId);
  assert.equal(started[0].message.type, "MATCH_START");
  assert.equal(started[0].message.payload.clocks.whiteTimeMs, 600_000);
  assert.equal((await lobby.move("b", { matchId, sequence: 1, from: "e7", to: "e5" }))[0].message.payload.code, "not_your_turn");
  now += 1_000;
  const moved = await lobby.move("w", { matchId, sequence: 1, from: "e2", to: "e4" });
  assert.equal(moved[0].message.type, "MOVE_ACCEPTED");
  assert.equal(moved[0].message.payload.clocks.whiteTimeMs, 599_000);
  assert.equal((await lobby.move("w", { matchId, sequence: 1, from: "d2", to: "d4" }))[0].message.payload.code, "duplicate_sequence");
});

test("checkmate applies rated result once and rejects post-game moves", async () => {
  const applied = [];
  const repository = { applyRatedResult: async (match) => { applied.push(match); return { whiteRatingBefore: 1000, whiteRatingAfter: 952, blackRatingBefore: 1000, blackRatingAfter: 1048, alreadyApplied: false }; } };
  const lobby = new ChessLobbyState({ random: () => 0, repository });
  await lobby.joinQueue(player("w", 1000)); const found = await lobby.joinQueue(player("b", 1000)); const matchId = found[0].message.payload.matchId;
  await lobby.ready("w", matchId); await lobby.ready("b", matchId);
  for (const [guest, sequence, from, to] of [["w",1,"f2","f3"],["b",1,"e7","e5"],["w",2,"g2","g4"]]) await lobby.move(guest, { matchId, sequence, from, to });
  const over = await lobby.move("b", { matchId, sequence: 2, from: "d8", to: "h4" });
  assert.equal(over.some((event) => event.message.type === "GAME_OVER"), true);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].result, "black");
  assert.equal((await lobby.move("w", { matchId, sequence: 3, from: "e2", to: "e4" }))[0].message.payload.code, "match_finished");
});

test("disconnect clock continues, reconnect snapshots, and grace expiry forfeits", async () => {
  let now = 0;
  const applied = [];
  const lobby = new ChessLobbyState({ random: () => 0, now: () => now, repository: { applyRatedResult: async (match) => { applied.push(match); return {}; } } });
  await lobby.joinQueue(player("w", 1000)); const found = await lobby.joinQueue(player("b", 1000)); const matchId = found[0].message.payload.matchId;
  await lobby.ready("w", matchId); await lobby.ready("b", matchId);
  await lobby.disconnect("w"); now = 10_000;
  const reconnected = await lobby.reconnect("w", matchId);
  assert.equal(reconnected[0].message.type, "RECONNECTED");
  assert.equal(reconnected[0].message.payload.clocks.whiteTimeMs, 590_000);
  await lobby.disconnect("w"); now = 26_000;
  const events = await lobby.tick();
  assert.equal(events.some((event) => event.message.type === "GAME_OVER"), true);
  assert.equal(applied.length, 1);
});
