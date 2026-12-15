import { Chess } from "chess.js";

export function normalizeTermination(chess) {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    return { outcome: chess.turn() === "w" ? "black" : "white", termination: "checkmate" };
  }
  if (chess.isStalemate()) return { outcome: "draw", termination: "stalemate" };
  if (chess.isThreefoldRepetition()) return { outcome: "draw", termination: "threefold-repetition" };
  if (chess.isInsufficientMaterial()) return { outcome: "draw", termination: "insufficient-material" };
  if (chess.isDrawByFiftyMoves()) return { outcome: "draw", termination: "fifty-move" };
  return { outcome: "draw", termination: "draw" };
}

export function uciMove(move) {
  return move ? `${move.from}${move.to}${move.promotion || ""}` : null;
}

export function squareColor(index) {
  const rank = Math.floor(index / 8);
  const file = index % 8;
  return (rank + file) % 2 === 0 ? "light" : "dark";
}

export class ChessGame {
  constructor(fen) {
    this.chess = fen ? new Chess(fen) : new Chess();
  }

  fen() { return this.chess.fen(); }
  turn() { return this.chess.turn() === "w" ? "white" : "black"; }
  board() { return this.chess.board(); }
  history(options = {}) { return this.chess.history(options); }
  undo() { return this.chess.undo(); }
  isCheck() { return this.chess.inCheck(); }
  result() { return normalizeTermination(this.chess); }

  legalMoves(square) {
    try {
      return this.chess.moves({ ...(square ? { square } : {}), verbose: true });
    } catch {
      return [];
    }
  }

  move(move) {
    try {
      return this.chess.move(move);
    } catch {
      return null;
    }
  }

  moveSan(san) {
    try {
      return this.chess.move(san);
    } catch {
      return null;
    }
  }
}
