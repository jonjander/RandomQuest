import { createSave, emptyAttributes } from "../game/hero";
import { getCatalog } from "../game/catalog";
import { packProgress, unpackProgressText } from "../game/progress";
import { createSim, stepSim } from "../game/sim";
import { canStand, nearestVillage, portalOf } from "../game/world";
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

function guardDefId(level: number): number {
  const catalog = getCatalog();
  const match = catalog.monsters.find((monster) => !monster.elite && monster.level >= level)
    ?? catalog.monsters.find((monster) => !monster.elite);
  if (!match) throw new Error("no guard monster");
  return match.id;
}

function guardSpots(sim: ReturnType<typeof createSim>, stash: { x: number; y: number }): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [];
  for (let radius = 1; radius <= 4 && spots.length < 3; radius++) {
    for (let i = 0; i < 16 && spots.length < 3; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const x = stash.x + Math.cos(angle) * radius;
      const y = stash.y + Math.sin(angle) * radius;
      if (!canStand(sim.world, x, y)) continue;
      if (spots.some((spot) => Math.hypot(spot.x - x, spot.y - y) < 0.8)) continue;
      spots.push({ x, y });
    }
  }
  if (spots.length < 3) throw new Error("could not place three stash guards");
  return spots;
}

function guardStash(sim: ReturnType<typeof createSim>, defId: number): void {
  const stash = sim.save.stashes?.[0];
  if (!stash) throw new Error("missing stash");
  const spots = guardSpots(sim, stash);
  sim.monsters = sim.monsters.filter((actor) => !actor.key.startsWith("guard"));
  for (const n of [0, 1, 2]) {
    const spot = spots[n]!;
    sim.monsters.push({
      key: `guard${n}`,
      defId,
      x: spot.x,
      y: spot.y,
      prevX: spot.x,
      prevY: spot.y,
      hp: 80,
      alive: true,
      respawnAt: 0,
      chasing: false,
      lostSight: 0,
      wanderHeading: 0,
      wanderUntil: sim.tick + 100000,
    });
  }
}

function guardsNearStash(sim: ReturnType<typeof createSim>): number {
  const stash = sim.save.stashes?.[0];
  if (!stash) return sim.monsters.filter((actor) => actor.alive && actor.key.startsWith("guard")).length;
  return sim.monsters.filter((actor) => actor.alive && actor.key.startsWith("guard") && Math.hypot(actor.x - stash.x, actor.y - stash.y) <= 11).length;
}

function stepGuarded(sim: ReturnType<typeof createSim>, defId: number): void {
  if ((sim.save.stashes?.length ?? 0) > 0) guardStash(sim, defId);
  stepSim(sim);
  if ((sim.save.stashes?.length ?? 0) > 0) guardStash(sim, defId);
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

const threatId = guardDefId(sim.save.hero.level + 3);
let traveled = false;
let destName = "";
const weak = structuredClone(sim.save);
const blocked = createSim(weak);
blocked.save.hero.x = blocked.save.stashes![0]!.x;
blocked.save.hero.y = blocked.save.stashes![0]!.y;
blocked.save.hero.hp = blocked.save.hero.maxHp;
guardStash(blocked, threatId);
stepSim(blocked);
guardStash(blocked, threatId);
if ((blocked.save.stashes?.length ?? 0) < 1) throw new Error("underpowered hero picked up a stash that was still too dangerous");

for (let i = 0; i < 500; i++) {
  stepGuarded(sim, threatId);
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

  const huntStartKills = sim.save.hero.kills;
  const huntStartLevel = sim.save.hero.level;
  let returned = false;
  let returnedWhileWeak = false;
  for (let i = 0; i < 16000; i++) {
    stepGuarded(sim, threatId);
    const huntKills = sim.save.hero.kills - huntStartKills;
    if (huntKills >= 3 && sim.save.hero.level <= huntStartLevel && (sim.save.portalRecovery?.phase === "return" || sim.save.log.some((line) => line.includes("steps through the portal back to Oakrest")))) {
      returnedWhileWeak = true;
      break;
    }
    if (sim.save.log.some((line) => line.includes("steps through the portal back to Oakrest"))) {
      returned = true;
      break;
    }
  }
  if (returnedWhileWeak) throw new Error("hero returned after hunt kills while still too weak for the guarded stash");
  if (!returned) {
    throw new Error(`hero never portaled back, phase ${sim.save.portalRecovery?.phase} level ${sim.save.hero.level} weapon ${sim.save.hero.weaponId} log ${sim.save.log.slice(0, 12).join(" | ")}`);
  }
  if (regionAt(sim.save.hero.x, sim.save.hero.y).villageName !== "Oakrest") {
    throw new Error("return portal did not land in Oakrest");
  }
  if (sim.save.hero.level <= huntStartLevel) {
    throw new Error(`hero returned without growing stronger, level ${sim.save.hero.level} from ${huntStartLevel}`);
  }
  if (guardsNearStash(sim) < 3) throw new Error("stash guards were gone when the hero returned");

  const stash = sim.save.stashes?.[0];
  if (!stash) throw new Error("stash vanished before recovery");
  let recovered = false;
  for (let i = 0; i < 1200; i++) {
    sim.save.hero.hp = Math.max(sim.save.hero.hp, Math.ceil(sim.save.hero.maxHp * 0.7));
    stepGuarded(sim, threatId);
    if ((sim.save.stashes?.length ?? 0) === 0) {
      recovered = true;
      break;
    }
  }
  if (!recovered) throw new Error(`hero never recovered the guarded stash, log ${sim.save.log.slice(0, 12).join(" | ")}`);
  const guardsAfter = sim.monsters.filter((actor) => actor.alive && actor.key.startsWith("guard")).length;
  if (guardsAfter < 3) throw new Error("stash guards were removed before the belongings were recovered");
  if (!sim.save.log.some((line) => line.includes("heads back for the fallen belongings") || line.includes("gathers the fallen belongings"))) {
    throw new Error("story log missed the stash return");
  }

  const portal = portalOf(origin);
  console.log(JSON.stringify({
    safeKeptLocal: true,
    destName,
    returned,
    recovered,
    huntStartLevel,
    returnLevel: sim.save.hero.level,
    guardsAfter,
    portal,
    origin: origin,
    log: sim.save.log.filter((line) => /portal|fallen|wakes|hunts|strong enough/.test(line)).slice(0, 12),
  }, null, 2));
}

void main();
