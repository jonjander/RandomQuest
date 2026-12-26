import type { Hero, ItemDef } from "./types";

export type HealPotionKind = {
  id: string;
  name: string;
  share: number;
  cap: number;
  valueBonus: number;
};

export const HEAL_POTION_KINDS: HealPotionKind[] = [
  { id: "minor", name: "Minor healing draught", share: 0.1, cap: 1, valueBonus: 0 },
  { id: "half", name: "Healing draught", share: 0.5, cap: 1, valueBonus: 8 },
  { id: "full", name: "Greater healing draught", share: 1, cap: 1, valueBonus: 20 },
  { id: "mending", name: "Mending draught", share: 0.5, cap: 0.75, valueBonus: 6 },
  { id: "greater-mending", name: "Greater mending draught", share: 1, cap: 0.75, valueBonus: 14 },
];

export function healKindById(id: string | undefined): HealPotionKind | undefined {
  return HEAL_POTION_KINDS.find((kind) => kind.id === id);
}

export function isHealPotion(item: ItemDef | undefined | null): boolean {
  return Boolean(item && item.kind === "potion" && (item.healShare ?? 0) > 0);
}

export function healShareOf(item: ItemDef): number {
  return item.healShare ?? 0;
}

export function healCapOf(item: ItemDef): number {
  return item.healCap ?? 1;
}

export function healCapHp(maxHp: number, item: ItemDef): number {
  return Math.max(1, Math.round(maxHp * healCapOf(item)));
}

export function healRestoreHp(maxHp: number, item: ItemDef): number {
  return Math.max(1, Math.round(maxHp * healShareOf(item)));
}

export function healPotionHelps(hero: Hero, item: ItemDef): boolean {
  if (!isHealPotion(item) || hero.hp >= hero.maxHp) return false;
  return hero.hp < healCapHp(hero.maxHp, item);
}

export function applyHealPotion(hero: Pick<Hero, "hp" | "maxHp">, item: ItemDef): { gained: number; capped: boolean; hp: number } {
  const before = hero.hp;
  const restore = healRestoreHp(hero.maxHp, item);
  const ceiling = Math.min(hero.maxHp, healCapHp(hero.maxHp, item));
  hero.hp = Math.min(ceiling, hero.hp + restore);
  const capped = healCapOf(item) < 1 && hero.hp === ceiling && before + restore > ceiling;
  return { gained: hero.hp - before, capped, hp: hero.hp };
}

export function healShortStat(item: ItemDef): string {
  const share = Math.round(healShareOf(item) * 100);
  const cap = Math.round(healCapOf(item) * 100);
  if (cap < 100) return `Heal ${share}% to ${cap}%`;
  return `Heal ${share}%`;
}

export function healDetailLines(item: ItemDef): string[] {
  const share = Math.round(healShareOf(item) * 100);
  const cap = Math.round(healCapOf(item) * 100);
  const lines = [`Heal ${share}% of max life`];
  if (cap < 100) lines.push(`Stops at ${cap}% of max life`);
  else lines.push("Can fill the life bar");
  return lines;
}

export function healAnimLabel(item: ItemDef, capped: boolean): string {
  if (capped) return `Heal to ${Math.round(healCapOf(item) * 100)}%`;
  return `Heal ${Math.round(healShareOf(item) * 100)}%`;
}

export function potionSuffix(name: string): string {
  const match = name.match(/(?:healing draught|mana draught|antidote|strength draught|swift draught|ward draught)\s+(.+)$/i);
  return match?.[1] ?? "in a flask";
}
