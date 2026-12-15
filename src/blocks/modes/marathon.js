const BASE_LINE_SCORE = Object.freeze([0, 100, 300, 500, 800]);

export function marathonLineScore({ lines, level, combo = 0 }) {
  const base = (BASE_LINE_SCORE[lines] ?? 800) * level;
  return base + Math.max(0, combo) * 50 * level;
}

export function marathonDropDelay(lines, baseDelay = 1000) {
  return Math.max(80, baseDelay - Math.floor(lines / 10) * 45);
}

