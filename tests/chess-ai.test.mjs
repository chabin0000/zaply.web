import test from "node:test";
import assert from "node:assert/strict";
import { AI_ELO, StockfishClient, aiProfileForElo } from "../src/chess/ai/stockfish-client.js";

class FakeWorker {
  constructor(url) { this.url = url; this.messages = []; this.terminated = false; FakeWorker.instance = this; }
  postMessage(message) { this.messages.push(message); if (message === "uci") queueMicrotask(() => this.onmessage({ data: "uciok" })); if (message === "isready") queueMicrotask(() => this.onmessage({ data: "readyok" })); }
  terminate() { this.terminated = true; }
  emit(value) { this.onmessage({ data: value }); }
}

test("AI uses a directly selected Elo within the supported Stockfish range", () => {
  assert.deepEqual(AI_ELO, { min: 100, max: 2800, default: 1600 });
  assert.equal(aiProfileForElo(2120).elo, 2120);
  assert.equal(aiProfileForElo(1).elo, AI_ELO.min);
  assert.equal(aiProfileForElo(9999).elo, AI_ELO.max);
});

test("Stockfish runs through Worker, parses bestmove, and terminates cleanly", async () => {
  const client = new StockfishClient({ WorkerClass: FakeWorker, url: "/chess/engine/stockfish-18-lite-single.js" });
  const movePromise = client.chooseMove("start-fen", 2120);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.match(FakeWorker.instance.messages.join("\n"), /setoption name UCI_LimitStrength value true/);
  assert.match(FakeWorker.instance.messages.join("\n"), /setoption name UCI_Elo value 2120/);
  assert.match(FakeWorker.instance.messages.join("\n"), /position fen start-fen/);
  FakeWorker.instance.emit("bestmove e2e4 ponder e7e5");
  assert.deepEqual(await movePromise, { from: "e2", to: "e4", promotion: undefined });
  client.terminate();
  assert.equal(FakeWorker.instance.terminated, true);
});

test("stop rejects stale searches", async () => {
  const client = new StockfishClient({ WorkerClass: FakeWorker });
  const pending = client.chooseMove("fen", 2400);
  await new Promise((resolve) => setTimeout(resolve, 0));
  client.stop();
  await assert.rejects(pending, /stopped/);
  client.terminate();
});
