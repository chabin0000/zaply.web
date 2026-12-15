import { ARR_MS, DAS_MS } from "../core/constants.js";

export class InputController {
  constructor(target, actions, { das = DAS_MS, arr = ARR_MS, softDrop = 35, scheduler = globalThis } = {}) {
    this.target = target;
    this.actions = actions;
    this.das = das;
    this.arr = arr;
    this.softDrop = softDrop;
    this.scheduler = scheduler;
    this.enabled = false;
    this.keys = new Map();
    this.heldHorizontal = new Set();
    this.horizontal = null;
    this.down = (event) => this.onDown(event);
    this.up = (event) => this.onUp(event);
    target.addEventListener("keydown", this.down);
    target.addEventListener("keyup", this.up);
  }

  setEnabled(enabled) { this.enabled = enabled; if (!enabled) this.clearRepeats(); }
  startRepeat(key, action) {
    const state = { timeout: null, interval: null };
    state.timeout = this.scheduler.setTimeout(() => {
      state.interval = this.scheduler.setInterval(() => {
        if (this.enabled && this.horizontal === key) this.actions[action]?.();
      }, this.arr);
    }, this.das);
    this.keys.set(key, state);
  }
  stopRepeat(key) {
    const state = this.keys.get(key);
    if (!state) return;
    this.scheduler.clearTimeout(state.timeout);
    this.scheduler.clearInterval(state.interval);
    this.keys.delete(key);
  }
  pressHorizontal(key, action, alreadyHeld = false) {
    if (this.heldHorizontal.has(key) && !alreadyHeld) return;
    const opposite = key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    this.stopRepeat(opposite);
    this.heldHorizontal.add(key);
    this.horizontal = key;
    this.actions[action]?.();
    this.startRepeat(key, action);
  }
  onDown(event) {
    const map = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "softDrop", ArrowUp: "rotate", " ": "hardDrop", c: "hold", C: "hold" };
    if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(event.key)) event.preventDefault();
    if (["Escape", "p", "P"].includes(event.key)) { this.actions.pause?.(); return; }
    const action = map[event.key];
    if (!this.enabled || !action || event.repeat) return;
    if (action === "left" || action === "right") {
      this.pressHorizontal(event.key, action);
    } else if (action === "softDrop") {
      if (this.keys.has(event.key)) return;
      this.actions[action]?.();
      const state = { timeout: this.scheduler.setTimeout(() => { state.interval = this.scheduler.setInterval(() => this.enabled && this.actions[action]?.(), this.softDrop); }, this.softDrop), interval: null };
      this.keys.set(event.key, state);
    } else {
      if (this.keys.has(event.key)) return;
      this.actions[action]?.();
      this.keys.set(event.key, {});
    }
  }
  onUp(event) {
    const wasHorizontal = this.heldHorizontal.delete(event.key) && event.key === this.horizontal;
    this.stopRepeat(event.key);
    if (!wasHorizontal) return;
    const opposite = event.key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    this.horizontal = null;
    if (this.heldHorizontal.has(opposite)) {
      const action = opposite === "ArrowLeft" ? "left" : "right";
      this.pressHorizontal(opposite, action, true);
    }
  }
  clearKey(key) { this.stopRepeat(key); }
  clearRepeats() { [...this.keys.keys()].forEach((key) => this.stopRepeat(key)); this.heldHorizontal.clear(); this.horizontal = null; }
  destroy() { this.clearRepeats(); this.target.removeEventListener("keydown", this.down); this.target.removeEventListener("keyup", this.up); }
}
