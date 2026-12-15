import test from "node:test";
import assert from "node:assert/strict";
import { LOCAL_INITIAL_MS, localSetupMarkup } from "../src/chess/local/local-game.js";

test("local setup uses match-only names and fixed Player 2 top / Player 1 bottom", () => {
  const markup = localSetupMarkup();
  assert.match(markup, /PLAYER 2/);
  assert.ok(markup.indexOf("PLAYER 2") < markup.indexOf("PLAYER 1"));
  assert.equal(LOCAL_INITIAL_MS, 600_000);
  assert.doesNotMatch(markup, /rating|leaderboard|online/i);
});
