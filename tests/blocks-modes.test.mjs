import test from "node:test";
import assert from "node:assert/strict";
import { ActiveTimer, Sprint40Mode, calculatePps } from "../src/blocks/modes/timing.js";
import { marathonLineScore } from "../src/blocks/modes/marathon.js";

test("40 Lines freezes final time on the exact clear and excludes victory animation", () => {
  const mode = new Sprint40Mode({ targetLines: 40, startedAt: 1000 });
  assert.equal(mode.recordClear(36, 41000), null);
  const result = mode.recordClear(4, 44582);
  assert.equal(result.finalTimeMs, 43582);
  assert.equal(mode.recordClear(4, 45782).finalTimeMs, 43582);
});

test("active timer excludes paused duration", () => {
  const timer = new ActiveTimer(1000);
  timer.pause(5000);
  assert.equal(timer.elapsed(9000), 4000);
  timer.resume(9000);
  assert.equal(timer.elapsed(12000), 7000);
});

test("PPS uses placed pieces rather than spawned pieces", () => {
  assert.equal(calculatePps({ placedPieces: 86, elapsedMs: 40000 }), 2.15);
});

test("Marathon line score preserves classic single through Tetris values", () => {
  assert.equal(marathonLineScore({ lines: 1, level: 1, combo: 0 }), 100);
  assert.equal(marathonLineScore({ lines: 4, level: 3, combo: 2 }), 2700);
});

