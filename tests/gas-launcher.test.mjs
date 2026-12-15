import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Google Apps Script owns the ZAPLY shell and uses the Worker only as an execution origin", async () => {
  const [code, index, manifest] = await Promise.all([
    readFile("gas/Code.js", "utf8"),
    readFile("gas/Index.html", "utf8"),
    readFile("gas/appsscript.json", "utf8"),
  ]);

  assert.match(code, /createHtmlOutputFromFile\("Index"\)/);
  assert.match(index, /window\.ZAPLY_ASSET_ORIGIN="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev"/);
  assert.match(index, /<script type="module" crossorigin="anonymous" src="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/app\.js"><\/script>/);
  assert.equal((index.match(/<script/g) || []).length, 2);
  assert.equal((index.match(/data:image\/png;base64,/g) || []).length, 0);
  assert.match(index, /src="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/assets\/zaply-video-banner.png"/);
  assert.ok(Buffer.byteLength(index) < 100000, "GAS shell stays small without embedded legacy images");
  assert.doesNotMatch(index, /access-gate|gate-locked/);
  assert.match(index, /AKfycbwZxx2g_EzRWZkU9dAbPFfT_IDdCAM8mkaLagM7xheBan6sBoLli82EJUZfe14_v8Vy\/exec/);
  assert.doesNotMatch(index, /zaplyhub\.web\.app|<iframe/);
  assert.equal(JSON.parse(manifest).webapp.access, "ANYONE_ANONYMOUS");
});
