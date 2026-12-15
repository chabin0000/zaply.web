import test from "node:test";
import assert from "node:assert/strict";
import { SevenBag } from "../src/blocks/core/randomizer.js";
import { createBoard, collides } from "../src/blocks/core/board.js";
import { BlocksEngine } from "../src/blocks/core/engine.js";

test("seeded seven-bag is deterministic and every bag contains all pieces once", () => {
  const left = new SevenBag("same-seed");
  const right = new SevenBag("same-seed");
  const sequence = Array.from({ length: 21 }, () => left.next());
  assert.deepEqual(sequence, Array.from({ length: 21 }, () => right.next()));
  for (let offset = 0; offset < 21; offset += 7) {
    assert.deepEqual([...new Set(sequence.slice(offset, offset + 7))].sort(), ["I", "J", "L", "O", "S", "T", "Z"]);
  }
});

test("collision detects walls, floor and occupied stack cells", () => {
  const board = createBoard();
  const square = { type: "O", rotation: 0, x: 4, y: 18 };
  assert.equal(collides(board, square), false);
  assert.equal(collides(board, { ...square, x: -2 }), true);
  assert.equal(collides(board, { ...square, y: 19 }), true);
  board[19][4] = "T";
  assert.equal(collides(board, square), true);
});

test("hold is allowed once per placed piece and hard drop counts placed pieces only", () => {
  let now = 1000;
  const engine = new BlocksEngine({ seed: "hold", clock: () => now });
  engine.start();
  const first = engine.active.type;
  assert.equal(engine.spawnedPieces, 1);
  assert.equal(engine.placedPieces, 0);
  assert.equal(engine.hold(), true);
  assert.equal(engine.holdType, first);
  assert.equal(engine.hold(), false);
  assert.equal(engine.placedPieces, 0);
  engine.hardDrop();
  assert.equal(engine.placedPieces, 1);
  assert.equal(engine.hold(), true);
});

test("lock reset count is capped and a blocked spawn tops out", () => {
  const engine = new BlocksEngine({ seed: "top", maxLockResets: 2 });
  engine.start();
  engine.active = { type: "O", rotation: 0, x: 4, y: 18 };
  engine.move(-1);
  engine.move(1);
  engine.move(-1);
  assert.equal(engine.lockResets, 2);

  const blocked = new BlocksEngine({ seed: "blocked" });
  blocked.board[0].fill("J");
  blocked.start();
  assert.equal(blocked.status, "gameover");
  assert.equal(blocked.result.reason, "topout");
});

test("a grounded movement at the lock-reset cap cannot restart the lock delay", () => {
  const engine = new BlocksEngine({ seed: "lock-cap", maxLockResets: 2 });
  engine.start();
  engine.active = { type: "O", rotation: 0, x: 4, y: 18 };

  const firstReset = engine.lockResets;
  assert.equal(engine.move(-1), true);
  assert.equal(engine.canResetLockDelay(firstReset), true);
  const secondReset = engine.lockResets;
  assert.equal(engine.move(1), true);
  assert.equal(engine.canResetLockDelay(secondReset), true);
  const cappedReset = engine.lockResets;
  assert.equal(engine.move(-1), true);
  assert.equal(engine.canResetLockDelay(cappedReset), false);
});

test("a piece that moves off uneven support cannot lock while airborne", () => {
  const engine = new BlocksEngine({ seed: "airborne-lock" });
  engine.start();
  engine.board = createBoard();
  engine.board[18][3] = "J";
  engine.active = { type: "O", rotation: 0, x: 3, y: 16 };

  assert.equal(engine.isGrounded(), true);
  assert.equal(engine.move(1), true);
  assert.equal(engine.isGrounded(), false);

  assert.equal(engine.lock("gravity"), false);
  assert.equal(engine.placedPieces, 0);
  assert.deepEqual(engine.active, { type: "O", rotation: 0, x: 4, y: 16 });
  assert.equal(engine.board[16][4], null);
  assert.equal(engine.board[17][4], null);
});
