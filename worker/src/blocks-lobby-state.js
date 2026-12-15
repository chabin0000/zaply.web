function event(to, type, payload = {}) { return { to, message: { type, timestamp: Date.now(), payload } }; }
function publicOpponent(player) { return { displayName: player.displayName }; }

export class BlocksLobbyState {
  constructor({ id = () => crypto.randomUUID(), seed = () => crypto.randomUUID(), roomCode = () => Math.random().toString(36).slice(2, 8).toUpperCase() } = {}) {
    this.makeId = id; this.makeSeed = seed; this.makeRoomCode = roomCode;
    this.players = new Map(); this.queue = []; this.rooms = new Map(); this.matches = new Map(); this.playerMatch = new Map(); this.lastSequence = new Map();
  }
  remember(player) { this.players.set(player.id, { id: player.id, displayName: player.displayName }); }
  joinQueue(player, stake = 0) {
    this.remember(player);
    this.leaveQueue(player.id);
    const index = this.queue.findIndex(entry => entry.stake === stake);
    if (index < 0) { this.queue.push({ id: player.id, stake }); return []; }
    const [opponent] = this.queue.splice(index, 1);
    return this.createMatch(opponent.id, player.id, null, "MATCH_FOUND", stake);
  }
  leaveQueue(playerId) { this.queue = this.queue.filter(entry => entry.id !== playerId); }
  createRoom(player, stake = 0) {
    this.leaveQueue(player.id);
    this.remember(player); let code = this.makeRoomCode(); while (this.rooms.has(code)) code = this.makeRoomCode();
    this.rooms.set(code, { code, players: [player.id], ready: new Set(), matchId: null, stake });
    return [event(player.id, "ROOM_CREATED", { roomCode: code, stake, players: [{ displayName: player.displayName }] })];
  }
  joinRoom(player, code) {
    this.remember(player); const room = this.rooms.get(String(code).toUpperCase());
    if (!room) return [event(player.id, "ERROR", { error: "room_not_found" })];
    this.leaveQueue(player.id);
    if (room.players.length >= 2 && !room.players.includes(player.id)) return [event(player.id, "ERROR", { error: "room_full" })];
    if (!room.players.includes(player.id)) room.players.push(player.id);
    if (room.players.length === 2 && !room.matchId) { const matchEvents = this.createMatch(room.players[0], room.players[1], room.code, "ROOM_JOINED", room.stake); room.matchId = this.playerMatch.get(player.id); return matchEvents; }
    return room.players.map((id) => event(id, "ROOM_JOINED", { roomCode: room.code, players: room.players.map((playerId) => publicOpponent(this.players.get(playerId))) }));
  }
  createMatch(leftId, rightId, roomCode, type, stake = 0) {
    const matchId = this.makeId(); const seed = this.makeSeed(); const match = { id: matchId, seed, roomCode, stake, players: [leftId, rightId], ready: new Set(), rematchReady: new Set(), incoming: new Map([[leftId, 0], [rightId, 0]]), finished: false, startedAt: null };
    this.matches.set(matchId, match); this.playerMatch.set(leftId, matchId); this.playerMatch.set(rightId, matchId);
    return match.players.map((id) => event(id, type, { matchId, seed, roomCode, stake, opponent: publicOpponent(this.players.get(match.players.find((other) => other !== id))) }));
  }
  ready(playerId) {
    const match = this.matchFor(playerId); if (!match || match.finished || match.startedAt) return [];
    match.ready.add(playerId); const events = [event(playerId, "READY", { ready: true })];
    if (match.ready.size === 2) { const countdownMs = 1200; match.startedAt = Date.now() + countdownMs; events.push(...match.players.map((id) => event(id, "MATCH_START", { matchId: match.id, seed: match.seed, startsAt: match.startedAt, countdownMs, stake: match.stake }))); }
    return events;
  }
  validSequence(playerId, seq) { const key = `${this.playerMatch.get(playerId)}:${playerId}`; const previous = this.lastSequence.get(key) || 0; if (!Number.isInteger(seq) || seq <= previous) return false; this.lastSequence.set(key, seq); return true; }
  attack(playerId, { seq, amount }) {
    const match = this.matchFor(playerId); if (!match || match.finished || !this.validSequence(playerId, seq) || !Number.isInteger(amount) || amount < 0 || amount > 20) return [];
    const ownIncoming = match.incoming.get(playerId) || 0; const cancelled = Math.min(ownIncoming, amount); const remainingIncoming = ownIncoming - cancelled; const outgoing = amount - cancelled; match.incoming.set(playerId, remainingIncoming);
    const events = [event(playerId, "GARBAGE", { incoming: remainingIncoming, cancelled })];
    if (outgoing) { const opponent = match.players.find((id) => id !== playerId); const next = (match.incoming.get(opponent) || 0) + outgoing; match.incoming.set(opponent, next); events.push(event(opponent, "GARBAGE", { incoming: next, amount: outgoing, from: this.players.get(playerId).displayName })); }
    return events;
  }
  snapshot(playerId, { seq, board, stats }) { const match = this.matchFor(playerId); if (!match || !this.validSequence(playerId, seq)) return []; const opponent = match.players.find((id) => id !== playerId); return [event(opponent, "BOARD_SNAPSHOT", { board, stats, displayName: this.players.get(playerId).displayName })]; }
  ko(playerId, { seq, stats = {} }) {
    const match = this.matchFor(playerId); if (!match || match.finished || !this.validSequence(playerId, seq)) return [];
    match.finished = true; const winner = match.players.find((id) => id !== playerId); const durationMs = Math.max(0, Date.now() - (match.startedAt || Date.now()));
    return [event(playerId, "RESULT", { outcome: "DEFEAT", opponent: publicOpponent(this.players.get(winner)), durationMs, stats }), event(winner, "RESULT", { outcome: "VICTORY", opponent: publicOpponent(this.players.get(playerId)), durationMs })];
  }
  rematch(playerId) {
    const match = this.matchFor(playerId); if (!match?.finished || match.stake) return [];
    match.rematchReady.add(playerId); if (match.rematchReady.size < 2) return [event(playerId, "REMATCH_WAITING")];
    match.finished = false; match.ready.clear(); match.rematchReady.clear(); match.seed = this.makeSeed(); match.startedAt = null; match.incoming.set(match.players[0], 0); match.incoming.set(match.players[1], 0);
    return match.players.map((id) => event(id, "REMATCH", { matchId: match.id, seed: match.seed }));
  }
  disconnect(playerId) { const match = this.matchFor(playerId); if (!match || match.finished) return []; const opponent = match.players.find((id) => id !== playerId); return [event(opponent, "RECONNECTING", { opponent: publicOpponent(this.players.get(playerId)) })]; }
  reconnect(playerId) { const match = this.matchFor(playerId); if (!match || match.finished) return []; const opponent = match.players.find((id) => id !== playerId); return [event(playerId, "RECONNECTED", { matchId: match.id, seed: match.seed, opponent: publicOpponent(this.players.get(opponent)) }), event(opponent, "OPPONENT_RECONNECTED", { opponent: publicOpponent(this.players.get(playerId)) })]; }
  forfeit(playerId) {
    const match = this.matchFor(playerId); if (!match || match.finished) return [];
    match.finished = true; const winner = match.players.find((id) => id !== playerId); const durationMs = Math.max(0, Date.now() - (match.startedAt || Date.now()));
    return [event(playerId, "RESULT", { outcome: "DEFEAT", reason: "disconnect", opponent: publicOpponent(this.players.get(winner)), durationMs }), event(winner, "RESULT", { outcome: "VICTORY", reason: "disconnect", opponent: publicOpponent(this.players.get(playerId)), durationMs })];
  }
  matchFor(playerId) { return this.matches.get(this.playerMatch.get(playerId)); }
}
