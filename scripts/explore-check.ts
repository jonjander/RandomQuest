import { createSave, emptyAttributes } from "../game/hero";
import { countExplored, emptyExplored, revealAround } from "../game/fog";
import { createSim, stepSim } from "../game/sim";
import { generateWorld, MAP_SIZE, stepToward, villageDistance, VILLAGE_X, VILLAGE_Y } from "../game/world";
import { rngFrom } from "../game/rng";

const SEEDS = [424242, 7, 99, 123456, 2026];
const TICKS = 3200;

function aimlessExplored(seed: number, ticks: number): number {
  const world = generateWorld(seed);
  const explored = emptyExplored();
  let x = VILLAGE_X;
  let y = VILLAGE_Y;
  revealAround(explored, x, y);
  for (let tick = 1; tick <= ticks; tick++) {
    const rng = rngFrom(seed, `wander:${tick}:${x}:${y}`);
    const tx = Math.max(1, Math.min(MAP_SIZE - 2, x + Math.floor(rng() * 7) - 3));
    const ty = Math.max(1, Math.min(MAP_SIZE - 2, y + Math.floor(rng() * 7) - 3));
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
  for (let i = 1; i <= ticks; i++) {
    stepSim(sim);
    const hero = sim.save.hero;
    if (villageDistance(hero.x, hero.y) > 16) {
      leftVillage = true;
      if (leftAt < 0) leftAt = i;
    }
    if (hero.kills > 0) fought = true;
    if (leftVillage && hero.villageVisits > 1 && hero.x === VILLAGE_X && hero.y === VILLAGE_Y) returned = true;
    if (hero.hp < 1) throw new Error(`hero died on seed ${seed}`);
    if (i === 200) exploredAt200 = countExplored(sim.explored);
    if (i === 800) exploredAt800 = countExplored(sim.explored);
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
}
