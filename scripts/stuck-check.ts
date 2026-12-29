import { createSave, emptyAttributes } from "../game/hero";
import { createSim, stepSim } from "../game/sim";
import { canStand, generateWorld, hasTree, occupyTile, resumeHeroSpot, walkable } from "../game/world";
import { planHeroPath } from "../game/path";
import { emptyExplored, revealAround } from "../game/fog";

function makeSim(seed: number) {
  const save = createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  });
  return createSim(save);
}

function watch(seed: number, ticks: number) {
  const sim = makeSim(seed);
  let still = 0;
  let maxStill = 0;
  let pace = 0;
  let maxPace = 0;
  let fought = false;
  let shopped = false;
  let recovered = false;
  const trail: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= ticks; i++) {
    const before = { x: sim.save.hero.x, y: sim.save.hero.y };
    const modeBefore = sim.mode;
    stepSim(sim);
    const hero = sim.save.hero;
    if (!canStand(sim.world, hero.x, hero.y) || hasTree(sim.world, hero.x + 0.5, hero.y + 0.5)) {
      throw new Error(`seed ${seed} stood in a tree or wall`);
    }
    if (hero.hp < 1) throw new Error(`seed ${seed} died`);
    if (sim.mode === "direct" || sim.mode === "turns") fought = true;
    if (sim.mode === "shop") shopped = true;
    if (sim.save.log.some((line) => line.includes("finds another way after the path stalls"))) recovered = true;
    const moved = Math.hypot(hero.x - before.x, hero.y - before.y);
    const paused =
      sim.mode === "village"
      || (sim.mode === "shop" && sim.shopVisit && sim.shopVisit.phase !== "walk" && sim.shopVisit.phase !== "leave")
      || ((sim.mode === "direct" || sim.mode === "turns") && moved < 0.04);
    if (!paused && moved < 0.04) {
      still += 1;
      maxStill = Math.max(maxStill, still);
    } else still = 0;
    trail.push({ x: hero.x, y: hero.y });
    if (trail.length > 16) trail.shift();
    if (trail.length === 16 && sim.mode === "explore" && moved >= 0.04) {
      const xs = trail.map((step) => step.x);
      const ys = trail.map((step) => step.y);
      const span = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys);
      if (span < 1.6) {
        pace += 1;
        maxPace = Math.max(maxPace, pace);
      } else pace = 0;
    } else if (sim.mode !== "explore") pace = 0;
    void modeBefore;
  }
  return {
    seed,
    maxStill,
    maxPace,
    fought,
    shopped,
    recovered,
    recoveries: sim.recoveries,
    kills: sim.save.hero.kills,
    visits: sim.save.hero.villageVisits,
    pos: [sim.save.hero.x, sim.save.hero.y],
    mode: sim.mode,
  };
}

const hard = makeSim(1717971);
let leftPocket = false;
let hardStill = 0;
let hardMaxStill = 0;
for (let i = 1; i <= 4200; i++) {
  const before = { x: hard.save.hero.x, y: hard.save.hero.y };
  stepSim(hard);
  const moved = Math.hypot(hard.save.hero.x - before.x, hard.save.hero.y - before.y);
  if (hard.mode !== "direct" && hard.mode !== "turns" && hard.mode !== "shop" && hard.mode !== "village" && moved < 0.04) {
    hardStill += 1;
    hardMaxStill = Math.max(hardMaxStill, hardStill);
  } else hardStill = 0;
  if (Math.hypot(hard.save.hero.x - 339, hard.save.hero.y - 35) > 3) leftPocket = true;
}
if (hardMaxStill > 36) throw new Error(`seed 1717971 stayed still for ${hardMaxStill} ticks`);
if (!leftPocket && hard.save.hero.x === 339 && Math.abs(hard.save.hero.y - 35) < 0.2) {
  throw new Error("seed 1717971 stayed trapped beside the swamp trees");
}

const pace = watch(123456, 6000);
if (pace.maxPace > 28) throw new Error(`seed 123456 paced for ${pace.maxPace} ticks`);
if (pace.maxStill > 36) throw new Error(`seed 123456 stayed still for ${pace.maxStill} ticks`);

const rows = [424242, 7, 99, 2026, 456].map((seed) => watch(seed, 3600));
for (const row of rows) {
  if (row.maxStill > 40) throw new Error(`seed ${row.seed} stayed still for ${row.maxStill} ticks`);
  if (row.maxPace > 28) throw new Error(`seed ${row.seed} paced for ${row.maxPace} ticks`);
  if (!row.fought) throw new Error(`seed ${row.seed} never fought`);
}

const world = generateWorld(1717971);
const explored = emptyExplored();
revealAround(explored, 339, 35);
const path = planHeroPath(world, explored, 339, 34.99999999999999, 315, 38);
if (path.length < 1) throw new Error("path from the swamp pocket was empty");
const occupy = occupyTile(339, 34.99999999999999);
if (occupy.x !== 339 || occupy.y !== 35) throw new Error(`occupy tile ${occupy.x},${occupy.y}`);
if (!walkable(world, occupy.x, occupy.y)) throw new Error("occupy tile is blocked");

const blocked = resumeHeroSpot(world, 339.2, 34.2);
if (!canStand(world, blocked.x, blocked.y)) throw new Error("resume left the hero inside a tree");

const travel = makeSim(424242);
let left = false;
for (let i = 0; i < 700; i++) {
  stepSim(travel);
  if (Math.abs(travel.save.hero.x - 48) + Math.abs(travel.save.hero.y - 48) > 22) {
    left = true;
    break;
  }
}
if (!left) throw new Error("hero never left the village");
const saved = { x: travel.save.hero.x, y: travel.save.hero.y };
const resumed = createSim(structuredClone(travel.save));
if (Math.abs(resumed.save.hero.x - saved.x) > 0.001 || Math.abs(resumed.save.hero.y - saved.y) > 0.001) {
  throw new Error("reload moved a walkable saved position");
}

console.log(JSON.stringify({
  hard: {
    leftPocket,
    hardMaxStill,
    recoveries: hard.recoveries,
    pos: [hard.save.hero.x, hard.save.hero.y],
    mode: hard.mode,
    kills: hard.save.hero.kills,
  },
  pace,
  rows,
  pathStart: path[0],
  occupy,
  blocked,
  saved,
  resumed: [resumed.save.hero.x, resumed.save.hero.y],
}, null, 2));
