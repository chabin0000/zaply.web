const GUEST_SECONDS = 60 * 60 * 24 * 400;
const SESSION_SECONDS = 30 * 60;

function encode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function sign(value, secret) {
  if (typeof secret !== "string" || secret.length < 8) throw new Error("chess_secret_not_configured");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encode(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

async function createToken(kind, guestId, secret, nowSeconds, lifetime) {
  const payload = { version: 1, kind, guestId, expiresAt: nowSeconds + lifetime };
  const encoded = encode(new TextEncoder().encode(JSON.stringify(payload)));
  return { token: `${encoded}.${await sign(encoded, secret)}`, expiresAt: payload.expiresAt };
}

async function verifyToken(token, kind, secret, nowSeconds) {
  const [encoded, supplied, extra] = String(token || "").split(".");
  if (!encoded || !supplied || extra || !safeEqual(supplied, await sign(encoded, secret))) throw new Error("invalid_chess_credential");
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(decode(encoded))); } catch { throw new Error("invalid_chess_credential"); }
  if (payload.version !== 1 || payload.kind !== kind || typeof payload.guestId !== "string" || !payload.guestId || !Number.isFinite(payload.expiresAt) || payload.expiresAt <= nowSeconds) throw new Error("expired_chess_credential");
  return { guestId: payload.guestId, expiresAt: payload.expiresAt };
}

export async function createGuestCredential(secret, { nowSeconds = Math.floor(Date.now() / 1000), guestId = crypto.randomUUID() } = {}) {
  const result = await createToken("guest", guestId, secret, nowSeconds, GUEST_SECONDS);
  return { guestId, credential: result.token, expiresAt: result.expiresAt };
}

export function verifyGuestCredential(credential, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  return verifyToken(credential, "guest", secret, nowSeconds);
}

export async function createChessSession(guestId, secret, { nowSeconds = Math.floor(Date.now() / 1000) } = {}) {
  const result = await createToken("session", guestId, secret, nowSeconds, SESSION_SECONDS);
  return { token: result.token, expiresAt: result.expiresAt };
}

export function verifyChessSession(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  return verifyToken(token, "session", secret, nowSeconds);
}
