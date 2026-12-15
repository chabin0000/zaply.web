const NAME_PATTERN = /^[A-Za-z0-9_\u3131-\u318E\uAC00-\uD7A3]{3,16}$/u;

export function cleanChessDisplayName(value) {
  return typeof value === "string" ? value.trim().normalize("NFKC") : "";
}

export function normalizeChessDisplayName(value) {
  return cleanChessDisplayName(value).toLocaleLowerCase("en-US");
}

export function validateChessDisplayName(value) {
  if (typeof value !== "string") return "invalid_display_name";
  const cleaned = cleanChessDisplayName(value);
  return value === cleaned && NAME_PATTERN.test(cleaned) ? null : "invalid_display_name";
}
