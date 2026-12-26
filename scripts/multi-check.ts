import { createSave, emptyAttributes } from "../game/hero";
import { createSim, stepSim } from "../game/sim";
import { canStand, hasTree, inVillage, houseAt } from "../game/world";

const SEEDS = [424242, 7, 99, 123456, 2026];

function run(seed: number) {
  const save = createSave({
    race: "human",
    classId: "warrior",
    age: 24,
    attributes: emptyAttributes(),
    debuffs: [],
    worldSeed: seed,
  });
  const sim = createSim(save);
  let combatTicks = 0;
  let otherMoved = 0;
  let otherChased = 0;
  let multiFights = 0;
  let maxEngaged = 0;
  let sawJoin = false;
  let villageMob = false;
  let roofMob = false;
  let treeHit = false;

  for (let i = 0; i < 7000; i++) {
    const before = sim.monsters.map((actor) => ({ key: actor.key, x: actor.x, y: actor.y, chasing: actor.chasing }));
    const fighting = sim.mode === "direct" || sim.mode === "turns";
    const engagedBefore = new Set(sim.engagedKeys);
    stepSim(sim);
    if (sim.save.hero.hp < 1) throw new Error(`hero died on seed ${seed}`);
    for (const actor of sim.monsters) {
      if (!actor.alive) continue;
      if (inVillage(sim.world, actor.x, actor.y)) villageMob = true;
      if (houseAt(sim.world, actor.x, actor.y)) roofMob = true;
      if (!canStand(sim.world, actor.x, actor.y) || hasTree(sim.world, actor.x + 0.5, actor.y + 0.5)) treeHit = true;
    }
    const nowFighting = sim.mode === "direct" || sim.mode === "turns";
    if (!fighting && !nowFighting) continue;
    combatTicks += 1;
    const engaged = sim.engagedKeys.filter((key) => sim.monsters.some((actor) => actor.key === key && actor.alive));
    maxEngaged = Math.max(maxEngaged, engaged.length);
    if (engaged.length > 1) multiFights += 1;
    if (sim.save.log.some((line) => line.includes("joins the fight"))) sawJoin = true;
    for (const actor of sim.monsters) {
      if (!actor.alive || engagedBefore.has(actor.key) || engaged.includes(actor.key)) continue;
      const prev = before.find((entry) => entry.key === actor.key);
      if (!prev) continue;
      const moved = Math.hypot(actor.x - prev.x, actor.y - prev.y) > 0.04;
      if (moved) otherMoved += 1;
      if (actor.chasing && Math.hypot(actor.x - sim.save.hero.x, actor.y - sim.save.hero.y) < Math.hypot(prev.x - sim.save.hero.x, prev.y - sim.save.hero.y) - 0.02) {
        otherChased += 1;
      }
    }
  }

  return { seed, combatTicks, otherMoved, otherChased, multiFights, maxEngaged, sawJoin, villageMob, roofMob, treeHit, kills: sim.save.hero.kills };
}

const rows = SEEDS.map(run);
console.log(JSON.stringify(rows, null, 2));

for (const row of rows) {
  if (row.combatTicks < 8) throw new Error(`seed ${row.seed} saw too little combat`);
  if (row.otherMoved < 4) throw new Error(`seed ${row.seed} froze other monsters during combat`);
  if (row.maxEngaged < 2 || row.multiFights < 1) throw new Error(`seed ${row.seed} never had several monsters in one fight`);
  if (!row.sawJoin) throw new Error(`seed ${row.seed} never logged a joining monster`);
  if (row.villageMob) throw new Error(`seed ${row.seed} let a monster enter a village`);
  if (row.roofMob) throw new Error(`seed ${row.seed} let a monster stand on a roof`);
  if (row.treeHit) throw new Error(`seed ${row.seed} let a monster stand in a tree`);
}
if (!rows.some((row) => row.otherChased > 0)) {
  throw new Error("no seed showed another monster chasing during combat");
}
