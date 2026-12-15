import { handleMinecraftSocket, registerMinecraftHost } from "./minecraft-socket.js";
import { handleNoticeRoute } from "./notice-route.js";
import { handleBlocksRoute } from "./blocks-route.js";
import { handleRankingRoute } from "./ranking-platform.js";
import { handleChessRoute } from "./chess-route.js";
import { isGasAssetRequest, proxyGasAsset } from "./gas-assets.js";
import { GEOMETRY_DASH_ONLINE_PATH, handleGeometryDashOnline } from "./geometry-dash-online.js";
export { BlocksLobby } from "./blocks-lobby.js";
export { ChessLobby } from "./chess-lobby.js";
export { GunMayhemLobby } from "./gun-mayhem-lobby.js";

const SESSION_SECONDS = 60 * 60 * 24 * 180;

function encodeBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function safeEqual(left, right) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return encodeBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

async function createToken(secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const payload = {
    version: 1,
    issuedAt: nowSeconds,
    expiresAt: nowSeconds + SESSION_SECONDS,
    nonce: crypto.randomUUID(),
  };
  const encoded = encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  return `${encoded}.${await hmac(encoded, secret)}`;
}

async function verifyToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== "string") return false;
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return false;
  try {
    const expected = await hmac(encoded, secret);
    if (!safeEqual(signature, expected)) return false;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encoded)));
    return payload.version === 1 && Number.isFinite(payload.expiresAt) && payload.expiresAt > nowSeconds;
  } catch {
    return false;
  }
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGINS.split(",").map((value) => value.trim());
  const permitted = allowed.includes(origin) || /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/i.test(origin);
  return {
    "Access-Control-Allow-Origin": permitted ? origin : allowed[0],
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Zaply-Access, X-Chess-Guest",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store, max-age=0",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
  };
}

function json(request, env, status, body) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(request, env) });
}

async function handleRequest(request, env) {
  if (new URL(request.url).pathname === GEOMETRY_DASH_ONLINE_PATH) return handleGeometryDashOnline(request);
  if(new URL(request.url).pathname === "/v1/minecraft/host") return registerMinecraftHost(request,env);
  if(new URL(request.url).pathname === "/v1/minecraft/multiplayer") return handleMinecraftSocket(request,env);
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGINS.split(",").map((value) => value.trim());
  const permitted = allowed.includes(origin) || /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/i.test(origin);
  if (new URL(request.url).pathname.startsWith("/runtime/")) return new Response("게임이 ZAPLY 자체 설치 파일로 이전되었습니다. 홈을 새로고침해 주세요.", {status:410,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"text/plain; charset=utf-8"}});
  if (isGasAssetRequest(request)) return proxyGasAsset(request, fetch, env.PUBLIC_ASSETS);
  if (origin && !permitted) return json(request, env, 403, { error: "origin_not_allowed" });
  if (new URL(request.url).pathname === "/v1/gun-mayhem/multiplayer") {
    if (request.headers.get("Upgrade") !== "websocket") return json(request, env, 426, { error: "websocket_required" });
    const lobby = env.GUN_MAYHEM_LOBBY.get(env.GUN_MAYHEM_LOBBY.idFromName("global"));
    return lobby.fetch(request);
  }
  if (new URL(request.url).pathname === "/v1/blocks/multiplayer" && request.headers.get("Upgrade") === "websocket") {
    const lobby = env.BLOCKS_LOBBY.get(env.BLOCKS_LOBBY.idFromName("global"));
    return lobby.fetch(request);
  }
  if (new URL(request.url).pathname === "/v1/chess/multiplayer") {
    if (request.headers.get("Upgrade") !== "websocket") return json(request, env, 426, { error: "websocket_required" });
    const lobby = env.CHESS_LOBBY.get(env.CHESS_LOBBY.idFromName("global")); return lobby.fetch(request);
  }
  if (new URL(request.url).pathname.startsWith("/v1/blocks/")) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    const response = await handleBlocksRoute(request, env, { verifyAccess: (token) => verifyToken(token, env.SESSION_SECRET) });
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders(request, env))) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  }
  if (new URL(request.url).pathname.startsWith("/v1/chess/")) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    const response = await handleChessRoute(request, env, { verifyAccess: (token) => verifyToken(token, env.SESSION_SECRET) });
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders(request, env))) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  }
  if (new URL(request.url).pathname.startsWith("/api/")) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    const response = await handleRankingRoute(request, env, { verifyAccess: (token) => verifyToken(token, env.SESSION_SECRET) });
    const headers = new Headers(response.headers); for (const [key, value] of Object.entries(corsHeaders(request, env))) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  }
  if (new URL(request.url).pathname.startsWith('/v1/notices/')) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    const response = await handleNoticeRoute(request, env, token => verifyToken(token, env.SESSION_SECRET));
    return new Response(response.body, { status: response.status, headers: corsHeaders(request, env) });
  }
  if (!env.SESSION_SECRET) return json(request, env, 503, { error: "service_not_configured" });

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });

  if (request.method === "GET") {
    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const authenticated = await verifyToken(token, env.SESSION_SECRET);
    return json(request, env, authenticated ? 200 : 401, { authenticated });
  }

  if (request.method === "POST") {
    return json(request, env, 200, { authenticated: true, token: await createToken(env.SESSION_SECRET) });
  }

  return json(request, env, 405, { error: "method_not_allowed" });
}

export default { fetch: handleRequest };
export { createToken, handleRequest, safeEqual, verifyToken };
