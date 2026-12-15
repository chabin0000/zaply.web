import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { GAMES } from "../src/domain/games.js";
import { RANKING_DEFINITIONS, leaderboardMarkup } from "../src/domain/rankings.js";

test("CHESS dependencies are pinned and redistribution notices exist", async () => {
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  assert.equal(pkg.dependencies?.["chess.js"], "1.4.0");
  assert.equal(pkg.dependencies?.stockfish, "18.0.8");
  await access("licenses/chess.js/LICENSE");
  await access("licenses/stockfish/Copying.txt");
  const source = await readFile("licenses/stockfish/SOURCE.md", "utf8");
  assert.match(source, /nmrugg\/stockfish\.js/i);
  assert.match(source, /18\.0\.8/);
});

test("CHESS is registered once with a lazy route and rating leaderboard", async () => {
  const entries = GAMES.filter((game) => game.id === "chess");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].route, "/game/chess");
  assert.equal(entries[0].multiplayer, true);
  const definition = RANKING_DEFINITIONS.find((item) => item.id === "chess-rating");
  assert.deepEqual({ gameId: definition.gameId, metric: definition.metric, sortDirection: definition.sortDirection }, { gameId: "chess", metric: "rating", sortDirection: "descending" });
  const markup = leaderboardMarkup(definition, { top: [{ rank: 1, displayName: "<NOVA>", rating: 1234, wins: 2, draws: 0, losses: 1 }] });
  assert.match(markup, /W 2 · D 0 · L 1/);
  assert.doesNotMatch(markup, /<NOVA>/);
  const app = await readFile("src/app.js", "utf8");
  assert.match(app, /import\(assetUrl\("\/chess\.js"\)\)/);
});
