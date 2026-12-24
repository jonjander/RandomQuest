/** Non-linear XP needed to leave the given level. Level 1 starts at 0 XP. */
export function xpToAdvance(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return Math.floor(36 * Math.pow(safe, 1.62) + 18 * safe);
}

export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let current = 1; current < level; current++) total += xpToAdvance(current);
  return total;
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  while (level < 99) {
    const need = xpToAdvance(level);
    if (remaining < need) return { level, into: remaining, need };
    remaining -= need;
    level += 1;
  }
  return { level: 99, into: 0, need: xpToAdvance(99) };
}

export function formatXp(xp: number): string {
  return Math.floor(xp).toLocaleString("sv-SE");
}
