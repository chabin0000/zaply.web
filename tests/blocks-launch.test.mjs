import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("BLOCKS route receives an automatically issued runtime-only token from page memory", async () => {
  const source = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(source, /let accessToken = null/);
  assert.match(source, /showHome\(\);/);
  assert.match(source, /requestAnonymousAccessToken\(\)\.then\(\(token\) => \{ accessToken = token; \}\)/);
  assert.match(source, /getAccessToken:\s*\(\)\s*=>\s*accessToken/);
  assert.doesNotMatch(source, /localStorage\.setItem\([^\n]*access/i);
});
