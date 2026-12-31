import { createSave, emptyAttributes } from "../game/hero";
import { countExplored, emptyExplored, revealAround } from "../game/fog";
import { createSim, stepSim } from "../game/sim";
import { astarPath, astarStep as stepToward } from "../game/path";
import { canStand, generateWorld, hasTree, villageDistance, VILLAGE_X, VILLAGE_Y, walkable } from "../game/world";
import { regionIndexAt } from "../game/regions";
import { rngFrom } from "../game/rng";

const SEEDS = [424242, 7, 99, 123456, 2026, 456, 255971637];
const TICKS = 3200;

function aimlessExplored(seed: number, ticks: number): number {
  const world = generateWorld(seed);
  const explored = emptyExplored();
  let x = VILLAGE_X;
  let y = VILLAGE_Y;
  revealAround(explored, x, y);
  for (let tick = 1; tick <= ticks; tick++) {
    const rng = rngFrom(seed, `wander:${tick}:${x}:${y}`);
    const tx = x + Math.floor(rng() * 7) - 3;
    const ty = y + Math.floor(rng() * 7) - 3;
    const step = stepToward(world, x, y, tx, ty);
    x = step.x;
    y = step.y;
    revealAround(explored, x, y);
  }
  return countExplored(explored);
}

function smartRun(seed: number, ticks: number) {
  const save = createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  });
  const sim = createSim(save);
  let fought = false;
  let returned = false;
  let leftVillage = false;
  let leftAt = -1;
  let exploredAt200 = 0;
  let exploredAt800 = 0;
  let maxDist = 0;
  let maxRegion = 0;
  let metWild = false;
  let randomStep = false;
  for (let i = 1; i <= ticks; i++) {
    const before = { x: sim.save.hero.x, y: sim.save.hero.y };
    const deathsBefore = sim.save.deaths ?? 0;
    stepSim(sim);
    const hero = sim.save.hero;
    const step = Math.abs(hero.x - before.x) + Math.abs(hero.y - before.y);
    const portaled = sim.save.log.slice(0, 6).some((line) => line.includes("steps through the portal"));
    if (step > 2.15 && (sim.save.deaths ?? 0) === deathsBefore && !portaled) randomStep = true;
    if (!canStand(sim.world, hero.x, hero.y) || hasTree(sim.world, hero.x + 0.5, hero.y + 0.5)) throw new Error(`hero stood on a tree on seed ${seed}`);
    if (villageDistance(sim.world, hero.x, hero.y) > 16) {
      leftVillage = true;
      if (leftAt < 0) leftAt = i;
    }
    maxDist = Math.max(maxDist, Math.abs(hero.x - VILLAGE_X) + Math.abs(hero.y - VILLAGE_Y));
    maxRegion = Math.max(maxRegion, regionIndexAt(hero.x, hero.y));
    if ((sim.save.metNpcs ?? []).length > 0) metWild = true;
    if (hero.kills > 0) fought = true;
    if (leftVillage && hero.villageVisits > 1 && (sim.save.foundVillages ?? []).some((village) => Math.hypot(village.x - hero.x, village.y - hero.y) <= 1.4)) returned = true;
    if (hero.hp < 0) throw new Error(`hero died on seed ${seed}`);
    if (i === 200) exploredAt200 = countExplored(sim.explored);
    if (i === 800) exploredAt800 = countExplored(sim.explored);
  }
  const world = generateWorld(seed);
  const path = astarPath(world, VILLAGE_X, VILLAGE_Y, VILLAGE_X + 8, VILLAGE_Y);
  if (!path || path.length < 1) throw new Error(`seed ${seed} A* found no path on open ground`);
  for (const cell of path) {
    if (!walkable(world, cell.x, cell.y)) throw new Error(`seed ${seed} A* stepped onto blocked ground`);
  }
  return {
    seed,
    explored: countExplored(sim.explored),
    aimless: aimlessExplored(seed, ticks),
    kills: sim.save.hero.kills,
    visits: sim.save.hero.villageVisits,
    questsDone: sim.save.questsDone ?? 0,
    fought,
    returned,
    leftAt,
    exploredAt200,
    exploredAt800,
    maxDist,
    maxRegion,
    metWild,
    randomStep,
    metNpcs: sim.save.metNpcs ?? [],
  };
}

const rows = SEEDS.map((seed) => smartRun(seed, TICKS));
console.log(JSON.stringify(rows, null, 2));

for (const row of rows) {
  if (!row.fought || !row.returned) {
    throw new Error(`seed ${row.seed} lost combat or the village loop`);
  }
  if (row.questsDone < 1) {
    throw new Error(`seed ${row.seed} finished no quests`);
  }
  if (row.explored <= row.aimless) {
    throw new Error(`seed ${row.seed} explored ${row.explored}, not more than aimless ${row.aimless}`);
  }
  if (row.leftAt < 0 || row.leftAt > 80) {
    throw new Error(`seed ${row.seed} stayed in the village`);
  }
  if (row.exploredAt800 <= row.exploredAt200) {
    throw new Error(`seed ${row.seed} explored area stopped growing`);
  }
  if (row.randomStep) {
    throw new Error(`seed ${row.seed} jumped farther than a continuous walk`);
  }
  if (!row.metWild) {
    throw new Error(`seed ${row.seed} never met a wilderness NPC`);
  }
  if (row.maxDist < 40) {
    throw new Error(`seed ${row.seed} stayed too close to the start`);
  }
  if (row.maxRegion < 1) {
    throw new Error(`seed ${row.seed} never reached a second region`);
  }
}
