import { rngFrom, pick, irange } from "./rng";
import { HEAL_POTION_KINDS, potionSuffix } from "./potions";
import type { BiomeId, ItemDef, ItemKind, MonsterDef, PoisonDef, SpellDef } from "./types";

const WEAPON_PREFIX = ["Rusty", "Sharp", "Heavy", "Nimble", "Gilded", "Old", "Bloody", "Icy", "Glowing", "Blessed", "Cursed", "Plain", "Royal", "Wild", "Silent"];
const WEAPON_CORE = ["sword", "axe", "club", "dagger", "spear", "staff", "bow", "crossbow", "scythe", "hammer", "whip", "knife", "lance", "saber", "flail", "longbow", "mace", "shortsword", "greatsword", "battleaxe"];
const WEAPON_SUFFIX = ["of iron", "of steel", "of bone", "of silver", "of oak", "of the north", "of the marsh", "with runes", "with spikes", "with no name", "of dwarf work", "of elf wood", "of the ruin", "with a poisoned tip", "of moonstone"];

const ARMOR_PREFIX = ["Patched", "Riveted", "Soft", "Heavy", "Light", "Blessed", "Dark", "Bright"];
const ARMOR_CORE = ["leather", "mail", "plate", "cloak", "hood", "shield", "gloves", "boots", "helm", "belt"];
const ARMOR_SUFFIX = ["of the village", "of wolf hide", "of scale", "with buckles", "of the watch", "of bark"];

const POTION_PREFIX = ["Small", "Clear", "Cloudy", "Warm", "Cold", "Sweet", "Bitter"];
const POTION_CORE = ["healing draught", "mana draught", "antidote", "strength draught", "swift draught", "ward draught"];
const POTION_SUFFIX = ["in a flask", "in a skin", "in crystal", "from the herb garden", "from the alchemist"];

const POISON_PREFIX = ["Weak", "Strong", "Creeping", "Caustic", "Sleeping", "Burning"];
const POISON_CORE = ["snake venom", "spider venom", "marsh extract", "night herb", "mushroom oil", "scorpion venom"];
const POISON_SUFFIX = ["on a needle", "in a tin", "on a blade", "in smoke", "from the swamp"];

const SCROLL_PREFIX = ["Faded", "Folded", "Sealed", "Old", "Glowing"];
const SCROLL_CORE = ["parchment", "scroll", "leaf", "sigil", "charm"];
const SCROLL_SUFFIX = ["of fire", "of ice", "of healing", "of shadow", "of lightning", "of earth"];

const MAT_PREFIX = ["Raw", "Fine", "Dry", "Wet", "Shining", "Brittle"];
const MAT_CORE = ["herb", "ore", "hide", "crystal", "feather", "root", "mushroom", "stone", "cloth", "bone"];
const MAT_SUFFIX = ["from the forest", "from the mountain", "from the coast", "from the plains", "from the tundra"];

const TRINKET_PREFIX = ["Small", "Cracked", "Holy", "Strange", "Cheap"];
const TRINKET_CORE = ["ring", "amulet", "coin", "die", "quill", "mirror", "key", "doll"];
const TRINKET_SUFFIX = ["with no power", "with a mark", "from a traveler", "of copper", "of tin"];

const MONSTER_PREFIX = ["Young", "Wild", "Hungry", "Old", "Armored", "Shade", "Marsh", "Mountain", "Night", "Frost", "Sand", "Scorched", "Mad", "Silent"];
const MONSTER_CORE = ["wolf", "goblin", "skeleton", "spider", "snake", "bear", "bandit", "spirit", "troll", "lizard", "crow", "slime", "wasp", "werewolf", "harpy", "golem", "wraith", "grouse", "scorpion", "whelp"];
const MONSTER_SUFFIX = ["of the forest", "of the plains", "of the marsh", "of the desert", "of the mountain", "of the tundra", "of the coast", "by the road", "in the mist", "underground"];

const SPELL_PREFIX = ["Small", "Sharp", "Whispered", "Heavy", "Quick", "Cold", "Hot"];
const SPELL_CORE = ["spark", "bolt", "frost", "heal", "ward", "dart", "fireball", "shade", "quake", "wind"];
const SPELL_SUFFIX = ["novice", "apprentice", "master", "of the tower", "of the temple"];

const BIOMES: BiomeId[] = ["plains", "forest", "swamp", "desert", "tundra", "mountain", "coast"];
const ELEMENTS = ["fire", "ice", "lightning", "poison", "holy", "shadow", "earth"];
const UNIQUE_FIRST = ["Ash", "Night", "Storm", "Grave", "Sun", "Ice", "Blood", "Mist", "King", "Raven", "Ember", "Moon"];
const UNIQUE_SECOND = ["edge", "warden", "fang", "song", "claw", "hammer", "bow", "spear", "axe", "staff", "blade", "point"];

function rarityFor(index: number): ItemDef["rarity"] {
  if (index % 40 === 0) return "legendary";
  if (index % 12 === 0) return "epic";
  if (index % 4 === 0) return "rare";
  return "common";
}

function rarityBonus(rarity: ItemDef["rarity"]): number {
  if (rarity === "legendary") return 9;
  if (rarity === "epic") return 5;
  if (rarity === "rare") return 2;
  return 0;
}

export type Catalog = {
  items: ItemDef[];
  weapons: ItemDef[];
  monsters: MonsterDef[];
  spells: SpellDef[];
  poisons: PoisonDef[];
  itemById: Map<number, ItemDef>;
  monsterById: Map<number, MonsterDef>;
};

let cached: Catalog | null = null;

function nameFrom(rng: () => number, a: string[], b: string[], c: string[]): string {
  return `${pick(rng, a)} ${pick(rng, b)} ${pick(rng, c)}`;
}

function makeItems(kind: ItemKind, count: number, startId: number, seed: number): ItemDef[] {
  const rng = rngFrom(seed, `items:${kind}`);
  const out: ItemDef[] = [];
  for (let i = 0; i < count; i++) {
    const level = 1 + Math.floor((i / count) * 48) + irange(rng, 0, 3);
    let name = "";
    if (kind === "weapon") name = nameFrom(rng, WEAPON_PREFIX, WEAPON_CORE, WEAPON_SUFFIX);
    else if (kind === "armor") name = nameFrom(rng, ARMOR_PREFIX, ARMOR_CORE, ARMOR_SUFFIX);
    else if (kind === "potion") {
      const core = rng() < 0.55 ? "healing draught" : pick(rng, POTION_CORE.filter((entry) => entry !== "healing draught"));
      name = `${pick(rng, POTION_PREFIX)} ${core} ${pick(rng, POTION_SUFFIX)}`;
    }
    else if (kind === "poison") name = nameFrom(rng, POISON_PREFIX, POISON_CORE, POISON_SUFFIX);
    else if (kind === "scroll") name = nameFrom(rng, SCROLL_PREFIX, SCROLL_CORE, SCROLL_SUFFIX);
    else if (kind === "material") name = nameFrom(rng, MAT_PREFIX, MAT_CORE, MAT_SUFFIX);
    else name = nameFrom(rng, TRINKET_PREFIX, TRINKET_CORE, TRINKET_SUFFIX);
    const rarity = rarityFor(i + 1);
    const unique = kind === "weapon" && (rarity === "epic" || rarity === "legendary");
    if (unique) name = `${pick(rng, UNIQUE_FIRST)}${pick(rng, UNIQUE_SECOND)}`;
    const powerBase = kind === "weapon" || kind === "armor" || kind === "poison" || kind === "scroll"
      ? 2 + Math.floor(level * 1.4) + irange(rng, 0, 4)
      : 1 + Math.floor(level / 4);
    const power = powerBase + (kind === "weapon" ? rarityBonus(rarity) : 0);
    out.push({
      id: startId + i,
      name,
      kind,
      level,
      value: 4 + level * 3 + irange(rng, 0, 12) + (kind === "weapon" ? 8 : 0) + (kind === "weapon" ? rarityBonus(rarity) * 4 : 0),
      power,
      element: kind === "weapon" || kind === "scroll" || kind === "poison" ? pick(rng, ELEMENTS) : undefined,
      rarity,
      unique,
    });
  }
  return out;
}

function dressHealingPotions(potions: ItemDef[]): void {
  let healIndex = 0;
  for (const item of potions) {
    if (!item.name.toLowerCase().includes("healing draught")) continue;
    const kind = HEAL_POTION_KINDS[healIndex % HEAL_POTION_KINDS.length]!;
    healIndex += 1;
    item.name = `${kind.name} ${potionSuffix(item.name)}`;
    item.healKind = kind.id;
    item.healShare = kind.share;
    item.healCap = kind.cap;
    item.power = Math.round(kind.share * 100);
    item.value = item.value + kind.valueBonus;
  }
}

function makeMonsters(count: number, seed: number): MonsterDef[] {
  const rng = rngFrom(seed, "monsters");
  const out: MonsterDef[] = [];
  for (let i = 0; i < count; i++) {
    const level = 1 + Math.floor((i / count) * 55) + irange(rng, 0, 2);
    const biome = BIOMES[i % BIOMES.length]!;
    const elite = i % 17 === 0;
    out.push({
      id: i + 1,
      name: `${nameFrom(rng, MONSTER_PREFIX, MONSTER_CORE, MONSTER_SUFFIX)} #${i + 1}`,
      level,
      biome,
      hp: 10 + level * 6 + (elite ? 18 : 0) + irange(rng, 0, 8),
      attack: 2 + Math.floor(level * 1.3) + (elite ? 3 : 0),
      defense: 1 + Math.floor(level * 0.6),
      xp: 8 + level * 7 + (elite ? 20 : 0),
      gold: 2 + level * 2 + irange(rng, 0, 6),
      poison: biome === "swamp" || i % 5 === 0,
      magic: biome === "mountain" || i % 7 === 0,
      elite,
    });
  }
  return out;
}

function makeSpells(count: number, seed: number): SpellDef[] {
  const rng = rngFrom(seed, "spells");
  const out: SpellDef[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: i + 1,
      name: nameFrom(rng, SPELL_PREFIX, SPELL_CORE, SPELL_SUFFIX),
      mana: 3 + (i % 9),
      power: 4 + Math.floor(i / 4) + irange(rng, 0, 5),
      school: pick(rng, ELEMENTS),
    });
  }
  return out;
}

function makePoisons(count: number, seed: number): PoisonDef[] {
  const rng = rngFrom(seed, "poisons");
  const out: PoisonDef[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: i + 1,
      name: nameFrom(rng, POISON_PREFIX, POISON_CORE, POISON_SUFFIX),
      damage: 1 + (i % 8) + irange(rng, 0, 3),
      duration: 2 + (i % 5),
    });
  }
  return out;
}

export const CATALOG_SEED = 1994;

export function getCatalog(): Catalog {
  if (cached) return cached;
  const weapons = makeItems("weapon", 1100, 1, CATALOG_SEED);
  const armor = makeItems("armor", 500, 2001, CATALOG_SEED);
  const potions = makeItems("potion", 450, 3001, CATALOG_SEED);
  dressHealingPotions(potions);
  const poisonsItems = makeItems("poison", 250, 4001, CATALOG_SEED);
  const scrolls = makeItems("scroll", 400, 5001, CATALOG_SEED);
  const materials = makeItems("material", 900, 6001, CATALOG_SEED);
  const trinkets = makeItems("trinket", 700, 7001, CATALOG_SEED);
  const items = [...weapons, ...armor, ...potions, ...poisonsItems, ...scrolls, ...materials, ...trinkets];
  const monsters = makeMonsters(320, CATALOG_SEED);
  const spells = makeSpells(140, CATALOG_SEED);
  const poisons = makePoisons(80, CATALOG_SEED);
  cached = {
    items,
    weapons,
    monsters,
    spells,
    poisons,
    itemById: new Map(items.map((item) => [item.id, item])),
    monsterById: new Map(monsters.map((monster) => [monster.id, monster])),
  };
  return cached;
}

export function catalogCounts() {
  const catalog = getCatalog();
  return {
    items: catalog.items.length,
    weapons: catalog.weapons.length,
    monsters: catalog.monsters.length,
    spells: catalog.spells.length,
    poisons: catalog.poisons.length,
    biomes: BIOMES.length + 1,
  };
}

export function starterWeapon(classId: string): ItemDef {
  const weapons = getCatalog().weapons;
  const index = Math.abs(classId.length * 17) % 40;
  return weapons[index]!;
}

export function isRangedWeapon(item: { name: string; kind?: string } | null | undefined): boolean {
  if (!item) return false;
  if (item.kind && item.kind !== "weapon") return false;
  const name = item.name.toLowerCase();
  return name.includes("crossbow") || name.includes("longbow") || name.includes("bow");
}

export function lootFor(monster: MonsterDef, worldSeed: number, roll: number): ItemDef {
  const catalog = getCatalog();
  const rng = rngFrom(worldSeed, `loot:${monster.id}:${roll}`);
  const pool = monster.level < 8
    ? catalog.items.filter((item) => item.level <= monster.level + 4)
    : catalog.items.filter((item) => item.level >= monster.level - 6 && item.level <= monster.level + 5);
  const list = pool.length > 0 ? pool : catalog.items;
  return list[Math.floor(rng() * list.length)]!;
}
