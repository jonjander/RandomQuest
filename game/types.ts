export const ATTRIBUTE_IDS = [
  "strength",
  "dexterity",
  "constitution",
  "intelligence",
  "wisdom",
  "charisma",
  "luck",
  "perception",
  "willpower",
  "endurance",
  "agility",
  "vitality",
  "focus",
  "arcana",
  "faith",
  "cunning",
  "courage",
  "stealth",
  "resilience",
  "precision",
] as const;

export type AttributeId = (typeof ATTRIBUTE_IDS)[number];
export type Attributes = Record<AttributeId, number>;

export type RaceId = "human" | "elf" | "dwarf" | "orc" | "halfling" | "gnome";
export type ClassId = "warrior" | "mage" | "rogue" | "cleric" | "ranger" | "alchemist";

export type ItemKind = "weapon" | "armor" | "potion" | "poison" | "scroll" | "material" | "trinket";
export type Rarity = "common" | "rare" | "epic" | "legendary";

export type ItemDef = {
  id: number;
  name: string;
  kind: ItemKind;
  level: number;
  value: number;
  power: number;
  element?: string;
  rarity?: Rarity;
  unique?: boolean;
  healKind?: string;
  healShare?: number;
  healCap?: number;
};

export type QuestKind = "kill" | "fetch";
export type RewardKind = "weapon" | "armor" | "money";

export type Quest = {
  id: string;
  npc: string;
  kind: QuestKind;
  title: string;
  targetId: number;
  targetName: string;
  needed: number;
  progress: number;
  rewardKind: RewardKind;
  rewardItemId: number | null;
  rewardGold: number;
  cacheX: number | null;
  cacheY: number | null;
  complete: boolean;
};

export type MonsterDef = {
  id: number;
  name: string;
  level: number;
  biome: BiomeId;
  hp: number;
  attack: number;
  defense: number;
  xp: number;
  gold: number;
  poison: boolean;
  magic: boolean;
  elite: boolean;
};

export type SpellDef = {
  id: number;
  name: string;
  mana: number;
  power: number;
  school: string;
};

export type PoisonDef = {
  id: number;
  name: string;
  damage: number;
  duration: number;
};

export type BiomeId =
  | "village"
  | "plains"
  | "forest"
  | "swamp"
  | "desert"
  | "tundra"
  | "mountain"
  | "coast";

export type TileId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type InventorySlot = { itemId: number; qty: number };

export type DeathStash = {
  x: number;
  y: number;
  gold: number;
  items: InventorySlot[];
  weaponId: number;
  armorId: number | null;
};

export type PortalPhase = "seek" | "hunt" | "return";

export type PortalRecovery = {
  phase: PortalPhase;
  destX: number;
  destY: number;
  originX: number;
  originY: number;
  stashX: number;
  stashY: number;
  huntFromKills?: number;
};

export type Hero = {
  name: string;
  race: RaceId;
  classId: ClassId;
  age: number;
  attributes: Attributes;
  debuffs: string[];
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  gold: number;
  x: number;
  y: number;
  weaponId: number;
  armorId: number | null;
  inventory: InventorySlot[];
  kills: number;
  lootCount: number;
  villageVisits: number;
  poisoned: number;
};

export type SaveBlob = {
  version: 1;
  worldSeed: number;
  createdAt: number;
  savedAt?: number;
  hero: Hero;
  log: string[];
  explored?: string;
  clearedAreas?: Array<{ x: number; y: number; until: number }>;
  stashes?: DeathStash[];
  deaths?: number;
  portalRecovery?: PortalRecovery | null;
  quests?: Quest[];
  questsDone?: number;
  foundVillages?: Array<{ x: number; y: number }>;
  pathStep?: number;
  metNpcs?: string[];
};

export type CombatMode = "explore" | "direct" | "turns" | "returning" | "fleeing" | "village" | "shop";

export type ShopKind = "weaponsmith" | "druid" | "baker" | "mage" | "shieldmaker" | "alchemist";

export type ShopPhase = "walk" | "enter" | "browse" | "select" | "sell" | "buy" | "leave";
