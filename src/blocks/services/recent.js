export const RECENT_KEY = "zaply.recentGames.v1";

export function readRecentlyPlayed(storage = localStorage) {
  try {
    const value = JSON.parse(storage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === "string"))].slice(0, 64) : [];
  } catch { return []; }
}

export function recordRecentlyPlayed(storage = localStorage, gameId = "blocks") {
  const next = [gameId, ...readRecentlyPlayed(storage).filter((item) => item !== gameId)].slice(0, 64);
  // A full or blocked storage area must not prevent the game from opening.
  try { storage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
  return next;
}
