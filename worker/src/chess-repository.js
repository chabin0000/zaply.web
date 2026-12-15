import { calculateRatedResult } from "./chess-rating.js";

function publicPlayer(player) {
  if (!player) return null;
  return {
    guestId: player.guestId,
    displayName: player.displayName,
    rating: player.rating,
    gamesPlayed: player.gamesPlayed,
    wins: player.wins,
    draws: player.draws,
    losses: player.losses,
  };
}

function rowToPlayer(row) {
  return row && publicPlayer({
    guestId: row.guest_id,
    displayName: row.display_name,
    rating: row.rating,
    gamesPlayed: row.games_played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
  });
}

function stats(result, color) {
  return {
    win: result === color ? 1 : 0,
    draw: result === "draw" ? 1 : 0,
    loss: result !== "draw" && result !== color ? 1 : 0,
  };
}

export class MemoryChessRepository {
  constructor() { this.players = new Map(); this.names = new Map(); this.matches = new Map(); }
  async createGuest(guestId) {
    if (!this.players.has(guestId)) this.players.set(guestId, { guestId, displayName: null, normalized: null, rating: 1000, gamesPlayed: 0, wins: 0, draws: 0, losses: 0 });
    return publicPlayer(this.players.get(guestId));
  }
  async claimName(guestId, displayName, normalized) {
    const owner = this.names.get(normalized);
    if (owner && owner !== guestId) throw new Error("display_name_taken");
    const player = this.players.get(guestId);
    if (!player) throw new Error("guest_not_found");
    if (player.normalized) this.names.delete(player.normalized);
    player.displayName = displayName; player.normalized = normalized; this.names.set(normalized, guestId);
    return publicPlayer(player);
  }
  async getPlayer(guestId) { return publicPlayer(this.players.get(guestId)); }
  async leaderboard(limit = 100) {
    return [...this.players.values()].filter((player) => player.displayName && player.gamesPlayed >= 3)
      .sort((a, b) => b.rating - a.rating || b.gamesPlayed - a.gamesPlayed || a.guestId.localeCompare(b.guestId)).slice(0, limit)
      .map((player, index) => ({ rank: index + 1, displayName: player.displayName, rating: player.rating, gamesPlayed: player.gamesPlayed, wins: player.wins, draws: player.draws, losses: player.losses }));
  }
  async applyRatedResult(match) {
    if (this.matches.has(match.matchId)) return { ...this.matches.get(match.matchId), alreadyApplied: true };
    const white = this.players.get(match.whiteGuestId); const black = this.players.get(match.blackGuestId);
    if (!white || !black || white.guestId === black.guestId) throw new Error("invalid_match_players");
    const rating = calculateRatedResult(white, black, match.result);
    for (const [player, color, newRating] of [[white, "white", rating.whiteRating], [black, "black", rating.blackRating]]) {
      const delta = stats(match.result, color); player.rating = newRating; player.gamesPlayed += 1; player.wins += delta.win; player.draws += delta.draw; player.losses += delta.loss;
    }
    const stored = { matchId: match.matchId, result: match.result, termination: match.termination, whiteRatingBefore: white.rating - rating.whiteDelta, blackRatingBefore: black.rating - rating.blackDelta, whiteRatingAfter: white.rating, blackRatingAfter: black.rating };
    this.matches.set(match.matchId, stored);
    return { ...stored, alreadyApplied: false };
  }
}

export class D1ChessRepository {
  constructor(db) { this.db = db; }
  async createGuest(guestId, now = Date.now()) {
    await this.db.prepare("INSERT OR IGNORE INTO chess_players (guest_id, created_at, updated_at) VALUES (?, ?, ?)").bind(guestId, now, now).run();
    return this.getPlayer(guestId);
  }
  async claimName(guestId, displayName, normalized, now = Date.now()) {
    try {
      const result = await this.db.prepare("UPDATE chess_players SET display_name = ?, display_name_normalized = ?, updated_at = ? WHERE guest_id = ?").bind(displayName, normalized, now, guestId).run();
      if (!result.meta?.changes) throw new Error("guest_not_found");
    } catch (error) {
      if (String(error).toLowerCase().includes("unique")) throw new Error("display_name_taken");
      throw error;
    }
    return this.getPlayer(guestId);
  }
  async getPlayer(guestId) {
    const row = await this.db.prepare("SELECT guest_id, display_name, rating, games_played, wins, draws, losses FROM chess_players WHERE guest_id = ?").bind(guestId).first();
    return rowToPlayer(row);
  }
  async leaderboard(limit = 100) {
    const rows = await this.db.prepare("SELECT display_name, rating, games_played, wins, draws, losses FROM chess_players WHERE display_name IS NOT NULL AND games_played >= 3 ORDER BY rating DESC, games_played DESC, created_at ASC LIMIT ?").bind(limit).all();
    return (rows.results || []).map((row, index) => ({ rank: index + 1, displayName: row.display_name, rating: row.rating, gamesPlayed: row.games_played, wins: row.wins, draws: row.draws, losses: row.losses }));
  }
  async applyRatedResult(match) {
    const existing = await this.db.prepare("SELECT match_id, result, termination, white_rating_before, black_rating_before, white_rating_after, black_rating_after, rated_applied FROM chess_matches WHERE match_id = ?").bind(match.matchId).first();
    if (existing?.rated_applied) return { matchId: existing.match_id, result: existing.result, termination: existing.termination, whiteRatingBefore: existing.white_rating_before, blackRatingBefore: existing.black_rating_before, whiteRatingAfter: existing.white_rating_after, blackRatingAfter: existing.black_rating_after, alreadyApplied: true };
    const white = await this.getPlayer(match.whiteGuestId); const black = await this.getPlayer(match.blackGuestId);
    if (!white || !black || white.guestId === black.guestId) throw new Error("invalid_match_players");
    const rating = calculateRatedResult(white, black, match.result);
    await this.db.prepare("INSERT OR IGNORE INTO chess_matches (match_id, white_guest_id, black_guest_id, white_rating_before, black_rating_before, white_rating_after, black_rating_after, result, termination, started_at, ended_at, rated_applied) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)").bind(match.matchId, white.guestId, black.guestId, white.rating, black.rating, rating.whiteRating, rating.blackRating, match.result, match.termination, match.startedAt, match.endedAt).run();
    const whiteStats = stats(match.result, "white"); const blackStats = stats(match.result, "black");
    await this.db.batch([
      this.db.prepare("UPDATE chess_players SET rating = ?, games_played = games_played + 1, wins = wins + ?, draws = draws + ?, losses = losses + ?, updated_at = ?, last_played_at = ? WHERE guest_id = ? AND EXISTS (SELECT 1 FROM chess_matches WHERE match_id = ? AND rated_applied = 0)").bind(rating.whiteRating, whiteStats.win, whiteStats.draw, whiteStats.loss, match.endedAt, match.endedAt, white.guestId, match.matchId),
      this.db.prepare("UPDATE chess_players SET rating = ?, games_played = games_played + 1, wins = wins + ?, draws = draws + ?, losses = losses + ?, updated_at = ?, last_played_at = ? WHERE guest_id = ? AND EXISTS (SELECT 1 FROM chess_matches WHERE match_id = ? AND rated_applied = 0)").bind(rating.blackRating, blackStats.win, blackStats.draw, blackStats.loss, match.endedAt, match.endedAt, black.guestId, match.matchId),
      this.db.prepare("UPDATE chess_matches SET rated_applied = 1 WHERE match_id = ? AND rated_applied = 0").bind(match.matchId),
    ]);
    return { matchId: match.matchId, result: match.result, termination: match.termination, whiteRatingBefore: white.rating, blackRatingBefore: black.rating, whiteRatingAfter: rating.whiteRating, blackRatingAfter: rating.blackRating, alreadyApplied: Boolean(existing) };
  }
}
