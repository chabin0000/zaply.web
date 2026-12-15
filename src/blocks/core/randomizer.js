import { PIECE_TYPES } from "./constants.js";

function seedHash(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRandom(seed) {
  let state = seedHash(seed) || 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export class SevenBag {
  constructor(seed) {
    this.random = createSeededRandom(seed);
    this.queue = [];
  }

  refill() {
    const bag = [...PIECE_TYPES];
    for (let index = bag.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(this.random() * (index + 1));
      [bag[index], bag[swap]] = [bag[swap], bag[index]];
    }
    this.queue.push(...bag);
  }

  next() {
    if (!this.queue.length) this.refill();
    return this.queue.shift();
  }

  peek(count = 5) {
    while (this.queue.length < count) this.refill();
    return this.queue.slice(0, count);
  }
}

