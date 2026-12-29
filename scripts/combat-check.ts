import { createSave, emptyAttributes } from "../game/hero";
import { getCatalog } from "../game/catalog";
import { createSim, stepSim } from "../game/sim";

const catalog = getCatalog();
const SEEDS = [424242, 7, 99, 123456, 2026];

type Fight = {
  mode: "direct" | "turns";
  key: string;
  heroBlows: number;
  foeBlows: number;
  matched: boolean;
  kill: boolean;
  fled: boolean;
};

function matchedFight(heroLevel: number, defId: number): boolean {
  const def = catalog.monsterById.get(defId);
  if (!def) return false;
  return def.level <= heroLevel + 2;
}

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
  const fights: Fight[] = [];
  let current: Fight | null = null;
  const digitLog: string[] = [];

  for (let i = 0; i < 7000; i++) {
    const beforeKills = sim.save.hero.kills;
    const beforeHeroHp = sim.save.hero.hp;
    const watched = current ? sim.monsters.find((entry) => entry.key === current!.key) : null;
    const beforeFoeHp = watched?.hp ?? null;
    stepSim(sim);
    if (sim.save.hero.hp < 0) throw new Error(`hero died on seed ${seed}`);
    for (const line of sim.save.log) {
      if (/\d/.test(line) && /(damage|dmg|hp|hit for|deals)/i.test(line)) digitLog.push(line);
    }
    if (current) {
      const actor = sim.monsters.find((entry) => entry.key === current!.key);
      if (actor && beforeFoeHp !== null && actor.hp < beforeFoeHp) current.heroBlows += 1;
      if (actor && !actor.alive) current.kill = true;
      if (sim.save.hero.hp < beforeHeroHp) current.foeBlows += 1;
      if (sim.mode !== "direct" && sim.mode !== "turns") {
        current.kill = sim.save.hero.kills > beforeKills || current.kill;
        current.fled = sim.mode === "returning" || sim.mode === "fleeing";
        fights.push(current);
        current = null;
      } else if (sim.save.hero.kills > beforeKills) {
        current.kill = true;
      }
    }
    if (!current && (sim.mode === "direct" || sim.mode === "turns") && sim.targetKey) {
      const actor = sim.monsters.find((entry) => entry.key === sim.targetKey);
      current = {
        mode: sim.mode,
        key: sim.targetKey,
        heroBlows: 0,
        foeBlows: 0,
        matched: actor ? matchedFight(sim.save.hero.level, actor.defId) : true,
        kill: false,
        fled: false,
      };
    }
  }

  return {
    seed,
    fights,
    digitLog,
    kills: sim.save.hero.kills,
    hp: sim.save.hero.hp,
    sawDirect: fights.some((fight) => fight.mode === "direct"),
    sawTurns: fights.some((fight) => fight.mode === "turns"),
  };
}

const rows = SEEDS.map(run);
console.log(JSON.stringify(rows.map((row) => {
  const matchedKills = row.fights.filter((fight) => fight.matched && fight.kill);
  const blows = matchedKills.map((fight) => fight.heroBlows);
  return {
    seed: row.seed,
    kills: row.kills,
    hp: row.hp,
    fights: row.fights.length,
    direct: row.fights.filter((fight) => fight.mode === "direct").length,
    turns: row.fights.filter((fight) => fight.mode === "turns").length,
    matchedKills: matchedKills.length,
    minHeroBlows: blows.length ? Math.min(...blows) : 0,
    maxHeroBlows: blows.length ? Math.max(...blows) : 0,
    sample: matchedKills.slice(0, 4).map((fight) => ({
      mode: fight.mode,
      heroBlows: fight.heroBlows,
      foeBlows: fight.foeBlows,
    })),
  };
}), null, 2));

for (const row of rows) {
  if (row.digitLog.length > 0) throw new Error(`seed ${row.seed} logged damage numbers: ${row.digitLog[0]}`);
  if (row.fights.length < 3) throw new Error(`seed ${row.seed} saw too few fights`);
  const matchedKills = row.fights.filter((fight) => fight.matched && fight.kill);
  if (matchedKills.length < 1) throw new Error(`seed ${row.seed} had no matched kill`);
  for (const fight of matchedKills) {
    if (fight.heroBlows < 3) {
      throw new Error(`seed ${row.seed} ${fight.mode} matched kill ended after ${fight.heroBlows} hero blows`);
    }
    if (fight.foeBlows < 1) {
      throw new Error(`seed ${row.seed} ${fight.mode} matched kill had no answering blow`);
    }
  }
  if (!row.sawDirect) throw new Error(`seed ${row.seed} never used direct combat`);
}

if (!rows.some((row) => row.sawTurns)) {
  throw new Error("turn-based combat never appeared");
}

const turnKills = rows.flatMap((row) => row.fights.filter((fight) => fight.mode === "turns" && fight.matched && fight.kill));
if (turnKills.length < 1) throw new Error("no matched turn-based kill");
for (const fight of turnKills) {
  if (fight.heroBlows < 3) throw new Error(`turn-based matched kill ended after ${fight.heroBlows} hero blows`);
}
