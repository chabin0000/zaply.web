import test from "node:test";
import assert from "node:assert/strict";
import { createBoard } from "../src/blocks/core/board.js";
import { tryRotate } from "../src/blocks/core/rotation.js";

test("JLSTZ SRS kicks a T piece away from a blocked wall position", () => {
  const board = createBoard();
  board[1][1] = "J";
  const piece = { type: "T", rotation: 1, x: -1, y: 0 };
  const rotated = tryRotate(board, piece, 1);
  assert.ok(rotated);
  assert.equal(rotated.rotation, 2);
  assert.notEqual(rotated.x, piece.x);
});

test("I piece uses its dedicated SRS kick table", () => {
  const board = createBoard();
  const piece = { type: "I", rotation: 1, x: -2, y: 1 };
  const rotated = tryRotate(board, piece, -1);
  assert.ok(rotated);
  assert.equal(rotated.rotation, 0);
  assert.ok(rotated.x >= -1);
});

test("O rotation preserves its occupied cells", () => {
  const board = createBoard();
  const piece = { type: "O", rotation: 0, x: 3, y: 0 };
  assert.deepEqual(tryRotate(board, piece, 1), piece);
});
