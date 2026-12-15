export function assetOrigin() {
  return globalThis.ZAPLY_ASSET_ORIGIN || globalThis.location?.origin || "https://zaply.local";
}

export function assetUrl(path) {
  return new URL(path, assetOrigin()).href;
}
