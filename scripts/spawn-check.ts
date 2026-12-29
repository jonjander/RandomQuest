import { createSave, emptyAttributes } from "../game/hero";
import { createSim, monsterOnScreen, setSimView, stepSim } from "../game/sim";
import { houseAt, inVillage, villageDistance } from "../game/world";

const SEEDS = [424242, 7, 99, 123456, 2026];
const VIEWS = [
  { name: "desktop", w: 1280, h: 800 },
  { name: "iphone", w: 440, h: 956 },
] as const;

function make(seed: number, view: { w: number; h: number }) {
  const save = createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  });
  const sim = createSim(save);
  setSimView(sim, view.w, view.h);
  return sim;
}

function living(sim: ReturnType<typeof createSim>) {
  return sim.monsters.filter((actor) => actor.alive);
}

for (const view of VIEWS) {
  for (const seed of SEEDS) {
    const sim = make(seed, view);
    for (const actor of living(sim)) {
      if (monsterOnScreen(sim, actor.x, actor.y, 0)) {
        throw new Error(`${view.name} seed ${seed} started with a monster on screen at ${actor.x},${actor.y}`);
      }
      if (inVillage(sim.world, actor.x, actor.y) || houseAt(sim.world, actor.x, actor.y) || villageDistance(sim.world, actor.x, actor.y) < 28) {
        throw new Error(`${view.name} seed ${seed} started with a village monster`);
      }
    }

    let fought = false;
    let kills = 0;
    let maxAfterKill = 0;
    let crowdAfterKill = false;
    let spawnOnScreen = 0;
    let walkedOut = false;
    let startDist = villageDistance(sim.world, sim.save.hero.x, sim.save.hero.y);
    let maxDist = startDist;
    let wildernessHeld = living(sim).length > 0;
    const seen = new Set(sim.monsters.map((actor) => actor.key));
    let killTick = -1;
    let nearbyAtKill = 0;
    let killX = 0;
    let killY = 0;
    let freshNearKill = 0;

    for (let i = 0; i < 5000; i++) {
      const beforeKeys = new Set(sim.monsters.map((actor) => actor.key));
      const beforeAlive = new Set(sim.monsters.filter((actor) => actor.alive).map((actor) => actor.key));
      const beforeKills = sim.save.hero.kills;
      stepSim(sim);
      if (sim.save.hero.hp < 0) throw new Error(`${view.name} seed ${seed} hero died`);
      if (sim.spawnedOnScreen > 0) spawnOnScreen = sim.spawnedOnScreen;
      for (const actor of living(sim)) {
        if (inVillage(sim.world, actor.x, actor.y) || houseAt(sim.world, actor.x, actor.y)) {
          throw new Error(`${view.name} seed ${seed} let a monster enter a village`);
        }
        if (!beforeKeys.has(actor.key) && !seen.has(actor.key)) {
          if (monsterOnScreen(sim, actor.x, actor.y, 0)) {
            throw new Error(`${view.name} seed ${seed} spawned ${actor.key} on screen at tick ${sim.tick}`);
          }
        }
        seen.add(actor.key);
      }
      if (sim.mode === "direct" || sim.mode === "turns") fought = true;
      const dist = villageDistance(sim.world, sim.save.hero.x, sim.save.hero.y);
      maxDist = Math.max(maxDist, dist);
      if (dist > 36) walkedOut = true;
      if (living(sim).some((actor) => villageDistance(sim.world, actor.x, actor.y) >= 28)) wildernessHeld = true;
      if (sim.save.hero.kills > beforeKills) {
        kills = sim.save.hero.kills;
        killTick = sim.tick;
        killX = sim.save.hero.x;
        killY = sim.save.hero.y;
        nearbyAtKill = living(sim).filter((actor) => Math.hypot(actor.x - killX, actor.y - killY) <= 28).length;
        maxAfterKill = nearbyAtKill;
        freshNearKill = 0;
      }
      if (killTick > 0 && sim.tick > killTick && sim.tick <= killTick + 80) {
        const nearbyActors = living(sim).filter((actor) => Math.hypot(actor.x - killX, actor.y - killY) <= 28);
        maxAfterKill = Math.max(maxAfterKill, nearbyActors.length);
        const fresh = nearbyActors.filter((actor) => !beforeAlive.has(actor.key)).length;
        freshNearKill = Math.max(freshNearKill, fresh);
        if (fresh > 0) crowdAfterKill = true;
      }
    }

    if (!fought || kills < 1) throw new Error(`${view.name} seed ${seed} never fought`);
    if (spawnOnScreen > 0) throw new Error(`${view.name} seed ${seed} recorded ${spawnOnScreen} on-screen spawns`);
    if (crowdAfterKill) throw new Error(`${view.name} seed ${seed} refilled the cleared stretch with a crowd`);
    if (!walkedOut) throw new Error(`${view.name} seed ${seed} never walked outward, max village distance ${maxDist}`);
    if (!wildernessHeld) throw new Error(`${view.name} seed ${seed} left unvisited wilderness empty`);
    if ((sim.save.clearedAreas?.length ?? 0) < 1) throw new Error(`${view.name} seed ${seed} never marked a cleared area`);

    console.log(JSON.stringify({
      view: view.name,
      seed,
      kills,
      fought,
      walkedOut,
      maxDist,
      maxAfterKill,
      nearbyAtKill,
      freshNearKill,
      living: living(sim).length,
      cleared: sim.save.clearedAreas?.length ?? 0,
      spawnedOnScreen: sim.spawnedOnScreen,
    }));
  }
}
