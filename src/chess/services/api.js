const API = "https://zaply-access.suhang-moa-2026.workers.dev";
export const CHESS_GUEST_KEY = "zaply.chess.guest.v1";

export function createChessApi({ fetchImpl = fetch, storage = localStorage } = {}) {
  async function request(path, options = {}) {
    const response = await fetchImpl(`${API}${path}`, { cache: "no-store", ...options, headers: { "Content-Type": "application/json", ...options.headers } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || "chess_request_failed"), { status: response.status });
    return body;
  }
  const stored = () => { try { return JSON.parse(storage.getItem(CHESS_GUEST_KEY) || "null"); } catch { return null; } };
  const guestHeader = () => ({ "X-Chess-Guest": stored()?.credential || "" });
  return {
    stored,
    async createGuest(accessToken) {
      const result = await request("/v1/chess/guest", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } });
      storage.setItem(CHESS_GUEST_KEY, JSON.stringify({ credential: result.credential, expiresAt: result.expiresAt })); return result;
    },
    async loadPlayer() { return request("/v1/chess/me", { headers: guestHeader() }); },
    async claimName(displayName) { return request("/v1/chess/name", { method: "POST", headers: guestHeader(), body: JSON.stringify({ displayName }) }); },
    async createSession(accessToken) { return request("/v1/chess/session", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, ...guestHeader() } }); },
    async leaderboard(limit = 100) { return request(`/v1/chess/leaderboard?limit=${Math.min(100, Math.max(1, limit))}`); },
    clearGuest() { storage.removeItem(CHESS_GUEST_KEY); },
  };
}

export async function ensureChessGuest(accessToken, api = createChessApi()) {
  if (api.stored()?.credential) {
    try { return await api.loadPlayer(); } catch (error) { if (error.status !== 401 && error.status !== 404) throw error; api.clearGuest(); }
  }
  return api.createGuest(accessToken);
}

export const loadChessLeaderboard = (limit = 100) => createChessApi().leaderboard(limit);
