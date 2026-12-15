import test from "node:test";
import assert from "node:assert/strict";
import { CONSOLE_ENTRIES, FLASH_GAMES, COLLECTION_GAMES, REMOTE_GAMES, orderedConsoleEntries, orderedFlashGames, orderedCollectionGames, getRemoteGame } from "../src/domain/console-catalog.js";
import { GAMES } from "../src/domain/games.js";
import { RECENT_KEY, readRecentlyPlayed, recordRecentlyPlayed } from "../src/blocks/services/recent.js";

function storage(initial = []) { const values = new Map([[RECENT_KEY, JSON.stringify(initial)], ["game-save", "keep"]]); return { getItem:key=>values.get(key)||null, setItem:(key,value)=>values.set(key,value) }; }
test("home contains exactly the requested entries while all legacy games stay registered", () => {
  assert.equal(CONSOLE_ENTRIES.length, 27);
  for (const id of ["among-us", "angry-birds-2", "baldi-birthday-bash", "buckshot-roulette", "fnaf-1", "granny", "sonic-cd", "subway-surfers-las-vegas", "animal-crossing", "block-blast", "minecraft-0-6-1", "plants-vs-zombies-goty", "pokemon-emerald-3d", "raft", "scp-containment-breach"]) {
    assert.equal(getRemoteGame(`/play/${id}`)?.mode, "installed");
  }
  assert.equal(GAMES.length, 28);
  assert.deepEqual(FLASH_GAMES.map(game=>game.id), GAMES.filter(game=>game.type === "flash").map(game=>game.id));
  assert.equal(CONSOLE_ENTRIES.filter(game=>game.id === "flash-games").length, 1);
  assert.ok(FLASH_GAMES.every(game=>!CONSOLE_ENTRIES.some(entry=>entry.id === game.id)));
  assert.equal(getRemoteGame("/play/minecraft-26-3").id, "minecraft-26-3");
  assert.equal(GAMES.find(game=>game.id === "minecraft").entry, "/games/minecraft/index.html");
});
test("all played entries retain recency across reload with no duplicate entries", () => {
  const data = storage(["chess"]);
  for (const game of CONSOLE_ENTRIES) recordRecentlyPlayed(data, game.id);
  assert.deepEqual(orderedConsoleEntries(data).map(game=>game.id), CONSOLE_ENTRIES.map(game=>game.id).reverse());
  recordRecentlyPlayed(data, "pes-6"); recordRecentlyPlayed(data, "pes-6");
  assert.equal(orderedConsoleEntries(data)[0].id, "pes-6");
  assert.equal(readRecentlyPlayed(data).filter(id=>id === "pes-6").length, 1);
  assert.equal(data.getItem("game-save"), "keep");
});
test("playing a Flash game promotes its collection and sorts the actual internal games", () => {
  const data = storage(["blocks", "unknown-removed-game"]);
  recordRecentlyPlayed(data, "gogunbuntu");
  assert.equal(orderedConsoleEntries(data)[0].id, "flash-games");
  assert.equal(orderedFlashGames(data)[0].id, "gogunbuntu");
  recordRecentlyPlayed(data, "gun-mayhem-2");
  assert.deepEqual(orderedFlashGames(data).slice(0,2).map(game=>game.id), ["gun-mayhem-2","gogunbuntu"]);
  assert.equal(orderedConsoleEntries(data).length, CONSOLE_ENTRIES.length);
});
test("malformed or blocked storage never breaks catalog ordering", () => {
  assert.equal(orderedConsoleEntries(null).length, CONSOLE_ENTRIES.length);
  assert.equal(orderedFlashGames({getItem:()=>"{"}).length, FLASH_GAMES.length);
  const data = {getItem:()=> '["blocks",null,"blocks",42]',setItem(){throw Error("quota");}};
  assert.deepEqual(readRecentlyPlayed(data), ["blocks"]);
  assert.deepEqual(recordRecentlyPlayed(data, "half-life"), ["half-life","blocks"]);
});
test("Flash Games collection includes every original native, web and Flash game", () => {
  assert.deepEqual(COLLECTION_GAMES.map(game=>game.id), GAMES.map(game=>game.id));
  assert.equal(COLLECTION_GAMES.length,28);
  assert.deepEqual(new Set(COLLECTION_GAMES.map(game=>game.type)), new Set(["native","web","flash"]));
  const data=storage(["minecraft", "chess", "blocks"]);
  assert.deepEqual(orderedCollectionGames(data).slice(0,3).map(game=>game.id),["minecraft","chess","blocks"]);
  assert.equal(orderedConsoleEntries(data)[0].id,"flash-games");
  recordRecentlyPlayed(data,"blocks");
  assert.equal(orderedConsoleEntries(data)[0].id,"blocks");
});
test("the suggestions tile opens inside ZAPLY and ZAPLAY links to its official GAS site", () => {
  assert.ok(REMOTE_GAMES.filter(game=>game.mode === "installed").every(game=>game.entry === `/games/ports/${game.id}/index.html` && !game.url));
  assert.equal(REMOTE_GAMES.find(game=>game.id === "gta-iii").mode, "installed");
  assert.equal(REMOTE_GAMES.find(game=>game.id === "minecraft-26-3").mode, "native");
  assert.ok(REMOTE_GAMES.every(game=>["installed", "native", "navigation"].includes(game.mode)));
  assert.deepEqual(REMOTE_GAMES.filter(game=>game.mode === "navigation").map(game=>game.id),["zaplay", "all-site"]);
  assert.equal(REMOTE_GAMES.find(game=>game.id === "all-site").url, "https://script.google.com/macros/s/AKfycbwioTK1MfqVh64L0vmwY2RuG9oFGRpHDgb64tMUH6H2evE8BkktxB5U5GPiL9leIuvz/exec");
  assert.equal(CONSOLE_ENTRIES[0].id, "suggestions");
  assert.equal(CONSOLE_ENTRIES[0].route, "/notices/game-requests");
  assert.equal(orderedConsoleEntries(storage(["talk"]))[0].id, "suggestions");
  assert.equal(new URL(REMOTE_GAMES.find(game=>game.id === "zaplay").url).hostname,"script.google.com");
  assert.equal(REMOTE_GAMES.find(game=>game.id === "super-mario-64").mode,"installed");
  assert.match(REMOTE_GAMES.find(game=>game.id === "skate-3").title, /팬 게임/);
});

