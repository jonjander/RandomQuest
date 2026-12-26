import { getCatalog } from "../game/catalog";
import { createSave, emptyAttributes } from "../game/hero";
import { itemShortStat, itemStatLines } from "../game/names";
import { applyHealPotion, healCapHp, isHealPotion } from "../game/potions";
import { shopStock } from "../game/shops";
import { createSim, stepSim } from "../game/sim";

const catalog = getCatalog();
const heals = catalog.items.filter((item) => isHealPotion(item));
const kinds = new Map<string, typeof heals>();
for (const item of heals) {
  const list = kinds.get(item.healKind ?? "") ?? [];
  list.push(item);
  kinds.set(item.healKind ?? "", list);
}

for (const kind of ["minor", "half", "full", "mending", "greater-mending"]) {
  if (!kinds.get(kind)?.length) throw new Error(`missing kind ${kind}`);
}

const minor = kinds.get("minor")![0]!;
const half = kinds.get("half")![0]!;
const full = kinds.get("full")![0]!;
const mending = kinds.get("greater-mending")![0]!;

if (itemShortStat(minor) !== "Heal 10%") throw new Error(`minor stat ${itemShortStat(minor)}`);
if (itemShortStat(half) !== "Heal 50%") throw new Error(`half stat ${itemShortStat(half)}`);
if (itemShortStat(full) !== "Heal 100%") throw new Error(`full stat ${itemShortStat(full)}`);
if (itemShortStat(mending) !== "Heal 100% to 75%") throw new Error(`mending stat ${itemShortStat(mending)}`);
if (!itemStatLines(mending).some((line) => line.includes("Stops at 75%"))) throw new Error("capped detail missing");

const hero = {
  hp: 10,
  maxHp: 40,
};

hero.hp = 10;
applyHealPotion(hero, minor);
if (hero.hp !== 14) throw new Error(`minor heal ${hero.hp}`);

hero.hp = 10;
applyHealPotion(hero, half);
if (hero.hp !== 30) throw new Error(`half heal ${hero.hp}`);

hero.hp = 10;
applyHealPotion(hero, full);
if (hero.hp !== 40) throw new Error(`full heal ${hero.hp}`);

hero.hp = 10;
const capped = applyHealPotion(hero, mending);
if (hero.hp !== healCapHp(40, mending) || !capped.capped) throw new Error(`capped heal ${hero.hp}`);

const save = createSave({
  race: "human",
  classId: "warrior",
  age: 24,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});
const starterKinds = new Set(
  save.hero.inventory
    .map((slot) => catalog.itemById.get(slot.itemId))
    .filter((item) => isHealPotion(item))
    .map((item) => item?.healKind),
);
if (starterKinds.size < 2) throw new Error("starter bag lacks potion variety");

const stock = shopStock("baker", save.hero, save.worldSeed, 1);
const stockKinds = new Set(stock.filter((item) => isHealPotion(item)).map((item) => item.healKind));
if (stockKinds.size < 2) throw new Error("baker stock lacks potion variety");

const sim = createSim(save);
let drank = false;
let sawCap = false;
let sawShare = false;
let seenDrinks = 0;
const drinkMoments: Array<{ line: string; hp: number; maxHp: number; label: string }> = [];
for (let i = 0; i < 8000; i++) {
  stepSim(sim);
  if (sim.save.hero.hp < 1) throw new Error("hero died");
  const drinksNow = sim.save.log.filter((line) => line.includes(" drinks "));
  if (drinksNow.length > seenDrinks) {
    const line = drinksNow[0]!;
    const heal = [...sim.fx].reverse().find((entry) => entry.kind === "heal" && entry.label && entry.label !== "Heal");
    const label = heal?.label ?? "";
    drinkMoments.push({ line, hp: sim.save.hero.hp, maxHp: sim.save.hero.maxHp, label });
    seenDrinks = drinksNow.length;
    drank = true;
    if (label.startsWith("Heal to ")) sawCap = true;
    if (/Heal (10|50|100)%/.test(label)) sawShare = true;
    const capMatch = line.match(/heals to (\d+)\/(\d+)/);
    if (label === "Heal to 75%" && capMatch) {
      const hp = Number(capMatch[1]);
      const maxHp = Number(capMatch[2]);
      if (hp !== Math.round(maxHp * 0.75)) {
        throw new Error(`capped drink left hp ${hp}/${maxHp} after ${line}`);
      }
    }
  }
}

const drinks = sim.save.log.filter((line) => line.includes(" drinks "));
console.log(JSON.stringify({
  healCount: heals.length,
  kinds: [...kinds.keys()],
  starter: [...starterKinds],
  stock: stock.map((item) => `${item.name} · ${itemShortStat(item)}`),
  drank,
  sawCap,
  sawShare,
  drinks: drinks.slice(0, 8),
  drinkMoments: drinkMoments.slice(0, 8),
}, null, 2));

if (!drank) throw new Error("simulation never drank a heal potion");
if (!sawShare && !sawCap) throw new Error("heal animation never showed a potion kind");
