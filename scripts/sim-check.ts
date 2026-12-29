import { createSave, emptyAttributes } from "../game/hero";
import { countExplored } from "../game/fog";
import { createSim, stepSim } from "../game/sim";
import { canStand, hasTree, VILLAGE_X, VILLAGE_Y } from "../game/world";

const save = createSave({
  race: "human",
  classId: "warrior",
  age: 24,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});

const sim = createSim(save);
const startExplored = countExplored(sim.explored);
const start = { x: sim.save.hero.x, y: sim.save.hero.y };
let moved = false;
let fought = false;
let looted = false;
let returned = false;
let sawDirect = false;
let sawTurns = false;
let leftVillage = false;

for (let i = 0; i < 8000; i++) {
  stepSim(sim);
  const hero = sim.save.hero;
  if (!canStand(sim.world, hero.x, hero.y) || hasTree(sim.world, hero.x + 0.5, hero.y + 0.5)) throw new Error("hero walked through a tree");
  if (hero.x !== start.x || hero.y !== start.y) moved = true;
  if (hero.x !== VILLAGE_X || hero.y !== VILLAGE_Y) leftVillage = true;
  if (sim.mode === "direct") sawDirect = true;
  if (sim.mode === "turns") sawTurns = true;
  if (hero.kills > 0) fought = true;
  if (hero.lootCount > 0) looted = true;
  if (leftVillage && hero.villageVisits > 1 && (sim.save.foundVillages ?? []).some((village) => Math.hypot(village.x - hero.x, village.y - hero.y) <= 1.4)) returned = true;
  if (hero.hp < 0) throw new Error("hero died");
}

const summary = {
  moved,
  leftVillage,
  fought,
  looted,
  returned,
  sawDirect,
  sawTurns,
  kills: sim.save.hero.kills,
  loot: sim.save.hero.lootCount,
  visits: sim.save.hero.villageVisits,
  level: sim.save.hero.level,
  xp: sim.save.hero.xp,
  hp: sim.save.hero.hp,
  mode: sim.mode,
  pos: [sim.save.hero.x, sim.save.hero.y],
  startExplored,
  explored: countExplored(sim.explored),
  lootLine: sim.save.log.find((line) => line.includes("looted")) ?? "",
  lootCount: sim.save.hero.lootCount,
};
console.log(JSON.stringify(summary, null, 2));
if (!moved || !fought || !looted || !returned) {
  throw new Error("simulation did not complete the idle loop");
}
if (countExplored(sim.explored) <= startExplored) {
  throw new Error("map exploration did not grow from a partial start");
}
if (sim.save.hero.lootCount < 1 && (sim.save.stashes?.length ?? 0) < 1) {
  throw new Error("loot missing");
}
