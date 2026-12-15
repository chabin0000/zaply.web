import { assetUrl } from "../../services/assets.js";

export const AI_ELO = Object.freeze({ min: 100, max: 2800, default: 1600 });

// 사용자가 고른 Elo를 그대로 엔진에 전달하고, 생각 시간만 그 강도에 맞춰 조절한다.
export function aiProfileForElo(value) {
  const requested = Number(value);
  const elo = Math.min(AI_ELO.max, Math.max(AI_ELO.min, Number.isFinite(requested) ? Math.round(requested) : AI_ELO.default));
  const ratio = (elo - AI_ELO.min) / (AI_ELO.max - AI_ELO.min);
  return { elo, skill: Math.round(ratio * 20), movetime: Math.round(120 + ratio * 780) };
}

export class StockfishClient {
  constructor({ WorkerClass = Worker, url = "/chess/engine/stockfish-18-lite-single.js", wasmUrl = "/chess/engine/stockfish-18-lite-single.wasm" } = {}) {
    const scriptUrl = assetUrl(url); const binaryUrl = assetUrl(wasmUrl); let workerUrl = scriptUrl;
    if (WorkerClass === globalThis.Worker && new URL(scriptUrl).origin !== globalThis.location?.origin) {
      this.bootstrapUrl = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(scriptUrl)});`], { type: "text/javascript" }));
      workerUrl = `${this.bootstrapUrl}#${encodeURIComponent(binaryUrl)},worker`;
    }
    this.worker = new WorkerClass(workerUrl); this.pending = null; this.waiters = new Map(); this.readyPromise = null; this.closed = false;
    this.worker.onmessage = (event) => this.onMessage(String(event.data || ""));
  }
  send(command) { if (!this.closed) this.worker.postMessage(command); }
  waitFor(message) { return new Promise((resolve) => this.waiters.set(message, resolve)); }
  onMessage(message) {
    if (this.waiters.has(message)) { const resolve = this.waiters.get(message); this.waiters.delete(message); resolve(); return; }
    const match = message.match(/^bestmove\s+([a-h][1-8])([a-h][1-8])([qrbn])?/);
    if (match && this.pending) { const pending = this.pending; this.pending = null; pending.resolve({ from: match[1], to: match[2], promotion: match[3] || undefined }); }
  }
  ready() {
    if (!this.readyPromise) this.readyPromise = (async () => { const uci = this.waitFor("uciok"); this.send("uci"); await uci; const ready = this.waitFor("readyok"); this.send("isready"); await ready; })();
    return this.readyPromise;
  }
  async chooseMove(fen, elo) {
    const level = aiProfileForElo(elo);
    await this.ready(); if (this.closed) throw new Error("stockfish_terminated"); if (this.pending) this.stop();
    this.send("ucinewgame"); this.send("setoption name UCI_LimitStrength value true"); this.send(`setoption name UCI_Elo value ${level.elo}`); this.send(`setoption name Skill Level value ${level.skill}`); this.send(`position fen ${fen}`);
    const result = new Promise((resolve, reject) => { this.pending = { resolve, reject }; }); this.send(`go movetime ${level.movetime}`); return result;
  }
  stop() { this.send("stop"); if (this.pending) { this.pending.reject(new Error("stockfish_stopped")); this.pending = null; } }
  terminate() { if (this.closed) return; this.stop(); this.closed = true; this.waiters.clear(); this.worker.terminate(); if (this.bootstrapUrl) URL.revokeObjectURL(this.bootstrapUrl); }
}
