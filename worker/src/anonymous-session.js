const SESSION_SECONDS = 30 * 60;

function encode(bytes) {
  let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function signature(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encode(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0; for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export async function createAnonymousSessionToken(secret, { nowSeconds = Math.floor(Date.now() / 1000), playerId = crypto.randomUUID() } = {}) {
  const payload = { version: 1, playerId, expiresAt: nowSeconds + SESSION_SECONDS };
  const encoded = encode(new TextEncoder().encode(JSON.stringify(payload)));
  return { token: `${encoded}.${await signature(encoded, secret)}`, playerId, expiresAt: payload.expiresAt };
}

export async function verifyAnonymousSessionToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const [encoded, supplied, extra] = String(token || "").split(".");
  if (!encoded || !supplied || extra || !safeEqual(supplied, await signature(encoded, secret))) throw new Error("invalid_session");
  const payload = JSON.parse(new TextDecoder().decode(decode(encoded)));
  if (payload.version !== 1 || typeof payload.playerId !== "string" || !payload.playerId || !Number.isFinite(payload.expiresAt) || payload.expiresAt <= nowSeconds) throw new Error("expired_session");
  return { playerId: payload.playerId, expiresAt: payload.expiresAt };
}
