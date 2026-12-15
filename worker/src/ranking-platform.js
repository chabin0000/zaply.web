import { normalizeDisplayName, validateDisplayName } from "./display-name.js";

const GAME_CONFIG = Object.freeze({
  "grid-blast": { modes: ["classic"], version: "grid-blast-1", order: "score" },
  "2048": { modes: ["classic"], version: "2048-1", order: "score" },
  snake: { modes: ["classic"], version: "snake-1", order: "score" },
  minesweeper: { modes: ["classic"], version: "minesweeper-1", order: "time" },
  breakout: { modes: ["classic"], version: "breakout-1", order: "score" },
  solitaire: { modes: ["classic"], version: "solitaire-1", order: "time" },
});

const response = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const bearer = (request) => { const value = request.headers.get("Authorization") || ""; return value.startsWith("Bearer ") ? value.slice(7) : ""; };
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const validDuration = (ticket, value, now) => integer(value, 500, 4 * 60 * 60 * 1000) && value <= now - ticket.issuedAt + 15000;

function mulberry32(seed) { let state = Number(seed) >>> 0; return () => { state += 0x6D2B79F5; let value = state; value = Math.imul(value ^ value >>> 15, value | 1); value ^= value + Math.imul(value ^ value >>> 7, value | 61); return ((value ^ value >>> 14) >>> 0) / 4294967296; }; }
function createBoard() { return Array.from({ length: 4 }, () => Array(4).fill(0)); }
function emptyCells(board) { const cells = []; for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) if (!board[y][x]) cells.push([x, y]); return cells; }
function add2048Tile(board, random) { const cells = emptyCells(board); if (!cells.length) return; const value = random() < 0.9 ? 2 : 4; const [x, y] = cells[Math.floor(random() * cells.length)]; board[y][x] = value; }
function slideLine(line) { const values = line.filter(Boolean); const next = []; let gained = 0; for (let i = 0; i < values.length; i += 1) { if (values[i] === values[i + 1]) { const merged = values[i] * 2; next.push(merged); gained += merged; i += 1; } else next.push(values[i]); } while (next.length < 4) next.push(0); return { line: next, gained }; }
function replay2048(seed, actions) {
  const random = mulberry32(seed); const board = createBoard(); let score = 0; add2048Tile(board, random); add2048Tile(board, random);
  for (const action of actions) {
    const before = JSON.stringify(board); let gained = 0;
    if (["LEFT", "RIGHT"].includes(action)) for (let y = 0; y < 4; y += 1) { const source = action === "LEFT" ? board[y] : [...board[y]].reverse(); const moved = slideLine(source); const line = action === "LEFT" ? moved.line : moved.line.reverse(); board[y] = line; gained += moved.gained; }
    else for (let x = 0; x < 4; x += 1) { const source = board.map((row) => row[x]); if (action === "DOWN") source.reverse(); const moved = slideLine(source); const line = action === "UP" ? moved.line : moved.line.reverse(); for (let y = 0; y < 4; y += 1) board[y][x] = line[y]; gained += moved.gained; }
    if (JSON.stringify(board) !== before) { score += gained; add2048Tile(board, random); }
  }
  return { score, maxTile: Math.max(...board.flat()), board };
}

export function validateGameResult(ticket, result, now = Date.now()) {
  if (!ticket || ticket.submittedAt || ticket.expiresAt < now) return { ok: false, error: "invalid_or_expired_run" };
  if (result?.runId !== ticket.runId || result.gameId !== ticket.gameId || result.modeId !== ticket.modeId || result.seed !== ticket.seed || result.gameVersion !== ticket.gameVersion) return { ok: false, error: "run_mismatch" };
  const actions = result.actions; if (!Array.isArray(actions) || actions.length > 10000) return { ok: false, error: "malformed_action_log" };
  const durationMs = Number(result.durationMs ?? result.timeMs ?? result.completionTimeMs);
  if (!validDuration(ticket, durationMs, now)) return { ok: false, error: "invalid_duration" };
  if (ticket.gameId === "grid-blast") {
    if (!integer(result.score, 0, 10000000) || actions.some((a) => !integer(a?.slotIndex, 0, 2) || !integer(a?.row, 0, 7) || !integer(a?.col, 0, 7))) return { ok: false, error: "invalid_grid_blast_result" };
    if (result.score > actions.length * 10000 + 1000) return { ok: false, error: "impossible_score" };
    return { ok: true, primaryValue: result.score, secondaryValue: 0, tertiaryValue: durationMs };
  }
  if (ticket.gameId === "2048") {
    if (!actions.length || actions.some((a) => !["UP", "RIGHT", "DOWN", "LEFT"].includes(a)) || !integer(result.score, 0, 100000000) || !integer(result.maxTile, 2, 131072)) return { ok: false, error: "invalid_2048_result" };
    const replay = replay2048(ticket.seed, actions); if (replay.score !== result.score || replay.maxTile !== result.maxTile) return { ok: false, error: "replay_mismatch" };
    return { ok: true, primaryValue: result.score, secondaryValue: result.maxTile, tertiaryValue: durationMs };
  }
  if (ticket.gameId === "snake") {
    if (!integer(result.score, 0, 10000) || !integer(result.snakeLength, 1, 10001) || result.snakeLength - 1 !== result.score || actions.some((a) => !["UP", "RIGHT", "DOWN", "LEFT"].includes(a))) return { ok: false, error: "invalid_snake_result" };
    return { ok: true, primaryValue: result.score, secondaryValue: result.snakeLength, tertiaryValue: durationMs };
  }
  if (ticket.gameId === "minesweeper") {
    if (result.victory !== true || result.width !== 10 || result.mines !== 20 || !actions.length || actions.some((a) => !["open", "flag"].includes(a?.type) || !integer(a?.cell, 0, 99))) return { ok: false, error: "invalid_minesweeper_result" };
    return { ok: true, primaryValue: durationMs, secondaryValue: actions.length, tertiaryValue: 0 };
  }
  if (ticket.gameId === "breakout") {
    if (!integer(result.score, 0, 15) || result.bricksRemoved !== result.score || result.score > Math.floor(durationMs / 100)) return { ok: false, error: "impossible_score" };
    return { ok: true, primaryValue: result.score, secondaryValue: result.victory ? 1 : 0, tertiaryValue: durationMs };
  }
  if (ticket.gameId === "solitaire") {
    if (result.victory !== true || !integer(result.moves, 52, 5000) || result.foundationCards !== 52 || durationMs < 10000) return { ok: false, error: "invalid_solitaire_result" };
    return { ok: true, primaryValue: durationMs, secondaryValue: result.moves, tertiaryValue: 0 };
  }
  return { ok: false, error: "invalid_game" };
}

function mapRow(row) { return { recordId: row.record_id, displayName: row.display_name, rank: row.rank, primaryValue: row.primary_value, secondaryValue: row.secondary_value, tertiaryValue: row.tertiary_value }; }
export class D1RankingRepository {
  constructor(db) { this.db = db; }
  async createTicket(ticket) { await this.db.prepare("INSERT INTO game_run_tickets (run_id, game_id, mode_id, seed, game_version, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(ticket.runId, ticket.gameId, ticket.modeId, ticket.seed, ticket.gameVersion, ticket.issuedAt, ticket.expiresAt).run(); return ticket; }
  async getTicket(runId) { const row = await this.db.prepare("SELECT run_id, game_id, mode_id, seed, game_version, issued_at, expires_at, submitted_at FROM game_run_tickets WHERE run_id = ?").bind(runId).first(); return row && { runId: row.run_id, gameId: row.game_id, modeId: row.mode_id, seed: row.seed, gameVersion: row.game_version, issuedAt: row.issued_at, expiresAt: row.expires_at, submittedAt: row.submitted_at }; }
  async submit(ticket, result, validation, now) { const recordId = crypto.randomUUID(); const update = this.db.prepare("UPDATE game_run_tickets SET submitted_at = ? WHERE run_id = ? AND submitted_at IS NULL").bind(now, ticket.runId); const insert = this.db.prepare("INSERT INTO leaderboard_records (record_id, run_id, game_id, mode_id, display_name, primary_value, secondary_value, tertiary_value, result_json, game_version, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)").bind(recordId, ticket.runId, ticket.gameId, ticket.modeId, result.displayName, validation.primaryValue, validation.secondaryValue, validation.tertiaryValue, JSON.stringify(result), ticket.gameVersion, now); await this.db.batch([update, insert]); return recordId; }
  async leaderboard(gameId, modeId, limit = 5, recordId = "") { const config = GAME_CONFIG[gameId]; const order = config.order === "time" ? "primary_value ASC, secondary_value ASC, created_at ASC" : "primary_value DESC, secondary_value DESC, created_at ASC"; const cte = `WITH ranked AS (SELECT record_id, display_name, primary_value, secondary_value, tertiary_value, ROW_NUMBER() OVER (ORDER BY ${order}) AS rank FROM leaderboard_records WHERE game_id = ? AND mode_id = ? AND verified = 1)`; const top = await this.db.prepare(`${cte} SELECT * FROM ranked ORDER BY rank LIMIT ?`).bind(gameId, modeId, limit).all(); const yours = recordId ? await this.db.prepare(`${cte} SELECT * FROM ranked WHERE record_id = ?`).bind(gameId, modeId, recordId).first() : null; return { top: (top.results || []).map(mapRow), yourRun: yours ? mapRow(yours) : null }; }
}

export async function handleRankingRoute(request, env, dependencies = {}) {
  const url = new URL(request.url); const repo = dependencies.repo || new D1RankingRepository(env.DB); const verifyAccess = dependencies.verifyAccess || (async () => false);
  if (request.method === "POST" && !await verifyAccess(bearer(request))) return response(401, { error: "access_required" });
  if (request.method === "POST" && Number(request.headers.get("Content-Length") || 0) > 131072) return response(413, { error: "payload_too_large" });
  if (request.method === "POST" && url.pathname === "/api/runs/start") {
    const body = await request.json().catch(() => ({})); const config = GAME_CONFIG[body.gameId]; if (!config) return response(400, { error: "invalid_game_id" }); if (!config.modes.includes(body.modeId)) return response(400, { error: "invalid_mode_id" });
    const now = Date.now(); const seed = String(crypto.getRandomValues(new Uint32Array(1))[0]); const ticket = { runId: crypto.randomUUID(), seed, gameId: body.gameId, modeId: body.modeId, gameVersion: config.version, issuedAt: now, expiresAt: now + 4 * 60 * 60 * 1000 }; return response(201, await repo.createTicket(ticket));
  }
  if (request.method === "POST" && url.pathname === "/api/runs/submit") {
    const body = await request.json().catch(() => null); if (!body || typeof body.runId !== "string") return response(400, { error: "invalid_payload" }); const nameError = validateDisplayName(body.displayName); if (nameError) return response(400, { error: nameError }); const ticket = await repo.getTicket(body.runId); const validation = validateGameResult(ticket, body, Date.now()); if (!validation.ok) return response(422, { error: validation.error }); const normalized = { ...body, displayName: normalizeDisplayName(body.displayName) }; let recordId; try { recordId = await repo.submit(ticket, normalized, validation, Date.now()); } catch (error) { if (String(error).includes("UNIQUE")) return response(409, { error: "run_already_submitted" }); throw error; } return response(201, { recordId, ...await repo.leaderboard(ticket.gameId, ticket.modeId, 5, recordId) });
  }
  if (request.method === "GET" && url.pathname === "/api/leaderboards") {
    const gameId = url.searchParams.get("gameId"); const modeId = url.searchParams.get("modeId"); const config = GAME_CONFIG[gameId]; if (!config) return response(400, { error: "invalid_game_id" }); if (!config.modes.includes(modeId)) return response(400, { error: "invalid_mode_id" }); const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 5)); return response(200, await repo.leaderboard(gameId, modeId, limit, url.searchParams.get("recordId") || ""));
  }
  return response(404, { error: "not_found" });
}

export { GAME_CONFIG, replay2048 };
