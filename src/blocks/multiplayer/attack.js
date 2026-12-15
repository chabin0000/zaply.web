const BASE_ATTACK = Object.freeze([0, 0, 1, 2, 4]);

export function calculateAttack({ lines, combo = 0, backToBack = false, tSpin = false }) {
  let attack = tSpin ? ([0, 2, 4, 6][lines] ?? 0) : (BASE_ATTACK[lines] ?? 0);
  if (backToBack && (lines === 4 || tSpin)) attack += 1;
  if (combo >= 2) attack += Math.min(4, Math.floor((combo + 1) / 2));
  return attack;
}

