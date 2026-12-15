export class ChessClock {
  constructor({ initialMs = 600_000, now = () => Date.now() } = {}) {
    this.now = now;
    this.times = { white: initialMs, black: initialMs };
    this.active = null;
    this.running = false;
    this.lastAt = null;
  }

  start(color = "white") {
    if (!this.running && ["white", "black"].includes(color)) {
      this.active = color;
      this.running = true;
      this.lastAt = this.now();
    }
    return this.snapshot();
  }

  reconcile() {
    if (!this.running || !this.active) return;
    const current = this.now();
    const elapsed = Math.max(0, current - this.lastAt);
    this.times[this.active] = Math.max(0, this.times[this.active] - elapsed);
    this.lastAt = current;
    if (this.times[this.active] === 0) {
      this.running = false;
      this.active = null;
    }
  }

  switchTurn(color) {
    this.reconcile();
    if (this.running && ["white", "black"].includes(color)) {
      this.active = color;
      this.lastAt = this.now();
    }
    return this.snapshot();
  }

  snapshot() {
    this.reconcile();
    return {
      whiteTimeMs: Math.round(this.times.white),
      blackTimeMs: Math.round(this.times.black),
      active: this.active,
      running: this.running,
    };
  }

  timeout() {
    const active = this.active;
    this.reconcile();
    return active && this.times[active] === 0 ? active : null;
  }

  stop() {
    this.reconcile();
    this.running = false;
    this.active = null;
    return this.snapshot();
  }
}
