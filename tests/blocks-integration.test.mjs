import test from "node:test";
import assert from "node:assert/strict";
import { recordRecentlyPlayed, readRecentlyPlayed } from "../src/blocks/services/recent.js";
import { loadLastDisplayName, saveLastDisplayName, validateDisplayName } from "../src/blocks/services/display-name.js";
import { updateLocalBest } from "../src/blocks/services/local-best.js";
import { validateDisplayName as validateServerDisplayName } from "../worker/src/display-name.js";
import { canSubmitSoloResult, resultRowsMarkup } from "../src/blocks/services/result-view.js";

function storageDouble() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test("BLOCKS launch is moved to the front of existing local recent games", () => {
  const storage = storageDouble();
  storage.setItem("zaply.recentGames.v1", JSON.stringify(["solar-run", "blocks"]));
  recordRecentlyPlayed(storage, "blocks");
  assert.deepEqual(readRecentlyPlayed(storage), ["blocks", "solar-run"]);
});

test("client and server accept the same safe display names", () => {
  for (const value of ["CHABIN", "player123", "김차빈", "BLOCK_01", "  CHABIN  "]) {
    assert.equal(validateDisplayName(value), "");
    assert.equal(validateServerDisplayName(value), "");
  }
});

test("client and server reject empty, short, markup, punctuation, emoji and controls", () => {
  for (const value of ["", "  ", "AB", "<script>", "HELLO!", "이름🙂", "ABC\nDEF", "A".repeat(17)]) {
    assert.notEqual(validateDisplayName(value), "");
    assert.notEqual(validateServerDisplayName(value), "");
  }
});

test("last display name is trimmed and survives a browser refresh", () => {
  const storage = storageDouble();
  saveLastDisplayName(storage, "  CHABIN  ");
  assert.equal(loadLastDisplayName(storage), "CHABIN");
});

test("local best keeps lower Sprint time and higher Marathon score", () => {
  const storage = storageDouble();
  assert.deepEqual(updateLocalBest(storage, "sprint40", { finalTimeMs: 42000 }), { value: 42000, isNew: true });
  assert.deepEqual(updateLocalBest(storage, "sprint40", { finalTimeMs: 45000 }), { value: 42000, isNew: false });
  assert.deepEqual(updateLocalBest(storage, "marathon", { score: 1200 }), { value: 1200, isNew: true });
  assert.deepEqual(updateLocalBest(storage, "marathon", { score: 900 }), { value: 1200, isNew: false });
});

test("Sprint DNF cannot submit while completed Sprint and Marathon can", () => {
  assert.equal(canSubmitSoloResult({ mode: "sprint40", reason: "topout", lines: 21 }), false);
  assert.equal(canSubmitSoloResult({ mode: "sprint40", reason: "victory", lines: 40 }), true);
  assert.equal(canSubmitSoloResult({ mode: "marathon", reason: "topout", lines: 8 }), true);
});

test("result leaderboard escapes display names and marks only the submitted record id", () => {
  const html = resultRowsMarkup("sprint40", [{ recordId: "other", rank: 1, displayName: "<script>", timeMs: 30000 }, { recordId: "mine", rank: 2, displayName: "CHABIN", timeMs: 42000 }], "mine");
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /CHABIN.*YOUR RUN/s);
});
