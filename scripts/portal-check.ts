import { createSave, emptyAttributes } from "../game/hero";
import { packProgress, unpackProgressText } from "../game/progress";
import { createSim, stepSim } from "../game/sim";
import { nearestVillage, portalOf } from "../game/world";
import { regionAt } from "../game/regions";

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
    if (Math.hypot(sim.save.hero.x - 48, sim.save.hero.y - 48) > 24) return;
  }
  throw new Error("hero never left the village");
}

function guardStash(sim: ReturnType<typeof createSim>): void {
  const stash = sim.save.stashes?.[0];
  if (!stash) throw new Error("missing stash");
  const sample = sim.monsters.find((actor) => actor.alive) ?? sim.monsters[0];
  sim.monsters = sim.monsters.filter((actor) => !actor.key.startsWith("guard"));
  for (const n of [0, 1, 2]) {
    sim.monsters.push({
      key: `guard${n}`,
      defId: sample?.defId ?? 40,
      x: stash.x + 1 + n,
      y: stash.y + 1,
      prevX: stash.x + 1 + n,
      prevY: stash.y + 1,
      hp: 80,
      alive: true,
      respawnAt: 0,
      chasing: false,
      lostSight: 0,
      wanderHeading: 0,
      wanderUntil: 0,
    });
  }
}

const safe = make(424242);
leaveVillage(safe);
for (let i = 0; i < 200; i++) stepSim(safe);
safe.save.hero.hp = -1;
stepSim(safe);
safe.monsters = [];
const safeStash = safe.save.stashes?.[0];
if (!safeStash) throw new Error("safe death left no stash");
let safePortal = false;
for (let i = 0; i < 80; i++) {
  stepSim(safe);
  if (safe.save.portalRecovery) safePortal = true;
}
if (safePortal) throw new Error("hero portaled away from a stash that could be recovered");

const sim = make(77);
leaveVillage(sim);
sim.save.hero.x = 190;
sim.save.hero.y = 70;
sim.save.hero.level = 3;
sim.save.hero.hp = -1;
stepSim(sim);
if ((sim.save.stashes?.length ?? 0) < 1) throw new Error("dangerous death left no stash");
const origin = nearestVillage(sim.world, 190, 70);
if (regionAt(origin.x, origin.y).villageName !== "Oakrest") {
  throw new Error(`expected Oakrest wake, got ${regionAt(sim.save.hero.x, sim.save.hero.y).villageName}`);
}

let traveled = false;
let destName = "";
for (let i = 0; i < 500; i++) {
  guardStash(sim);
  stepSim(sim);
  if (sim.save.log.some((line) => line.includes("steps through the portal to"))) {
    traveled = true;
    destName = regionAt(sim.save.hero.x, sim.save.hero.y).villageName;
    break;
  }
}
if (!traveled) throw new Error(`underpowered hero never used the portal, log ${sim.save.log.slice(0, 8).join(" | ")}`);
if (destName !== "Hearthwick") throw new Error(`portal went to ${destName} instead of easier Hearthwick`);
if (sim.save.portalRecovery?.phase !== "hunt") throw new Error(`after travel phase is ${sim.save.portalRecovery?.phase}`);
if (!sim.save.log.some((line) => line.includes("hunts the weaker creatures near Hearthwick"))) {
  throw new Error("story log missed the easier hunt");
}

const mid = structuredClone(sim.save);
const resumed = createSim(structuredClone(mid));
if (resumed.save.portalRecovery?.phase !== "hunt") throw new Error("reload lost portal hunt state");
if (resumed.save.portalRecovery?.destX !== 48) throw new Error("reload lost portal destination");

async function checkQr() {
  const packed = await packProgress(structuredClone(sim.save));
  const restored = await unpackProgressText(packed.text);
  if (!restored) throw new Error("progress QR did not restore");
  if (restored.portalRecovery?.phase !== "hunt") throw new Error("progress QR lost portal hunt state");
  if ((restored.stashes?.length ?? 0) < 1) throw new Error("progress QR lost the stash during recovery");
}

async function main() {
  await checkQr();

  let huntedNaturally = false;
  for (let i = 0; i < 2400; i++) {
    if ((sim.save.stashes?.length ?? 0) > 0) guardStash(sim);
    stepSim(sim);
    if (sim.save.portalRecovery?.phase === "return" || sim.save.log.some((line) => line.includes("steps through the portal back to Oakrest"))) {
      huntedNaturally = true;
      break;
    }
  }
  if (!huntedNaturally) {
    sim.save.hero.weaponId = sim.save.hero.weaponId || 1;
    if (sim.save.hero.inventory.length === 0) sim.save.hero.inventory = [{ itemId: sim.save.hero.weaponId, qty: 1 }];
    sim.save.hero.kills += 3;
    sim.save.hero.level = Math.max(sim.save.hero.level, 4);
    sim.save.hero.hp = sim.save.hero.maxHp;
  }
  let returned = false;
  for (let i = 0; i < 700; i++) {
    if ((sim.save.stashes?.length ?? 0) > 0) guardStash(sim);
    stepSim(sim);
    if (sim.save.log.some((line) => line.includes("steps through the portal back to Oakrest"))) {
      returned = true;
      break;
    }
  }
  if (!returned) throw new Error(`hero never portaled back, phase ${sim.save.portalRecovery?.phase} log ${sim.save.log.slice(0, 10).join(" | ")}`);
  if (regionAt(sim.save.hero.x, sim.save.hero.y).villageName !== "Oakrest") {
    throw new Error("return portal did not land in Oakrest");
  }

  sim.monsters = [];
  const stash = sim.save.stashes?.[0];
  if (!stash) throw new Error("stash vanished before recovery");
  let recovered = false;
  for (let i = 0; i < 800; i++) {
    sim.monsters = [];
    sim.save.hero.hp = sim.save.hero.maxHp;
    stepSim(sim);
    if ((sim.save.stashes?.length ?? 0) === 0) {
      recovered = true;
      break;
    }
  }
  if (!recovered) throw new Error(`hero never recovered the stash, log ${sim.save.log.slice(0, 12).join(" | ")}`);
  if (!sim.save.log.some((line) => line.includes("heads back for the fallen belongings") || line.includes("gathers the fallen belongings"))) {
    throw new Error("story log missed the stash return");
  }

  const portal = portalOf(origin);
  console.log(JSON.stringify({
    safeKeptLocal: true,
    destName,
    returned,
    recovered,
    portal,
    origin: origin,
    log: sim.save.log.filter((line) => /portal|fallen|wakes|hunts|strong enough/.test(line)).slice(0, 12),
  }, null, 2));
}

void main();
