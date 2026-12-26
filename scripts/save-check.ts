import { createSave, emptyAttributes } from "../game/hero";
import { createSim, stepSim } from "../game/sim";
import { villageDistance, VILLAGE_X, VILLAGE_Y } from "../game/world";
import type { SaveBlob } from "../game/types";

function encode(save: SaveBlob): string {
  return Buffer.from(JSON.stringify(save), "utf8").toString("base64");
}

function decode(raw: string): SaveBlob {
  return JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as SaveBlob;
}

const save = createSave({
  race: "human",
  classId: "warrior",
  age: 24,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});

const sim = createSim(structuredClone(save));
let leftVillage = false;
for (let i = 0; i < 600; i++) {
  stepSim(sim);
  if (villageDistance(sim.world, sim.save.hero.x, sim.save.hero.y) > 22) {
    leftVillage = true;
    if (i > 90) break;
  }
}

if (!leftVillage) throw new Error("hero never left the village");

const before = {
  x: sim.save.hero.x,
  y: sim.save.hero.y,
  hp: sim.save.hero.hp,
  gold: sim.save.hero.gold,
  xp: sim.save.hero.xp,
  kills: sim.save.hero.kills,
  visits: sim.save.hero.villageVisits,
};
if (before.x === VILLAGE_X && before.y === VILLAGE_Y) {
  throw new Error("saved position is still the home village");
}

const restored = decode(encode(sim.save));
const resumed = createSim(structuredClone(restored));
const after = {
  x: resumed.save.hero.x,
  y: resumed.save.hero.y,
  hp: resumed.save.hero.hp,
  gold: resumed.save.hero.gold,
  xp: resumed.save.hero.xp,
  kills: resumed.save.hero.kills,
  visits: resumed.save.hero.villageVisits,
};

if (Math.abs(after.x - before.x) > 0.001 || Math.abs(after.y - before.y) > 0.001) {
  throw new Error(`reload moved the hero from ${before.x},${before.y} to ${after.x},${after.y}`);
}
if (after.x === VILLAGE_X && after.y === VILLAGE_Y) {
  throw new Error("reload sent the hero back to the home village");
}
if (after.hp !== before.hp || after.gold !== before.gold || after.xp !== before.xp || after.kills !== before.kills || after.visits !== before.visits) {
  throw new Error("reload lost hero state besides position");
}

console.log(JSON.stringify({ leftVillage, before, after }, null, 2));
