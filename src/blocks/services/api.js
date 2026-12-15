const API = "https://zaply-access.suhang-moa-2026.workers.dev";

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, { cache: "no-store", ...options, headers: { "Content-Type": "application/json", ...options.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(body.error || "blocks_request_failed"), { status: response.status });
  return body;
}

export function createRunTicket(accessToken, mode) {
  return request("/v1/blocks/runs", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ mode }) });
}

export function submitRun(accessToken, result) {
  return request(`/v1/blocks/runs/${encodeURIComponent(result.runId)}/submit`, { method: "POST", headers: { "X-Zaply-Access": accessToken }, body: JSON.stringify(result) });
}

export function loadLeaderboard(mode, limit = 5) {
  return request(`/v1/blocks/leaderboards?mode=${encodeURIComponent(mode)}&limit=${limit}`);
}

export async function createAnonymousSession(accessToken, storage = localStorage) {
  let guestKey = storage.getItem(WAGER_GUEST_KEY);
  if (!guestKey) {
    guestKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
    storage.setItem(WAGER_GUEST_KEY, guestKey);
    guestKey = storage.getItem(WAGER_GUEST_KEY);
  }
  const session = await request("/v1/blocks/session", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ guestKey, earned: readSoloEarnings(storage) }) });
  rememberWagerDelta(storage, session.wallet);
  return session;
}
import { readSoloEarnings, rememberWagerDelta, WAGER_GUEST_KEY } from "../../services/game-money.js";

