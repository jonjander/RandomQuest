import { getCatalog } from "../game/catalog";
import { createSave, emptyAttributes } from "../game/hero";
import { canCarryItem, shopPrice } from "../game/shops";
import { createSim, stepSim } from "../game/sim";
import { housesOf, pathVillages, villageAt } from "../game/world";

const save = createSave({
  race: "human",
  classId: "warrior",
  age: 24,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});
const sim = createSim(save);
const village = villageAt(sim.world, save.hero.x, save.hero.y);
if (!village) throw new Error("home village missing");
const shops = pathVillages().flatMap((entry) => housesOf(entry).map((house) => house.shop));
for (const kind of ["weaponsmith", "druid", "baker", "mage", "shieldmaker", "alchemist"]) {
  if (!shops.includes(kind as typeof shops[number])) throw new Error(`missing shop ${kind}`);
}

let sawShop = false;
let sawBrowse = false;
let sawSelect = false;
let sawBuy = false;
let sawSellThenBuy = false;
let sawSell = false;
const phases = new Set<string>();
const visited = new Set<string>();

function watchShop(target: typeof sim, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    stepSim(target);
    if (target.save.hero.hp < 1) throw new Error("hero died");
    const visit = target.shopVisit;
    if (!visit) continue;
    sawShop = true;
    phases.add(visit.phase);
    visited.add(visit.shop);
    if (visit.phase === "browse") sawBrowse = true;
    if (visit.phase === "select") sawSelect = true;
    if (visit.phase === "sell") {
      sawSell = true;
      if (visit.neededSell && visit.selectedId) {
        const chosen = getCatalog().itemById.get(visit.selectedId);
        if (chosen && target.save.hero.gold >= shopPrice(chosen) && canCarryItem(target.save.hero, chosen.id)) {
          throw new Error(`sold to raise gold with ${target.save.hero.gold} gold for a ${shopPrice(chosen)} gold item`);
        }
      }
    }
    if (visit.boughtId && visit.neededSell) sawSellThenBuy = true;
    if (visit.boughtId && !visit.neededSell) sawBuy = true;
  }
}

watchShop(sim, 12000);
if (!sawSellThenBuy && sim.shopSellBuys < 1) {
  const shortSave = createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: 99,
  });
  watchShop(createSim(shortSave), 4000);
}

const summary = {
  sawShop,
  sawBrowse,
  sawSelect,
  sawSell,
  sawBuy,
  sawSellThenBuy,
  shopBuys: sim.shopBuys,
  shopSellBuys: sim.shopSellBuys,
  phases: [...phases],
  visited: [...visited],
  visits: sim.save.hero.villageVisits,
  gold: sim.save.hero.gold,
  log: sim.save.log.filter((line) => /shop|buys|sells|looks through|chooses|steps into/i.test(line)).slice(0, 12),
};
console.log(JSON.stringify(summary, null, 2));
if (!sawShop || !sawBrowse || !sawSelect) throw new Error("shop visit was not visible in the simulation");
if (!sawBuy && sim.shopBuys < 1) throw new Error("simulation never bought an item");
if (!sawSellThenBuy && sim.shopSellBuys < 1) throw new Error("simulation never sold, then bought");
