import { StockfishClient } from "./ai/stockfish-client.js";
import { ChessGame } from "./core/game.js";
import { mountLocalGame } from "./local/local-game.js";
import { createChessBoard } from "./render/board.js";
import { mountOnlineGame } from "./online/online-game.js";
import { createChessApi } from "./services/api.js";
import { assetUrl } from "../services/assets.js";

const AI_ELO_DEFAULT = 1600;

export function chessMenuMarkup({ rating = 1000 } = {}) {
  return `<section class="chess-menu"><p class="chess-kicker">ZAPLY ORIGINAL</p><h1>CHESS</h1><div class="chess-rating"><span>RATING</span><strong>${rating}</strong></div><button type="button" class="chess-primary chess-online-button" data-mode="online"><strong>PLAY ONLINE</strong><span>10 MIN</span></button><button type="button" class="chess-secondary" data-mode="local">LOCAL 1V1</button><div class="chess-ai-menu"><h2>VS AI</h2><label>AI RATING <output data-ai-elo-value>${AI_ELO_DEFAULT}</output><input type="range" min="100" max="2800" step="20" value="${AI_ELO_DEFAULT}" data-ai-elo aria-label="AI rating"></label><button type="button" data-ai-start>PLAY AI</button></div><button type="button" class="chess-link-button" data-mode="leaderboard">LEADERBOARD</button></section>`;
}

function mountAiGame(root, elo, onMenu) {
  const game = new ChessGame(); const engine = new StockfishClient(); let stopped = false; let boardController;
  root.innerHTML = `<section class="chess-match chess-ai-match"><div class="chess-player chess-player-top"><strong>STOCKFISH · ${elo} ELO</strong></div><div class="chess-board-host"></div><p class="chess-status" aria-live="polite">YOUR MOVE · WHITE</p><div class="chess-player chess-player-bottom"><strong>YOU · WHITE</strong></div><button type="button" class="chess-secondary" data-menu>MENU</button></section>`;
  const status = root.querySelector(".chess-status");
  const finish = (result) => { stopped = true; status.textContent = `${result.outcome === "draw" ? "DRAW" : `${result.outcome.toUpperCase()} WINS`} · ${result.termination.replaceAll("-", " ").toUpperCase()}`; };
  const requestAiMove = async () => {
    status.textContent = `${elo} ELO IS THINKING…`;
    try {
      const input = await engine.chooseMove(game.fen(), elo); if (stopped) return;
      const move = game.move(input); if (!move) throw new Error("invalid_engine_move");
      boardController.setPosition(game, move); const result = game.result(); if (result) finish(result); else status.textContent = "YOUR MOVE · WHITE";
    } catch (error) { if (!stopped && !String(error).includes("stopped")) status.textContent = "ENGINE ERROR · RETURN TO MENU"; }
  };
  boardController = createChessBoard(root.querySelector(".chess-board-host"), { game, onMove(input) {
    if (stopped || game.turn() !== "white") return; const move = game.move(input); if (!move) return;
    boardController.setPosition(game, move); const result = game.result(); if (result) finish(result); else requestAiMove();
  } });
  root.querySelector("[data-menu]").addEventListener("click", onMenu);
  return () => { stopped = true; engine.terminate(); boardController.destroy(); };
}

export function mountChessPage(root, context = {}) {
  let modeCleanup = null; let disposed = false;
  const api = createChessApi();
  const link = document.createElement("link"); link.rel = "stylesheet"; link.href = assetUrl("/chess.css"); link.dataset.chessStyle = "true"; document.head.append(link);
  const showMenu = () => {
    modeCleanup?.(); modeCleanup = null; if (disposed) return;
    root.innerHTML = chessMenuMarkup({ rating: context.rating || 1000 });
    root.querySelector('[data-mode="local"]').addEventListener("click", () => { modeCleanup = mountLocalGame(root, { onMenu: showMenu }); });
    const eloInput = root.querySelector("[data-ai-elo]"); const eloValue = root.querySelector("[data-ai-elo-value]");
    eloInput.addEventListener("input", () => { eloValue.textContent = eloInput.value; });
    root.querySelector("[data-ai-start]").addEventListener("click", () => { modeCleanup = mountAiGame(root, Number(eloInput.value), showMenu); });
    root.querySelector('[data-mode="leaderboard"]').addEventListener("click", () => context.navigate?.("/rankings?game=chess&ranking=chess-rating"));
    root.querySelector('[data-mode="online"]').addEventListener("click", () => { modeCleanup = mountOnlineGame(root, { getAccessToken: context.getAccessToken, onMenu: showMenu, onHome: () => context.navigate?.("/") }); });
    if (api.stored()?.credential) api.loadPlayer().then(({ player }) => { const value = root.querySelector(".chess-menu .chess-rating strong"); if (value && player?.rating) value.textContent = String(player.rating); }).catch(() => {});
  };
  showMenu();
  return () => { disposed = true; modeCleanup?.(); link.remove(); root.innerHTML = ""; };
}
