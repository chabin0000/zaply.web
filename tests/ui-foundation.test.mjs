import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { headerMarkup } from "../src/ui/header.js";
import { RANKING_DEFINITIONS, rankingState, rankingsMarkup } from "../src/domain/rankings.js";
import { NOTICE_ID, acknowledgeNotice, noticeIsActive, shouldShowNotice } from "../src/services/notice.js";

test("header contains navigation only and never renders account controls", () => {
  const header = headerMarkup({ nickname: "CHABIN" });
  assert.match(header, /ZAPLY.*Games.*Multiplayer.*Rankings.*Search/s);
  assert.doesNotMatch(header, /Sign in|Sign out|account-button|CHABIN/i);
});

test("rankings hub lists supported game leaderboards including CHESS", () => {
  assert.equal(RANKING_DEFINITIONS.length, 9);
  assert.equal(rankingState(RANKING_DEFINITIONS).definitions.length, 9);
  const guest = rankingsMarkup(null, RANKING_DEFINITIONS);
  assert.match(guest, /40 Lines/);
  assert.match(guest, /Marathon/);
  assert.match(guest, /GRID BLAST/);
  assert.match(guest, /SOLITAIRE/);
  assert.match(guest, /CHESS/);
  assert.doesNotMatch(guest, /SANS FIGHT|ZAP Score/);
  assert.doesNotMatch(rankingsMarkup({ nickname: "CHABIN" }, RANKING_DEFINITIONS), /Signed in|CHABIN/);
});

test("versioned notice is shown once and a new version can show again", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(NOTICE_ID, "account-launch-2026-08");
  assert.equal(noticeIsActive(NOTICE_ID), false);
  assert.equal(shouldShowNotice(storage, NOTICE_ID), false);
  acknowledgeNotice(storage, NOTICE_ID);
  assert.equal(shouldShowNotice(storage, NOTICE_ID), false);
  assert.equal(shouldShowNotice(storage, "future-notice"), true);
});

test("Firebase Hosting config has no active authentication provider or Google CSP", async () => {
  const config = JSON.parse(await readFile(new URL("../firebase.json", import.meta.url), "utf8"));
  assert.equal(config.auth, undefined);
  const csp = config.hosting.headers[0].headers.find(({ key }) => key === "Content-Security-Policy").value;
  assert.doesNotMatch(csp, /apis\.google\.com|accounts\.google\.com|firebaseapp\.com/);
});

test("active frontend source has no account authentication dependency", async () => {
  const [app, header, notice, packageJson] = await Promise.all([
    readFile(new URL("../src/app.js", import.meta.url), "utf8"),
    readFile(new URL("../src/ui/header.js", import.meta.url), "utf8"),
    readFile(new URL("../src/services/notice.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.doesNotMatch(`${app}\n${header}\n${notice}\n${packageJson}`, /firebase\/auth|GoogleAuthProvider|signInWithPopup|ZAPLY Account|Google 계정/);
});
