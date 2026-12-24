import { getCatalog, lootFor } from "./catalog";
import { countExplored, packExplored, revealAround, unpackExplored } from "./fog";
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
  houseTarget: { x: number; y: number } | null;
  houseUntil: number;
  enteredHouse: boolean;
};

function pushLog(sim: Sim, line: string): void {
  sim.save.log.unshift(line);
  sim.save.log = sim.save.log.slice(0, 200);
  sim.flash = line;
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
    if (!walkable(world, x, y)) continue;
    const dist = villageDistance(x, y);
    if (dist < 8) continue;
    if (nearRing && dist > 16) continue;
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
    houseTarget: world.houses[0]
      ? {
          x: world.houses[0].doorX,
          y: world.houses[0].doorY === world.houses[0].y ? world.houses[0].y + 1 : world.houses[0].y + world.houses[0].h - 2,
        }
      : null,
    houseUntil: 0,
    enteredHouse: false,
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
  for (const line of noteKill(sim.save, def.id)) pushLog(sim, line);
  for (const line of noteFetch(sim.save, h.x, h.y)) pushLog(sim, line);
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
  if (actor.hp <= 0) {
    finishKill(sim, actor);
    return;
  }
  let incoming = Math.max(2, def.attack - armorPower(h));
  if (def.magic) incoming += 1;
  if (def.poison && rngFrom(sim.save.worldSeed, `poison:${sim.tick}`)() > 0.6) {
    h.poisoned = 3;
    noteBattle(sim, "Battle in the world", `${def.name} poisons ${h.name}. The poison lasts three breaths.`);
  }
  const hpBefore = h.hp;
  wound(sim, incoming);
  if (sim.mode === "direct") {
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
  turn.lines = turn.lines.slice(-8);
  turn.round += 1;
  if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32))) {
    const flee = `${h.name} breaks off and flees toward the village.`;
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
  pushLog(sim, `${h.name} drinks a potion.`);
}

function villageTurn(sim: Sim): void {
  const h = hero(sim);
  const catalog = getCatalog();
  let sold = 0;
  let earned = 0;
  h.inventory = h.inventory.filter((slot) => {
    const item = catalog.itemById.get(slot.itemId);
    if (!item) return false;
    if (slot.itemId === h.weaponId || slot.itemId === h.armorId) return true;
    if (questItemIds(sim.save).has(slot.itemId)) return true;
    if (item.kind === "potion" && slot.qty <= 2) return true;
    sold += slot.qty;
    earned += item.value * slot.qty;
    return false;
  });
  h.gold += earned;
  const potion = catalog.items.find((item) => item.kind === "potion" && item.level <= h.level + 2) ?? catalog.itemById.get(3001)!;
  while (h.gold >= potion.value && (h.inventory.find((slot) => slot.itemId === potion.id)?.qty ?? 0) < 3) {
    h.gold -= potion.value;
    addItem(h, potion.id, 1);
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
  pushLog(sim, `The village heals ${h.name}. Sold ${sold} goods for ${earned} gold.`);
  for (const line of turnInQuests(sim.save)) pushLog(sim, line);
  for (const line of offerQuests(sim.save, sim.world, sim.monsters)) pushLog(sim, line);
  sim.mode = "explore";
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
      sim.houseUntil = sim.tick + 18;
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
  for (const line of noteFetch(sim.save, h.x, h.y)) pushLog(sim, line);
  if (visitHouse(sim)) return;
  if (readyToTurnIn(sim.save)) {
    sim.mode = "returning";
    pushLog(sim, `${h.name} heads for the village to turn in a quest.`);
    return;
  }
  if (h.inventory.length > 10 || h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45)) || (h.kills > 0 && h.kills % 4 === 0 && h.hp < h.maxHp * 0.8)) {
    sim.mode = "returning";
    pushLog(sim, `${h.name} heads for the village.`);
    return;
  }
  const cache = activeFetchCache(sim.save);
  if (cache && activeKillTarget(sim.save) === null) {
    const step = stepToward(sim.world, h.x, h.y, cache.x, cache.y);
    h.x = step.x;
    h.y = step.y;
    return;
  }
  const foe = livingNear(sim);
  if (!foe) {
    const rng = rngFrom(sim.save.worldSeed, `wander:${sim.tick}:${h.x}:${h.y}`);
    const tx = Math.max(1, Math.min(MAP_SIZE - 2, h.x + Math.floor(rng() * 7) - 3));
    const ty = Math.max(1, Math.min(MAP_SIZE - 2, h.y + Math.floor(rng() * 7) - 3));
    const step = stepToward(sim.world, h.x, h.y, tx, ty);
    h.x = step.x;
    h.y = step.y;
    return;
  }
  if (adjacent(h, foe)) {
    beginCombat(sim, foe);
    return;
  }
  const step = stepToward(sim.world, h.x, h.y, foe.x, foe.y);
  h.x = step.x;
  h.y = step.y;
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
  for (const actor of sim.monsters) {
    if (!actor.alive && actor.respawnAt > 0 && sim.tick >= actor.respawnAt) {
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
    if (house) {
      sim.houseTarget = {
        x: house.doorX,
        y: house.doorY === house.y ? house.y + 1 : house.y + house.h - 2,
      };
      sim.houseUntil = 0;
      sim.enteredHouse = false;
    }
  }
  else explore(sim);
  rememberExplored(sim);
  if (sim.mode !== "village") {
    for (const line of noteFetch(sim.save, sim.save.hero.x, sim.save.hero.y)) pushLog(sim, line);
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
