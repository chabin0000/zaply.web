import test from "node:test";
import assert from "node:assert/strict";
import { CHESS_GUEST_KEY, createChessApi } from "../src/chess/services/api.js";
import { ChessMultiplayerClient } from "../src/chess/multiplayer/client.js";

test("guest credential is stored opaquely and sent only in a header", async () => {
  const calls = []; const values = new Map();
  const storage = { getItem: (key) => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const fetchImpl = async (url, options) => { calls.push({ url, options }); return new Response(JSON.stringify({ credential: "signed.guest", expiresAt: 99, player: { rating: 1000 } }), { status: 201, headers: { "Content-Type": "application/json" } }); };
  const api = createChessApi({ fetchImpl, storage });
  await api.createGuest("access-token");
  assert.equal(JSON.parse(storage.getItem(CHESS_GUEST_KEY)).credential, "signed.guest");
  assert.doesNotMatch(calls[0].url, /token|credential|signed/);
  assert.equal(calls[0].options.headers.Authorization, "Bearer access-token");
});

class FakeSocket extends EventTarget {
  static OPEN = 1;
  constructor() { super(); this.readyState = 0; this.sent = []; FakeSocket.instance = this; queueMicrotask(() => { this.readyState = 1; this.dispatchEvent(new Event("open")); }); }
  send(value) { this.sent.push(JSON.parse(value)); }
  close() { this.readyState = 3; }
  receive(message) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) })); }
}

test("client authenticates, sequences moves, and closes cleanly", async () => {
  const client = new ChessMultiplayerClient({ WebSocketClass: FakeSocket, getSession: async () => ({ token: "short-session", expiresAt: 9999999999 }) });
  await client.connect("queue");
  assert.deepEqual(FakeSocket.instance.sent[0], { type: "AUTH", payload: { token: "short-session", action: "queue", matchId: null } });
  client.move("m1", { from: "e2", to: "e4" });
  assert.equal(FakeSocket.instance.sent[1].sequence, 1);
  assert.equal(FakeSocket.instance.sent[1].type, "MOVE");
  client.close(); assert.equal(client.socket, null);
});
