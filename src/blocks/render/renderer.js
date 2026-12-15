import { COLS, ROWS } from "../core/constants.js";
import { ghostY } from "../core/board.js";
import { getMatrix } from "../core/pieces.js";

const COLORS = { I: "#40e5ef", J: "#638dff", L: "#ff994e", O: "#ffe164", S: "#65e693", T: "#c58aff", Z: "#ff5f77", G: "#78879a" };

function block(ctx, x, y, type, size, ghost = false, alpha = 1) {
  const left = x * size;
  const top = y * size;
  ctx.globalAlpha = alpha;
  if (ghost) {
    ctx.strokeStyle = COLORS[type];
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left + 3, top + 3, size - 6, size - 6);
  } else {
    ctx.fillStyle = COLORS[type];
    ctx.fillRect(left + 1, top + 1, size - 2, size - 2);
    ctx.fillStyle = "#ffffff64";
    ctx.fillRect(left + 1, top + 1, size - 2, size * .14);
    ctx.fillStyle = "#00000040";
    ctx.fillRect(left + 1, top + size * .82, size - 2, size * .18 - 1);
    ctx.strokeStyle = "#ffffff24";
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 4, top + 4, size - 8, size - 8);
  }
  ctx.globalAlpha = 1;
}

function piece(ctx, item, size, ghost = false, alpha = 1) {
  getMatrix(item.type, item.rotation).forEach((row, r) => row.forEach((cell, c) => {
    if (cell) block(ctx, item.x + c, item.y + r, item.type, size, ghost, alpha);
  }));
}

function drawBreak(ctx, effect, size, now) {
  const progress = (now - effect.start) / 390;
  const y = (effect.index + .5) * size;
  const split = Math.min(1, progress * 1.65);
  ctx.globalAlpha = Math.max(0, .7 - progress * 2.4);
  ctx.fillStyle = "#e9fff6";
  ctx.fillRect(0, y - 2, ctx.canvas.width, 4);
  for (const fragment of effect.fragments) {
    const x = (fragment.col + .5) * size;
    const half = size * .44;
    ctx.globalAlpha = 1 - split;
    ctx.fillStyle = COLORS[fragment.color] || "#fff";
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.translate(x + direction * split * (7 + Math.abs(fragment.drift)), y + split * split * 18);
      ctx.rotate(direction * split * fragment.turn);
      ctx.beginPath();
      ctx.moveTo(-half, -half);
      ctx.lineTo(direction > 0 ? half : -half, direction > 0 ? -half : half);
      ctx.lineTo(half, half);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = (1 - progress) * .85;
    ctx.fillRect(x + fragment.drift * progress * 12, y - fragment.lift * progress * 22 + progress ** 2 * 32, 3, 3);
  }
  ctx.globalAlpha = 1;
}

export class BlocksRenderer {
  constructor(canvas, holdCanvas, nextCanvas, effects, { motion, shake }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.holdCtx = holdCanvas.getContext("2d");
    this.nextCtx = nextCanvas.getContext("2d");
    this.effects = effects;
    this.motion = motion;
    this.shake = shake;
  }

  draw(engine, now) {
    const { ctx, canvas } = this;
    const size = canvas.width / COLS;
    this.effects.update(now);
    if (this.shake) {
      const recoil = this.effects.displacement(now);
      canvas.style.transform = recoil ? `translate(${recoil * .28}px, ${recoil}px)` : "";
    }
    ctx.fillStyle = "#080f1b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    for (let r = 1; r < ROWS; r += 1) { ctx.moveTo(0, r * size + .5); ctx.lineTo(canvas.width, r * size + .5); }
    for (let c = 1; c < COLS; c += 1) { ctx.moveTo(c * size + .5, 0); ctx.lineTo(c * size + .5, canvas.height); }
    ctx.strokeStyle = "#a8c7ee19";
    ctx.lineWidth = 1;
    ctx.stroke();
    engine.board.forEach((row, r) => row.forEach((cell, c) => {
      if (cell) block(ctx, c, r, cell, size);
    }));
    for (const { piece: item, start, distance } of this.effects.trails) {
      const time = (now - start) / 190;
      for (let offset = distance; offset > 0; offset -= .75) {
        piece(ctx, { ...item, y: item.y - offset }, size, false, (1 - time) ** 2 * (.06 + .18 * (1 - offset / distance)));
      }
      piece(ctx, item, size, false, (1 - time) ** 2 * .72);
    }
    if (engine.active && engine.status !== "gameover") {
      const active = engine.active;
      const previous = this.pose;
      const samePiece = previous?.id === engine.spawnedPieces;
      const blend = this.motion && samePiece ? 1 - Math.exp(-Math.max(0, now - previous.now) / 24) : 1;
      const x = samePiece ? previous.x + (active.x - previous.x) * blend : active.x;
      const y = samePiece ? previous.y + (active.y - previous.y) * blend : active.y;
      this.pose = { id: engine.spawnedPieces, x, y, now };
      piece(ctx, { ...active, y: ghostY(engine.board, active) }, size, true, .55);
      piece(ctx, { ...active, x, y }, size);
    }
    this.effects.breaks.forEach((effect) => drawBreak(ctx, effect, size, now));
    if (this.holdType !== engine.holdType) {
      this.holdType = engine.holdType;
      this.drawPreview(this.holdCtx, engine.holdType ? [engine.holdType] : [], 62);
    }
    if (this.previewId !== engine.spawnedPieces) {
      this.previewId = engine.spawnedPieces;
      this.drawPreview(this.nextCtx, engine.next(), 52);
    }
  }

  drawPreview(ctx, types, gap) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    types.forEach((type, index) => {
      const matrix = getMatrix(type);
      const size = 16;
      const cells = matrix.flatMap((row, y) => row.map((cell, x) => cell && { x, y }).filter(Boolean));
      const width = Math.max(...cells.map(({ x }) => x)) + 1;
      const top = Math.min(...cells.map(({ y }) => y));
      const height = Math.max(...cells.map(({ y }) => y)) - top + 1;
      piece(ctx, { type, rotation: 0, x: (ctx.canvas.width / size - width) / 2, y: (gap * (index + .5) / size) - top - height / 2 }, size);
    });
  }
}
