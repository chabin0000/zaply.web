import test from "node:test";
import assert from "node:assert/strict";
import { ChessLobby } from "../worker/src/chess-lobby.js";
import { createChessSession } from "../worker/src/chess-credential.js";

class Socket {
  constructor() { this.readyState = 1; this.sent = []; this.closed = false; }
  send(value) { this.sent.push(JSON.parse(value)); }
  close() { this.closed = true; this.readyState = 3; }
}

const durableState = { storage: { get: async () => null, put: async () => {}, setAlarm: async () => {} }, blockConcurrencyWhile: (work) => work() };

test("non-WebSocket request is rejected", async () => {
  const lobby = new ChessLobby(durableState, { CHESS_GUEST_SECRET: "long-chess-secret", DB: {} });
  const response = await lobby.fetch(new Request("https://api/v1/chess/multiplayer"));
  assert.equal(response.status, 426);
});

test("first message must be a valid session-bound AUTH and oversized packets are rejected", async () => {
  const repo = { getPlayer: async () => ({ guestId: "g1", displayName: "NOVA", rating: 1000 }), applyRatedResult: async () => ({}) };
  const lobby = new ChessLobby(durableState, { CHESS_GUEST_SECRET: "long-chess-secret", DB: {} }, { repo });
  const socket = new Socket();
  await lobby.onMessage(socket, { data: JSON.stringify({ type: "MOVE", payload: {} }) });
  assert.equal(socket.sent.at(-1).payload.code, "session_required");
  const session = await createChessSession("g1", "long-chess-secret", { nowSeconds: Math.floor(Date.now() / 1000) });
  await lobby.onMessage(socket, { data: JSON.stringify({ type: "AUTH", payload: { token: session.token, action: "queue" } }) });
  assert.equal(lobby.socketPlayers.get(socket), "g1");
  await lobby.onMessage(socket, { data: "x".repeat(5000) });
  assert.equal(socket.sent.at(-1).payload.code, "message_too_large");
});
