import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, css, sourceJs, firebase] = await Promise.all([
  readFile("public/index.html", "utf8"),
  readFile("public/styles.css", "utf8"),
  readFile("src/app.js", "utf8"),
  readFile("firebase.json", "utf8"),
]);

test("home is visible immediately without an organization restriction gate", () => {
  assert.match(html, /<body>/);
  assert.match(html, /id="home" class="site-shell"/);
  assert.doesNotMatch(html, /id="access-gate|gate-locked/);
  assert.doesNotMatch(sourceJs, /createImageAccessGate|IMAGE_GATE_CODE|requestAccessToken/);
  assert.match(sourceJs, /showHome\(\);/);
});

test("ZAPLY VIDEO banner uses the supplied Apps Script URL above the featured game", () => {
  assert.match(html, /AKfycbwZxx2g_EzRWZkU9dAbPFfT_IDdCAM8mkaLagM7xheBan6sBoLli82EJUZfe14_v8Vy\/exec/);
  assert.ok(html.indexOf('class="video-banner"') < html.indexOf('id="featured"'));
});

test("automatic anonymous token keeps protected game clients usable without storing a key", () => {
  assert.match(sourceJs, /requestAnonymousAccessToken/);
  assert.match(sourceJs, /accessToken = token/);
  assert.doesNotMatch(sourceJs, /localStorage\.setItem\([^\n]*access/i);
});

test("desktop layout and hosting target remain configured", () => {
  assert.match(css, /grid-template-columns:\s*repeat\(5,/);
  assert.equal(JSON.parse(firebase).hosting.target, "zaplyhub");
});
