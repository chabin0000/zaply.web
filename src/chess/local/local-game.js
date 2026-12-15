import { ChessClock } from "../core/clock.js";
import { ChessGame } from "../core/game.js";
import { createChessBoard } from "../render/board.js";

export const LOCAL_INITIAL_MS = 600_000;
const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
const clockText = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

export function localSetupMarkup() {
  return `<form class="chess-local-setup"><label>PLAYER 2<input name="player2" maxlength="16" value="PLAYER 2" required></label><label>PLAYER 1<input name="player1" maxlength="16" value="PLAYER 1" required></label><button class="chess-primary" type="submit">START</button></form>`;
}

export function mountLocalGame(root, { onMenu = () => {} } = {}) {
  root.innerHTML = localSetupMarkup();
  let interval = null; let boardController = null; let stopped = false;
  const form = root.querySelector("form");
  const start = (event) => {
    event.preventDefault();
    const data = new FormData(form); const player1 = String(data.get("player1") || "PLAYER 1").slice(0, 16); const player2 = String(data.get("player2") || "PLAYER 2").slice(0, 16);
    const game = new ChessGame(); const clock = new ChessClock({ initialMs: LOCAL_INITIAL_MS }); clock.start("white");
    root.innerHTML = `<section class="chess-match chess-local-match"><div class="chess-player chess-player-top"><strong>${escapeHtml(player2)}</strong><span data-clock="black">10:00</span><button type="button" data-resign="black">RESIGN</button></div><div class="chess-board-host"></div><p class="chess-status" aria-live="polite">WHITE TO MOVE</p><div class="chess-player chess-player-bottom"><strong>${escapeHtml(player1)}</strong><span data-clock="white">10:00</span><button type="button" data-resign="white">RESIGN</button></div><button type="button" class="chess-secondary" data-menu>MENU</button></section>`;
    const status = root.querySelector(".chess-status");
    const finish = (outcome, termination) => {
      if (stopped) return; stopped = true; clock.stop(); clearInterval(interval);
      status.textContent = `${outcome === "draw" ? "DRAW" : `${outcome.toUpperCase()} WINS`} · ${termination.replaceAll("-", " ").toUpperCase()}`;
    };
    const refreshClock = () => {
      const timeout = clock.timeout(); const snapshot = clock.snapshot(); root.querySelector('[data-clock="white"]').textContent = clockText(snapshot.whiteTimeMs); root.querySelector('[data-clock="black"]').textContent = clockText(snapshot.blackTimeMs);
      if (timeout) finish(timeout === "white" ? "black" : "white", "timeout");
    };
    boardController = createChessBoard(root.querySelector(".chess-board-host"), { game, onMove(moveInput) {
      if (stopped) return; const move = game.move(moveInput); if (!move) return;
      boardController.setPosition(game, move); const result = game.result(); if (result) return finish(result.outcome, result.termination);
      clock.switchTurn(game.turn()); status.textContent = `${game.turn().toUpperCase()} TO MOVE`; refreshClock();
    } });
    interval = setInterval(refreshClock, 100); refreshClock();
    root.querySelectorAll("[data-resign]").forEach((button) => button.addEventListener("click", () => finish(button.dataset.resign === "white" ? "black" : "white", "resignation")));
    root.querySelector("[data-menu]").addEventListener("click", onMenu);
  };
  form.addEventListener("submit", start);
  return () => { stopped = true; clearInterval(interval); boardController?.destroy(); form?.removeEventListener("submit", start); };
}
