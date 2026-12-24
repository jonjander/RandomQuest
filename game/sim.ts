import { getCatalog, lootFor } from "./catalog";
import { countExplored, isExplored, packExplored, revealAround, unpackExplored, VISION } from "./fog";
import {
  activeFetchCache,
  activeKillTarget,
  ensureQuests,
  noteFetch,
  noteKill,
  offerQuests,
  questItemIds,
  readyToTurnIn,
  turnInQuests,
} from "./quests";
import { rngFrom } from "./rng";
import { BIOME_SV, CLASS_SV } from "./names";
import { levelFromXp } from "./xp";
import { refreshVitals } from "./hero";
import {
  MAP_SIZE,
  VILLAGE_X,
  VILLAGE_Y,
  biomeAt,
  findNearestWalkable,
  generateWorld,
  houseAt,
  inBounds,
  inVillage,
  isInsideHouse,
  stepToward,
  villageDistance,
  walkable,
  type WorldMap,
} from "./world";
import type { CombatMode, Hero, MonsterDef, SaveBlob } from "./types";

export type MonsterActor = {
  key: string;
  defId: number;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  respawnAt: number;
};

export type TurnState = {
  monsterKey: string;
  round: number;
  heroHp: number;
  foeHp: number;
  lines: string[];
  done: boolean;
};

export type BattleView = {
  title: string;
  lines: string[];
  holdUntil: number;
};

export type FxKind = "hit" | "hurt" | "spell" | "poison" | "loot" | "gold" | "heal" | "level" | "quest" | "retreat";

export type FxCue = {
  kind: FxKind;
  at: number;
};

export type Sim = {
  save: SaveBlob;
  world: WorldMap;
  monsters: MonsterActor[];
  explored: Uint8Array;
  mode: CombatMode;
  targetKey: string | null;
  turn: TurnState | null;
  battle: BattleView | null;
  tick: number;
  flash: string;
  fx: FxCue[];
  houseTarget: { x: number; y: number } | null;
  houseUntil: number;
  enteredHouse: boolean;
  trail: Array<{ x: number; y: number }>;
  wanderGoal: { x: number; y: number } | null;
  wanderAge: number;
  lastDx: number;
  lastDy: number;
  leavingVillage: boolean;
  questPatience: number;
};

export const BAG_CAPACITY = 12;
const TRAIL_LIMIT = 36;
const STEP_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function pushLog(sim: Sim, line: string): void {
  sim.save.log.unshift(line);
  sim.save.log = sim.save.log.slice(0, 200);
  sim.flash = line;
}

function cue(sim: Sim, kind: FxKind): void {
  const now = Date.now();
  const last = sim.fx[sim.fx.length - 1];
  if (last && last.kind === kind && now - last.at < 180) return;
  sim.fx.push({ kind, at: now });
  if (sim.fx.length > 8) sim.fx.splice(0, sim.fx.length - 8);
}

function cueQuest(sim: Sim, lines: string[]): void {
  if (lines.length > 0) cue(sim, "quest");
}

function noteBattle(sim: Sim, title: string, line: string): void {
  const lines = sim.battle && sim.battle.holdUntil === 0 ? [...sim.battle.lines, line] : [line];
  sim.battle = { title, lines: lines.slice(-8), holdUntil: 0 };
  pushLog(sim, line);
}

function rememberExplored(sim: Sim): void {
  const before = countExplored(sim.explored);
  revealAround(sim.explored, hero(sim).x, hero(sim).y);
  const after = countExplored(sim.explored);
  sim.save.explored = packExplored(sim.explored);
  if (after >= before + 12) {
    pushLog(sim, `${hero(sim).name} explores new ground. The map shows ${after} tiles.`);
  }
}

function hero(sim: Sim): Hero {
  return sim.save.hero;
}

function monsterDef(actor: MonsterActor): MonsterDef {
  return getCatalog().monsterById.get(actor.defId)!;
}

function spawnMonsters(seed: number, world: WorldMap): MonsterActor[] {
  const catalog = getCatalog();
  const rng = rngFrom(seed, "spawns");
  const actors: MonsterActor[] = [];
  let placed = 0;
  let guard = 0;
  while (placed < 96 && guard < 8000) {
    guard += 1;
    const nearRing = placed < 18;
    const x = nearRing
      ? 48 + Math.floor(rng() * 25) - 12
      : 2 + Math.floor(rng() * (MAP_SIZE - 4));
    const y = nearRing
      ? 48 + Math.floor(rng() * 25) - 12
      : 2 + Math.floor(rng() * (MAP_SIZE - 4));
    if (!walkable(world, x, y) || inVillage(world, x, y)) continue;
    const dist = villageDistance(x, y);
    if (dist < 18) continue;
    if (nearRing && dist > 26) continue;
    const biome = biomeAt(world, x, y);
    const levelHint = nearRing ? 1 + (placed % 3) : Math.max(2, Math.min(48, Math.floor(dist / 3) + 1));
    const pool = catalog.monsters.filter(
      (monster) => monster.level >= Math.max(1, levelHint - 1) && monster.level <= levelHint + 2,
    );
    const biomePool = pool.filter((monster) => monster.biome === biome);
    const choices = biomePool.length > 0 ? biomePool : pool;
    const scaled = choices[Math.floor(rng() * choices.length)] ?? catalog.monsters[0]!;
    actors.push({
      key: `m${placed}`,
      defId: scaled.id,
      x,
      y,
      hp: scaled.hp,
      alive: true,
      respawnAt: 0,
    });
    placed += 1;
  }
  return actors;
}

function monsterGround(world: WorldMap, x: number, y: number): boolean {
  return walkable(world, x, y) && !inVillage(world, x, y) && !houseAt(world, x, y) && villageDistance(x, y) >= 16;
}

function wildernessSpot(world: WorldMap, x: number, y: number): { x: number; y: number } {
  if (monsterGround(world, x, y)) return { x, y };
  for (let r = 1; r < 28; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (monsterGround(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x: VILLAGE_X, y: VILLAGE_Y + 16 };
}

function keepMonstersWild(world: WorldMap, monsters: MonsterActor[]): void {
  for (const actor of monsters) {
    if (monsterGround(world, actor.x, actor.y)) continue;
    const spot = wildernessSpot(world, actor.x, actor.y);
    actor.x = spot.x;
    actor.y = spot.y;
  }
}

export function createSim(save: SaveBlob): Sim {
  const world = generateWorld(save.worldSeed);
  const spot = findNearestWalkable(world, save.hero.x, save.hero.y);
  save.hero.x = spot.x;
  save.hero.y = spot.y;
  const explored = unpackExplored(save.explored);
  revealAround(explored, save.hero.x, save.hero.y);
  save.explored = packExplored(explored);
  if (save.log.length === 0 || !save.log.some((line) => line.includes("map starts hidden") || line.includes("Kartan"))) {
    save.log.unshift("The map starts hidden and grows as the hero explores.");
  }
  const monsters = spawnMonsters(save.worldSeed, world);
  keepMonstersWild(world, monsters);
  ensureQuests(save);
  if ((save.quests?.length ?? 0) === 0) {
    for (const line of offerQuests(save, world, monsters)) save.log.unshift(line);
  }
  return {
    save,
    world,
    monsters,
    explored,
    mode: "explore",
    targetKey: null,
    turn: null,
    battle: null,
    tick: 0,
    flash: "",
    fx: [],
    houseTarget: null,
    houseUntil: 0,
    enteredHouse: false,
    trail: [{ x: save.hero.x, y: save.hero.y }],
    wanderGoal: null,
    wanderAge: 0,
    lastDx: 0,
    lastDy: 0,
    leavingVillage: true,
    questPatience: 0,
  };
}

function livingNear(sim: Sim): MonsterActor | null {
  const h = hero(sim);
  const wanted = activeKillTarget(sim.save);
  let best: MonsterActor | null = null;
  let bestDist = Infinity;
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    const def = monsterDef(actor);
    if (wanted !== null && def.id !== wanted) continue;
    if (wanted === null && def.level > h.level + 4) continue;
    const dist = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    if (dist < bestDist) {
      best = actor;
      bestDist = dist;
    }
  }
  if (best || wanted === null) return best;
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    const def = monsterDef(actor);
    if (def.level > h.level + 4) continue;
    const dist = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    if (dist < bestDist) {
      best = actor;
      bestDist = dist;
    }
  }
  return best;
}

function pickHuntTarget(sim: Sim): MonsterActor | null {
  const h = hero(sim);
  const wanted = activeKillTarget(sim.save);
  const rng = rngFrom(sim.save.worldSeed, `hunt:${sim.tick}:${h.x}:${h.y}:${h.kills}`);
  const candidates: Array<{ actor: MonsterActor; score: number }> = [];
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    const def = monsterDef(actor);
    if (wanted !== null && def.id !== wanted) continue;
    if (wanted === null && def.level > h.level + 4) continue;
    const dist = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    const fog = fogScore(sim.explored, actor.x, actor.y);
    const score = fog * 5 - dist * 0.22 - trailHits(sim, actor.x, actor.y) * 4 + rng() * 12;
    candidates.push({ actor, score });
  }
  if (candidates.length === 0) return wanted === null ? null : livingNear(sim);
  const fresh = candidates.filter((entry) => fogScore(sim.explored, entry.actor.x, entry.actor.y) > 0);
  const pool = fresh.length > 0 ? fresh : candidates;
  pool.sort((a, b) => b.score - a.score);
  const choices = pool.slice(0, Math.min(3, pool.length));
  return choices[Math.floor(rng() * choices.length)]!.actor;
}

function foeWithin(sim: Sim, range: number): MonsterActor | null {
  const h = hero(sim);
  let best: MonsterActor | null = null;
  let bestDist = Infinity;
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    const def = monsterDef(actor);
    if (def.level > h.level + 4) continue;
    const dist = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    if (dist > range || dist >= bestDist) continue;
    best = actor;
    bestDist = dist;
  }
  return best;
}

function fogScore(explored: Uint8Array, x: number, y: number): number {
  let score = 0;
  const r2 = VISION * VISION;
  for (let dy = -VISION; dy <= VISION; dy += 2) {
    for (let dx = -VISION; dx <= VISION; dx += 2) {
      if (dx * dx + dy * dy > r2) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      if (!isExplored(explored, nx, ny)) score += 1;
    }
  }
  return score;
}

function trailHits(sim: Sim, x: number, y: number): number {
  let hits = 0;
  for (const step of sim.trail) if (step.x === x && step.y === y) hits += 1;
  return hits;
}

function recentUnique(sim: Sim, window: number): number {
  const seen = new Set<string>();
  const start = Math.max(0, sim.trail.length - window);
  for (let i = start; i < sim.trail.length; i++) {
    const step = sim.trail[i]!;
    seen.add(`${step.x},${step.y}`);
  }
  return seen.size;
}

function unseenInside(explored: Uint8Array, x: number, y: number): boolean {
  return inBounds(x, y) && !isExplored(explored, x, y);
}

function isFrontier(explored: Uint8Array, x: number, y: number): boolean {
  if (unseenInside(explored, x, y)) return true;
  return (
    unseenInside(explored, x + 1, y)
    || unseenInside(explored, x - 1, y)
    || unseenInside(explored, x, y + 1)
    || unseenInside(explored, x, y - 1)
  );
}

function frontierGoals(sim: Sim): Array<{ x: number; y: number; dist: number }> {
  const h = hero(sim);
  const seen = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const qx = new Int16Array(MAP_SIZE * MAP_SIZE);
  const qy = new Int16Array(MAP_SIZE * MAP_SIZE);
  const qd = new Int16Array(MAP_SIZE * MAP_SIZE);
  let head = 0;
  let tail = 0;
  seen[h.y * MAP_SIZE + h.x] = 1;
  qx[tail] = h.x;
  qy[tail] = h.y;
  qd[tail] = 0;
  tail += 1;
  const goals: Array<{ x: number; y: number; dist: number }> = [];
  while (head < tail && goals.length < 36) {
    const cx = qx[head]!;
    const cy = qy[head]!;
    const dist = qd[head]!;
    head += 1;
    if (dist > 0 && isFrontier(sim.explored, cx, cy) && walkable(sim.world, cx, cy)) {
      goals.push({ x: cx, y: cy, dist });
    }
    if (dist >= 56) continue;
    for (const [dx, dy] of STEP_DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny) || !walkable(sim.world, nx, ny)) continue;
      const id = ny * MAP_SIZE + nx;
      if (seen[id]) continue;
      seen[id] = 1;
      qx[tail] = nx;
      qy[tail] = ny;
      qd[tail] = dist + 1;
      tail += 1;
    }
  }
  return goals;
}

function pickWanderGoal(sim: Sim): { x: number; y: number } {
  const h = hero(sim);
  const rng = rngFrom(sim.save.worldSeed, `goal:${sim.tick}:${h.x}:${h.y}:${h.kills}`);
  const looping = sim.trail.length >= 12 && recentUnique(sim, 12) < 6;
  const goals = frontierGoals(sim);
  if (goals.length > 0) {
    const leavingVillage = sim.leavingVillage || villageDistance(h.x, h.y) <= 18;
    const open = goals.filter((goal) => villageDistance(goal.x, goal.y) >= 18 && !inVillage(sim.world, goal.x, goal.y));
    const source = open.length > 0 ? open : goals;
    const scored = source.map((goal) => {
      const fog = fogScore(sim.explored, goal.x, goal.y);
      const outward = leavingVillage ? villageDistance(goal.x, goal.y) * 1.4 : 0;
      const score = fog * 4 + outward - goal.dist * (looping ? 0.08 : 0.32) - trailHits(sim, goal.x, goal.y) * 6 + rng() * 16;
      return { ...goal, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = leavingVillage
      ? scored.filter((goal) => villageDistance(goal.x, goal.y) >= Math.max(26, villageDistance(h.x, h.y) + 8))
      : scored;
    const choices = (pool.length > 0 ? pool : scored).slice(0, Math.min(3, (pool.length > 0 ? pool : scored).length));
    const picked = choices[Math.floor(rng() * choices.length)]!;
    return { x: picked.x, y: picked.y };
  }
  for (let attempt = 0; attempt < 16; attempt++) {
    const tx = 1 + Math.floor(rng() * (MAP_SIZE - 2));
    const ty = 1 + Math.floor(rng() * (MAP_SIZE - 2));
    if (!walkable(sim.world, tx, ty)) continue;
    if (trailHits(sim, tx, ty) > 0) continue;
    if (Math.abs(tx - h.x) + Math.abs(ty - h.y) < 8) continue;
    return { x: tx, y: ty };
  }
  return { x: h.x, y: h.y };
}

function pathCrossesVillage(world: WorldMap, x: number, y: number, tx: number, ty: number): boolean {
  let cx = x;
  let cy = y;
  for (let i = 0; i < 140; i++) {
    if (cx === tx && cy === ty) return false;
    const step = stepToward(world, cx, cy, tx, ty);
    if (step.x === cx && step.y === cy) return false;
    cx = step.x;
    cy = step.y;
    if (inVillage(world, cx, cy) || villageDistance(cx, cy) <= 12) return true;
  }
  return false;
}

function stepQuest(sim: Sim, tx: number, ty: number): boolean {
  const h = hero(sim);
  if (pathCrossesVillage(sim.world, h.x, h.y, tx, ty)) return false;
  const step = stepToward(sim.world, h.x, h.y, tx, ty);
  if (step.x === h.x && step.y === h.y) return false;
  if ((inVillage(sim.world, step.x, step.y) || villageDistance(step.x, step.y) <= 16) && villageDistance(h.x, h.y) > 16) return false;
  h.x = step.x;
  h.y = step.y;
  return true;
}

function wanderExplore(sim: Sim): void {
  const h = hero(sim);
  const goal = sim.wanderGoal;
  const arrived = Boolean(goal && h.x === goal.x && h.y === goal.y);
  const staleFog = Boolean(goal && sim.wanderAge > 8 && fogScore(sim.explored, goal.x, goal.y) === 0 && countExplored(sim.explored) < MAP_SIZE * MAP_SIZE);
  if (!goal || arrived || sim.wanderAge > 28 || staleFog) {
    sim.wanderGoal = pickWanderGoal(sim);
    sim.wanderAge = 0;
  }
  sim.wanderAge += 1;
  const target = sim.wanderGoal!;
  let step = stepToward(sim.world, h.x, h.y, target.x, target.y);
  const blocked = step.x === h.x && step.y === h.y;
  if (blocked) {
    const rng = rngFrom(sim.save.worldSeed, `step:${sim.tick}:${h.x}:${h.y}`);
    let best: { x: number; y: number; score: number } | null = null;
    for (const [dx, dy] of STEP_DIRS) {
      const nx = h.x + dx;
      const ny = h.y + dy;
      if (!walkable(sim.world, nx, ny)) continue;
      const score = fogScore(sim.explored, nx, ny) * 3
        - trailHits(sim, nx, ny) * 8
        - (dx === -sim.lastDx && dy === -sim.lastDy ? 12 : 0)
        + rng() * 7;
      if (!best || score > best.score) best = { x: nx, y: ny, score };
    }
    if (best) step = best;
    sim.wanderGoal = null;
  }
  const here = villageDistance(h.x, h.y);
  if (sim.leavingVillage && !inVillage(sim.world, h.x, h.y) && !isInsideHouse(sim.world, h.x, h.y) && villageDistance(step.x, step.y) < here) {
    const rng = rngFrom(sim.save.worldSeed, `out:${sim.tick}:${h.x}:${h.y}`);
    let best: { x: number; y: number; score: number } | null = null;
    for (const [dx, dy] of STEP_DIRS) {
      const nx = h.x + dx;
      const ny = h.y + dy;
      if (!walkable(sim.world, nx, ny)) continue;
      const outward = villageDistance(nx, ny);
      if (outward < here) continue;
      const score = outward * 4 + fogScore(sim.explored, nx, ny) * 3 - trailHits(sim, nx, ny) * 6 + rng() * 4;
      if (!best || score > best.score) best = { x: nx, y: ny, score };
    }
    if (best) step = best;
  }
  sim.lastDx = step.x - h.x;
  sim.lastDy = step.y - h.y;
  h.x = step.x;
  h.y = step.y;
}

function rememberTrail(sim: Sim): void {
  const h = hero(sim);
  const last = sim.trail[sim.trail.length - 1];
  if (last && last.x === h.x && last.y === h.y) return;
  sim.trail.push({ x: h.x, y: h.y });
  if (sim.trail.length > TRAIL_LIMIT) sim.trail.shift();
}

function adjacent(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 1;
}

function weaponPower(h: Hero): number {
  const item = getCatalog().itemById.get(h.weaponId);
  return (item?.power ?? 3) + Math.floor(h.attributes.strength / 3) + Math.floor(h.attributes.precision / 4);
}

function armorPower(h: Hero): number {
  const item = h.armorId ? getCatalog().itemById.get(h.armorId) : null;
  return (item?.power ?? 0) + Math.floor(h.attributes.resilience / 4) + Math.floor(h.attributes.constitution / 5);
}

function addItem(h: Hero, itemId: number, qty = 1): void {
  const slot = h.inventory.find((entry) => entry.itemId === itemId);
  if (slot) slot.qty += qty;
  else h.inventory.push({ itemId, qty });
}

function grantXp(sim: Sim, amount: number): void {
  const h = hero(sim);
  h.xp += amount;
  const progress = levelFromXp(h.xp);
  if (progress.level > h.level) {
    h.level = progress.level;
    refreshVitals(h);
    h.hp = h.maxHp;
    h.mp = h.maxMp;
    cue(sim, "level");
    pushLog(sim, `${h.name} reaches level ${h.level}.`);
  }
}

function chooseCombat(sim: Sim, actor: MonsterActor): "direct" | "turns" {
  const def = monsterDef(actor);
  const h = hero(sim);
  const roll = rngFrom(sim.save.worldSeed, `fight:${actor.key}:${h.kills}`)();
  if (def.elite || def.level >= h.level + 3) return "turns";
  if (roll > 0.5) return "turns";
  return "direct";
}

function beginCombat(sim: Sim, actor: MonsterActor): void {
  const mode = chooseCombat(sim, actor);
  sim.targetKey = actor.key;
  sim.mode = mode;
  const def = monsterDef(actor);
  const opening = mode === "turns"
    ? `${hero(sim).name} meets ${def.name} in turn-based combat. The foe has ${actor.hp} health.`
    : `${hero(sim).name} clashes with ${def.name} on the map. The foe has ${actor.hp} health.`;
  if (mode === "turns") {
    sim.turn = {
      monsterKey: actor.key,
      round: 1,
      heroHp: hero(sim).hp,
      foeHp: actor.hp,
      lines: [opening],
      done: false,
    };
  } else {
    sim.turn = null;
  }
  sim.battle = { title: mode === "turns" ? "Turn-based battle" : "Battle in the world", lines: [opening], holdUntil: 0 };
  pushLog(sim, opening);
}

function finishKill(sim: Sim, actor: MonsterActor): void {
  const h = hero(sim);
  const def = monsterDef(actor);
  actor.alive = false;
  actor.hp = 0;
  actor.respawnAt = sim.tick + 180;
  h.kills += 1;
  grantXp(sim, def.xp);
  const drop = lootFor(def, sim.save.worldSeed, h.kills);
  const extra = lootFor(def, sim.save.worldSeed, h.kills + 97);
  const dropQty = 1 + (h.kills % 3 === 0 ? 1 : 0);
  addItem(h, drop.id, dropQty);
  h.lootCount += dropQty;
  const parts = [`${def.gold}x gold coins`, `${dropQty}x ${drop.name}`];
  if (extra.id !== drop.id && h.kills % 2 === 0) {
    addItem(h, extra.id, 1);
    h.lootCount += 1;
    parts.push(`1x ${extra.name}`);
  }
  h.gold += def.gold;
  cue(sim, "loot");
  if (def.gold > 0) cue(sim, "gold");
  if (drop.kind === "weapon" && drop.power > (getCatalog().itemById.get(h.weaponId)?.power ?? 0)) {
    h.weaponId = drop.id;
    pushLog(sim, `${h.name} picks up ${drop.name}.`);
  } else if (drop.kind === "armor" && drop.power > (h.armorId ? getCatalog().itemById.get(h.armorId)?.power ?? 0 : 0)) {
    h.armorId = drop.id;
    pushLog(sim, `${h.name} equips ${drop.name}.`);
  }
  const lootLine = `${h.name} looted ${parts.join(", ")}.`;
  const fallLine = `${def.name} falls. ${h.name} gains ${def.xp} XP.`;
  if (sim.battle) {
    sim.battle = { title: sim.battle.title, lines: [...sim.battle.lines, fallLine, lootLine].slice(-8), holdUntil: sim.tick + 10 };
  }
  pushLog(sim, fallLine);
  pushLog(sim, lootLine);
  const killNotes = noteKill(sim.save, def.id);
  const fetchNotes = noteFetch(sim.save, h.x, h.y);
  for (const line of killNotes) pushLog(sim, line);
  for (const line of fetchNotes) pushLog(sim, line);
  cueQuest(sim, killNotes);
  cueQuest(sim, fetchNotes);
  sim.mode = "explore";
  sim.targetKey = null;
  sim.turn = null;
}

function wound(sim: Sim, amount: number): void {
  const h = hero(sim);
  h.hp = Math.max(1, h.hp - Math.max(1, amount));
  if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32))) {
    sim.mode = "returning";
    sim.targetKey = null;
    sim.turn = null;
    if (sim.battle) sim.battle = { ...sim.battle, holdUntil: sim.tick + 8 };
    cue(sim, "retreat");
    pushLog(sim, `${h.name} is weakened and turns back toward the village.`);
  }
}

function castOrStrike(sim: Sim, actor: MonsterActor): number {
  const h = hero(sim);
  const catalog = getCatalog();
  const mage = h.classId === "mage" || h.classId === "cleric" || h.classId === "alchemist";
  if (mage && h.mp >= 4) {
    const spell = catalog.spells[(h.level + h.kills) % catalog.spells.length]!;
    if (h.mp >= spell.mana) {
      h.mp -= spell.mana;
      const spellLine = `${h.name} casts ${spell.name} at ${monsterDef(actor).name}.`;
      if (sim.mode === "direct" || sim.mode === "turns") noteBattle(sim, sim.mode === "turns" ? "Turn-based battle" : "Battle in the world", spellLine);
      else pushLog(sim, spellLine);
      cue(sim, "spell");
      return spell.power + Math.floor(h.attributes.arcana / 2) + Math.floor(h.attributes.faith / 3);
    }
  }
  if (h.classId === "alchemist" || h.classId === "rogue") {
    const poisonItem = h.inventory.find((slot) => catalog.itemById.get(slot.itemId)?.kind === "poison" && slot.qty > 0);
    if (poisonItem) {
      poisonItem.qty -= 1;
      if (poisonItem.qty <= 0) h.inventory = h.inventory.filter((slot) => slot.qty > 0);
      const poison = catalog.poisons[poisonItem.itemId % catalog.poisons.length]!;
      actor.hp -= poison.damage;
      const poisonLine = `${h.name} coats the weapon with ${poison.name}.`;
      if (sim.mode === "direct" || sim.mode === "turns") noteBattle(sim, sim.mode === "turns" ? "Turn-based battle" : "Battle in the world", poisonLine);
      else pushLog(sim, poisonLine);
      cue(sim, "poison");
    }
  }
  return weaponPower(h) + (h.classId === "warrior" ? 2 : 0);
}

function resolveDirect(sim: Sim): void {
  const actor = sim.monsters.find((entry) => entry.key === sim.targetKey);
  if (!actor || !actor.alive) {
    sim.mode = "explore";
    return;
  }
  const h = hero(sim);
  if (!adjacent(h, actor)) {
    const step = stepToward(sim.world, h.x, h.y, actor.x, actor.y);
    h.x = step.x;
    h.y = step.y;
    return;
  }
  const def = monsterDef(actor);
  const before = actor.hp;
  const dmg = Math.max(1, castOrStrike(sim, actor) - Math.floor(def.defense / 3));
  actor.hp -= dmg;
  noteBattle(
    sim,
    "Battle in the world",
    `${h.name} hits ${def.name} for ${dmg} damage. The foe drops from ${before} to ${Math.max(0, actor.hp)} health.`,
  );
  cue(sim, "hit");
  if (actor.hp <= 0) {
    finishKill(sim, actor);
    return;
  }
  let incoming = Math.max(2, def.attack - armorPower(h));
  if (def.magic) incoming += 1;
  if (def.poison && rngFrom(sim.save.worldSeed, `poison:${sim.tick}`)() > 0.6) {
    h.poisoned = 3;
    noteBattle(sim, "Battle in the world", `${def.name} poisons ${h.name}. The poison lasts three breaths.`);
    cue(sim, "poison");
  }
  const hpBefore = h.hp;
  wound(sim, incoming);
  if (sim.mode === "direct") {
    cue(sim, "hurt");
    noteBattle(
      sim,
      "Battle in the world",
      `${def.name} strikes back for ${incoming} damage. ${h.name} has ${h.hp} health left, down from ${hpBefore}.`,
    );
  }
}

function resolveTurn(sim: Sim): void {
  const turn = sim.turn;
  const actor = sim.monsters.find((entry) => entry.key === turn?.monsterKey);
  if (!turn || !actor) {
    sim.mode = "explore";
    sim.turn = null;
    return;
  }
  const h = hero(sim);
  const def = monsterDef(actor);
  const foeBefore = turn.foeHp;
  const dmg = Math.max(1, castOrStrike(sim, actor) - Math.floor(def.defense / 4));
  turn.foeHp -= dmg;
  actor.hp = turn.foeHp;
  const strike = `Round ${turn.round}: ${h.name} attacks ${def.name} for ${dmg} damage. The foe has ${Math.max(0, turn.foeHp)} health left, down from ${foeBefore}.`;
  turn.lines.push(strike);
  noteBattle(sim, "Turn-based battle", strike);
  cue(sim, "hit");
  if (turn.foeHp <= 0) {
    turn.lines.push(`${def.name} is defeated.`);
    turn.done = true;
    finishKill(sim, actor);
    return;
  }
  const incoming = Math.max(2, def.attack - armorPower(h) + (def.magic ? 2 : 0));
  const heroBefore = turn.heroHp;
  turn.heroHp = Math.max(1, turn.heroHp - incoming);
  h.hp = turn.heroHp;
  const reply = `${def.name} answers for ${incoming} damage. ${h.name} has ${h.hp} health left, down from ${heroBefore}.`;
  turn.lines.push(reply);
  noteBattle(sim, "Turn-based battle", reply);
  cue(sim, "hurt");
  turn.lines = turn.lines.slice(-8);
  turn.round += 1;
  if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32))) {
    const flee = `${h.name} breaks off and flees toward the village.`;
    cue(sim, "retreat");
    noteBattle(sim, "Turn-based battle", flee);
    if (sim.battle) sim.battle.holdUntil = sim.tick + 8;
    sim.mode = "returning";
    sim.turn = null;
    sim.targetKey = null;
  }
}

function drinkIfNeeded(sim: Sim): void {
  const h = hero(sim);
  if (h.hp > h.maxHp * 0.55) return;
  const catalog = getCatalog();
  const potion = h.inventory.find((slot) => catalog.itemById.get(slot.itemId)?.kind === "potion" && slot.qty > 0);
  if (!potion) return;
  potion.qty -= 1;
  if (potion.qty <= 0) h.inventory = h.inventory.filter((slot) => slot.qty > 0);
  h.hp = Math.min(h.maxHp, h.hp + 10 + h.level * 2);
  h.mp = Math.min(h.maxMp, h.mp + 6);
  cue(sim, "heal");
  pushLog(sim, `${h.name} drinks a potion.`);
}

function mergeInventory(h: Hero): void {
  const merged: Hero["inventory"] = [];
  for (const slot of h.inventory) {
    if (slot.qty <= 0) continue;
    const existing = merged.find((entry) => entry.itemId === slot.itemId);
    if (existing) existing.qty += slot.qty;
    else merged.push({ itemId: slot.itemId, qty: slot.qty });
  }
  h.inventory = merged;
}

function villageTurn(sim: Sim): void {
  const h = hero(sim);
  const catalog = getCatalog();
  mergeInventory(h);
  let sold = 0;
  let earned = 0;
  let potionsKept = 0;
  h.inventory = h.inventory.filter((slot) => {
    const item = catalog.itemById.get(slot.itemId);
    if (!item) return false;
    if (slot.itemId === h.weaponId || slot.itemId === h.armorId) return true;
    if (questItemIds(sim.save).has(slot.itemId)) return true;
    if (item.kind === "potion" && potionsKept < 3) {
      const keep = Math.min(slot.qty, 3 - potionsKept);
      potionsKept += keep;
      if (keep < slot.qty) {
        sold += slot.qty - keep;
        earned += item.value * (slot.qty - keep);
        slot.qty = keep;
      }
      return keep > 0;
    }
    sold += slot.qty;
    earned += item.value * slot.qty;
    return false;
  });
  h.gold += earned;
  const potion = catalog.items.find((item) => item.kind === "potion" && item.level <= h.level + 2) ?? catalog.itemById.get(3001)!;
  while (
    (h.inventory.some((slot) => slot.itemId === potion.id) || h.inventory.length < BAG_CAPACITY - 1)
    && h.gold >= potion.value
    && (h.inventory.find((slot) => slot.itemId === potion.id)?.qty ?? 0) < 3
  ) {
    h.gold -= potion.value;
    addItem(h, potion.id, 1);
  }
  while (h.inventory.length > BAG_CAPACITY - 2) {
    const extra = h.inventory.find((slot) => slot.itemId !== h.weaponId && slot.itemId !== h.armorId && !questItemIds(sim.save).has(slot.itemId));
    if (!extra) break;
    const item = catalog.itemById.get(extra.itemId);
    extra.qty -= 1;
    sold += 1;
    h.gold += item?.value ?? 0;
    if (extra.qty <= 0) h.inventory = h.inventory.filter((slot) => slot.qty > 0);
  }
  const upgrade = catalog.weapons
    .filter((weapon) => weapon.level <= h.level + 1 && weapon.value <= h.gold)
    .sort((a, b) => b.power - a.power)[0];
  if (upgrade && upgrade.power > (catalog.itemById.get(h.weaponId)?.power ?? 0)) {
    h.gold -= upgrade.value;
    h.weaponId = upgrade.id;
    addItem(h, upgrade.id, 1);
  }
  h.hp = h.maxHp;
  h.mp = h.maxMp;
  h.poisoned = 0;
  h.villageVisits += 1;
  cue(sim, "heal");
  if (earned > 0) cue(sim, "gold");
  pushLog(sim, `The village heals ${h.name}. Sold ${sold} goods for ${earned} gold.`);
  const turnedIn = turnInQuests(sim.save);
  const offered = offerQuests(sim.save, sim.world, sim.monsters);
  for (const line of turnedIn) pushLog(sim, line);
  for (const line of offered) pushLog(sim, line);
  cueQuest(sim, turnedIn);
  cueQuest(sim, offered);
  if (turnedIn.some((line) => line.includes(" gold"))) cue(sim, "gold");
  if (turnedIn.some((line) => line.includes("rewards") && !line.includes(" gold"))) cue(sim, "loot");
  sim.mode = "explore";
  sim.leavingVillage = true;
  sim.wanderGoal = null;
  sim.questPatience = 0;
}

function visitHouse(sim: Sim): boolean {
  const h = hero(sim);
  if (!sim.houseTarget) return false;
  if (sim.enteredHouse && sim.tick >= sim.houseUntil) {
    sim.houseTarget = null;
    return false;
  }
  if (h.x === sim.houseTarget.x && h.y === sim.houseTarget.y) {
    if (!sim.enteredHouse) {
      sim.enteredHouse = true;
      sim.houseUntil = sim.tick + 6;
      pushLog(sim, `${h.name} steps inside a house.`);
    }
    return true;
  }
  const step = stepToward(sim.world, h.x, h.y, sim.houseTarget.x, sim.houseTarget.y);
  if (step.x === h.x && step.y === h.y) {
    sim.houseTarget = null;
    return false;
  }
  h.x = step.x;
  h.y = step.y;
  return true;
}

function explore(sim: Sim): void {
  const h = hero(sim);
  drinkIfNeeded(sim);
  if (h.poisoned > 0) {
    h.poisoned -= 1;
    h.hp = Math.max(1, h.hp - 1);
  }
  const fetchNotes = noteFetch(sim.save, h.x, h.y);
  for (const line of fetchNotes) pushLog(sim, line);
  cueQuest(sim, fetchNotes);
  if (visitHouse(sim)) return;
  const needsHeal = h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45)) || (h.poisoned > 0 && h.hp < h.maxHp * 0.55);
  const bagFull = h.inventory.length >= BAG_CAPACITY;
  const needsTurnIn = readyToTurnIn(sim.save);
  if (needsHeal || bagFull || needsTurnIn) {
    sim.mode = "returning";
    if (needsTurnIn) pushLog(sim, `${h.name} heads for the village to turn in a quest.`);
    else if (needsHeal) {
      cue(sim, "retreat");
      pushLog(sim, `${h.name} heads for the village to heal.`);
    } else pushLog(sim, `${h.name} heads for the village because the bag is full.`);
    return;
  }
  const nearby = foeWithin(sim, 4);
  if (nearby && adjacent(h, nearby) && villageDistance(h.x, h.y) > 14) {
    beginCombat(sim, nearby);
    return;
  }
  if (inVillage(sim.world, h.x, h.y) || villageDistance(h.x, h.y) <= 16) sim.leavingVillage = true;
  if (sim.leavingVillage) {
    if (villageDistance(h.x, h.y) > 22) sim.leavingVillage = false;
    else {
      wanderExplore(sim);
      return;
    }
  }
  if (sim.trail.length >= 12 && recentUnique(sim, 12) < 6) {
    sim.wanderGoal = null;
    wanderExplore(sim);
    return;
  }
  const killTarget = activeKillTarget(sim.save);
  const cache = activeFetchCache(sim.save);
  sim.questPatience += 1;
  const pursueQuest = sim.questPatience > 90;
  if (cache) {
    const cacheDist = Math.abs(cache.x - h.x) + Math.abs(cache.y - h.y);
    if ((cacheDist <= 8 || pursueQuest) && stepQuest(sim, cache.x, cache.y)) return;
  }
  if (killTarget !== null) {
    const foe = pickHuntTarget(sim);
    if (foe) {
      const foeDist = Math.abs(foe.x - h.x) + Math.abs(foe.y - h.y);
      if (foeDist <= 8 || pursueQuest || fogScore(sim.explored, foe.x, foe.y) > 0) {
        if (adjacent(h, foe)) {
          beginCombat(sim, foe);
          return;
        }
        if (stepQuest(sim, foe.x, foe.y)) return;
      }
    }
  } else if (nearby && stepQuest(sim, nearby.x, nearby.y)) {
    return;
  }
  wanderExplore(sim);
}

function returning(sim: Sim): void {
  const h = hero(sim);
  if (h.x === VILLAGE_X && h.y === VILLAGE_Y) {
    sim.mode = "village";
    return;
  }
  const step = stepToward(sim.world, h.x, h.y, VILLAGE_X, VILLAGE_Y);
  if (step.x === h.x && step.y === h.y) {
    const alt = findNearestWalkable(sim.world, VILLAGE_X, VILLAGE_Y);
    const next = stepToward(sim.world, h.x, h.y, alt.x, alt.y);
    h.x = next.x;
    h.y = next.y;
    return;
  }
  h.x = step.x;
  h.y = step.y;
}

export function stepSim(sim: Sim): void {
  sim.tick += 1;
  keepMonstersWild(sim.world, sim.monsters);
  for (const actor of sim.monsters) {
    if (!actor.alive && actor.respawnAt > 0 && sim.tick >= actor.respawnAt) {
      if (!monsterGround(sim.world, actor.x, actor.y)) continue;
      actor.alive = true;
      actor.hp = monsterDef(actor).hp;
      actor.respawnAt = 0;
    }
  }
  const h = hero(sim);
  if (h.hp < 1) h.hp = 1;
  if (sim.mode === "direct") resolveDirect(sim);
  else if (sim.mode === "turns") resolveTurn(sim);
  else if (sim.mode === "returning") returning(sim);
  else if (sim.mode === "village") {
    villageTurn(sim);
    const house = sim.world.houses[(h.villageVisits + sim.world.seed) % Math.max(1, sim.world.houses.length)];
    if (house && h.villageVisits % 3 === 0) {
      sim.houseTarget = {
        x: house.doorX,
        y: house.doorY === house.y ? house.y + 1 : house.y + house.h - 2,
      };
      sim.houseUntil = 0;
      sim.enteredHouse = false;
    } else {
      sim.houseTarget = null;
    }
  }
  else explore(sim);
  rememberTrail(sim);
  rememberExplored(sim);
  sim.fx = sim.fx.filter((entry) => Date.now() - entry.at < 1800);
  if (sim.mode !== "village") {
    const fetchNotes = noteFetch(sim.save, sim.save.hero.x, sim.save.hero.y);
    for (const line of fetchNotes) pushLog(sim, line);
    cueQuest(sim, fetchNotes);
  }
  if (sim.battle && sim.battle.holdUntil > 0 && sim.tick >= sim.battle.holdUntil && sim.mode !== "direct" && sim.mode !== "turns") {
    sim.battle = null;
  }
  h.mp = Math.min(h.maxMp, h.mp + (sim.tick % 4 === 0 ? 1 : 0));
}

export function modeLabel(mode: CombatMode): string {
  if (mode === "direct") return "Battle in the world";
  if (mode === "turns") return "Turn-based battle";
  if (mode === "returning") return "Returning to the village";
  if (mode === "village") return "In the village";
  return "Wandering";
}

export function placeLabel(sim: Sim): string {
  if (isInsideHouse(sim.world, hero(sim).x, hero(sim).y)) return "Inside a house";
  return BIOME_SV[biomeAt(sim.world, hero(sim).x, hero(sim).y)] ?? "Unknown";
}

export function classLabel(sim: Sim): string {
  return CLASS_SV[hero(sim).classId];
}
