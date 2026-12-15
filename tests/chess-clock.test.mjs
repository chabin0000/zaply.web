import test from "node:test";
import assert from "node:assert/strict";
import { ChessClock } from "../src/chess/core/clock.js";

test("10+0 clock deducts only the active side and switches turns", () => {
  let now = 1_000;
  const clock = new ChessClock({ initialMs: 600_000, now: () => now });
  clock.start("white");
  now += 1_250;
  assert.deepEqual(clock.snapshot(), { whiteTimeMs: 598_750, blackTimeMs: 600_000, active: "white", running: true });
  clock.switchTurn("black");
  now += 2_000;
  assert.deepEqual(clock.snapshot(), { whiteTimeMs: 598_750, blackTimeMs: 598_000, active: "black", running: true });
});

test("elapsed wall time reconciles background throttling and produces timeout", () => {
  let now = 0;
  const clock = new ChessClock({ initialMs: 2_000, now: () => now });
  clock.start("white");
  now = 2_500;
  assert.equal(clock.timeout(), "white");
  assert.deepEqual(clock.snapshot(), { whiteTimeMs: 0, blackTimeMs: 2_000, active: null, running: false });
});

test("stop freezes both times", () => {
  let now = 0;
  const clock = new ChessClock({ initialMs: 10_000, now: () => now });
  clock.start("black");
  now = 1_000;
  clock.stop();
  now = 9_000;
  assert.equal(clock.snapshot().blackTimeMs, 9_000);
});
