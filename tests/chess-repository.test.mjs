import test from "node:test";
import assert from "node:assert/strict";
import { MemoryChessRepository } from "../worker/src/chess-repository.js";

test("players start at 1000 and names are case-insensitively unique", async () => {
  const repo = new MemoryChessRepository();
  assert.equal((await repo.createGuest("g1", 1)).rating, 1000);
  await repo.createGuest("g2", 2);
  await repo.claimName("g1", "CHABIN", "chabin", 3);
  await assert.rejects(() => repo.claimName("g2", "Chabin", "chabin", 4), /display_name_taken/);
});

test("rated result is applied once and updates W-D-L", async () => {
  const repo = new MemoryChessRepository();
  for (const [id, name] of [["w", "WHITE"], ["b", "BLACK"]]) { await repo.createGuest(id, 1); await repo.claimName(id, name, name.toLowerCase(), 2); }
  const first = await repo.applyRatedResult({ matchId: "m1", whiteGuestId: "w", blackGuestId: "b", result: "white", termination: "checkmate", startedAt: 10, endedAt: 20 });
  const duplicate = await repo.applyRatedResult({ matchId: "m1", whiteGuestId: "w", blackGuestId: "b", result: "white", termination: "checkmate", startedAt: 10, endedAt: 20 });
  assert.equal(first.alreadyApplied, false);
  assert.equal(duplicate.alreadyApplied, true);
  assert.deepEqual(await repo.getPlayer("w"), { guestId: "w", displayName: "WHITE", rating: 1048, gamesPlayed: 1, wins: 1, draws: 0, losses: 0 });
});

test("leaderboard includes only 3+ games and sorts rating then games", async () => {
  const repo = new MemoryChessRepository();
  repo.players.set("eligible", { guestId: "eligible", displayName: "NOVA", normalized: "nova", rating: 1200, gamesPlayed: 3, wins: 2, draws: 0, losses: 1 });
  repo.players.set("hidden", { guestId: "hidden", displayName: "NEW", normalized: "new", rating: 1800, gamesPlayed: 2, wins: 2, draws: 0, losses: 0 });
  assert.deepEqual(await repo.leaderboard(100), [{ rank: 1, displayName: "NOVA", rating: 1200, gamesPlayed: 3, wins: 2, draws: 0, losses: 1 }]);
});
