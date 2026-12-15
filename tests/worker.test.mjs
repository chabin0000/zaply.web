import test from "node:test";
import assert from "node:assert/strict";
import { createToken, handleRequest, safeEqual, verifyToken } from "../worker/src/index.js";

const env = {
  ALLOWED_ORIGINS: "https://zaplyhub.web.app,http://127.0.0.1:4173",
  SESSION_SECRET: "a-long-test-session-secret",
};

test("signed token validates, rejects tampering, and expires", async () => {
  const token = await createToken(env.SESSION_SECRET, 1000);
  assert.equal(await verifyToken(token, env.SESSION_SECRET, 1001), true);
  assert.equal(await verifyToken(`${token}x`, env.SESSION_SECRET, 1001), false);
  assert.equal(await verifyToken(token, env.SESSION_SECRET, 1000 + 60 * 60 * 24 * 181), false);
});

test("anonymous session issuance returns a signed token without a referral code", async () => {
  const request = new Request("https://worker.example", {
    method: "POST",
    headers: { Origin: "https://zaplyhub.web.app", "Content-Type": "application/json" },
    body: "{}",
  });
  const response = await handleRequest(request, env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.authenticated, true);
  assert.equal(typeof body.token, "string");
  assert.equal(await verifyToken(body.token, env.SESSION_SECRET), true);
});

test("anonymous session issuance does not require a code, while untrusted origins are rejected", async () => {
  const anonymous = await handleRequest(new Request("https://worker.example", {
    method: "POST",
    headers: { Origin: "https://zaplyhub.web.app", "Content-Type": "application/json" },
    body: "{}",
  }), env);
  const wrongOrigin = await handleRequest(new Request("https://worker.example", {
    headers: { Origin: "https://example.com" },
  }), env);
  assert.equal(anonymous.status, 200);
  assert.equal(wrongOrigin.status, 403);
  assert.equal(safeEqual("same", "same"), true);
});

test("browser preflight allows anonymous record access header", async () => {
  const response = await handleRequest(new Request("https://worker.example/v1/blocks/records", {
    method: "OPTIONS",
    headers: { Origin: "https://zaplyhub.web.app" },
  }), env);
  assert.equal(response.status, 204);
  assert.match(response.headers.get("Access-Control-Allow-Headers"), /X-Zaply-Access/);
});
