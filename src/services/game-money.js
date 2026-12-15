import { MARATHON_BEST_KEY } from "../blocks/services/local-best.js";
import { ATTENDANCE_BONUS, ATTENDANCE_TARGET, attendanceDate, prizeForRoll, randomDailyRoll } from "../domain/daily-roulette.js";

export const WALLET_KEY = "zaply.wallet.v1";
export const WALLET_UPDATED = "zaply:wallet-updated";
export const WAGER_DELTA_KEY = "zaply.wallet.wager-delta.v1";
export const WAGER_GUEST_KEY = "zaply.wallet.guest.v1";
export const SCORE_PER_MONEY = 1000;

function amount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function readWalletRecord(storage) {
  try {
    const record = JSON.parse(storage.getItem(WALLET_KEY)) || {};
    const attendance = record.attendance || {};
    return {
      balance: amount(record.balance),
      bestScore: amount(record.bestScore),
      attendance: {
        day: typeof attendance.day === "string" ? attendance.day : "",
        days: amount(attendance.days),
        prize: amount(attendance.prize),
        bonus: amount(attendance.bonus),
      },
    };
  } catch {
    return { balance: 0, bestScore: 0, attendance: { day: "", days: 0, prize: 0, bonus: 0 } };
  }
}

export function readWallet(storage) {
  const { balance, bestScore } = readWalletRecord(storage);
  return { balance: balance + wagerDelta(storage), bestScore };
}

export const readSoloEarnings = storage => readWalletRecord(storage).balance;

function wagerDelta(storage) {
  try {
    const delta = Number(storage.getItem(WAGER_DELTA_KEY));
    return Number.isSafeInteger(delta) ? delta : 0;
  } catch { return 0; }
}

export function rememberWagerDelta(storage, wallet) {
  if (!Number.isSafeInteger(wallet?.delta)) return;
  storage.setItem(WAGER_DELTA_KEY, String(wallet.delta));
  window.dispatchEvent(new Event(WALLET_UPDATED));
}
function withWalletLock(change) {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(WALLET_KEY, change).catch(change) : Promise.resolve(change());
}

export function settleMarathonMoney(storage, score = 0) {
  return withWalletLock(() => {
    const wallet = readWalletRecord(storage);
    try {
      const legacyBest = amount(Number(storage.getItem(MARATHON_BEST_KEY)));
      const previousBest = Math.max(wallet.bestScore, legacyBest);
      const bestScore = Math.max(previousBest, amount(score));
      const value = (points) => Math.floor(points / SCORE_PER_MONEY);
      const isNew = bestScore > previousBest;
      const earned = isNew ? Math.max(1, value(bestScore) - value(previousBest)) : 0;
      const balance = wallet.balance + value(previousBest) - value(wallet.bestScore) + earned;
      if (bestScore > wallet.bestScore) storage.setItem(WALLET_KEY, JSON.stringify({ ...wallet, balance, bestScore }));
      return { balance, bestScore, earned, isNew };
    } catch {
      return { balance: wallet.balance, bestScore: wallet.bestScore, earned: 0, isNew: false, storageError: true };
    }
  });
}

export function readAttendance(storage, date = new Date()) {
  const { balance, attendance } = readWalletRecord(storage);
  return { ...attendance, balance: balance + wagerDelta(storage), canSpin: attendance.day < attendanceDate(date) };
}

export function claimDailyMoney(storage, { date = new Date(), roll = randomDailyRoll } = {}) {
  const day = attendanceDate(date);
  return withWalletLock(() => {
    const wallet = readWalletRecord(storage);
    const last = wallet.attendance;
    if (last.day >= day) return { claimed: false };
    try {
      const { money: prize } = prizeForRoll(roll());
      const days = last.days + 1;
      const bonus = days % ATTENDANCE_TARGET === 0 ? ATTENDANCE_BONUS : 0;
      const balance = wallet.balance + prize + bonus;
      const attendance = { day, days, prize, bonus };
      storage.setItem(WALLET_KEY, JSON.stringify({ ...wallet, balance, attendance }));
      return { ...attendance, claimed: true, balance };
    } catch {
      return { claimed: false, storageError: true };
    }
  });
}
