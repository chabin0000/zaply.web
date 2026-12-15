import { createSeededRandom } from "../core/randomizer.js";

export function cancelIncoming({ incoming, attack }) {
  const cancelled = Math.min(incoming, attack);
  return { incoming: incoming - cancelled, outgoing: attack - cancelled };
}

export function createGarbageHoles(seed, count) {
  const random = createSeededRandom(`garbage:${seed}`);
  const holes = [];
  let previous = -1;
  for (let index = 0; index < count; index += 1) {
    let hole = Math.floor(random() * 10);
    if (hole === previous && random() > 0.65) hole = (hole + 1 + Math.floor(random() * 9)) % 10;
    holes.push(hole);
    previous = hole;
  }
  return holes;
}

