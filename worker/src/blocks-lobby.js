import { BlocksLobbyState } from "./blocks-lobby-state.js";
import { verifyAnonymousSessionToken } from "./anonymous-session.js";
import { normalizeDisplayName, validateDisplayName } from "./display-name.js";
import { BlocksWagers } from "./blocks-wagers.js";

export class BlocksLobby {
  constructor(state, env) { this.state = state; this.env = env; this.lobby = new BlocksLobbyState(); this.sockets = new Map(); this.socketPlayers = new WeakMap(); this.disconnectTimers = new Map(); }
  async fetch(request) {
    if (new URL(request.url).pathname === "/wallet" && request.method === "POST") {
      const { playerId, earned } = await request.json();
      return Response.json(this.bank.sync(playerId, earned));
    }
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket required", { status: 426 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair); server.accept();
    server.addEventListener("message", (message) => this.onMessage(server, message));
    server.addEventListener("close", () => this.onClose(server));
    server.addEventListener("error", () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }
  get bank() { return this.wagers ??= new BlocksWagers(this.state.storage); }
  async onMessage(socket, event) {
    let message; try { message = JSON.parse(event.data); } catch { return this.sendSocket(socket, { type: "ERROR", payload: { error: "invalid_json" } }); }
    let playerId = this.socketPlayers.get(socket);
    if (!playerId) {
      if (message.type !== "AUTH" || typeof message.payload?.token !== "string") return this.sendSocket(socket, { type: "ERROR", payload: { error: "session_required" } });
      const nameError = validateDisplayName(message.payload.displayName); if (nameError) return this.sendSocket(socket, { type: "ERROR", payload: { error: nameError } });
      let session; try { session = await verifyAnonymousSessionToken(message.payload.token, this.env.SESSION_SECRET); } catch { return this.sendSocket(socket, { type: "ERROR", payload: { error: "invalid_session" } }); }
      playerId = session.playerId; this.sockets.get(playerId)?.close(1000, "reconnected"); clearTimeout(this.disconnectTimers.get(playerId)); this.disconnectTimers.delete(playerId); this.sockets.set(playerId, socket); this.socketPlayers.set(socket, playerId);
      const player = { id: playerId, displayName: normalizeDisplayName(message.payload.displayName) }; const action = message.payload.action;
      this.lobby.remember(player);
      if (this.lobby.matchFor(playerId) && !this.lobby.matchFor(playerId).finished) this.dispatch(this.lobby.reconnect(playerId));
      else if (action === "queue" || action === "create") {
        const stake = message.payload.stake ?? 0;
        if (!Number.isSafeInteger(stake) || stake < 0 || stake > 1_000_000_000) return this.sendSocket(socket, { type: "ERROR", payload: { error: "invalid_stake" } });
        this.dispatch(action === "queue" ? this.lobby.joinQueue(player, stake) : this.lobby.createRoom(player, stake));
      } else if (action === "join") this.dispatch(this.lobby.joinRoom(player, message.payload.roomCode)); else this.sendSocket(socket, { type: "ERROR", payload: { error: "invalid_action" } });
      return;
    }
    const payload = message.payload || {}; let events = [];
    const match = this.lobby.matchFor(playerId);
    if (match?.stake && !match.startedAt && ["ATTACK", "BOARD_SNAPSHOT", "KO"].includes(message.type)) return;
    if (message.type === "READY") {
      if (match?.stake && !match.startedAt && !match.finished) {
        if (payload.stake !== match.stake || !match.players.every(id => this.sockets.has(id))) {
          return this.sendSocket(socket, { type: "ERROR", payload: { error: "stake_consent_required" } });
        }
        const other = match.players.find(id => id !== playerId);
        if (match.ready.has(other)) {
          if (!this.bank.reserve(match.id, match.players, match.stake)) {
            match.finished = true;
            for (const id of match.players) this.sendSocket(this.sockets.get(id), { type: "ERROR", payload: { error: "insufficient_money" } });
            return;
          }
          this.sendWallets(match);
        }
      }
      events = this.lobby.ready(playerId);
    }
    if (message.type === "ATTACK") events = this.lobby.attack(playerId, { ...payload, seq: message.seq });
    if (message.type === "BOARD_SNAPSHOT") events = this.lobby.snapshot(playerId, { ...payload, seq: message.seq });
    if (message.type === "KO") events = this.lobby.ko(playerId, { ...payload, seq: message.seq });
    if (message.type === "REMATCH") events = this.lobby.rematch(playerId);
    if (message.type === "PING") events = [{ to: playerId, message: { type: "PONG", timestamp: Date.now(), payload: { sentAt: payload.sentAt } } }];
    if (message.type === "LEAVE") socket.close(1000, "left");
    this.dispatch(events);
  }
  onClose(socket) { const playerId = this.socketPlayers.get(socket); if (!playerId || this.sockets.get(playerId) !== socket) return; this.sockets.delete(playerId); this.lobby.leaveQueue(playerId); this.dispatch(this.lobby.disconnect(playerId)); clearTimeout(this.disconnectTimers.get(playerId)); this.disconnectTimers.set(playerId, setTimeout(() => { if (!this.sockets.has(playerId)) this.dispatch(this.lobby.forfeit(playerId)); this.disconnectTimers.delete(playerId); }, 15000)); }
  sendWallets(match) {
    for (const id of match.players) this.sendSocket(this.sockets.get(id), { type: "WALLET", payload: this.bank.wallet(id) });
  }
  dispatch(events) {
    const victor = events.find(event => event.message.type === "RESULT" && event.message.payload.outcome === "VICTORY");
    const match = victor && this.lobby.matchFor(victor.to);
    if (match?.stake && match.startedAt) {
      const forfeit = victor.message.payload.reason === "disconnect";
      this.bank.settle(match.id, !forfeit || this.sockets.has(victor.to) ? victor.to : null);
      this.sendWallets(match);
    }
    events.forEach(({ to, message }) => this.sendSocket(this.sockets.get(to), message));
  }
  sendSocket(socket, message) { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); }
}
