import { LOCK_DELAY_MS, MAX_LOCK_RESETS } from "./constants.js";
import { clearFullLines, collides, createBoard, ghostY, mergePiece } from "./board.js";
import { spawnPiece } from "./pieces.js";
import { SevenBag } from "./randomizer.js";
import { tryRotate } from "./rotation.js";

export class BlocksEngine {
  constructor({ seed = crypto.randomUUID(), clock = () => performance.now(), maxLockResets = MAX_LOCK_RESETS } = {}) {
    this.seed = seed;
    this.clock = clock;
    this.maxLockResets = maxLockResets;
    this.board = createBoard();
    this.bag = new SevenBag(seed);
    this.status = "menu";
    this.active = null;
    this.holdType = null;
    this.holdUsed = false;
    this.spawnedPieces = 0;
    this.placedPieces = 0;
    this.lines = 0;
    this.score = 0;
    this.combo = -1;
    this.lockResets = 0;
    this.events = [];
    this.result = null;
  }

  start() {
    this.status = "playing";
    this.startedAt = this.clock();
    this.spawn();
  }

  spawn(type = this.bag.next(), { resetHold = true } = {}) {
    this.active = spawnPiece(type);
    this.spawnedPieces += 1;
    this.lockResets = 0;
    if (resetHold) this.holdUsed = false;
    if (collides(this.board, this.active)) this.finish("topout");
  }

  finish(reason) {
    this.status = "gameover";
    this.result = { reason, lines: this.lines, score: this.score, placedPieces: this.placedPieces };
    this.events.push({ type: "finish", result: this.result });
  }

  isGrounded() {
    return this.active && collides(this.board, { ...this.active, y: this.active.y + 1 });
  }

  canResetLockDelay(previousLockResets) {
    return this.isGrounded() && previousLockResets < this.maxLockResets;
  }

  move(dx) {
    if (this.status !== "playing") return false;
    const candidate = { ...this.active, x: this.active.x + dx };
    if (collides(this.board, candidate)) return false;
    this.active = candidate;
    if (this.isGrounded()) this.lockResets = Math.min(this.maxLockResets, this.lockResets + 1);
    return true;
  }

  rotate(direction = 1) {
    if (this.status !== "playing") return false;
    const candidate = tryRotate(this.board, this.active, direction);
    if (!candidate) return false;
    this.active = candidate;
    if (this.isGrounded()) this.lockResets = Math.min(this.maxLockResets, this.lockResets + 1);
    return true;
  }

  softDrop() {
    if (this.status !== "playing") return false;
    const candidate = { ...this.active, y: this.active.y + 1 };
    if (collides(this.board, candidate)) return false;
    this.active = candidate;
    this.score += 1;
    return true;
  }

  hardDrop() {
    if (this.status !== "playing") return false;
    const destination = ghostY(this.board, this.active);
    const distance = destination - this.active.y;
    this.active.y = destination;
    this.score += distance * 2;
    this.events.push({ type: "hardDrop", distance, piece: { ...this.active } });
    this.lock("hardDrop");
    return true;
  }

  hold() {
    if (this.status !== "playing" || this.holdUsed) return false;
    const outgoing = this.active.type;
    const incoming = this.holdType;
    this.holdType = outgoing;
    this.holdUsed = true;
    if (incoming) this.spawn(incoming, { resetHold: false });
    else this.spawn(this.bag.next(), { resetHold: false });
    return true;
  }

  lock(source = "gravity") {
    // Board에 확정하기 직전, 현재 좌표가 실제로 접지 상태인지 다시 확인한다.
    if (this.status !== "playing" || !this.active || !this.isGrounded()) return false;
    const merged = mergePiece(this.board, this.active);
    this.placedPieces += 1;
    const cleared = clearFullLines(this.board);
    if (cleared.length) {
      this.combo += 1;
      const level = Math.floor(this.lines / 10) + 1;
      this.score += ([0, 100, 300, 500, 800][cleared.length] ?? 800) * level + Math.max(0, this.combo) * 50 * level;
      this.lines += cleared.length;
      this.events.push({ type: "lineClear", count: cleared.length, rows: cleared, combo: this.combo });
    } else this.combo = -1;
    this.events.push({ type: "lock", source, piece: { ...this.active } });
    if (merged.aboveTop) this.finish("topout");
    else this.spawn();
    return true;
  }

  next() { return this.bag.peek(5); }
  drainEvents() { return this.events.splice(0); }
}
