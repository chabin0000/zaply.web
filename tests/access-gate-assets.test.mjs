import test from "node:test";
import assert from "node:assert/strict";
import { access } from "node:fs/promises";

test("the provided light and dark gate PNG files are published as first-class assets", async () => {
  await access("public/assets/zaply-gate-light.png");
  await access("public/assets/zaply-gate-dark.png");
  assert.ok(true);
});
