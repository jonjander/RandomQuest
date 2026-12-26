import { healDetailLines, healShortStat, isHealPotion } from "./potions";
import type { AttributeId, ClassId, ItemDef, RaceId, Rarity } from "./types";

export const RARITY_SV: Record<Rarity, string> = {
  common: "common",
  rare: "rare",
  epic: "epic",
  legendary: "legendary",
};

export const ATTRIBUTE_SV: Record<AttributeId, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  constitution: "Constitution",
  intelligence: "Intelligence",
  wisdom: "Wisdom",
  charisma: "Charisma",
  luck: "Luck",
  perception: "Perception",
  willpower: "Willpower",
  endurance: "Endurance",
  agility: "Agility",
  vitality: "Vitality",
  focus: "Focus",
  arcana: "Arcana",
  faith: "Faith",
  cunning: "Cunning",
  courage: "Courage",
  stealth: "Stealth",
  resilience: "Resilience",
  precision: "Precision",
};

export const RACE_SV: Record<RaceId, string> = {
  human: "Human",
  elf: "Elf",
  dwarf: "Dwarf",
  orc: "Orc",
  halfling: "Halfling",
  gnome: "Gnome",
};

export const CLASS_SV: Record<ClassId, string> = {
  warrior: "Warrior",
  mage: "Mage",
  rogue: "Rogue",
  cleric: "Cleric",
  ranger: "Ranger",
  alchemist: "Alchemist",
};

export const KIND_SV: Record<string, string> = {
  weapon: "weapon",
  armor: "armor",
  potion: "potion",
  poison: "poison",
  scroll: "scroll",
  material: "material",
  trinket: "trinket",
};

export function plainName(name: string): string {
  return name.replace(/\s*#\d+/g, "").replace(/\s+/g, " ").trim();
}

export function itemClass(item: ItemDef): Rarity {
  return item.rarity ?? "common";
}

export function itemClassLabel(item: ItemDef): string {
  return RARITY_SV[itemClass(item)];
}

export function itemPrimaryStat(item: ItemDef): { label: string; value: number } {
  if (item.kind === "weapon" || item.kind === "poison") return { label: "Damage", value: item.power };
  if (item.kind === "armor") return { label: "Armor", value: item.power };
  if (item.kind === "potion") {
    const lower = item.name.toLowerCase();
    if (isHealPotion(item)) return { label: "Heal", value: Math.round((item.healShare ?? 0) * 100) };
    if (lower.includes("mana")) return { label: "Mana", value: item.power };
    if (lower.includes("antidote")) return { label: "Cure", value: item.power };
    if (lower.includes("strength")) return { label: "Strength", value: item.power };
    if (lower.includes("swift")) return { label: "Swiftness", value: item.power };
    if (lower.includes("ward")) return { label: "Ward", value: item.power };
  }
  return { label: "Power", value: item.power };
}

export function itemShortStat(item: ItemDef): string {
  if (isHealPotion(item)) return healShortStat(item);
  const stat = itemPrimaryStat(item);
  return `${stat.label} ${stat.value}`;
}

export function itemStatLines(item: ItemDef): string[] {
  const lines = [
    `${KIND_SV[item.kind] ?? item.kind}`,
    itemClassLabel(item),
    ...(isHealPotion(item) ? healDetailLines(item) : [itemShortStat(item)]),
    `Level ${item.level}`,
    `Value ${item.value} gold`,
  ];
  if (item.element) lines.push(`Element ${item.element}`);
  if (item.unique) lines.push("Unique");
  return lines;
}

export type NamedClass = { name: string; rarity: Rarity };

export function catalogItemNames(items: ItemDef[]): NamedClass[] {
  const seen = new Map<string, Rarity>();
  for (const item of items) {
    const name = plainName(item.name);
    if (!name || seen.has(name)) continue;
    seen.set(name, itemClass(item));
  }
  return [...seen.entries()]
    .map(([name, rarity]) => ({ name, rarity }))
    .sort((a, b) => b.name.length - a.name.length);
}

function isNameBoundary(text: string, index: number, length: number): boolean {
  const before = index === 0 || !/[A-Za-z0-9]/.test(text[index - 1]!);
  const after = index + length >= text.length || !/[A-Za-z0-9]/.test(text[index + length]!);
  return before && after;
}

export function splitNamedText(text: string, names: NamedClass[]): Array<{ text: string; rarity?: Rarity }> {
  const clean = plainName(text);
  if (!clean) return [{ text: "" }];
  const parts: Array<{ text: string; rarity?: Rarity }> = [];
  let cursor = 0;
  while (cursor < clean.length) {
    let hit: { index: number; name: string; rarity: Rarity } | null = null;
    for (const entry of names) {
      let from = cursor;
      let index = clean.indexOf(entry.name, from);
      while (index >= 0 && !isNameBoundary(clean, index, entry.name.length)) {
        from = index + 1;
        index = clean.indexOf(entry.name, from);
      }
      if (index < 0) continue;
      if (!hit || index < hit.index || (index === hit.index && entry.name.length > hit.name.length)) {
        hit = { index, name: entry.name, rarity: entry.rarity };
      }
    }
    if (!hit) {
      parts.push({ text: clean.slice(cursor) });
      break;
    }
    if (hit.index > cursor) parts.push({ text: clean.slice(cursor, hit.index) });
    parts.push({ text: hit.name, rarity: hit.rarity });
    cursor = hit.index + hit.name.length;
  }
  return parts;
}


export const BIOME_SV: Record<string, string> = {
  village: "Village",
  plains: "Plains",
  forest: "Forest",
  swamp: "Swamp",
  desert: "Desert",
  tundra: "Tundra",
  mountain: "Mountain",
  coast: "Coast",
};

export const DEBUFFS = [
  { id: "frail", name: "Frail", points: 8, hit: { constitution: -3, vitality: -2 } },
  { id: "clumsy", name: "Clumsy", points: 7, hit: { dexterity: -3, agility: -2 } },
  { id: "dull", name: "Dull", points: 7, hit: { intelligence: -3, focus: -2 } },
  { id: "cursed", name: "Cursed luck", points: 6, hit: { luck: -4 } },
  { id: "coward", name: "Anxious", points: 6, hit: { courage: -3, willpower: -2 } },
  { id: "farsight", name: "Nearsighted", points: 5, hit: { perception: -3, precision: -1 } },
] as const;

export const RACE_BONUS: Record<RaceId, Partial<Record<AttributeId, number>>> = {
  human: { charisma: 1, luck: 1 },
  elf: { dexterity: 2, perception: 1, arcana: 1 },
  dwarf: { constitution: 2, strength: 1, resilience: 1 },
  orc: { strength: 2, courage: 1, endurance: 1 },
  halfling: { luck: 2, stealth: 1, agility: 1 },
  gnome: { intelligence: 2, cunning: 1, arcana: 1 },
};

export const CLASS_BONUS: Record<ClassId, Partial<Record<AttributeId, number>>> = {
  warrior: { strength: 2, constitution: 1, courage: 1 },
  mage: { intelligence: 2, arcana: 2, focus: 1 },
  rogue: { dexterity: 2, stealth: 2, cunning: 1 },
  cleric: { faith: 2, wisdom: 1, willpower: 1 },
  ranger: { perception: 2, precision: 1, endurance: 1 },
  alchemist: { intelligence: 1, cunning: 1, focus: 2 },
};
