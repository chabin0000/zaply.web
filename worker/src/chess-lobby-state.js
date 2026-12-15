import { ChessGame, uciMove } from "../../src/chess/core/game.js";
import { ChessClock } from "../../src/chess/core/clock.js";

const INITIAL_MS = 600_000;
const RECONNECT_GRACE_MS = 15_000;
const event = (to, type, payload = {}) => ({ to, message: { type, timestamp: Date.now(), payload } });
const safePlayer = (player) => ({ displayName: player.displayName, rating: player.rating });

export class ChessLobbyState {
  constructor({ id = "global", random = Math.random, now = () => Date.now(), repository = null, storage = null } = {}) {
    this.id = id;
    this.random = random;
    this.now = now;
    this.repository = repository;
    this.storage = storage;
    this.queue = [];
    this.players = new Map();
    this.matches = new Map();
    this.playerMatch = new Map();
  }

  async persist() {
    if (!this.storage?.put) return;
    const matches = [...this.matches.values()].map((match) => ({
      matchId: match.matchId, white: match.white, black: match.black, fen: match.game.fen(), history: match.game.history(),
      status: match.status, result: match.result, startedAt: match.startedAt, ready: [...match.ready], sequences: Object.fromEntries(match.sequences),
      disconnected: Object.fromEntries(match.disconnected), clocks: match.clock.snapshot(),
    }));
    await this.storage.put("chess-state", { savedAt: this.now(), queue: this.queue, players: [...this.players], matches });
  }

  restore(data) {
    if (!data) return;
    this.queue = Array.isArray(data.queue) ? data.queue : [];
    this.players = new Map(data.players || []);
    for (const saved of data.matches || []) {
      const game = new ChessGame();
      for (const san of saved.history || []) game.moveSan(san);
      const clock = new ChessClock({ initialMs: INITIAL_MS, now: this.now });
      clock.times.white = saved.clocks.whiteTimeMs; clock.times.black = saved.clocks.blackTimeMs;
      clock.active = saved.clocks.active; clock.running = saved.clocks.running; clock.lastAt = data.savedAt ?? this.now();
      const match = { ...saved, game, clock, ready: new Set(saved.ready || []), sequences: new Map(Object.entries(saved.sequences || {})), disconnected: new Map(Object.entries(saved.disconnected || {})), drawOfferBy: null };
      this.matches.set(match.matchId, match); this.playerMatch.set(match.white, match.matchId); this.playerMatch.set(match.black, match.matchId);
    }
  }

  matchFor(guestId) {
    const matchId = this.playerMatch.get(guestId);
    return matchId ? this.matches.get(matchId) || null : null;
  }

  async joinQueue(player) {
    if (!player?.guestId || !player.displayName || this.playerMatch.has(player.guestId) || this.queue.includes(player.guestId)) return [];
    this.players.set(player.guestId, { ...player });
    const opponentId = this.queue.find((queuedId) => queuedId !== player.guestId && !this.playerMatch.has(queuedId));
    if (!opponentId) { this.queue.push(player.guestId); await this.persist(); return []; }
    this.queue = this.queue.filter((queuedId) => queuedId !== opponentId);
    const firstIsWhite = this.random() < 0.5;
    const white = firstIsWhite ? opponentId : player.guestId;
    const black = firstIsWhite ? player.guestId : opponentId;
    const matchId = crypto.randomUUID();
    const match = {
      matchId, white, black, game: new ChessGame(), clock: new ChessClock({ initialMs: INITIAL_MS, now: this.now }),
      status: "waiting", result: null, startedAt: null, ready: new Set(), sequences: new Map([[white, 0], [black, 0]]),
      disconnected: new Map(), drawOfferBy: null,
    };
    this.matches.set(matchId, match); this.playerMatch.set(white, matchId); this.playerMatch.set(black, matchId);
    await this.persist();
    return [white, black].map((to) => event(to, "MATCH_FOUND", {
      matchId, youColor: to === white ? "white" : "black", white: safePlayer(this.players.get(white)), black: safePlayer(this.players.get(black)), timeControl: "10+0",
    }));
  }

  async ready(guestId, matchId) {
    const match = this.matches.get(matchId);
    if (!match || ![match.white, match.black].includes(guestId) || match.status !== "waiting") return [event(guestId, "ERROR", { code: "invalid_match" })];
    match.ready.add(guestId);
    if (match.ready.size < 2) { await this.persist(); return []; }
    match.status = "active"; match.startedAt = this.now(); match.clock.start("white"); await this.persist();
    return this.broadcast(match, "MATCH_START", this.snapshot(match));
  }

  colorOf(match, guestId) { return match.white === guestId ? "white" : match.black === guestId ? "black" : null; }
  opponentOf(match, guestId) { return match.white === guestId ? match.black : match.white; }
  broadcast(match, type, payload) { return [match.white, match.black].map((to) => event(to, type, payload)); }

  snapshot(match) {
    return {
      matchId: match.matchId, fen: match.game.fen(), turn: match.game.turn(), status: match.status,
      white: safePlayer(this.players.get(match.white)), black: safePlayer(this.players.get(match.black)),
      clocks: match.clock.snapshot(), result: match.result,
    };
  }

  async move(guestId, payload) {
    const match = this.matches.get(payload?.matchId);
    if (!match || ![match.white, match.black].includes(guestId)) return [event(guestId, "ERROR", { code: "invalid_match" })];
    if (match.status !== "active") return [event(guestId, "ERROR", { code: "match_finished" })];
    if (!Number.isInteger(payload.sequence) || payload.sequence <= (match.sequences.get(guestId) || 0)) return [event(guestId, "ERROR", { code: "duplicate_sequence" })];
    const timeoutEvents = await this.checkTimeout(match);
    if (timeoutEvents.length) return timeoutEvents;
    const color = this.colorOf(match, guestId);
    if (match.game.turn() !== color) return [event(guestId, "ERROR", { code: "not_your_turn" })];
    const move = match.game.move({ from: payload.from, to: payload.to, ...(payload.promotion ? { promotion: payload.promotion } : {}) });
    if (!move) return [event(guestId, "ERROR", { code: "illegal_move" })];
    match.sequences.set(guestId, payload.sequence);
    const terminal = match.game.result();
    if (terminal) return this.finish(match, terminal.outcome, terminal.termination, move);
    match.clock.switchTurn(match.game.turn()); await this.persist();
    return this.broadcast(match, "MOVE_ACCEPTED", { matchId: match.matchId, sequence: payload.sequence, move: uciMove(move), san: move.san, fen: match.game.fen(), turn: match.game.turn(), clocks: match.clock.snapshot() });
  }

  async resign(guestId, matchId) {
    const match = this.matches.get(matchId);
    if (!match || match.status !== "active" || !this.colorOf(match, guestId)) return [event(guestId, "ERROR", { code: "invalid_match" })];
    return this.finish(match, this.colorOf(match, guestId) === "white" ? "black" : "white", "resignation");
  }

  async offerDraw(guestId, matchId) {
    const match = this.matches.get(matchId);
    if (!match || match.status !== "active" || !this.colorOf(match, guestId)) return [event(guestId, "ERROR", { code: "invalid_match" })];
    match.drawOfferBy = guestId; await this.persist();
    return [event(this.opponentOf(match, guestId), "DRAW_OFFER", { matchId })];
  }

  async respondDraw(guestId, matchId, accepted) {
    const match = this.matches.get(matchId);
    if (!match || match.status !== "active" || match.drawOfferBy !== this.opponentOf(match, guestId)) return [event(guestId, "ERROR", { code: "invalid_draw_offer" })];
    match.drawOfferBy = null;
    if (accepted) return this.finish(match, "draw", "agreement");
    await this.persist(); return [event(this.opponentOf(match, guestId), "DRAW_DECLINED", { matchId })];
  }

  async disconnect(guestId) {
    const match = this.matchFor(guestId);
    if (!match || match.status !== "active") return [];
    match.disconnected.set(guestId, this.now()); await this.persist();
    return [event(this.opponentOf(match, guestId), "OPPONENT_DISCONNECTED", { matchId: match.matchId, graceMs: RECONNECT_GRACE_MS })];
  }

  async reconnect(guestId, matchId) {
    const match = this.matches.get(matchId);
    if (!match || !this.colorOf(match, guestId)) return [event(guestId, "ERROR", { code: "invalid_match" })];
    match.disconnected.delete(guestId);
    const timeoutEvents = await this.checkTimeout(match);
    if (timeoutEvents.length) return timeoutEvents;
    await this.persist(); return [event(guestId, "RECONNECTED", this.snapshot(match)), event(this.opponentOf(match, guestId), "OPPONENT_RECONNECTED", { matchId })];
  }

  async checkTimeout(match) {
    const timedOut = match.clock.timeout();
    if (!timedOut) return [];
    return this.finish(match, timedOut === "white" ? "black" : "white", "timeout");
  }

  async tick() {
    const events = [];
    for (const match of this.matches.values()) {
      if (match.status !== "active") continue;
      const timeoutEvents = await this.checkTimeout(match); if (timeoutEvents.length) { events.push(...timeoutEvents); continue; }
      for (const [guestId, disconnectedAt] of match.disconnected) {
        if (this.now() - disconnectedAt >= RECONNECT_GRACE_MS) {
          events.push(...await this.finish(match, this.colorOf(match, guestId) === "white" ? "black" : "white", "disconnect")); break;
        }
      }
    }
    return events;
  }

  async finish(match, result, termination, lastMove = null) {
    if (match.status === "finished") return [];
    match.status = "finished"; match.clock.stop();
    const summary = { result, termination };
    if (this.repository?.applyRatedResult) Object.assign(summary, await this.repository.applyRatedResult({ matchId: match.matchId, whiteGuestId: match.white, blackGuestId: match.black, result, termination, startedAt: match.startedAt, endedAt: this.now() }));
    match.result = summary; await this.persist();
    return this.broadcast(match, "GAME_OVER", { ...this.snapshot(match), lastMove: uciMove(lastMove), result: summary });
  }
}
