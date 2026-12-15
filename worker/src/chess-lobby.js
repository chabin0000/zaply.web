import { verifyChessSession } from "./chess-credential.js";
import { ChessLobbyState } from "./chess-lobby-state.js";
import { D1ChessRepository } from "./chess-repository.js";

export class ChessLobby {
  constructor(state, env, dependencies = {}) {
    this.state = state; this.env = env;
    this.repository = dependencies.repo || new D1ChessRepository(env.DB);
    this.lobby = new ChessLobbyState({ repository: this.repository, storage: state.storage });
    this.sockets = new Map(); this.socketPlayers = new WeakMap();
    state.blockConcurrencyWhile?.(async () => this.lobby.restore(await state.storage.get("chess-state")));
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket required", { status: 426 });
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair); server.accept();
    server.addEventListener("message", (message) => this.onMessage(server, message));
    server.addEventListener("close", () => this.onClose(server)); server.addEventListener("error", () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async onMessage(socket, event) {
    if (typeof event.data !== "string" || event.data.length > 4096) return this.sendSocket(socket, { type: "ERROR", payload: { code: "message_too_large" } });
    let message;
    try { message = JSON.parse(event.data); } catch { return this.sendSocket(socket, { type: "ERROR", payload: { code: "invalid_json" } }); }
    let guestId = this.socketPlayers.get(socket);
    if (!guestId) {
      if (message.type !== "AUTH" || typeof message.payload?.token !== "string") return this.sendSocket(socket, { type: "ERROR", payload: { code: "session_required" } });
      let session;
      try { session = await verifyChessSession(message.payload.token, this.env.CHESS_GUEST_SECRET); } catch { return this.sendSocket(socket, { type: "ERROR", payload: { code: "invalid_session" } }); }
      const player = await this.repository.getPlayer(session.guestId);
      if (!player?.displayName) return this.sendSocket(socket, { type: "ERROR", payload: { code: "display_name_required" } });
      guestId = session.guestId; this.sockets.get(guestId)?.close(1000, "reconnected");
      this.sockets.set(guestId, socket); this.socketPlayers.set(socket, guestId);
      const action = message.payload.action;
      if (action === "reconnect") await this.dispatch(await this.lobby.reconnect(guestId, message.payload.matchId));
      else if (action === "queue") await this.dispatch(await this.lobby.joinQueue(player));
      else this.sendSocket(socket, { type: "ERROR", payload: { code: "invalid_action" } });
      await this.scheduleAlarm(); return;
    }
    const payload = message.payload || {}; let events = [];
    if (message.type === "READY") events = await this.lobby.ready(guestId, payload.matchId);
    else if (message.type === "MOVE") events = await this.lobby.move(guestId, { ...payload, sequence: message.sequence });
    else if (message.type === "RESIGN") events = await this.lobby.resign(guestId, payload.matchId);
    else if (message.type === "DRAW_OFFER") events = await this.lobby.offerDraw(guestId, payload.matchId);
    else if (message.type === "DRAW_RESPONSE") events = await this.lobby.respondDraw(guestId, payload.matchId, payload.accepted === true);
    else if (message.type === "PING") events = [{ to: guestId, message: { type: "PONG", timestamp: Date.now(), payload: { sentAt: payload.sentAt } } }];
    else if (message.type === "LEAVE") { socket.close(1000, "left"); return; }
    else events = [{ to: guestId, message: { type: "ERROR", timestamp: Date.now(), payload: { code: "unknown_message" } } }];
    await this.dispatch(events); await this.scheduleAlarm();
  }

  async onClose(socket) {
    const guestId = this.socketPlayers.get(socket);
    if (!guestId || this.sockets.get(guestId) !== socket) return;
    this.sockets.delete(guestId); await this.dispatch(await this.lobby.disconnect(guestId)); await this.scheduleAlarm();
  }

  async alarm() { await this.dispatch(await this.lobby.tick()); await this.scheduleAlarm(); }

  async scheduleAlarm() {
    const active = [...this.lobby.matches.values()].some((match) => match.status === "active");
    if (active) await this.state.storage.setAlarm(Date.now() + 1000);
  }

  async dispatch(events) { for (const { to, message } of events || []) this.sendSocket(this.sockets.get(to), message); }
  sendSocket(socket, message) { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); }
}
