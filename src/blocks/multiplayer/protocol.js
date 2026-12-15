export const EVENT_TYPES = Object.freeze([
  "JOIN_QUEUE", "MATCH_FOUND", "ROOM_CREATED", "ROOM_JOINED", "READY", "MATCH_START",
  "BOARD_SNAPSHOT", "ATTACK", "GARBAGE", "KO", "RESULT", "REMATCH", "REMATCH_WAITING", "LEAVE", "PING", "PONG", "RECONNECTING", "RECONNECTED", "OPPONENT_RECONNECTED",
]);

export function createMessage(type, payload = {}, { matchId = null, seq = 0, timestamp = Date.now() } = {}) {
  if (!EVENT_TYPES.includes(type)) throw new Error("unknown_protocol_event");
  return { type, matchId, seq, timestamp, payload };
}

export function acceptSequence(lastSequence, message) {
  return Number.isInteger(message?.seq) && message.seq > lastSequence;
}

export function publicPlayer(player) {
  return { displayName: player.displayName };
}
