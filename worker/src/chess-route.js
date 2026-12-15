import { createChessSession, createGuestCredential, verifyGuestCredential } from "./chess-credential.js";
import { cleanChessDisplayName, normalizeChessDisplayName, validateChessDisplayName } from "./chess-display-name.js";
import { D1ChessRepository } from "./chess-repository.js";

const response = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const bearer = (request, header = "Authorization") => { const value = request.headers.get(header) || ""; return value.startsWith("Bearer ") ? value.slice(7) : value; };
const safePlayer = (player) => player && ({ displayName: player.displayName, rating: player.rating, gamesPlayed: player.gamesPlayed, wins: player.wins, draws: player.draws, losses: player.losses });

async function authenticateGuest(request, env) {
  return verifyGuestCredential(bearer(request, "X-Chess-Guest"), env.CHESS_GUEST_SECRET);
}

export async function handleChessRoute(request, env, dependencies = {}) {
  const url = new URL(request.url);
  const repo = dependencies.repo || new D1ChessRepository(env.DB);
  const verifyAccess = dependencies.verifyAccess || (async () => false);
  if (!env.CHESS_GUEST_SECRET) return response(503, { error: "chess_not_configured" });

  if (request.method === "POST" && url.pathname === "/v1/chess/guest") {
    if (!await verifyAccess(bearer(request))) return response(401, { error: "access_required" });
    const issued = await createGuestCredential(env.CHESS_GUEST_SECRET);
    const player = await repo.createGuest(issued.guestId, Date.now());
    return response(201, { credential: issued.credential, expiresAt: issued.expiresAt, player: safePlayer(player) });
  }

  if (request.method === "GET" && url.pathname === "/v1/chess/leaderboard") {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 100));
    return response(200, { top: await repo.leaderboard(limit) });
  }

  let identity;
  try { identity = await authenticateGuest(request, env); } catch { return response(401, { error: "guest_required" }); }

  if (request.method === "GET" && url.pathname === "/v1/chess/me") {
    const player = await repo.getPlayer(identity.guestId);
    return player ? response(200, { player: safePlayer(player) }) : response(404, { error: "guest_not_found" });
  }

  if (request.method === "POST" && url.pathname === "/v1/chess/name") {
    const body = await request.json().catch(() => ({}));
    if (validateChessDisplayName(body.displayName)) return response(400, { error: "invalid_display_name" });
    const displayName = cleanChessDisplayName(body.displayName);
    try {
      const player = await repo.claimName(identity.guestId, displayName, normalizeChessDisplayName(displayName), Date.now());
      return response(200, { player: safePlayer(player) });
    } catch (error) {
      if (String(error).includes("display_name_taken")) return response(409, { error: "display_name_taken" });
      if (String(error).includes("guest_not_found")) return response(404, { error: "guest_not_found" });
      throw error;
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/chess/session") {
    if (!await verifyAccess(bearer(request))) return response(401, { error: "access_required" });
    const player = await repo.getPlayer(identity.guestId);
    if (!player?.displayName) return response(409, { error: "display_name_required" });
    const session = await createChessSession(identity.guestId, env.CHESS_GUEST_SECRET);
    return response(201, { token: session.token, expiresAt: session.expiresAt, player: safePlayer(player) });
  }

  return response(404, { error: "not_found" });
}
