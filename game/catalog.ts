import { rngFrom, pick, irange } from "./rng";
import type { BiomeId, ItemDef, ItemKind, MonsterDef, PoisonDef, SpellDef } from "./types";

const WEAPON_PREFIX = ["Rostig", "Vass", "Tung", "Smidig", "Förgylld", "Gammal", "Blodig", "Isig", "Glödande", "Vigd", "Förbannad", "Enkel", "Kunglig", "Vild", "Tyst"];
const WEAPON_CORE = ["svärd", "yxa", "klubba", "dolk", "spjut", "stav", "båge", "armborst", "lie", "hammare", "piska", "kastkniv", "lans", "kroksabel", "morgonstjärna", "pilbåge", "stridsklubba", "kortsvärd", "långsvärd", "stridsyxa"];
const WEAPON_SUFFIX = ["av järn", "av stål", "av ben", "av silver", "av ek", "från norr", "från kärret", "med runor", "med taggar", "utan namn", "av dvärgasmide", "av alvträ", "från ruinen", "med giftspets", "av månsten"];

const ARMOR_PREFIX = ["Lappad", "Nitad", "Mjuk", "Tung", "Lätt", "Vigd", "Mörk", "Blank"];
const ARMOR_CORE = ["läderrustning", "ringbrynja", "plåt", "mantel", "huva", "sköld", "handskar", "stövlar", "hjälm", "bälte"];
const ARMOR_SUFFIX = ["från byn", "av vargskinn", "av fjäll", "med spännen", "från vakten", "av bark"];

const POTION_PREFIX = ["Liten", "Klar", "Grumlig", "Varm", "Kall", "Söt", "Besk"];
const POTION_CORE = ["hälsodryck", "manadryck", "motgift", "styrkedryck", "snabbhetsdryck", "skyddsdryck"];
const POTION_SUFFIX = ["i flaska", "i lägel", "i kristall", "från örtagården", "från alkemisten"];

const POISON_PREFIX = ["Svag", "Stark", "Smygande", "Frätande", "Sövande", "Brännande"];
const POISON_CORE = ["ormgift", "spindelgift", "kärrextrakt", "nattört", "svampolja", "skorpiongift"];
const POISON_SUFFIX = ["på nål", "i dosa", "på klinga", "i rök", "från träsket"];

const SCROLL_PREFIX = ["Blekt", "Vikt", "Förseglat", "Gammalt", "Lysande"];
const SCROLL_CORE = ["pergament", "rulle", "blad", "tecken", "besvärjelse"];
const SCROLL_SUFFIX = ["om eld", "om is", "om läkning", "om skugga", "om blixt", "om jord"];

const MAT_PREFIX = ["Rå", "Fin", "Torr", "Våt", "Glänsande", "Skör"];
const MAT_CORE = ["ört", "malm", "skinn", "kristall", "fjäder", "rot", "svamp", "sten", "tyg", "ben"];
const MAT_SUFFIX = ["från skogen", "från berget", "från kusten", "från slätten", "från tundran"];

const TRINKET_PREFIX = ["Liten", "Sprucken", "Helig", "Konstig", "Billig"];
const TRINKET_CORE = ["ring", "amulett", "mynt", "tärning", "fjäderpenna", "spegel", "nyckel", "docka"];
const TRINKET_SUFFIX = ["utan kraft", "med märke", "från en resande", "av koppar", "av tenn"];

const MONSTER_PREFIX = ["Ung", "Vild", "Hungrig", "Gammal", "Pansrad", "Skugg", "Kärr", "Berg", "Natt", "Frost", "Sand", "Svedd", "Galen", "Tyst"];
const MONSTER_CORE = ["varg", "goblin", "skelett", "spindel", "orm", "björn", "bandit", "and", "troll", "ödla", "kråka", "slam", "geting", "varulv", "harpya", "golem", "gast", "orre", "skorpion", "drakeunge"];
const MONSTER_SUFFIX = ["från skogen", "från slätten", "från kärret", "från öknen", "från berget", "från tundran", "från kusten", "vid vägen", "i dimman", "under jorden"];

const SPELL_PREFIX = ["Liten", "Skarp", "Viskad", "Tung", "Snabb", "Kall", "Het"];
const SPELL_CORE = ["gnista", "blixt", "frost", "läkning", "sköld", "stötpil", "eldklot", "skugga", "jordstöt", "vind"];
const SPELL_SUFFIX = ["novis", "lärling", "mästare", "från tornet", "från templet"];

const BIOMES: BiomeId[] = ["plains", "forest", "swamp", "desert", "tundra", "mountain", "coast"];
const ELEMENTS = ["eld", "is", "blixt", "gift", "helig", "skugga", "jord"];
const UNIQUE_FIRST = ["Ask", "Natt", "Storm", "Grav", "Sol", "Is", "Blod", "Dim", "Kung", "Ravn", "Eld", "Mån"];
const UNIQUE_SECOND = ["eggen", "väktaren", "tanden", "sången", "klon", "hammaren", "bågen", "spjutet", "yxan", "staven", "klingen", "udden"];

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
    else if (kind === "potion") name = nameFrom(rng, POTION_PREFIX, POTION_CORE, POTION_SUFFIX);
    else if (kind === "poison") name = nameFrom(rng, POISON_PREFIX, POISON_CORE, POISON_SUFFIX);
    else if (kind === "scroll") name = nameFrom(rng, SCROLL_PREFIX, SCROLL_CORE, SCROLL_SUFFIX);
    else if (kind === "material") name = nameFrom(rng, MAT_PREFIX, MAT_CORE, MAT_SUFFIX);
    else name = nameFrom(rng, TRINKET_PREFIX, TRINKET_CORE, TRINKET_SUFFIX);
    const rarity = kind === "weapon" ? rarityFor(i + 1) : undefined;
    const unique = kind === "weapon" && (rarity === "epic" || rarity === "legendary");
    if (unique) name = `${pick(rng, UNIQUE_FIRST)}${pick(rng, UNIQUE_SECOND)}`;
    const powerBase = kind === "weapon" || kind === "armor" || kind === "poison" || kind === "scroll"
      ? 2 + Math.floor(level * 1.4) + irange(rng, 0, 4)
      : 1 + Math.floor(level / 4);
    const power = powerBase + rarityBonus(rarity);
    out.push({
      id: startId + i,
      name: `${name} #${startId + i}`,
      kind,
      level,
      value: 4 + level * 3 + irange(rng, 0, 12) + (kind === "weapon" ? 8 : 0) + rarityBonus(rarity) * 4,
      power,
      element: kind === "weapon" || kind === "scroll" || kind === "poison" ? pick(rng, ELEMENTS) : undefined,
      rarity,
      unique,
    });
  }
  return out;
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

export function lootFor(monster: MonsterDef, worldSeed: number, roll: number): ItemDef {
  const catalog = getCatalog();
  const rng = rngFrom(worldSeed, `loot:${monster.id}:${roll}`);
  const pool = monster.level < 8
    ? catalog.items.filter((item) => item.level <= monster.level + 4)
    : catalog.items.filter((item) => item.level >= monster.level - 6 && item.level <= monster.level + 5);
  const list = pool.length > 0 ? pool : catalog.items;
  return list[Math.floor(rng() * list.length)]!;
}
