import test from "node:test";
import assert from "node:assert/strict";
import { MARATHON_BEST_KEY } from "../src/blocks/services/local-best.js";
import { claimDailyMoney, readAttendance, readWallet, settleMarathonMoney, WALLET_KEY } from "../src/services/game-money.js";
import { ATTENDANCE_BONUS, DAILY_PRIZES, attendanceDate, prizeForRoll } from "../src/domain/daily-roulette.js";
import { needsGuestName, PROFILE_KEY, readGuestName, saveGuestProfile } from "../src/ui/console-state.js";

function storage(entries = []) {
  const values = new Map(entries);
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test("an existing personal best is credited once across visits and tabs", async () => {
  const data = storage([[MARATHON_BEST_KEY, "692831"]]);
  await Promise.all([settleMarathonMoney(data), settleMarathonMoney(data)]);
  assert.deepEqual(readWallet(data), { balance: 692, bestScore: 692831 });
  assert.equal((await settleMarathonMoney(data, 500000)).earned, 0);
  assert.equal((await settleMarathonMoney(data, 692999)).earned, 1);
  assert.equal((await settleMarathonMoney(data, 693000)).earned, 1);
  assert.equal((await settleMarathonMoney(data, 693000)).earned, 0);
  assert.deepEqual(readWallet(data), { balance: 694, bestScore: 693000 });
});

test("an improved record credits only the new thresholds even after spending", async () => {
  const data = storage([[WALLET_KEY, JSON.stringify({ balance: 9, bestScore: 58200 })]]);
  const result = await settleMarathonMoney(data, 63400);
  assert.deepEqual(result, { balance: 14, bestScore: 63400, earned: 5, isNew: true });
});

test("a storage write failure does not report an awarded balance", async () => {
  const data = storage();
  const failing = { ...data, setItem() { throw new Error("quota"); } };
  assert.equal((await settleMarathonMoney(failing, 5000)).storageError, true);
  assert.deepEqual(readWallet(failing), { balance: 0, bestScore: 0 });
});

test("the guest setup is completed only by saving a valid shared name", () => {
  const data = storage([[PROFILE_KEY, JSON.stringify({ name: "기존이름", image: "" })]]);
  assert.equal(needsGuestName(data), true);
  assert.equal(saveGuestProfile(data, { name: "a", image: "" }), false);
  assert.equal(saveGuestProfile(data, { name: " 새이름 ", image: "" }), true);
  assert.equal(needsGuestName(data), false);
  assert.equal(readGuestName(data), "새이름");
  assert.equal(saveGuestProfile(data, { name: "바꾼이름", image: "" }), true);
  assert.equal(needsGuestName(data), false);
  assert.equal(readGuestName(data), "바꾼이름");
});

test("the roulette jackpot occupies precisely one of the 1,000 outcomes", () => {
  const counts = new Map();
  for (let roll = 0; roll < 1000; roll++) {
    const { money } = prizeForRoll(roll);
    counts.set(money, (counts.get(money) || 0) + 1);
  }
  assert.equal(counts.get(1000), 1);
  for (const { money, weight } of DAILY_PRIZES) assert.equal(counts.get(money), weight);
});

test("daily claiming is limited by the Korean date even across tabs and midnight", async () => {
  const data = storage();
  const date = new Date("2026-12-31T14:59:59Z");
  const next = new Date("2026-12-31T15:00:00Z");
  assert.equal(attendanceDate(date), "2026-12-31");
  assert.equal(attendanceDate(next), "2027-01-01");
  const draws = await Promise.all([claimDailyMoney(data, { date, roll: () => 0 }), claimDailyMoney(data, { date, roll: () => 0 })]);
  assert.equal(draws.filter(({ claimed }) => claimed).length, 1);
  assert.equal(readAttendance(data, date).balance, 1000);
  assert.equal(readAttendance(data, date).canSpin, false);
  assert.equal(readAttendance(data, next).canSpin, true);
  assert.equal((await claimDailyMoney(data, { date: next, roll: () => 999 })).balance, 1005);
  assert.equal((await claimDailyMoney(data, { date, roll: () => 999 })).claimed, false);
});

test("each seventh attendance earns a bonus and preserves Marathon money", async () => {
  const data = storage([[MARATHON_BEST_KEY, "58000"]]);
  for (let day = 1; day <= 14; day++) {
    const date = new Date(Date.UTC(2026, 11, day * 2));
    const result = await claimDailyMoney(data, { date, roll: () => 999 });
    assert.equal(result.days, day);
    assert.equal(result.bonus, day % 7 === 0 ? ATTENDANCE_BONUS : 0);
    if (day === 5) await settleMarathonMoney(data, 63000);
  }
  assert.deepEqual(readWallet(data), { balance: 63 + 14 * 5 + 2 * ATTENDANCE_BONUS, bestScore: 63000 });
});

test("a failed daily reward write remains eligible for another attempt", async () => {
  const data = storage();
  const failing = { ...data, setItem() { throw new Error("quota"); } };
  const date = new Date("2026-12-12T00:00:00Z");
  assert.equal((await claimDailyMoney(failing, { date, roll: () => 0 })).storageError, true);
  assert.equal(readAttendance(failing, date).canSpin, true);
  assert.equal(readWallet(failing).balance, 0);
});
