import type { AttributeId, ClassId, RaceId, Rarity } from "./types";

export const RARITY_SV: Record<Rarity, string> = {
  common: "vanlig",
  rare: "sällsynt",
  epic: "episk",
  legendary: "legendarisk",
};

export const ATTRIBUTE_SV: Record<AttributeId, string> = {
  strength: "Styrka",
  dexterity: "Smidighet",
  constitution: "Fysik",
  intelligence: "Intelligens",
  wisdom: "Visdom",
  charisma: "Karisma",
  luck: "Tur",
  perception: "Uppfattning",
  willpower: "Vilja",
  endurance: "Uthållighet",
  agility: "Rörlighet",
  vitality: "Livskraft",
  focus: "Fokus",
  arcana: "Arkanum",
  faith: "Tro",
  cunning: "List",
  courage: "Mod",
  stealth: "Smygande",
  resilience: "Motstånd",
  precision: "Precision",
};

export const RACE_SV: Record<RaceId, string> = {
  human: "Människa",
  elf: "Alv",
  dwarf: "Dvärg",
  orc: "Orch",
  halfling: "Halvlängdsman",
  gnome: "Tomte",
};

export const CLASS_SV: Record<ClassId, string> = {
  warrior: "Krigare",
  mage: "Magiker",
  rogue: "Skurk",
  cleric: "Präst",
  ranger: "Jägare",
  alchemist: "Alkemist",
};

export const KIND_SV: Record<string, string> = {
  weapon: "vapen",
  armor: "rustning",
  potion: "dryck",
  poison: "gift",
  scroll: "skriftrulle",
  material: "material",
  trinket: "krimskrams",
};

export const BIOME_SV: Record<string, string> = {
  village: "By",
  plains: "Slätt",
  forest: "Skog",
  swamp: "Träsk",
  desert: "Öken",
  tundra: "Tundra",
  mountain: "Berg",
  coast: "Kust",
};

export const DEBUFFS = [
  { id: "frail", name: "Bräcklig", points: 8, hit: { constitution: -3, vitality: -2 } },
  { id: "clumsy", name: "Klumpig", points: 7, hit: { dexterity: -3, agility: -2 } },
  { id: "dull", name: "Trögtänkt", points: 7, hit: { intelligence: -3, focus: -2 } },
  { id: "cursed", name: "Förbannad tur", points: 6, hit: { luck: -4 } },
  { id: "coward", name: "Ängslig", points: 6, hit: { courage: -3, willpower: -2 } },
  { id: "farsight", name: "Närsynt", points: 5, hit: { perception: -3, precision: -1 } },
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
