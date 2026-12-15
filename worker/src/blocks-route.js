import { D1BlocksRepository, validateRunResult } from "./blocks-records.js";
import { normalizeDisplayName, validateDisplayName } from "./display-name.js";
import { createAnonymousSessionToken } from "./anonymous-session.js";

const response = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const bearer = (request, header = "Authorization") => { const value = request.headers.get(header) || ""; return value.startsWith("Bearer ") ? value.slice(7) : ""; };

export async function handleBlocksRoute(request, env, dependencies = {}) {
  const url = new URL(request.url); const repo = dependencies.repo || new D1BlocksRepository(env.DB); const verifyAccess = dependencies.verifyAccess || (async () => false);
  if (request.method === "POST" && url.pathname === "/v1/blocks/session") {
    if (!await verifyAccess(bearer(request))) return response(401, { error: "access_required" });
    const body = await request.json().catch(() => null);
    if (body?.guestKey && env.BLOCKS_LOBBY) {
      if (!/^[0-9a-f]{64}$/.test(body.guestKey) || !Number.isSafeInteger(body.earned) || body.earned < 0 || body.earned > 1_000_000_000) return response(400, { error: "invalid_wallet" });
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.guestKey));
      const playerId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      const lobby = env.BLOCKS_LOBBY.get(env.BLOCKS_LOBBY.idFromName("global"));
      const wallet = await lobby.fetch("https://blocks.internal/wallet", { method: "POST", body: JSON.stringify({ playerId, earned: body.earned }) });
      if (!wallet.ok) return response(503, { error: "wallet_unavailable" });
      return response(201, { ...await createAnonymousSessionToken(env.SESSION_SECRET, { playerId }), wallet: await wallet.json() });
    }
    const createSession = dependencies.createSession || (() => createAnonymousSessionToken(env.SESSION_SECRET));
    return response(201, await createSession());
  }
  if (request.method === "POST" && url.pathname === "/v1/blocks/runs") {
    if (!await verifyAccess(bearer(request))) return response(401, { error: "access_required" });
    const body = await request.json().catch(() => ({})); if (!["sprint40", "marathon"].includes(body.mode)) return response(400, { error: "invalid_mode" });
    const now = Date.now(); const ticket = { runId: crypto.randomUUID(), mode: body.mode, seed: crypto.randomUUID(), gameVersion: "blocks-1", issuedAt: now, expiresAt: now + 4 * 60 * 60 * 1000 };
    return response(201, await repo.createTicket(ticket));
  }
  const submitMatch = url.pathname.match(/^\/v1\/blocks\/runs\/([^/]+)\/submit$/);
  if (request.method === "POST" && submitMatch) {
    if (!await verifyAccess(request.headers.get("X-Zaply-Access") || "")) return response(401, { error: "access_required" });
    const ticket = await repo.getTicket(decodeURIComponent(submitMatch[1])); const body = await request.json().catch(() => null); const now = Date.now(); const validation = validateRunResult(ticket, body, now);
    const displayNameError = validateDisplayName(body?.displayName); if (displayNameError) return response(400, { error: displayNameError });
    if (!validation.ok) return response(422, { error: validation.error });
    const normalizedResult = { ...body, displayName: normalizeDisplayName(body.displayName) };
    let recordId; try { recordId = await repo.submit(ticket, normalizedResult, validation, now); } catch (error) { if (String(error).includes("UNIQUE")) return response(409, { error: "run_already_submitted" }); throw error; }
    const leaderboard = await repo.getLeaderboard(body.mode, 5, recordId);
    return response(201, { recordId, ...leaderboard });
  }
  if (request.method === "GET" && url.pathname === "/v1/blocks/leaderboards") {
    const mode = url.searchParams.get("mode"); if (!["sprint40", "marathon"].includes(mode)) return response(400, { error: "invalid_mode" });
    return response(200, await repo.getLeaderboard(mode, Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 5))));
  }
  return response(404, { error: "not_found" });
}
