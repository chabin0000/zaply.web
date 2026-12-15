const FILES = "abcdefgh";
const PIECES = Object.freeze({ wp: "♙", wn: "♘", wb: "♗", wr: "♖", wq: "♕", wk: "♔", bp: "♟", bn: "♞", bb: "♝", br: "♜", bq: "♛", bk: "♚" });

export function boardMarkup(orientation = "white") {
  const squares = [];
  const ranks = orientation === "black" ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = orientation === "black" ? [...FILES].reverse() : [...FILES];
  for (const rank of ranks) {
    for (const file of files) {
      const square = `${file}${rank}`;
      squares.push(`<button type="button" class="chess-square ${(FILES.indexOf(file) + rank) % 2 === 0 ? "is-light" : "is-dark"}" data-square="${square}" aria-label="${square}"><span class="chess-piece" aria-hidden="true"></span></button>`);
    }
  }
  return `<div class="chess-board" role="grid" aria-label="Chess board" data-orientation="${orientation}">${squares.join("")}</div>`;
}

// 캐슬링은 킹뿐 아니라 룩도 함께 움직여 자연스럽게 보이게 한다.
export function moveAnimationPlan(move) {
  if (!move?.from || !move?.to) return [];
  const plan = [{ from: move.from, to: move.to }];
  const castlingRooks = {
    e1g1: { from: "h1", to: "f1" }, e1c1: { from: "a1", to: "d1" },
    e8g8: { from: "h8", to: "f8" }, e8c8: { from: "a8", to: "d8" },
  };
  const rookMove = castlingRooks[`${move.from}${move.to}`];
  if (rookMove) plan.push(rookMove);
  return plan;
}

export function createChessBoard(element, { game, orientation = "white", onMove = () => {} } = {}) {
  element.innerHTML = boardMarkup(orientation);
  const board = element.querySelector(".chess-board");
  let currentGame = game;
  let selected = null;
  let legal = [];
  let lastMove = null;

  function render() {
    const positions = new Map();
    for (let rankIndex = 0; rankIndex < 8; rankIndex += 1) {
      for (let fileIndex = 0; fileIndex < 8; fileIndex += 1) {
        const piece = currentGame?.board()?.[rankIndex]?.[fileIndex];
        if (piece) positions.set(`${FILES[fileIndex]}${8 - rankIndex}`, piece);
      }
    }
    board.querySelectorAll(".chess-square").forEach((squareElement) => {
      const square = squareElement.dataset.square;
      const piece = positions.get(square);
      const pieceElement = squareElement.querySelector(".chess-piece");
      pieceElement.textContent = piece ? PIECES[`${piece.color}${piece.type}`] : "";
      pieceElement.classList.toggle("is-white-piece", piece?.color === "w");
      pieceElement.classList.toggle("is-black-piece", piece?.color === "b");
      squareElement.classList.toggle("is-selected", square === selected);
      squareElement.classList.toggle("is-legal", legal.some((move) => move.to === square));
      squareElement.classList.toggle("is-last", Boolean(lastMove && [lastMove.from, lastMove.to].includes(square)));
      squareElement.setAttribute("aria-label", `${square}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`);
    });
  }

  function captureMoveAnimation(move) {
    return moveAnimationPlan(move).map(({ from, to }) => {
      const source = board.querySelector(`[data-square="${from}"]`);
      const target = board.querySelector(`[data-square="${to}"]`);
      const piece = source?.querySelector(".chess-piece")?.textContent;
      if (!source || !target || !piece) return null;
      return {
        piece, pieceClass: source.querySelector(".chess-piece")?.className || "chess-piece",
        left: source.offsetLeft,
        top: source.offsetTop,
        width: source.offsetWidth,
        height: source.offsetHeight,
        x: target.offsetLeft - source.offsetLeft,
        y: target.offsetTop - source.offsetTop,
        target,
      };
    }).filter(Boolean);
  }

  function playMoveAnimation(motions) {
    motions.forEach(({ piece, pieceClass, left, top, width, height, x, y, target }) => {
      const ghost = document.createElement("span");
      ghost.className = `${pieceClass} chess-piece-motion`;
      ghost.textContent = piece;
      ghost.style.left = `${left}px`; ghost.style.top = `${top}px`;
      ghost.style.width = `${width}px`; ghost.style.height = `${height}px`;
      ghost.style.setProperty("--move-x", `${x}px`); ghost.style.setProperty("--move-y", `${y}px`);
      board.append(ghost);
      requestAnimationFrame(() => ghost.classList.add("is-moving"));
      ghost.addEventListener("animationend", () => ghost.remove(), { once: true });
      target.classList.add("is-arriving");
      window.setTimeout(() => target.classList.remove("is-arriving"), 230);
    });
  }

  function choosePromotion(from, to) {
    const chooser = document.createElement("div");
    chooser.className = "promotion-chooser";
    chooser.setAttribute("role", "dialog"); chooser.setAttribute("aria-label", "Choose promotion piece");
    chooser.innerHTML = ["q", "r", "b", "n"].map((piece) => `<button type="button" data-promotion="${piece}">${piece.toUpperCase()}</button>`).join("");
    chooser.addEventListener("click", (event) => {
      const promotion = event.target.closest("[data-promotion]")?.dataset.promotion;
      if (!promotion) return;
      chooser.remove(); selected = null; legal = []; onMove({ from, to, promotion }); render();
    });
    element.append(chooser);
  }

  function click(event) {
    const target = event.target.closest("[data-square]"); if (!target || !currentGame) return;
    const square = target.dataset.square;
    const destination = legal.find((move) => move.to === square);
    if (selected && destination) {
      const from = selected; const promotions = legal.filter((move) => move.to === square && move.promotion);
      if (promotions.length) choosePromotion(from, square); else { selected = null; legal = []; onMove({ from, to: square }); render(); }
      return;
    }
    const moves = currentGame.legalMoves(square);
    selected = moves.length ? square : null; legal = moves; render();
  }

  board.addEventListener("click", click); render();
  return {
    setPosition(nextGame, move = null) {
      const motions = move ? captureMoveAnimation(move) : [];
      currentGame = nextGame; lastMove = move; selected = null; legal = []; render();
      if (motions.length) playMoveAnimation(motions);
    },
    destroy() { board.removeEventListener("click", click); element.innerHTML = ""; },
  };
}
