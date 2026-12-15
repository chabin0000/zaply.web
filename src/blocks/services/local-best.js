const keyFor = (mode) => `zaply.blocks.localBest.${mode}.v1`;

export const MARATHON_BEST_KEY = keyFor("marathon");

export function updateLocalBest(storage = localStorage, mode, result) {
  const candidate = mode === "sprint40" ? Number(result.finalTimeMs) : Number(result.score);
  const previous = Number(storage.getItem(keyFor(mode)) || 0);
  const isNew = Number.isFinite(candidate) && candidate > 0 && (!previous || (mode === "sprint40" ? candidate < previous : candidate > previous));
  if (isNew) storage.setItem(keyFor(mode), String(candidate));
  return { value: isNew ? candidate : previous, isNew };
}
