const SOCKET_URL = "wss://zaply-access.suhang-moa-2026.workers.dev/v1/chess/multiplayer";

export class ChessMultiplayerClient extends EventTarget {
  constructor({ WebSocketClass = WebSocket, getSession } = {}) {
    super(); this.WebSocketClass = WebSocketClass; this.getSession = getSession; this.socket = null; this.session = null; this.sequence = 0; this.action = "queue"; this.matchId = null; this.closed = true; this.reconnectAttempts = 0; this.reconnectTimer = null;
  }
  async connect(action = "queue", matchId = null) { this.close(); this.closed = false; this.action = action; this.matchId = matchId; this.reconnectAttempts = 0; await this.open(); }
  async open() {
    const socket = new this.WebSocketClass(SOCKET_URL); this.socket = socket;
    socket.addEventListener("message", (event) => { try { const message = JSON.parse(event.data); if (message.type === "MATCH_FOUND") this.matchId = message.payload.matchId; if (message.type === "GAME_OVER") this.matchId = null; this.dispatchEvent(new CustomEvent(message.type, { detail: message.payload || {} })); } catch {} });
    socket.addEventListener("close", () => {
      if (this.socket !== socket || this.closed) return; this.dispatchEvent(new CustomEvent("RECONNECTING"));
      if (this.reconnectAttempts < 8) { this.reconnectAttempts += 1; this.action = this.matchId ? "reconnect" : "queue"; this.reconnectTimer = setTimeout(() => this.open().catch(() => {}), Math.min(1800, 250 * this.reconnectAttempts)); }
    });
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    if (!this.session || this.session.expiresAt <= Math.floor(Date.now() / 1000) + 5) this.session = await this.getSession();
    socket.send(JSON.stringify({ type: "AUTH", payload: { token: this.session.token, action: this.action, matchId: this.matchId } })); this.reconnectAttempts = 0;
  }
  send(type, payload = {}) { if (this.socket?.readyState === this.WebSocketClass.OPEN) this.socket.send(JSON.stringify({ type, sequence: ++this.sequence, timestamp: Date.now(), payload })); }
  ready(matchId = this.matchId) { this.send("READY", { matchId }); }
  move(matchId, move) { this.send("MOVE", { matchId, ...move }); }
  resign(matchId = this.matchId) { this.send("RESIGN", { matchId }); }
  offerDraw(matchId = this.matchId) { this.send("DRAW_OFFER", { matchId }); }
  respondDraw(accepted, matchId = this.matchId) { this.send("DRAW_RESPONSE", { matchId, accepted }); }
  ping() { this.send("PING", { sentAt: Date.now() }); }
  close() { this.closed = true; clearTimeout(this.reconnectTimer); if (this.socket?.readyState < 2) this.socket.close(1000, "client-close"); this.socket = null; }
}
