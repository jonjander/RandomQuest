import { catalogCounts, getCatalog } from "../game/catalog";

const counts = catalogCounts();
const catalog = getCatalog();
const weaponIds = new Set(catalog.weapons.map((item) => item.id));
const monsterLevels = new Set(catalog.monsters.map((monster) => monster.level));

if (counts.items < 4000) throw new Error(`items ${counts.items}`);
if (counts.weapons < 1000) throw new Error(`weapons ${counts.weapons}`);
if (counts.monsters < 300) throw new Error(`monsters ${counts.monsters}`);
if (weaponIds.size !== catalog.weapons.length) throw new Error("duplicate weapons");
if (monsterLevels.size < 20) throw new Error("monster levels too narrow");
const rarities = new Set(catalog.weapons.map((weapon) => weapon.rarity));
if (catalog.weapons.some((weapon) => !weapon.rarity)) throw new Error("weapon missing rarity");
if (catalog.items.some((item) => !item.rarity)) throw new Error("item missing rarity");
if (catalog.items.some((item) => /#\d+/.test(item.name))) throw new Error("item name still has a #number");
for (const rarity of ["common", "rare", "epic", "legendary"]) {
  if (!rarities.has(rarity as "common")) throw new Error(`missing rarity ${rarity}`);
}
const uniqueNames = catalog.weapons.filter((weapon) => weapon.unique);
if (uniqueNames.length < 20) throw new Error("too few unique weapon names");
const healKinds = new Set(catalog.items.filter((item) => item.healKind).map((item) => item.healKind));
for (const kind of ["minor", "half", "full", "mending", "greater-mending"]) {
  if (!healKinds.has(kind)) throw new Error(`missing heal potion kind ${kind}`);
}
if (catalog.items.some((item) => item.healKind && (!item.healShare || !item.healCap))) {
  throw new Error("heal potion missing share or cap");
}

console.log(JSON.stringify({ ...counts, monsterLevels: monsterLevels.size, rarities: [...rarities], uniqueWeapons: uniqueNames.length }, null, 2));
