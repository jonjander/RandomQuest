import { createSave, emptyAttributes } from "../game/hero";
import { getCatalog, isRangedWeapon } from "../game/catalog";
import { createSim, stepSim } from "../game/sim";
import { REGIONS } from "../game/regions";

function make(classId: "warrior" | "rogue", seed: number) {
  const save = createSave({
    race: "human",
    classId,
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  });
  return createSim(save);
}

const warriorWeapon = getCatalog().itemById.get(make("warrior", 424242).save.hero.weaponId);
if (isRangedWeapon(warriorWeapon)) throw new Error("warrior starter should stay a melee weapon");
const rogueWeapon = getCatalog().itemById.get(make("rogue", 424242).save.hero.weaponId);
if (!isRangedWeapon(rogueWeapon)) throw new Error(`rogue starter is not ranged: ${rogueWeapon?.name}`);

const gap = Math.abs(REGIONS[1]!.villageX - REGIONS[0]!.villageX) + Math.abs(REGIONS[1]!.villageY - REGIONS[0]!.villageY);
if (gap < 140) throw new Error(`villages sit too close: ${gap}`);

let splashHits = 0;
let singleHits = 0;
let multiFights = 0;
const melee = make("warrior", 424242);
for (let i = 0; i < 8000; i++) {
  const fighting = melee.mode === "direct" || melee.mode === "turns";
  const before = new Map(melee.monsters.map((actor) => [actor.key, actor.hp]));
  const engaged = melee.engagedKeys.filter((key) => melee.monsters.some((actor) => actor.key === key && actor.alive));
  const heroBeat = fighting && melee.turn?.beat === "hero";
  stepSim(melee);
  if (melee.save.hero.hp < 0) throw new Error("warrior died");
  const nowEngaged = melee.engagedKeys.filter((key) => melee.monsters.some((actor) => actor.key === key && actor.alive));
  if (nowEngaged.length > 1) multiFights += 1;
  if (!heroBeat || engaged.length < 2) continue;
  const hurt = engaged.filter((key) => {
    const actor = melee.monsters.find((entry) => entry.key === key);
    const hp = before.get(key);
    return actor && hp !== undefined && actor.hp < hp;
  });
  if (hurt.length === 0) continue;
  if (hurt.length > 1) splashHits += 1;
  else singleHits += 1;
}
if (multiFights < 1) throw new Error("warrior never faced several monsters");
if (singleHits < 1) throw new Error("warrior never landed a single-target strike in a pack");
if (splashHits > 0) throw new Error(`ordinary warrior strikes splashed ${splashHits} times`);

let rangedShots = 0;
let closedShots = 0;
let minShotGap = Infinity;
const ranged = make("rogue", 7);
for (let i = 0; i < 8000; i++) {
  const fighting = ranged.mode === "direct" || ranged.mode === "turns";
  const target = ranged.monsters.find((actor) => actor.key === ranged.targetKey && actor.alive);
  const beforeHp = target?.hp ?? null;
  const gapBefore = target ? Math.hypot(target.x - ranged.save.hero.x, target.y - ranged.save.hero.y) : 0;
  const heroBeat = fighting && ranged.turn?.beat === "hero";
  stepSim(ranged);
  if (ranged.save.hero.hp < 0) throw new Error("rogue died");
  if (!heroBeat || !target || beforeHp === null) continue;
  const after = ranged.monsters.find((actor) => actor.key === target.key);
  if (!after || after.hp >= beforeHp) continue;
  if (!isRangedWeapon(getCatalog().itemById.get(ranged.save.hero.weaponId))) continue;
  if (gapBefore > 2.2) {
    rangedShots += 1;
    minShotGap = Math.min(minShotGap, gapBefore);
  } else {
    closedShots += 1;
  }
}
if (rangedShots < 1) throw new Error("rogue never shot from a distance");
if (minShotGap < 2.2) throw new Error(`rogue shot from too close: ${minShotGap}`);

let foundSecond = false;
let maxX = 0;
const traveler = make("warrior", 99);
for (let i = 0; i < 9000; i++) {
  stepSim(traveler);
  maxX = Math.max(maxX, traveler.save.hero.x);
  if ((traveler.save.foundVillages ?? []).some((village) => village.x === REGIONS[1]!.villageX && village.y === REGIONS[1]!.villageY)) {
    foundSecond = true;
    break;
  }
}

console.log(JSON.stringify({
  gap,
  multiFights,
  singleHits,
  splashHits,
  rangedShots,
  closedShots,
  minShotGap,
  foundSecond,
  maxX,
  travelerPos: [traveler.save.hero.x, traveler.save.hero.y],
}, null, 2));
if (!foundSecond) throw new Error(`hero never reached the second village, maxX ${maxX}`);
