const ROOM_CODE = /^\d{6}$/;
const PEER_ID = /^[a-f0-9-]{36}$/i;
const SIGNAL_TYPES = new Set(["HOST", "JOIN", "OFFER", "ANSWER", "ICE", "ERROR", "HOST_LEFT"]);

export function isValidGunMayhemSignal(value) {
  return Boolean(value && SIGNAL_TYPES.has(value.type) && (!value.target || PEER_ID.test(value.target)));
}

/** 방 코드별 WebRTC offer/answer/ICE만 중계한다. 게임 입력과 영상은 브라우저끼리 직접 전송한다. */
export class GunMayhemLobby {
  constructor() {
    this.rooms = new Map();
  }

  fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket required", { status: 426 });
    const url = new URL(request.url);
    const roomCode = url.searchParams.get("roomCode") || "";
    const peerId = url.searchParams.get("peerId") || "";
    if (!ROOM_CODE.test(roomCode) || !PEER_ID.test(peerId)) return new Response("Invalid room", { status: 400 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const session = { peerId, roomCode, role: null, socket: server };
    server.addEventListener("message", (event) => this.onMessage(session, event.data));
    server.addEventListener("close", () => this.remove(session));
    server.addEventListener("error", () => this.remove(session));
    return new Response(null, { status: 101, webSocket: client });
  }

  send(socket, body) {
    try { socket.send(JSON.stringify({ source: "zaply-gun-mayhem-online-v1", ...body })); } catch { /* 이미 닫힌 소켓 */ }
  }

  room(roomCode) {
    if (!this.rooms.has(roomCode)) this.rooms.set(roomCode, new Map());
    return this.rooms.get(roomCode);
  }

  remove(session) {
    const room = this.rooms.get(session.roomCode);
    if (!room) return;
    room.delete(session.peerId);
    for (const other of room.values()) this.send(other.socket, { type: session.role === "host" ? "HOST_LEFT" : "PEER_LEFT", sender: session.peerId });
    if (!room.size) this.rooms.delete(session.roomCode);
  }

  onMessage(session, raw) {
    let message;
    try { message = JSON.parse(raw); } catch { return; }
    if (!isValidGunMayhemSignal(message)) return;
    const room = this.room(session.roomCode);
    if (message.type === "HOST") {
      const existingHost = [...room.values()].find((candidate) => candidate.role === "host");
      if (existingHost && existingHost.peerId !== session.peerId) return this.send(session.socket, { type: "ROOM_FULL" });
      session.role = "host"; room.set(session.peerId, session); return;
    }
    if (message.type === "JOIN") {
      const host = [...room.values()].find((candidate) => candidate.role === "host");
      if (!host) return this.send(session.socket, { type: "NO_HOST" });
      if ([...room.values()].some((candidate) => candidate.role === "remote" && candidate.peerId !== session.peerId)) return this.send(session.socket, { type: "ROOM_FULL" });
      session.role = "remote"; room.set(session.peerId, session); return this.send(host.socket, { type: "JOIN", sender: session.peerId });
    }
    if (!session.role) return;
    const target = message.target ? room.get(message.target) : [...room.values()].find((candidate) => candidate.peerId !== session.peerId);
    if (target) this.send(target.socket, { ...message, sender: session.peerId });
  }
}
