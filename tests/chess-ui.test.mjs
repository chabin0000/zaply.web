import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { boardMarkup, moveAnimationPlan } from "../src/chess/render/board.js";
import { chessMenuMarkup } from "../src/chess/page.js";

test("board has 64 accessible fixed-orientation squares", () => {
  const markup = boardMarkup();
  assert.equal((markup.match(/class="chess-square/g) || []).length, 64);
  assert.match(markup, /data-square="a8"/);
  assert.match(markup, /data-square="h1"/);
  assert.doesNotMatch(markup, /rotate-board|orientation-black/);
});

test("menu exposes direct AI rating selection instead of fixed difficulty labels", () => {
  const markup = chessMenuMarkup({ rating: 1248 });
  for (const label of ["PLAY ONLINE", "10 MIN", "LOCAL 1V1", "AI RATING", "1600", "PLAY AI", "LEADERBOARD"]) assert.match(markup, new RegExp(label));
  assert.match(markup, /type="range"[^>]*data-ai-elo/);
  assert.match(markup, /min="100"/);
  assert.doesNotMatch(markup, /EASY|MEDIUM|HARD/);
  assert.doesNotMatch(markup, /BLITZ|BULLET|PRIVATE ROOM|CASUAL|TOURNAMENT/i);
  assert.doesNotMatch(markup, /chess-hero-board|chess-rail/);
});

test("a move animation includes the rook transition for castling", () => {
  assert.deepEqual(moveAnimationPlan({ from: "e1", to: "g1" }), [
    { from: "e1", to: "g1" },
    { from: "h1", to: "f1" },
  ]);
  assert.deepEqual(moveAnimationPlan({ from: "e8", to: "c8" }), [
    { from: "e8", to: "c8" },
    { from: "a8", to: "d8" },
  ]);
});

test("chess game route fills the viewport rather than leaving a hidden-header gap", async () => {
  const css = await readFile(new URL("../src/chess/chess.css", import.meta.url), "utf8");
  assert.match(css, /#chess-root\s*\{[^}]*min-height:\s*100dvh/s);
  assert.doesNotMatch(css, /min-height:\s*calc\(100vh\s*-\s*86px\)/);
});
