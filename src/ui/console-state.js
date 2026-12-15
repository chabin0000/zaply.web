import { normalizeDisplayName, validateDisplayName } from "../blocks/services/display-name.js";

export const PREFERENCES_KEY = "zaply-console-preferences-v1";
export const PROFILE_KEY = "zaply-console-profile-v1";
export const PROFILE_UPDATED = "zaply:profile-updated";
export const DEFAULT_PREFERENCES = Object.freeze({ theme: "light", sound: true, motion: "full" });
export const DEFAULT_PROFILE = Object.freeze({ name: "Player", image: "" });

export function safeRead(storage, key) {
  try { return JSON.parse(storage.getItem(key)) || {}; } catch { return {}; }
}

export function readPreferences(storage) {
  const value = safeRead(storage, PREFERENCES_KEY);
  return { theme: value.theme === "dark" ? "dark" : "light", sound: typeof value.sound === "boolean" ? value.sound : true, motion: value.motion === "reduced" ? "reduced" : "full" };
}

export function readProfile(storage) {
  const value = safeRead(storage, PROFILE_KEY);
  return { name: typeof value.name === "string" && value.name.trim() ? Array.from(value.name.trim()).slice(0, 40).join("") : "Player", image: typeof value.image === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value.image) && value.image.length < 1500000 ? value.image : "" };
}

export function readGuestName(storage) {
  const { name } = safeRead(storage, PROFILE_KEY);
  return validateDisplayName(name) ? "" : normalizeDisplayName(name);
}

export function needsGuestName(storage) {
  return safeRead(storage, PROFILE_KEY).nameSetupDone !== true || !readGuestName(storage);
}

export function saveGuestProfile(storage, profile) {
  const name = normalizeDisplayName(profile.name);
  if (validateDisplayName(name)) return false;
  return saveValue(storage, PROFILE_KEY, { ...profile, name, nameSetupDone: true });
}

// Never clear storage: saved games, scores and the previous catalog use other keys.
export function saveValue(storage, key, value) {
  try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function escapeMarkup(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
