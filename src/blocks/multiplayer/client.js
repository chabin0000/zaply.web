const SOCKET_URL = "wss://zaply-access.suhang-moa-2026.workers.dev/v1/blocks/multiplayer";

export function buildAnonymousAuthMessage(session, displayName, action, roomCode = null) {
  return { type: "AUTH", payload: { token: session.token, displayName, action, roomCode } };
}

// 기기 시계가 달라도 서버가 보낸 상대 대기 시간을 그대로 사용한다.
export function matchStartDelayMs({ countdownMs, startsAt } = {}, now = Date.now()) {
  if (Number.isFinite(countdownMs)) return Math.max(0, Math.min(5000, countdownMs));
  return Math.max(0, Number(startsAt) - now || 0);
}

export class BlocksMultiplayerClient extends EventTarget {
  constructor({ getSession }) { super(); this.getSession = getSession; this.session = null; this.displayName = ""; this.seq = 0; this.socket = null; this.reconnectTimer = null; this.reconnectAttempts = 0; this.manuallyClosed = true; this.action = null; this.roomCode = null; }
  async connect(action, roomCode = null, displayName = "", stake = 0) {
    this.stake = stake;
    this.close(); this.manuallyClosed = false; this.action = action; this.roomCode = roomCode; this.displayName = displayName; this.reconnectAttempts = 0; await this.openSocket();
  }
  async openSocket() {
    const socket = new WebSocket(SOCKET_URL); this.socket = socket;
    socket.addEventListener("message", (event) => {
      if (this.socket !== socket) return;
      try {
        const message = JSON.parse(event.data);
        this.dispatchEvent(new CustomEvent(message.type, { detail: message.payload || {} }));
      } catch {}
    });
    socket.addEventListener("close", () => {
      if (this.socket !== socket) return;
      this.dispatchEvent(new CustomEvent("DISCONNECTED"));
      if (!this.manuallyClosed && this.reconnectAttempts < 5) { this.reconnectAttempts += 1; this.reconnectTimer = setTimeout(() => this.openSocket().catch(() => {}), Math.min(3000, 500 * this.reconnectAttempts)); }
    });
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
      socket.addEventListener("close", reject, { once: true });
    });
    if (!this.session || this.session.expiresAt <= Math.floor(Date.now() / 1000) + 5) this.session = await this.getSession();
    if (this.socket !== socket || socket.readyState !== WebSocket.OPEN) return;
    const auth = buildAnonymousAuthMessage(this.session, this.displayName, this.action, this.roomCode);
    auth.payload.stake = this.stake;
    socket.send(JSON.stringify(auth)); this.reconnectAttempts = 0;
  }
  send(type, payload = {}) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type, seq: ++this.seq, timestamp: Date.now(), payload })); }
  ready(stake = 0) { this.send("READY", { stake }); }
  attack(amount) { this.send("ATTACK", { amount }); }
  snapshot(board, stats) { this.send("BOARD_SNAPSHOT", { board, stats }); }
  ko(stats) { this.send("KO", { stats }); }
  rematch() { this.send("REMATCH"); }
  ping() { this.send("PING", { sentAt: Date.now() }); }
  close() { this.manuallyClosed = true; clearTimeout(this.reconnectTimer); if (this.socket && this.socket.readyState < 2) this.socket.close(1000, "client-close"); this.socket = null; }
}
