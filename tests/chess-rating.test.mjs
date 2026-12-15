import test from "node:test";
import assert from "node:assert/strict";
import { calculateRatedResult, expectedScore, kFactor } from "../worker/src/chess-rating.js";

test("K factor is 96 for first five games and 64 afterwards", () => {
  for (let games = 0; games < 5; games += 1) assert.equal(kFactor(games), 96);
  assert.equal(kFactor(5), 64);
  assert.equal(kFactor(100), 64);
});

test("equal established ratings move by about 32 on decisive result", () => {
  const result = calculateRatedResult({ rating: 1000, gamesPlayed: 5 }, { rating: 1000, gamesPlayed: 5 }, "white");
  assert.deepEqual(result, { whiteRating: 1032, blackRating: 968, whiteDelta: 32, blackDelta: -32 });
});

test("new players use K=96 and draws use expected score", () => {
  const win = calculateRatedResult({ rating: 1000, gamesPlayed: 0 }, { rating: 1000, gamesPlayed: 0 }, "black");
  assert.deepEqual(win, { whiteRating: 952, blackRating: 1048, whiteDelta: -48, blackDelta: 48 });
  const draw = calculateRatedResult({ rating: 1200, gamesPlayed: 5 }, { rating: 1000, gamesPlayed: 5 }, "draw");
  assert.ok(draw.whiteDelta < 0);
  assert.ok(draw.blackDelta > 0);
});

test("large rating differences change expected score and floor ratings at 100", () => {
  assert.ok(expectedScore(1800, 900) > 0.99);
  const result = calculateRatedResult({ rating: 105, gamesPlayed: 0 }, { rating: 2000, gamesPlayed: 0 }, "black");
  assert.equal(result.whiteRating >= 100, true);
});
