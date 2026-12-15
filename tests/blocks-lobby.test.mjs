import test from "node:test";
import assert from "node:assert/strict";
import { BlocksLobbyState } from "../worker/src/blocks-lobby-state.js";

const player = (id, displayName) => ({ id, displayName });

test("matchmaking pairs two players with the same server seed and public nickname only", () => {
  const lobby = new BlocksLobbyState({ id: () => "fixed-id", seed: () => "same-seed", roomCode: () => "AB12CD" });
  assert.deepEqual(lobby.joinQueue(player("a", "ALPHA")), []);
  const events = lobby.joinQueue(player("b", "BETA"));
  assert.equal(events.length, 2);
  assert.equal(events[0].message.payload.seed, "same-seed");
  assert.equal(events[1].message.payload.seed, "same-seed");
  assert.deepEqual(events.map((event) => event.message.payload.opponent.displayName).sort(), ["ALPHA", "BETA"]);
  assert.doesNotMatch(JSON.stringify(events), /email|photo|firebase|google|uid/i);
});

test("private room allows two players, rejects a third and starts after both ready", () => {
  const lobby = new BlocksLobbyState({ id: () => "match-1", seed: () => "room-seed", roomCode: () => "AB12CD" });
  assert.equal(lobby.createRoom(player("a", "HOST"))[0].message.payload.roomCode, "AB12CD");
  lobby.joinRoom(player("b", "GUEST"), "AB12CD");
  assert.equal(lobby.joinRoom(player("c", "THIRD"), "AB12CD")[0].message.type, "ERROR");
  assert.equal(lobby.ready("a").some((event) => event.message.type === "MATCH_START"), false);
  const start = lobby.ready("b").filter((event) => event.message.type === "MATCH_START");
  assert.equal(start.length, 2);
  assert.equal(start[0].message.payload.seed, start[1].message.payload.seed);
  assert.equal(start[0].message.payload.countdownMs, 1200);
  assert.equal(start[1].message.payload.countdownMs, 1200);
});

test("server drops duplicate sequence and cancels incoming before forwarding attack", () => {
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => "s1", roomCode: () => "ROOM01" });
  lobby.joinQueue(player("a", "A")); lobby.joinQueue(player("b", "B"));
  assert.equal(lobby.attack("b", { seq: 1, amount: 4 }).find((event) => event.to === "a").message.payload.amount, 4);
  const counter = lobby.attack("a", { seq: 1, amount: 3 });
  assert.equal(counter.find((event) => event.to === "a").message.payload.incoming, 1);
  assert.deepEqual(lobby.attack("a", { seq: 1, amount: 9 }), []);
});

test("KO produces opposite victory and defeat results without rating fields", () => {
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => "s1", roomCode: () => "ROOM01" });
  lobby.joinQueue(player("a", "A")); lobby.joinQueue(player("b", "B"));
  const result = lobby.ko("a", { seq: 1, stats: { lines: 4, pps: 1.2 } });
  assert.deepEqual(result.map((event) => event.message.payload.outcome).sort(), ["DEFEAT", "VICTORY"]);
  assert.doesNotMatch(JSON.stringify(result), /mmr|rating|email|uid/i);
});

test("duplicate display names are valid multiplayer identities", () => {
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => "s1" });
  lobby.joinQueue(player("session-a", "CHABIN"));
  const events = lobby.joinQueue(player("session-b", "CHABIN"));
  assert.deepEqual(events.map((entry) => entry.message.payload.opponent.displayName), ["CHABIN", "CHABIN"]);
});

test("match duration starts when both players are ready", () => {
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => "s1" });
  lobby.joinQueue(player("a", "A")); lobby.joinQueue(player("b", "B"));
  lobby.ready("a"); lobby.ready("b");
  assert.equal(typeof lobby.matchFor("a").startedAt, "number");
});

test("rematch waits for both players and resets the match once", () => {
  let seed = 0;
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => `s${++seed}` });
  lobby.joinQueue(player("a", "A")); lobby.joinQueue(player("b", "B"));
  lobby.ko("a", { seq: 1 });
  assert.equal(lobby.rematch("a").some((entry) => entry.message.type === "REMATCH"), false);
  const events = lobby.rematch("b");
  assert.equal(events.filter((entry) => entry.message.type === "REMATCH").length, 2);
  assert.equal(lobby.matchFor("a").seed, "s2");
});

test("disconnect timeout awards a disconnect victory only while still offline", () => {
  const lobby = new BlocksLobbyState({ id: () => "m1", seed: () => "s1" });
  lobby.joinQueue(player("a", "A")); lobby.joinQueue(player("b", "B"));
  const result = lobby.forfeit("a");
  assert.deepEqual(result.map((entry) => entry.message.payload.outcome).sort(), ["DEFEAT", "VICTORY"]);
  assert.equal(result[0].message.payload.reason, "disconnect");
});
