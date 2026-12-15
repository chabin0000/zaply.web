import test from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "../src/domain/games.js";
import { routePathname, searchGames, shouldHandleNavigation } from "../src/domain/catalog.js";
import { resolveRanking } from "../src/domain/rankings.js";
import { recordRecentlyPlayed } from "../src/blocks/services/recent.js";

test("search supports Korean names, aliases, case, punctuation and multiple terms", () => {
  for (const query of ["테트리스", "TETRIS", "ｔｅｔｒｉｓ"]) assert.equal(searchGames(GAMES, query)[0].id, "blocks");
  assert.equal(searchGames(GAMES, "고향 만두")[0].id, "gohyang-dumpling");
  assert.equal(searchGames(GAMES, "dad n me")[0].id, "dad-n-me");
  assert.equal(searchGames(GAMES, "지뢰찾기")[0].id, "minesweeper");
  assert.equal(searchGames(GAMES, "  ").length, GAMES.length);
  assert.equal(searchGames(GAMES, "no-such-game").length, 0);
  assert.equal(searchGames(GAMES, '<script>alert(1)</script>').length, 0);
});

test("game-only ranking links resolve the relevant leaderboard", () => {
  assert.equal(resolveRanking("?game=2048").id, "2048-classic");
  assert.equal(resolveRanking("?game=blocks").id, "40-lines");
  assert.equal(resolveRanking("?game=chess").id, "chess-rating");
  assert.equal(resolveRanking("?game=blocks&ranking=marathon").id, "marathon");
  assert.equal(resolveRanking("?game=2048&ranking=missing"), undefined);
  assert.equal(resolveRanking("?game=missing"), undefined);
});

test("SPA navigation preserves modified and middle clicks for native links", () => {
  const plain = { button: 0 };
  assert.equal(shouldHandleNavigation(plain), true);
  for (const modifier of ["metaKey", "ctrlKey", "shiftKey", "altKey", "defaultPrevented"]) assert.equal(shouldHandleNavigation({ ...plain, [modifier]: true }), false);
  assert.equal(shouldHandleNavigation({ button: 1 }), false);
});

test("recent-game storage failure does not stop launching a game", () => {
  const storage = { getItem: () => '["chess"]', setItem() { throw new Error("QuotaExceededError"); } };
  assert.deepEqual(recordRecentlyPlayed(storage, "blocks"), ["blocks", "chess"]);
});

test("Apps Script document entry opens home while real game and unknown paths stay distinct", () => {
  assert.equal(routePathname("/userCodeAppPanel", true), "/");
  assert.equal(routePathname("/userCodeAppPanel", false), "/userCodeAppPanel");
  assert.equal(routePathname("/game/chess", true), "/game/chess");
  assert.equal(routePathname("/missing", true), "/missing");
});
