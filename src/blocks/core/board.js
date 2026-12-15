import { COLS, ROWS } from "./constants.js";
import { getMatrix } from "./pieces.js";

export function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function collides(board, piece) {
  const matrix = getMatrix(piece.type, piece.rotation);
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      if (!matrix[row][col]) continue;
      const x = piece.x + col;
      const y = piece.y + row;
      if (x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x])) return true;
    }
  }
  return false;
}

export function mergePiece(board, piece) {
  const matrix = getMatrix(piece.type, piece.rotation);
  let aboveTop = false;
  matrix.forEach((row, rowIndex) => row.forEach((cell, colIndex) => {
    if (!cell) return;
    const y = piece.y + rowIndex;
    const x = piece.x + colIndex;
    if (y < 0) aboveTop = true;
    else board[y][x] = cell;
  }));
  return { aboveTop };
}

export function clearFullLines(board) {
  const cleared = [];
  const remaining = [];
  board.forEach((row, index) => (row.every(Boolean) ? cleared.push({ index, colors: [...row] }) : remaining.push(row)));
  while (remaining.length < ROWS) remaining.unshift(Array(COLS).fill(null));
  board.splice(0, board.length, ...remaining);
  return cleared;
}

export function ghostY(board, piece) {
  let y = piece.y;
  while (!collides(board, { ...piece, y: y + 1 })) y += 1;
  return y;
}

export function addGarbage(board, lines, holes) {
  for (let index = 0; index < lines; index += 1) {
    board.shift();
    const hole = holes[index] ?? 0;
    board.push(Array.from({ length: COLS }, (_, col) => (col === hole ? null : "G")));
  }
}

