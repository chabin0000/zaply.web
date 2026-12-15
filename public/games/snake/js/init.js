// Reserve room for the on-screen gamepad (visible on touch devices only) so
// the board ends above it instead of underneath it. When the gamepad is
// hidden (desktop), offsetHeight is 0 and no space is reserved.
const gamepad = document.getElementById("snake-gamepad");
const gamepadOffset =
  gamepad && gamepad.offsetHeight
    ? Math.round(window.innerHeight - gamepad.getBoundingClientRect().top)
    : 0;

let zaplySnakeLength = 1;
document.addEventListener("keydown", (event) => {
  const direction = { ArrowUp: "UP", ArrowRight: "RIGHT", ArrowDown: "DOWN", ArrowLeft: "LEFT" }[event.key];
  if (direction) window.zaplyRun?.action(direction);
});

const mySnakeBoard = new SNAKE.Board({
  boardContainer: "game-area",
  fullScreen: true,
  bottomOffset: gamepadOffset,
  premoveOnPause: false,
  onLengthUpdate: (length) => {
    zaplySnakeLength = length;
    console.log(`Length: ${length}`);
  },
  onPauseToggle: (isPaused) => {
    console.log(`Is paused: ${isPaused}`);
  },
  onInit: (params) => {
    console.log("init!");
    console.log(params);
  },
  onWin: () => {
    console.log("wn!");
  },
  onDeath: () => {
    window.zaplyRun?.result({ score: Math.max(0, zaplySnakeLength - 1), snakeLength: zaplySnakeLength, victory: false });
    console.log("dead!");
  },
});

// Wire up the on-screen gamepad shown on touch devices (markup in index.html).
document.querySelectorAll("#snake-gamepad button").forEach((btn) => {
  btn.addEventListener("pointerdown", (evt) => {
    evt.preventDefault();
    mySnakeBoard.simulateKeyPress(parseInt(btn.dataset.key, 10));
  });
});
