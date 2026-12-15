const API = "https://zaply-access.suhang-moa-2026.workers.dev";

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    cache: "no-store",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(body.error || "ranking_request_failed"), { status: response.status });
  return body;
}

export function createGameRun(accessToken, gameId, modeId = "classic") {
  return request("/api/runs/start", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ gameId, modeId }) });
}

export function submitGameRun(accessToken, result) {
  return request("/api/runs/submit", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(result) });
}

export function loadGameLeaderboard(gameId, modeId = "classic", limit = 5, recordId = "") {
  const query = new URLSearchParams({ gameId, modeId, limit: String(limit) });
  if (recordId) query.set("recordId", recordId);
  return request(`/api/leaderboards?${query}`);
}

export function loadChessLeaderboard(limit = 100) {
  return request(`/v1/chess/leaderboard?limit=${Math.min(100, Math.max(1, limit))}`);
}
