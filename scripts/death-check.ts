import { createSave, emptyAttributes } from "../game/hero";
import { packProgress, unpackProgressText } from "../game/progress";
import { createSim, stepSim } from "../game/sim";
import { nearestVillage, villageDistance } from "../game/world";

function make(seed: number) {
  return createSim(createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  }));
}

function leaveVillage(sim: ReturnType<typeof createSim>): void {
  for (let i = 0; i < 900; i++) {
    stepSim(sim);
    if (villageDistance(sim.world, sim.save.hero.x, sim.save.hero.y) > 24) return;
  }
  throw new Error("hero never left the village");
}

const sim = make(424242);
leaveVillage(sim);
for (let i = 0; i < 400; i++) stepSim(sim);

const before = {
  x: sim.save.hero.x,
  y: sim.save.hero.y,
  gold: sim.save.hero.gold,
  items: sim.save.hero.inventory.map((slot) => ({ ...slot })),
  weaponId: sim.save.hero.weaponId,
  armorId: sim.save.hero.armorId,
  hp: sim.save.hero.hp,
};
if (before.items.length < 1) throw new Error("hero had no items before death");
if (before.hp < 1) throw new Error("hero already down before the death check");

sim.save.hero.hp = -1;
stepSim(sim);

if ((sim.save.deaths ?? 0) < 1) throw new Error("death was not recorded");
if (sim.save.hero.inventory.length !== 0) throw new Error("hero woke with items");
if (sim.save.hero.gold !== 0) throw new Error("hero woke with gold");
if (sim.save.hero.weaponId !== 0) throw new Error("hero woke with a weapon");
if (sim.save.hero.hp < 1) throw new Error("hero did not wake with life");
const city = nearestVillage(sim.world, before.x, before.y);
if (villageDistance(sim.world, sim.save.hero.x, sim.save.hero.y) > 12) {
  throw new Error(`hero woke away from the nearest city at ${sim.save.hero.x},${sim.save.hero.y}`);
}
if (Math.hypot(sim.save.hero.x - city.x, sim.save.hero.y - city.y) > 12) {
  throw new Error("hero did not wake in the nearest city");
}

const stash = sim.save.stashes?.[0];
if (!stash) throw new Error("death left no stash");
const dropped = stash;
if (Math.hypot(stash.x - before.x, stash.y - before.y) > 1.2) {
  throw new Error(`stash landed at ${stash.x},${stash.y} instead of ${before.x},${before.y}`);
}
if (stash.gold !== before.gold) throw new Error("stash lost gold");
if (stash.items.length < 1) throw new Error("stash lost items");
for (const slot of before.items) {
  const kept = stash.items.find((entry) => entry.itemId === slot.itemId);
  if (!kept || kept.qty < slot.qty) throw new Error(`stash missed item ${slot.itemId}`);
}

const saved = structuredClone(sim.save);
const resumed = createSim(structuredClone(saved));
if ((resumed.save.stashes?.length ?? 0) < 1) throw new Error("reload dropped the stash");
if (resumed.save.stashes![0]!.gold !== before.gold) throw new Error("reload lost stash gold");

async function checkQr() {
  const snapshot = structuredClone(sim.save);
  const packed = await packProgress(snapshot);
  const restored = await unpackProgressText(packed.text);
  if (!restored) throw new Error("progress QR did not restore");
  if ((restored.stashes?.length ?? 0) < 1) throw new Error("progress QR lost the stash");
  if (JSON.stringify(restored.stashes) !== JSON.stringify(snapshot.stashes)) {
    throw new Error("progress QR changed the stash");
  }
}

async function main() {
  await checkQr();

  sim.monsters = sim.monsters.map((actor) => ({ ...actor, x: dropped.x + 2, y: dropped.y + 2, alive: true }));
  for (let i = 0; i < 80; i++) stepSim(sim);
  if ((sim.save.stashes?.length ?? 0) < 1) throw new Error("stash despawned");

  sim.monsters = [];
  sim.save.hero.hp = sim.save.hero.maxHp;
  sim.save.hero.x = dropped.x;
  sim.save.hero.y = dropped.y;
  sim.mode = "explore";
  sim.returnKind = "village";
  stepSim(sim);
  if ((sim.save.stashes?.length ?? 0) !== 0) throw new Error("safe pickup left the stash on the ground");
  if (sim.save.hero.inventory.length < 1) throw new Error("pickup did not restore items");
  if (sim.save.hero.gold < before.gold) throw new Error("pickup did not restore gold");
  if (sim.save.hero.weaponId < 1) throw new Error("pickup did not restore a weapon");

  const fleeSim = make(99);
  leaveVillage(fleeSim);
  fleeSim.save.hero.hp = Math.max(6, Math.floor(fleeSim.save.hero.maxHp * 0.32));
  fleeSim.hpTrail = [
    fleeSim.save.hero.maxHp,
    fleeSim.save.hero.maxHp - 1,
    Math.floor(fleeSim.save.hero.maxHp * 0.7),
    Math.floor(fleeSim.save.hero.maxHp * 0.48),
    fleeSim.save.hero.hp,
  ];
  const fleeFrom = { x: fleeSim.save.hero.x, y: fleeSim.save.hero.y };
  const cityBeforeFlee = nearestVillage(fleeSim.world, fleeFrom.x, fleeFrom.y);
  stepSim(fleeSim);
  if (fleeSim.mode !== "fleeing") throw new Error(`fast life drop did not flee, mode ${fleeSim.mode}`);
  if (!fleeSim.fleeGoal) throw new Error("flee had no goal");
  const fleeCityGap = Math.hypot(fleeSim.fleeGoal.x - cityBeforeFlee.x, fleeSim.fleeGoal.y - cityBeforeFlee.y);
  const fleeAway = Math.hypot(fleeSim.fleeGoal.x - fleeFrom.x, fleeSim.fleeGoal.y - fleeFrom.y);
  if (fleeAway < 4) throw new Error("flee goal stayed on the hero");
  const towardCity = Math.hypot(fleeFrom.x - cityBeforeFlee.x, fleeFrom.y - cityBeforeFlee.y);
  if (fleeCityGap + 1 < towardCity && fleeAway < 6) {
    throw new Error("flee only stepped toward the city");
  }

  console.log(JSON.stringify({
    diedAt: before,
    woke: {
      x: sim.save.hero.x,
      y: sim.save.hero.y,
      gold: sim.save.hero.gold,
      items: sim.save.hero.inventory.length,
      weaponId: sim.save.hero.weaponId,
      city: city,
    },
    stashKeptThenPicked: true,
    fleeMode: fleeSim.mode,
    fleeGoal: fleeSim.fleeGoal,
    fleeCityGap,
  }, null, 2));
}

void main();
