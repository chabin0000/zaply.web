export function normalizeDisplayName(value) {
  return String(value ?? "").trim().normalize("NFC");
}

export function validateDisplayName(value) {
  const name = normalizeDisplayName(value);
  const length = [...name].length;
  if (length < 3 || length > 16) return "invalid_display_name_length";
  if (!/^[A-Za-z0-9가-힣_]+$/u.test(name)) return "invalid_display_name_characters";
  return "";
}
