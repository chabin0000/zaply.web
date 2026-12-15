import { ChessGame } from "../core/game.js";
import { ChessMultiplayerClient } from "../multiplayer/client.js";
import { createChessBoard } from "../render/board.js";
import { createChessApi, ensureChessGuest } from "../services/api.js";
import { readGuestName } from "../../ui/console-state.js";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
const clockText = (ms) => `${Math.floor(Math.max(0, ms) / 60_000)}:${String(Math.floor((Math.max(0, ms) % 60_000) / 1000)).padStart(2, "0")}`;

export function mountOnlineGame(root, { getAccessToken, onMenu = () => {}, onHome } = {}) {
  const api = createChessApi(); let client = null; let boardController = null; let interval = null; let disposed = false; let player = null; let match = null; let game = null; let clocks = null; let inputLocked = false;
  const cleanupMatch = () => { clearInterval(interval); boardController?.destroy(); boardController = null; };

  function landing() {
    root.innerHTML = `<section class="chess-online-landing"><p class="chess-kicker">RATED · 10+0</p><h1>${escapeHtml(player.displayName)}</h1><div class="chess-rating"><span>RATING</span><strong>${player.rating}</strong></div><button type="button" class="chess-primary" data-find>FIND MATCH</button><button type="button" class="chess-secondary" data-menu>MENU</button></section>`;
    root.querySelector("[data-find]").addEventListener("click", queue);
    root.querySelector("[data-menu]").addEventListener("click", onMenu);
  }

  function profileIssue(message) {
    root.innerHTML = '<section class="chess-name-form"><h1>자플 프로필</h1><p class="chess-error" role="status"></p><button class="chess-primary" type="button" data-home>자플 홈</button><button class="chess-secondary" type="button" data-menu>MENU</button></section>';
    root.querySelector(".chess-error").textContent = message;
    root.querySelector("[data-home]").addEventListener("click", onHome || onMenu);
    root.querySelector("[data-menu]").addEventListener("click", onMenu);
  }

  function updateClocks() {
    if (!clocks || !root.querySelector('[data-clock="white"]')) return;
    const elapsed = clocks.active ? performance.now() - clocks.receivedAt : 0;
    const white = clocks.whiteTimeMs - (clocks.active === "white" ? elapsed : 0); const black = clocks.blackTimeMs - (clocks.active === "black" ? elapsed : 0);
    root.querySelector('[data-clock="white"]').textContent = clockText(white); root.querySelector('[data-clock="black"]').textContent = clockText(black);
  }

  function acceptSnapshot(payload) {
    if (payload.fen) game = new ChessGame(payload.fen);
    if (payload.clocks) clocks = { ...payload.clocks, receivedAt: performance.now() };
    updateClocks();
  }

  function renderMatch(payload) {
    cleanupMatch(); match = { ...match, ...payload }; game = new ChessGame(payload.fen); acceptSnapshot(payload);
    const topColor = match.youColor === "white" ? "black" : "white"; const bottomColor = match.youColor;
    const byColor = { white: match.white, black: match.black };
    root.innerHTML = `<section class="chess-match chess-online-match"><div class="chess-player chess-player-top"><strong>${escapeHtml(byColor[topColor].displayName)} <small>${byColor[topColor].rating}</small></strong><span data-clock="${topColor}">10:00</span></div><div class="chess-board-host"></div><p class="chess-status" aria-live="polite">${payload.status === "active" ? `${payload.turn.toUpperCase()} TO MOVE` : "WAITING FOR OPPONENT…"}</p><div class="chess-player chess-player-bottom"><strong>${escapeHtml(byColor[bottomColor].displayName)} <small>${byColor[bottomColor].rating}</small></strong><span data-clock="${bottomColor}">10:00</span></div><div class="chess-actions"><button type="button" data-draw>OFFER DRAW</button><button type="button" data-resign>RESIGN</button></div></section>`;
    boardController = createChessBoard(root.querySelector(".chess-board-host"), { game, orientation: match.youColor, onMove(move) { if (inputLocked || game.turn() !== match.youColor) return; inputLocked = true; client.move(match.matchId, move); } });
    root.querySelector("[data-resign]").addEventListener("click", () => client.resign()); root.querySelector("[data-draw]").addEventListener("click", () => client.offerDraw());
    interval = setInterval(updateClocks, 100); updateClocks();
  }

  function resultScreen(payload) {
    cleanupMatch(); const result = payload.result || {}; const own = match.youColor; const before = result[`${own}RatingBefore`]; const after = result[`${own}RatingAfter`]; const delta = Number.isFinite(before) && Number.isFinite(after) ? after - before : null;
    const title = result.result === "draw" ? "DRAW" : result.result === own ? "VICTORY" : "DEFEAT";
    root.innerHTML = `<section class="chess-result"><h1>${title}</h1><h2>${escapeHtml(String(result.termination || "game over").replaceAll("-", " ").toUpperCase())}</h2>${delta === null ? "" : `<p class="chess-rating-change">${before} → ${after}<strong>${delta >= 0 ? "+" : ""}${delta}</strong></p>`}<button type="button" class="chess-primary" data-again>PLAY AGAIN</button><button type="button" class="chess-secondary" data-menu>MENU</button></section>`;
    root.querySelector("[data-again]").addEventListener("click", queue); root.querySelector("[data-menu]").addEventListener("click", onMenu);
  }

  async function queue() {
    cleanupMatch(); root.innerHTML = `<section class="chess-queue"><div class="chess-spinner"></div><h1>FINDING MATCH</h1><p>Rating과 관계없이 먼저 대기한 상대를 찾습니다.</p><button type="button" class="chess-secondary" data-cancel>CANCEL</button></section>`;
    root.querySelector("[data-cancel]").addEventListener("click", () => { client?.close(); landing(); });
    client?.close(); client = new ChessMultiplayerClient({ getSession: () => api.createSession(getAccessToken()) });
    client.addEventListener("MATCH_FOUND", (event) => { match = event.detail; renderMatch({ ...event.detail, fen: new ChessGame().fen(), clocks: { whiteTimeMs: 600_000, blackTimeMs: 600_000, active: null }, status: "waiting", turn: "white" }); client.ready(event.detail.matchId); });
    client.addEventListener("MATCH_START", (event) => { acceptSnapshot(event.detail); if (match) renderMatch({ ...match, ...event.detail }); });
    client.addEventListener("MOVE_ACCEPTED", (event) => { inputLocked = false; acceptSnapshot(event.detail); const move = event.detail.move ? { from: event.detail.move.slice(0, 2), to: event.detail.move.slice(2, 4) } : null; boardController?.setPosition(game, move); const status = root.querySelector(".chess-status"); if (status) status.textContent = `${event.detail.turn.toUpperCase()} TO MOVE`; });
    client.addEventListener("CLOCK_SYNC", (event) => acceptSnapshot(event.detail));
    client.addEventListener("RECONNECTED", (event) => { match = { ...match, ...event.detail }; renderMatch(match); });
    client.addEventListener("RECONNECTING", () => { const status = root.querySelector(".chess-status"); if (status) status.textContent = "RECONNECTING… CLOCK CONTINUES"; });
    client.addEventListener("DRAW_OFFER", () => client.respondDraw(window.confirm("상대가 무승부를 제안했습니다. 수락할까요?")));
    client.addEventListener("GAME_OVER", (event) => resultScreen(event.detail));
    client.addEventListener("ERROR", (event) => { inputLocked = false; const status = root.querySelector(".chess-status"); if (status) status.textContent = `SERVER · ${event.detail.code || "ERROR"}`; });
    try { await client.connect("queue"); } catch { if (!disposed) { root.querySelector("h1").textContent = "CONNECTION FAILED"; } }
  }

  (async () => {
    root.innerHTML = `<p class="chess-loading">PREPARING CHESS…</p>`;
    try {
      const name = readGuestName(localStorage);
      if (!name) { profileIssue("홈 왼쪽 위 프로필에서 이름을 설정해 주세요."); return; }
      player = (await ensureChessGuest(getAccessToken(), api)).player;
      if (disposed) return;
      if (player.displayName !== name) player = (await api.claimName(name)).player;
      if (!disposed) landing();
    } catch (error) {
      if (disposed) return;
      profileIssue(error.status === 409
        ? "체스에서 이미 사용 중인 이름이에요. 홈 왼쪽 위 프로필에서 다른 이름으로 바꿔 주세요."
        : "온라인 체스를 준비하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  })();
  return () => { disposed = true; cleanupMatch(); client?.close(); };
}
