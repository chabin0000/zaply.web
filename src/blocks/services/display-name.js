const LAST_NAME_KEY = "zaply.blocks.lastDisplayName.v1";

export function normalizeDisplayName(value) {
  return String(value ?? "").trim().normalize("NFC");
}

export function validateDisplayName(value) {
  const name = normalizeDisplayName(value);
  const length = [...name].length;
  if (length < 3 || length > 16) return "이름은 3~16자로 입력하세요.";
  if (!/^[A-Za-z0-9가-힣_]+$/u.test(name)) return "한글, 영문, 숫자, _만 사용할 수 있습니다.";
  return "";
}

export function saveLastDisplayName(storage = localStorage, value) {
  const name = normalizeDisplayName(value);
  if (validateDisplayName(name)) return false;
  storage.setItem(LAST_NAME_KEY, name);
  return true;
}

export function loadLastDisplayName(storage = localStorage) {
  try {
    const value = normalizeDisplayName(storage?.getItem(LAST_NAME_KEY));
    return validateDisplayName(value) ? "" : value;
  } catch { return ""; }
}
