import type { AttributeId, ClassId, RaceId, Rarity } from "./types";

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
