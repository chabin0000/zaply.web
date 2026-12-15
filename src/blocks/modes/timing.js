export class ActiveTimer {
  constructor(startedAt) {
    this.startedAt = startedAt;
    this.pausedAt = null;
    this.pausedTotal = 0;
  }

  pause(now) {
    if (this.pausedAt === null) this.pausedAt = now;
  }

  resume(now) {
    if (this.pausedAt === null) return;
    this.pausedTotal += now - this.pausedAt;
    this.pausedAt = null;
  }

  elapsed(now) {
    const endpoint = this.pausedAt ?? now;
    return Math.max(0, endpoint - this.startedAt - this.pausedTotal);
  }
}

export class Sprint40Mode {
  constructor({ targetLines = 40, startedAt }) {
    this.targetLines = targetLines;
    this.lines = 0;
    this.timer = new ActiveTimer(startedAt);
    this.result = null;
  }

  recordClear(lines, now) {
    if (this.result) return this.result;
    this.lines += lines;
    if (this.lines >= this.targetLines) this.result = { finalTimeMs: Math.round(this.timer.elapsed(now)), lines: this.lines };
    return this.result;
  }
}

export function calculatePps({ placedPieces, elapsedMs }) {
  if (!elapsedMs) return 0;
  return Number((placedPieces / (elapsedMs / 1000)).toFixed(2));
}

export function formatDuration(milliseconds) {
  const value = Math.max(0, Math.round(milliseconds));
  const minutes = Math.floor(value / 60000);
  const seconds = Math.floor((value % 60000) / 1000);
  const millis = value % 1000;
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

