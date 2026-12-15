import test from "node:test";
import assert from "node:assert/strict";
import { calculateAttack } from "../src/blocks/multiplayer/attack.js";
import { cancelIncoming, createGarbageHoles } from "../src/blocks/multiplayer/garbage.js";
import { acceptSequence, createMessage } from "../src/blocks/multiplayer/protocol.js";

test("line attack applies base, combo and back-to-back bonuses deterministically", () => {
  assert.equal(calculateAttack({ lines: 1, combo: 0, backToBack: false }), 0);
  assert.equal(calculateAttack({ lines: 2, combo: 0, backToBack: false }), 1);
  assert.equal(calculateAttack({ lines: 3, combo: 0, backToBack: false }), 2);
  assert.equal(calculateAttack({ lines: 4, combo: 3, backToBack: true }), 7);
});

test("outgoing attack cancels incoming garbage before sending the remainder", () => {
  assert.deepEqual(cancelIncoming({ incoming: 4, attack: 3 }), { incoming: 1, outgoing: 0 });
  assert.deepEqual(cancelIncoming({ incoming: 2, attack: 4 }), { incoming: 0, outgoing: 2 });
});

test("garbage holes are deterministic for the same seed", () => {
  assert.deepEqual(createGarbageHoles("match-1", 6), createGarbageHoles("match-1", 6));
  assert.equal(createGarbageHoles("match-1", 6).length, 6);
});

test("protocol drops duplicate and out-of-order messages", () => {
  const first = createMessage("BOARD_SNAPSHOT", { board: [] }, { matchId: "m1", seq: 4, timestamp: 10 });
  assert.equal(acceptSequence(3, first), true);
  assert.equal(acceptSequence(4, first), false);
  assert.equal(first.type, "BOARD_SNAPSHOT");
});
