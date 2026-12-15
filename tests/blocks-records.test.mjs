import test from "node:test";
import assert from "node:assert/strict";
import { compareRecords, publicRecord, rankingOrderSql, validateRunResult } from "../worker/src/blocks-records.js";
import { handleBlocksRoute } from "../worker/src/blocks-route.js";

const validTicket = { runId: "run-1", mode: "sprint40", seed: "seed", gameVersion: "blocks-1", issuedAt: 1000, expiresAt: 9999999999999, submittedAt: null };
const validSprint = { mode: "sprint40", seed: "seed", gameVersion: "blocks-1", finalTimeMs: 43582, durationMs: 43582, lines: 40, placedPieces: 86, score: 0, displayName: "CHABIN" };

test("Sprint sorts lower time first and Marathon keeps deterministic tie breakers", () => {
  assert.ok(compareRecords("sprint40", { timeMs: 30000 }, { timeMs: 40000 }) < 0);
  assert.ok(compareRecords("marathon", { score: 1000, lines: 12, durationMs: 60000, createdAt: 2 }, { score: 1000, lines: 10, durationMs: 50000, createdAt: 1 }) < 0);
  assert.equal(rankingOrderSql("sprint40", "r."), "r.time_ms ASC, r.created_at ASC");
});

test("run validation rejects mismatch, DNF and impossible duration", () => {
  assert.equal(validateRunResult(validTicket, validSprint, 51000).ok, true);
  assert.equal(validateRunResult(validTicket, { ...validSprint, seed: "wrong" }, 51000).ok, false);
  assert.equal(validateRunResult(validTicket, { ...validSprint, lines: 39 }, 51000).error, "invalid_sprint");
  assert.equal(validateRunResult({ ...validTicket, submittedAt: 50000 }, validSprint, 51000).error, "invalid_or_expired_run");
});

test("public record exposes only record id, entered name and game metrics", () => {
  const value = publicRecord({ uid: "firebase-uid", email: "hidden@example.com", nickname: "Legacy", displayName: "CHABIN", recordId: "record-1", rank: 2, timeMs: 27418, score: 0, lines: 40, durationMs: 27418 });
  assert.deepEqual(value, { recordId: "record-1", displayName: "CHABIN", rank: 2, timeMs: 27418, score: 0, lines: 40, durationMs: 27418 });
});

test("submission needs Access Gate but no Firebase token", async () => {
  const repo = {
    getTicket: async () => validTicket,
    submit: async () => "record-1",
    getLeaderboard: async (_mode, _limit, recordId) => ({ top: [], yourRun: { recordId, rank: 27, displayName: "CHABIN", timeMs: 43582, score: 0, lines: 40, durationMs: 43582 } }),
  };
  const request = new Request("https://api/v1/blocks/runs/run-1/submit", { method: "POST", headers: { "X-Zaply-Access": "access" }, body: JSON.stringify(validSprint) });
  const response = await handleBlocksRoute(request, { DB: {} }, { verifyAccess: async (token) => token === "access", repo });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.recordId, "record-1");
  assert.equal(body.yourRun.rank, 27);
});

test("submission rejects invalid display names before writing", async () => {
  let writes = 0;
  const repo = { getTicket: async () => validTicket, submit: async () => { writes += 1; }, getLeaderboard: async () => ({ top: [] }) };
  for (const displayName of ["AB", "<script>", "이름🙂", "A".repeat(17)]) {
    const request = new Request("https://api/v1/blocks/runs/run-1/submit", { method: "POST", headers: { "X-Zaply-Access": "access" }, body: JSON.stringify({ ...validSprint, displayName }) });
    const response = await handleBlocksRoute(request, { DB: {} }, { verifyAccess: async () => true, repo });
    assert.equal(response.status, 400);
  }
  assert.equal(writes, 0);
});

test("same display name is accepted for independent run tickets", async () => {
  const submitted = [];
  const repo = {
    getTicket: async (runId) => ({ ...validTicket, runId }),
    submit: async (ticket, result) => { submitted.push([ticket.runId, result.displayName]); return `record-${submitted.length}`; },
    getLeaderboard: async () => ({ top: [] }),
  };
  for (const runId of ["run-a", "run-b"]) {
    const response = await handleBlocksRoute(new Request(`https://api/v1/blocks/runs/${runId}/submit`, { method: "POST", headers: { "X-Zaply-Access": "access" }, body: JSON.stringify(validSprint) }), { DB: {} }, { verifyAccess: async () => true, repo });
    assert.equal(response.status, 201);
  }
  assert.deepEqual(submitted, [["run-a", "CHABIN"], ["run-b", "CHABIN"]]);
});

test("ticket and leaderboard endpoints keep Access Gate and public-read policy", async () => {
  const repo = { createTicket: async (ticket) => ticket, getLeaderboard: async () => ({ top: [], yourRun: null }) };
  const blocked = await handleBlocksRoute(new Request("https://api/v1/blocks/runs", { method: "POST", body: JSON.stringify({ mode: "sprint40" }) }), { DB: {} }, { verifyAccess: async () => false, repo });
  assert.equal(blocked.status, 401);
  const leaderboard = await handleBlocksRoute(new Request("https://api/v1/blocks/leaderboards?mode=sprint40"), { DB: {} }, { repo });
  assert.equal(leaderboard.status, 200);
});
