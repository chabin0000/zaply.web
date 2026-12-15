import test from "node:test";
import assert from "node:assert/strict";
import { ChessGame } from "../src/chess/core/game.js";

test("standard moves apply while illegal moves are rejected", () => {
  const game = new ChessGame();
  assert.equal(game.move({ from: "e2", to: "e4" }).san, "e4");
  assert.equal(game.move({ from: "e7", to: "e5" }).san, "e5");
  assert.equal(game.move({ from: "e4", to: "e6" }), null);
});

test("check and Fool's Mate are detected", () => {
  const game = new ChessGame();
  for (const san of ["f3", "e5", "g4", "Qh4#"]) game.moveSan(san);
  assert.equal(game.isCheck(), true);
  assert.deepEqual(game.result(), { outcome: "black", termination: "checkmate" });
});

test("stalemate and insufficient material are normalized draws", () => {
  assert.deepEqual(new ChessGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").result(), { outcome: "draw", termination: "stalemate" });
  assert.deepEqual(new ChessGame("8/8/8/8/8/5k2/8/7K w - - 0 1").result(), { outcome: "draw", termination: "insufficient-material" });
});

test("both sides can castle when paths are legal", () => {
  const white = new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  assert.equal(white.move({ from: "e1", to: "g1" }).san, "O-O");
  const black = new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1");
  assert.equal(black.move({ from: "e8", to: "c8" }).san, "O-O-O");
});

test("en passant and promotion are legal", () => {
  const enPassant = new ChessGame("8/3p4/8/4P3/8/8/8/4K2k b - - 0 1");
  enPassant.move({ from: "d7", to: "d5" });
  assert.equal(enPassant.move({ from: "e5", to: "d6" }).flags.includes("e"), true);
  const promotion = new ChessGame("7k/P7/8/8/8/8/8/7K w - - 0 1");
  assert.equal(promotion.move({ from: "a7", to: "a8", promotion: "q" }).promotion, "q");
});

test("threefold repetition is detected", () => {
  const game = new ChessGame();
  for (const san of ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]) game.moveSan(san);
  assert.deepEqual(game.result(), { outcome: "draw", termination: "threefold-repetition" });
});

test("fifty-move rule is detected", () => {
  const game = new ChessGame("8/8/8/8/8/5k2/7R/7K w - - 100 51");
  assert.deepEqual(game.result(), { outcome: "draw", termination: "fifty-move" });
});
