import { ATTRIBUTE_IDS, type Attributes, type ClassId, type Hero, type RaceId, type SaveBlob } from "./types";
import { CLASS_BONUS, DEBUFFS, RACE_BONUS } from "./names";
import { getCatalog, starterWeapon } from "./catalog";
import { isHealPotion } from "./potions";
import { VILLAGE_X, VILLAGE_Y } from "./world";

export const BASE_POINTS = 40;
export const ATTR_MIN = 4;
export const ATTR_MAX = 16;

export function emptyAttributes(): Attributes {
  const attrs = {} as Attributes;
  for (const id of ATTRIBUTE_IDS) attrs[id] = 6;
  return attrs;
}

export function pointsSpent(attrs: Attributes): number {
  return ATTRIBUTE_IDS.reduce((sum, id) => sum + (attrs[id] - 6), 0);
}

export function debuffPoints(ids: string[]): number {
  return DEBUFFS.filter((debuff) => ids.includes(debuff.id)).reduce((sum, debuff) => sum + debuff.points, 0);
}

export function applyBirth(
  race: RaceId,
  classId: ClassId,
  age: number,
  spent: Attributes,
  debuffs: string[],
): Attributes {
  const attrs = { ...spent };
  for (const [key, value] of Object.entries(RACE_BONUS[race])) {
    attrs[key as keyof Attributes] += value ?? 0;
  }
  for (const [key, value] of Object.entries(CLASS_BONUS[classId])) {
    attrs[key as keyof Attributes] += value ?? 0;
  }
  for (const debuff of DEBUFFS) {
    if (!debuffs.includes(debuff.id)) continue;
    for (const [key, value] of Object.entries(debuff.hit)) {
      attrs[key as keyof Attributes] += value ?? 0;
    }
  }
  if (age < 25) {
    attrs.agility += 1;
    attrs.endurance += 1;
  } else if (age > 50) {
    attrs.wisdom += 1;
    attrs.perception += 1;
    attrs.agility -= 1;
  }
  for (const id of ATTRIBUTE_IDS) attrs[id] = Math.max(1, Math.min(20, attrs[id]));
  return attrs;
}

export function derived(attrs: Attributes, level: number, classId: ClassId) {
  const maxHp = 18 + attrs.vitality * 2 + attrs.constitution + level * 4;
  const maxMp = 6 + attrs.arcana + attrs.focus + attrs.faith + (classId === "mage" || classId === "cleric" ? 8 : 0) + level * 2;
  return { maxHp, maxMp };
}

const HERO_NAMES = ["Rowan", "Mira", "Alden", "Sable", "Bram", "Iris", "Quinn", "Tamsin", "Oren", "Lila"];

export function createSave(input: {
  race: RaceId;
  classId: ClassId;
  age: number;
  attributes: Attributes;
  debuffs: string[];
  worldSeed: number;
}): SaveBlob {
  const attributes = applyBirth(input.race, input.classId, input.age, input.attributes, input.debuffs);
  const { maxHp, maxMp } = derived(attributes, 1, input.classId);
  const weapon = starterWeapon(input.classId);
  const name = HERO_NAMES[input.worldSeed % HERO_NAMES.length]!;
  const hero: Hero = {
    name,
    race: input.race,
    classId: input.classId,
    age: input.age,
    attributes,
    debuffs: input.debuffs,
    level: 1,
    xp: 0,
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    gold: 12,
    x: VILLAGE_X,
    y: VILLAGE_Y,
    weaponId: weapon.id,
    armorId: null,
    inventory: [
      { itemId: weapon.id, qty: 1 },
      ...starterHealPotions(),
    ],
    kills: 0,
    lootCount: 0,
    villageVisits: 1,
    poisoned: 0,
  };
  return {
    version: 1,
    worldSeed: input.worldSeed,
    createdAt: Date.now(),
    hero,
    log: [`${name} leaves the village for the first time.`],
  };
}

function starterHealPotions(): Array<{ itemId: number; qty: number }> {
  const catalog = getCatalog();
  const wanted = ["minor", "greater-mending"];
  const slots: Array<{ itemId: number; qty: number }> = [];
  for (const kindId of wanted) {
    const item = catalog.items.find((entry) => isHealPotion(entry) && entry.healKind === kindId && entry.level <= 4)
      ?? catalog.items.find((entry) => isHealPotion(entry) && entry.healKind === kindId);
    if (item) slots.push({ itemId: item.id, qty: 1 });
  }
  if (slots.length === 0) {
    const fallback = catalog.items.find((entry) => isHealPotion(entry));
    if (fallback) slots.push({ itemId: fallback.id, qty: 2 });
  }
  return slots;
}

export function refreshVitals(hero: Hero): void {
  const next = derived(hero.attributes, hero.level, hero.classId);
  const hpRatio = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1;
  const mpRatio = hero.maxMp > 0 ? hero.mp / hero.maxMp : 1;
  hero.maxHp = next.maxHp;
  hero.maxMp = next.maxMp;
  hero.hp = Math.max(1, Math.round(hero.maxHp * hpRatio));
  hero.mp = Math.max(0, Math.round(hero.maxMp * mpRatio));
}
