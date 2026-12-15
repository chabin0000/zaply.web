import { assetUrl } from "../../services/assets.js";
import { COLS } from "../core/constants.js";

export class Effects {
  trails = [];
  breaks = [];
  recoil = null;

  hardDrop(piece, distance, now) {
    this.trails.push({ piece, distance, start: now });
    this.impact(now, Math.min(8, 2 + distance * .45));
  }

  impact(now, strength) {
    this.recoil = { start: now, strength };
  }

  lineClear(rows, now) {
    this.breaks.push(...rows.map(({ index, colors }) => ({
      index,
      start: now,
      fragments: Array.from({ length: COLS }, (_, col) => ({
        col,
        color: colors[col],
        drift: (col - (COLS - 1) / 2) * .75,
        lift: 1 + Math.random() * 2,
        turn: (Math.random() - .5) * 1.8,
      })),
    })));
    this.impact(now, 3 + rows.length * 2);
  }

  update(now) {
    this.trails = this.trails.filter(({ start }) => now - start < 190);
    this.breaks = this.breaks.filter(({ start }) => now - start < 390);
    if (this.recoil && now - this.recoil.start >= 230) this.recoil = null;
  }

  displacement(now) {
    if (!this.recoil) return 0;
    const time = (now - this.recoil.start) / 230;
    return Math.sin(time * Math.PI * 4) * (1 - time) ** 3 * this.recoil.strength;
  }
}

const SOUND_LEVELS = { drop: .28, clear: .38, warning: .22, tick: .40, start: .40 };

export class BlocksAudio {
  buffers = new Map();
  nextWarning = 0;
  warning = new Set();

  unlock() {
    if (!globalThis.AudioContext) return;
    if (!this.context) {
      this.context = new AudioContext();
      for (const name of Object.keys(SOUND_LEVELS)) {
        fetch(assetUrl(`/assets/blocks-audio/${name}.ogg`))
          .then((response) => response.ok ? response.arrayBuffer() : Promise.reject())
          .then((bytes) => this.context.decodeAudioData(bytes))
          .then((buffer) => this.buffers.set(name, buffer))
          .catch(() => {});
      }
    }
    if (this.context.state === "suspended") this.context.resume().catch(() => {});
  }

  play(name, delay = 0, offset = 0, duration) {
    const buffer = this.buffers.get(name);
    if (!buffer || this.context?.state !== "running") return null;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = SOUND_LEVELS[name];
    source.connect(gain).connect(this.context.destination);
    source.start(this.context.currentTime + delay, offset, duration ?? buffer.duration);
    return source;
  }

  updateWarning(level, now) {
    if (!level) {
      this.warning.forEach((source) => source.stop());
      this.warning.clear();
      this.nextWarning = 0;
      return;
    }
    if (now < this.nextWarning) return;
    if (!this.buffers.has("warning") || this.context.state !== "running") return;
    for (const delay of [0, .21]) {
      const source = this.play("warning", delay, .02, .16);
      this.warning.add(source);
      source.onended = () => this.warning.delete(source);
    }
    this.nextWarning = now + (level === "critical" ? 650 : 1150);
  }

  close() {
    this.context?.close().catch(() => {});
  }
}
