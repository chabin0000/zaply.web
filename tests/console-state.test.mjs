import test from "node:test";
import assert from "node:assert/strict";
import { PREFERENCES_KEY, PROFILE_KEY, readPreferences, readProfile, saveValue } from "../src/ui/console-state.js";

function storage() { const values = new Map([["saved-game", "keep-me"]]); return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; }
test("console preferences recover from corrupt or unavailable browser storage", () => {
  const data = storage(); data.setItem(PREFERENCES_KEY, "{");
  assert.deepEqual(readPreferences(data), { theme: "light", sound: true, motion: "full" });
  assert.deepEqual(readPreferences(null), { theme: "light", sound: true, motion: "full" });
  data.setItem(PREFERENCES_KEY, JSON.stringify({ theme: "unknown", motion: "bad", sound: "false" }));
  assert.deepEqual(readPreferences(data), { theme: "light", sound: true, motion: "full" });
});
test("profile and preferences persist without touching existing game saves", () => {
  const data = storage();
  const preferences = { theme: "dark", sound: false, motion: "reduced" };
  assert.equal(saveValue(data, PREFERENCES_KEY, preferences), true);
  assert.equal(saveValue(data, PROFILE_KEY, { name: "플레이어", image: "data:image/jpeg;base64,YQ==" }), true);
  assert.deepEqual(readPreferences(data), preferences);
  assert.deepEqual(readProfile(data), { name: "플레이어", image: "data:image/jpeg;base64,YQ==" });
  assert.equal(data.getItem("saved-game"), "keep-me");
});
test("profile accepts local raster data only and gracefully reports storage errors", () => {
  const data = storage();
  for (const image of ["javascript:alert(1)", "https://example.com/a.jpg", 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,YQ==\" onerror=\"x']) {
    saveValue(data, PROFILE_KEY, { name: "  이름  ", image });
    assert.deepEqual(readProfile(data), { name: "이름", image: "" });
  }
  assert.equal(saveValue({ setItem() { throw Error("quota"); } }, PROFILE_KEY, {}), false);
});
