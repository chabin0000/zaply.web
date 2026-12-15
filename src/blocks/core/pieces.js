const SPAWN = {
  I: [[0, 0, 0, 0], ["I", "I", "I", "I"], [0, 0, 0, 0], [0, 0, 0, 0]],
  J: [["J", 0, 0], ["J", "J", "J"], [0, 0, 0]],
  L: [[0, 0, "L"], ["L", "L", "L"], [0, 0, 0]],
  O: [["O", "O"], ["O", "O"]],
  S: [[0, "S", "S"], ["S", "S", 0], [0, 0, 0]],
  T: [[0, "T", 0], ["T", "T", "T"], [0, 0, 0]],
  Z: [["Z", "Z", 0], [0, "Z", "Z"], [0, 0, 0]],
};

function rotateClockwise(matrix) {
  const size = matrix.length;
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => matrix[size - 1 - col][row]));
}

const ROTATIONS = Object.fromEntries(Object.entries(SPAWN).map(([type, matrix]) => {
  if (type === "O") return [type, [matrix, matrix, matrix, matrix]];
  const states = [matrix];
  for (let index = 1; index < 4; index += 1) states.push(rotateClockwise(states[index - 1]));
  return [type, states];
}));

export function getMatrix(type, rotation = 0) {
  return ROTATIONS[type][((rotation % 4) + 4) % 4];
}

export function spawnPiece(type) {
  const width = getMatrix(type, 0)[0].length;
  return { type, rotation: 0, x: Math.floor((10 - width) / 2), y: type === "I" ? -1 : 0 };
}

