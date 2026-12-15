const MODES = new Set(["sprint40", "marathon"]);

export function compareRecords(mode, left, right) {
  if (mode === "sprint40") return left.timeMs - right.timeMs || left.createdAt - right.createdAt;
  return right.score - left.score || right.lines - left.lines || left.durationMs - right.durationMs || left.createdAt - right.createdAt;
}

export function publicRecord(row) {
  return { recordId: row.recordId, displayName: row.displayName, rank: row.rank, timeMs: row.timeMs ?? null, score: row.score, lines: row.lines, durationMs: row.durationMs };
}

export function validateRunResult(ticket, result, now = Date.now()) {
  if (!ticket || ticket.submittedAt || ticket.expiresAt < now) return { ok: false, error: "invalid_or_expired_run" };
  if (!MODES.has(result?.mode) || result.mode !== ticket.mode || result.seed !== ticket.seed || result.gameVersion !== ticket.gameVersion) return { ok: false, error: "run_mismatch" };
  if (!Number.isInteger(result.lines) || !Number.isInteger(result.placedPieces) || result.placedPieces < 1 || result.placedPieces > 5000) return { ok: false, error: "invalid_stats" };
  const durationMs = result.mode === "sprint40" ? result.finalTimeMs : Number(result.durationMs);
  if (!Number.isFinite(durationMs) || durationMs < 5000 || durationMs > now - ticket.issuedAt + 10000) return { ok: false, error: "invalid_duration" };
  if (result.mode === "sprint40" && (result.lines < 40 || result.lines > 43 || !Number.isInteger(result.finalTimeMs))) return { ok: false, error: "invalid_sprint" };
  if (result.mode === "marathon" && (!Number.isInteger(result.score) || result.score < 0 || result.score > 100000000 || result.lines < 0)) return { ok: false, error: "invalid_marathon" };
  return { ok: true, durationMs: Math.round(durationMs), ppsX100: Math.round((result.placedPieces / (durationMs / 1000)) * 100) };
}

export function rankingOrderSql(mode, prefix = "") {
  return mode === "sprint40" ? `${prefix}time_ms ASC, ${prefix}created_at ASC` : `${prefix}score DESC, ${prefix}lines DESC, ${prefix}duration_ms ASC, ${prefix}created_at ASC`;
}

function mapRow(row) {
  return row && { recordId: row.record_id, displayName: row.display_name, rank: row.rank, timeMs: row.time_ms, score: row.score, lines: row.lines, durationMs: row.duration_ms };
}

export class D1BlocksRepository {
  constructor(db) { this.db = db; }
  async createTicket(ticket) {
    await this.db.prepare("INSERT INTO blocks_run_tickets (run_id, mode, seed, game_version, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(ticket.runId, ticket.mode, ticket.seed, ticket.gameVersion, ticket.issuedAt, ticket.expiresAt).run();
    return { ...ticket, rankable: true };
  }
  async getTicket(runId) {
    const row = await this.db.prepare("SELECT run_id, mode, seed, game_version, issued_at, expires_at, submitted_at FROM blocks_run_tickets WHERE run_id = ?").bind(runId).first();
    return row && { runId: row.run_id, mode: row.mode, seed: row.seed, gameVersion: row.game_version, issuedAt: row.issued_at, expiresAt: row.expires_at, submittedAt: row.submitted_at };
  }
  async submit(ticket, result, validation, now) {
    const recordId = crypto.randomUUID();
    const update = this.db.prepare("UPDATE blocks_run_tickets SET submitted_at = ? WHERE run_id = ? AND submitted_at IS NULL").bind(now, ticket.runId);
    const insert = this.db.prepare("INSERT INTO blocks_anonymous_records (id, run_id, display_name, mode, time_ms, score, lines, placed_pieces, duration_ms, pps_x100, seed, game_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(recordId, ticket.runId, result.displayName, result.mode, result.mode === "sprint40" ? result.finalTimeMs : null, result.score || 0, result.lines, result.placedPieces, validation.durationMs, validation.ppsX100, result.seed, result.gameVersion, now);
    await this.db.batch([update, insert]);
    return recordId;
  }
  async getLeaderboard(mode, limit = 5, recordId = null) {
    const legacyOrder = rankingOrderSql(mode, "r."); const combinedOrder = rankingOrderSql(mode);
    const cte = `WITH legacy_per_user AS (SELECT r.id AS record_id, p.nickname AS display_name, r.time_ms, r.score, r.lines, r.duration_ms, r.created_at, ROW_NUMBER() OVER (PARTITION BY r.uid ORDER BY ${legacyOrder}) AS user_row FROM blocks_records r JOIN profiles p ON p.uid = r.uid WHERE r.mode = ?), combined AS (SELECT record_id, display_name, time_ms, score, lines, duration_ms, created_at FROM legacy_per_user WHERE user_row = 1 UNION ALL SELECT id AS record_id, display_name, time_ms, score, lines, duration_ms, created_at FROM blocks_anonymous_records WHERE mode = ?), ranked AS (SELECT *, ROW_NUMBER() OVER (ORDER BY ${combinedOrder}) AS rank FROM combined)`;
    const topRows = await this.db.prepare(`${cte} SELECT record_id, display_name, rank, time_ms, score, lines, duration_ms FROM ranked ORDER BY rank LIMIT ?`).bind(mode, mode, limit).all();
    const yourRow = recordId ? await this.db.prepare(`${cte} SELECT record_id, display_name, rank, time_ms, score, lines, duration_ms FROM ranked WHERE record_id = ?`).bind(mode, mode, recordId).first() : null;
    return { top: (topRows.results || []).map(mapRow).map(publicRecord), yourRun: yourRow ? publicRecord(mapRow(yourRow)) : null };
  }
}
