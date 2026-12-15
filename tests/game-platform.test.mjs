import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { GAMES } from "../src/domain/games.js";
import { createEmbeddedGameDocument, isAllowedSwfPath } from "../src/games/page.js";
import { handleRankingRoute, replay2048, validateGameResult } from "../worker/src/ranking-platform.js";

test("registry exposes twenty-eight real games with stable TETRIS compatibility", async () => {
  assert.deepEqual(GAMES.map(({ title }) => title), ["TETRIS", "CHESS", "GRID BLAST", "2048", "MINESWEEPER", "SNAKE", "BREAKOUT", "SOLITAIRE", "SANS FIGHT", "GUN MAYHEM 2", "1 ON 1 SOCCER", "고향만두", "FIREBOY & WATERGIRL", "감옥탈출 리마스터", "DAD 'N ME", "SUPER MARIO", "AGE OF WAR", "TOWER BUILDING", "BOXHEAD 2PLAY", "SUPERFIGHTERS", "RADIUS RAID", "SUPER MARIO 63 REDUX", "MURDER", "ANGRY BIRDS CHROME", "검 강화하기", "고군분투", "(DON'T) DRINK & DRIVE SIMULATOR 2018", "MINECRAFT"]);
  assert.equal(GAMES[0].id, "blocks");
  assert.equal(GAMES[0].route, "/game/blocks");
  assert.deepEqual(GAMES.find(({ id }) => id === "sans-fight").rankings, []);
  assert.deepEqual(GAMES.find(({ id }) => id === "gun-mayhem-2"), {
    id: "gun-mayhem-2", title: "GUN MAYHEM 2", route: "/game/gun-mayhem-2", type: "flash",
    swf: "/flash/gun-mayhem-2/gun-mayhem-2-zaply.swf", basePath: "/flash/gun-mayhem-2/",
    flashWidth: 900, flashHeight: 600, popular: true, multiplayer: true, rankings: [], releaseDate: "2026-08-22",
    colors: ["#991b1b", "#f97316", "#facc15"], motif: "gun",
  });
  await access("public/flash/gun-mayhem-2/gun-mayhem-2-original.swf");
  assert.deepEqual(GAMES.find(({ id }) => id === "gogunbuntu"), {
    id: "gogunbuntu", title: "고군분투", route: "/game/gogunbuntu", type: "flash",
    swf: "/flash/gogunbuntu/gogo2.swf", basePath: "/flash/gogunbuntu/",
    flashUrlRewriteRules: [["https://images.hangame.co.kr/static/flash/flashgame/game/lang/FSAGOGUN_RES.swf", "/flash/gogunbuntu/FSAGOGUN_RES.swf"]],
    flashWidth: 800, flashHeight: 600, popular: true, multiplayer: false, rankings: [], releaseDate: "2026-09-02",
    colors: ["#1e3a8a", "#f97316", "#facc15"], motif: "adventure",
  });
  await access("public/flash/gogunbuntu/gogo2.swf");
  await access("public/flash/gogunbuntu/FSAGOGUN_RES.swf");
  const flashGames = GAMES.filter(({ type }) => type === "flash");
  assert.deepEqual(flashGames.map(({ id }) => id), ["gun-mayhem-2", "1-on-1-soccer", "gohyang-dumpling", "fireboy-watergirl", "prison-escape-remaster", "dad-n-me", "boxhead-2play", "superfighters", "weapon-upgrade", "gogunbuntu"]);
  for (const game of flashGames) {
    assert.equal(game.rankings.length, 0);
    assert.equal(game.multiplayer, game.id === "gun-mayhem-2");
    await access(`public${game.swf}`);
  }
  assert.equal(GAMES.filter(({ id }) => id === "fireboy-watergirl").length, 1);
  await access("public/flash/fireboy-watergirl/FireBoyAndWaterGirl_Kong.swf");
  await access("public/games/tower-building/dist/main.js");
  await access("public/games/radius-raid/zaply.html");
  await access("public/games/super-mario-63-redux/index.wasm");
  await access("public/games/murder/zaply.html");
  await access("public/games/angry-birds-chrome/zaply.html");
  assert.equal(GAMES.find(({ id }) => id === "tower-building").localRankings, true);
  await Promise.all(GAMES.filter(({ type }) => type === "web").map(({ entry }) => access(`public${entry}`)));
});

test("Home bundle excludes game engines and Ruffle runtime", async () => {
  const source = await readFile("public/app.js", "utf8");
  assert.doesNotMatch(source, /RufflePlayer\.newest|class GameManager|cr_createRuntime|SNAKE\.Board/);
  assert.match(source, /game-page\.js/);
});

test("Flash games ship the current bundled Ruffle runtime", async () => {
  const rufflePackage = JSON.parse(await readFile("public/ruffle/package.json", "utf8"));
  assert.equal(rufflePackage.version, "0.6.0-nightly.2026.9.2");
  await access("public/ruffle/core.ruffle.142c25100d5be2c8d11a.js");
  await access("public/ruffle/1183e27b2c346db41c43.wasm");
});

test("TETRIS title offers all existing modes and keeps a responsive three-column board", async () => {
  const css = await readFile("src/blocks/blocks.css", "utf8");
  const page = await readFile("src/blocks/page.js", "utf8");
  assert.match(page, /data-mode="sprint40"[\s\S]*data-mode="marathon"[\s\S]*data-action="online"[\s\S]*data-action="room"/);
  assert.match(page, /left[\s\S]*data-board width="300" height="600"[\s\S]*right/);
  assert.match(page, /assetUrl\("\/assets\/tetris-mountain\.jpg"\)/);
  assert.match(css, /grid-template-columns: minmax\(0, 150px\) minmax\(0, var\(--board-width\)\) minmax\(0, 150px\)/);
  assert.match(css, /aspect-ratio: 1 \/ 2/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("SANS FIGHT has no rankings bridge, ads, analytics, or external SDK", async () => {
  const html = await readFile("public/games/sans-fight/index.html", "utf8");
  assert.doesNotMatch(html, /zaply-bridge|googletagmanager|googlesyndication|sdk\.js/);
  assert.match(html, /cr_createRuntime/);
});

test("Radius Raid and Murder use local launch wrappers instead of third-party launch scripts", async () => {
  const radius = await readFile("public/games/radius-raid/zaply.html", "utf8");
  const murder = await readFile("public/games/murder/zaply.html", "utf8");
  assert.doesNotMatch(radius, /static\.itch\.io/);
  assert.doesNotMatch(murder, /poki-sdk|game-cdn\.poki/i);
  const radiusSource = await readFile("public/games/radius-raid/index.html", "utf8");
  assert.doesNotMatch(radiusSource.replace(/<script[^>]+static\.itch\.io\/htmlgame\.js[^>]*><\/script>/i, ""), /static\.itch\.io/);
  const mario = await readFile("public/games/super-mario/index.html", "utf8");
  assert.match(mario, /place-items:center/);
});

test("Angry Birds uses local assets and the home announcement opens game requests", async () => {
  const angryBirds = await readFile("public/games/angry-birds-chrome/zaply.html", "utf8");
  assert.match(angryBirds, /\.\/fowl\/fowl\.nocache\.js/);
  assert.doesNotMatch(angryBirds, /https?:\/\//);
  const home = await readFile("public/index.html", "utf8");
  assert.match(home, /게임 추가하고 싶은거/);
  assert.match(home, /href="\/notices\/game-requests" data-notice-link/);
  assert.match(home, /mailto:rmarikaniri@gmail\.com/);
});

test("Tower Building starts gameplay before optional audio and hides its title layer", async () => {
  const tower = await readFile("public/games/tower-building/index.html", "utf8");
  const gamePage = await readFile("src/games/page.js", "utf8");
  const firebase = JSON.parse(await readFile("firebase.json", "utf8"));
  assert.match(tower, /\.hide\{display:none!important\}/);
  assert.match(tower, /function startGame\(\)/);
  assert.match(tower, /landing\.classList\.add\('hide'\)/);
  assert.match(tower, /game\.start\(\);try\{game\.playBgm\(\)\}catch/);
  assert.match(gamePage, /20260822-tower-start-fix/);
  const gamesHeaders = firebase.hosting.headers.find((rule) => rule.source === "/games/**").headers;
  assert.equal(gamesHeaders.find((header) => header.key === "Cache-Control").value, "no-cache, no-store, must-revalidate");
});

test("Flash player accepts only registered internal SWF-style paths", () => {
  assert.equal(isAllowedSwfPath("/flash/arcade/game.swf"), true);
  assert.equal(isAllowedSwfPath("https://example.com/game.swf"), false);
  assert.equal(isAllowedSwfPath("/flash/../private/game.swf"), false);
  assert.equal(isAllowedSwfPath("/games/not-flash.swf"), false);
});

test("GAS web games run from injected documents instead of navigating to workers.dev", () => {
  const document = createEmbeddedGameDocument('<html><head></head><body><script src="./game.js"></script><img src="/assets/a.png"></body></html>', "https://worker.example/games/demo/index.html", "https://worker.example");
  assert.match(document, /<base href="https:\/\/worker\.example\/games\/demo\/">/);
  assert.match(document, /src="https:\/\/worker\.example\/assets\/a\.png"/);
  assert.match(document, /nativeFetch/);
  assert.doesNotMatch(document, /<iframe[^>]+src=/);
});

test("Flash fullscreen uses the Ruffle runtime before the browser fallback", async () => {
  const page = await readFile("src/games/page.js", "utf8");
  assert.match(page, /target\.ruffle\?\.\(\)/);
  assert.match(page, /ruffle\.requestFullscreen\(\)/);
  assert.match(page, /ruffle\.js\?v=20260902/);
  assert.match(page, /assetUrl\(target\)/);
  assert.match(page, /url: assetUrl\(game\.swf\)/);
  assert.match(page, /iframe\.srcdoc = gameDocument/);
  assert.match(page, /urlRewriteRules: flashUrlRewriteRules/);
});

test("Gun Mayhem exposes a ZAPLY online button outside the legacy Flash menu", async () => {
  const page = await readFile("src/games/page.js", "utf8");
  assert.match(page, /data-online>ONLINE 1V1/);
  assert.match(page, /zaplyGunMayhemMultiplayer/);
});

const ticket = (gameId, overrides = {}) => ({ runId: "run-1", gameId, modeId: "classic", seed: "123", gameVersion: `${gameId}-1`, issuedAt: 1000, expiresAt: 9999999999999, submittedAt: null, ...overrides });

test("2048 result must exactly match server replay", () => {
  const actions = ["LEFT", "UP", "RIGHT", "DOWN", "LEFT"];
  const replay = replay2048("123", actions);
  const result = { runId: "run-1", gameId: "2048", modeId: "classic", seed: "123", gameVersion: "2048-1", actions, durationMs: 20000, score: replay.score, maxTile: replay.maxTile };
  assert.equal(validateGameResult(ticket("2048"), result, 30000).ok, true);
  assert.equal(validateGameResult(ticket("2048"), { ...result, score: replay.score + 4 }, 30000).error, "replay_mismatch");
});

test("game verifiers reject malformed or impossible competitive results", () => {
  const base = { runId: "run-1", modeId: "classic", seed: "123", durationMs: 20000, actions: [] };
  assert.equal(validateGameResult(ticket("grid-blast"), { ...base, gameId: "grid-blast", gameVersion: "grid-blast-1", score: 999999 }, 30000).error, "impossible_score");
  assert.equal(validateGameResult(ticket("minesweeper"), { ...base, gameId: "minesweeper", gameVersion: "minesweeper-1", victory: false, width: 10, mines: 20 }, 30000).error, "invalid_minesweeper_result");
  assert.equal(validateGameResult(ticket("breakout"), { ...base, gameId: "breakout", gameVersion: "breakout-1", score: 16, bricksRemoved: 16 }, 30000).error, "impossible_score");
  assert.equal(validateGameResult(ticket("solitaire"), { ...base, gameId: "solitaire", gameVersion: "solitaire-1", victory: true, moves: 10, foundationCards: 52 }, 30000).error, "invalid_solitaire_result");
});

test("run start requires Access Session and rejects unregistered games", async () => {
  const repo = { createTicket: async (value) => value };
  const blocked = await handleRankingRoute(new Request("https://api.example/api/runs/start", { method: "POST", body: JSON.stringify({ gameId: "2048", modeId: "classic" }) }), {}, { repo, verifyAccess: async () => false });
  assert.equal(blocked.status, 401);
  const invalid = await handleRankingRoute(new Request("https://api.example/api/runs/start", { method: "POST", headers: { Authorization: "Bearer ok" }, body: JSON.stringify({ gameId: "sans-fight", modeId: "classic" }) }), {}, { repo, verifyAccess: async () => true });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, "invalid_game_id");
});
