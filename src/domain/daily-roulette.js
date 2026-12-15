const koreanDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

// Clockwise wheel order. Weights are out of 1,000, independent of wedge size.
export const DAILY_PRIZES = Object.freeze([
  { money: 1000, weight: 1, color: "#ffd37a" },
  { money: 10, weight: 300, color: "#fff9ec" },
  { money: 25, weight: 90, color: "#ffe5ba" },
  { money: 100, weight: 9, color: "#fff4d8" },
  { money: 15, weight: 170, color: "#fae0b5" },
  { money: 50, weight: 30, color: "#fff1d2" },
  { money: 5, weight: 400, color: "#fff9ec" },
]);
export const ATTENDANCE_TARGET = 7;
export const ATTENDANCE_BONUS = 70;

export function attendanceDate(date = new Date()) {
  const fields = Object.fromEntries(koreanDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function prizeForRoll(roll) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= 1000) throw new RangeError("Invalid roulette roll");
  let upper = 0;
  return DAILY_PRIZES.find(({ weight }) => {
    upper += weight;
    return roll < upper;
  });
}

export function randomDailyRoll() {
  const sample = new Uint32Array(1);
  const ceiling = Math.floor(2 ** 32 / 1000) * 1000;
  do { crypto.getRandomValues(sample); } while (sample[0] >= ceiling);
  return sample[0] % 1000;
}
