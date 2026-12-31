import { getCatalog, isRangedWeapon, lootFor } from "./catalog";
import { countExplored, isExplored, packExplored, revealAround, unpackExplored, VISION, type FogMap } from "./fog";
import {
  activeFetchCache,
  activeKillTarget,
  ensureQuests,
  noteFetch,
  noteKill,
  offerQuests,
  offerWildQuest,
  readyVillageTurnIn,
  readyWildTurnIn,
  turnInQuests,
  turnInWildQuests,
} from "./quests";
import { rngFrom } from "./rng";
import { CLASS_SV, plainName } from "./names";
import { applyHealPotion, healAnimLabel, healPotionHelps, healShareOf, isHealPotion } from "./potions";
import { onwardHint, wildNpcAt, wildNpcByName, wildNpcs, regionNpc } from "./npcs";
import { planHeroCourse, type HeroCourse } from "./path";
import { nextRegion, regionAt, regionByVillageId, regionIndexAt } from "./regions";
import { levelFromXp } from "./xp";
import { refreshVitals } from "./hero";
import {
  buyItem,
  canCarryItem,
  goldAfterSelling,
  keptPotionCount,
  pickShopKind,
  sellOne,
  sellQueueFor,
  sellableSlots,
  shopPrice,
  shopStock,
  wantedItem,
} from "./shops";
import {
  VILLAGE_X,
  VILLAGE_Y,
  biomeAt,
  canStand,
  canStepAway,
  findNearestWalkable,
  generateWorld,
  occupyTile,
  onRoad,
  resumeHeroSpot,
  TILE,
  hasTree,
  houseAt,
  housesOf,
  inBounds,
  inVillage,
  isInsideHouse,
  nearestVillage,
  pathVillages,
  portalOf,
  shopExit,
  shopHouse,
  shopStand,
  tileAt,
  tileIndex,
  trySlide,
  villageAt,
  villageDistance,
  villagesNear,
  walkable,
  type House,
  type Village,
  type WorldMap,
} from "./world";
import type { CombatMode, DeathStash, Hero, InventorySlot, ItemDef, MonsterDef, PortalRecovery, SaveBlob, ShopKind, ShopPhase } from "./types";

export type MonsterActor = {
  key: string;
  defId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hp: number;
  alive: boolean;
  respawnAt: number;
  chasing: boolean;
  lostSight: number;
  wanderHeading: number;
  wanderUntil: number;
};

export type TurnState = {
  monsterKey: string;
  round: number;
  heroHp: number;
  foeHp: number;
  lines: string[];
  done: boolean;
  beat: "hero" | "foe";
};

export type BattleView = {
  title: string;
  lines: string[];
  holdUntil: number;
};

export type FxKind = "hit" | "hurt" | "spell" | "poison" | "loot" | "gold" | "heal" | "level" | "quest" | "retreat" | "exp" | "shop" | "portal";

export type ShopVisit = {
  shop: ShopKind;
  title: string;
  npc: string;
  houseId: number;
  stock: number[];
  browseIndex: number;
  selectedId: number | null;
  sellQueue: number[];
  phase: ShopPhase;
  phaseTick: number;
  soldCount: number;
  sellingId: number | null;
  boughtId: number | null;
  neededSell: boolean;
  trade: "buy" | "sell-then-buy" | "sell" | "browse" | null;
  standX: number;
  standY: number;
  exitX: number;
  exitY: number;
  caption: string;
};

export type FxCue = {
  kind: FxKind;
  at: number;
  label?: string;
};

export type Sim = {
  save: SaveBlob;
  world: WorldMap;
  monsters: MonsterActor[];
  explored: FogMap;
  mode: CombatMode;
  targetKey: string | null;
  engagedKeys: string[];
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
  course: HeroCourse | null;
  roadApproach: { x: number; y: number } | null;
  heroFromX: number;
  heroFromY: number;
  drawBlend: number;
  leavingVillage: boolean;
  questPatience: number;
  returnVillage: { x: number; y: number };
  returnKind: "village" | "npc" | "stash" | "portal";
  npcWait: number;
  resumeWalk: boolean;
  shopVisit: ShopVisit | null;
  shopBuys: number;
  shopSellBuys: number;
  lastShopTick: number;
  stillTicks: number;
  paceTicks: number;
  recoveries: number;
  lastRecoverTick: number;
  holdGoalUntil: number;
  viewHalfW: number;
  viewHalfH: number;
  spawnedOnScreen: number;
  hpTrail: number[];
  fleeGoal: { x: number; y: number } | null;
  fleeUntil: number;
};

export const BAG_CAPACITY = 12;
export const GOLD_SLOT_ID = 0;
export const ITEM_BAG_LIMIT = BAG_CAPACITY - 1;
const TRAIL_LIMIT = 36;
export const MONSTER_SIGHT = 7;
export const HERO_SPEED = 0.96;
export const FLEE_SPEED = 1.42;
export const CHASE_SPEED = 1.28;
const HP_TRAIL = 36;
const FAST_DROP_SHARE = 0.35;
const STASH_PICKUP = 1.85;
const STASH_DANGER_RANGE = 11;
export const WANDER_SPEED = 0.42;
const ENGAGE_LIMIT = 4;
const ARRIVE = 0.22;
const COMBAT_RANGE = 1.12;
const RANGED_RANGE = 5.6;
const LOST_SIGHT_LIMIT = 16;
export const SPAWN_COOLDOWN_MS = 180_000;
export const CLEAR_RADIUS = 30;
const VIEW_MARGIN = 2.5;
const DEFAULT_VIEW_HALF_W = 14;
const DEFAULT_VIEW_HALF_H = 16;
const NEARBY_RANGE = 42;
const MAX_NEARBY_MONSTERS = 8;
const MAX_LIVING_MONSTERS = 18;
const SPAWN_BATCH = 2;
const PACK_SIZE = 3;
const STEP_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function arrivedAt(x: number, y: number, tx: number, ty: number, radius = ARRIVE): boolean {
  return dist(x, y, tx, ty) <= radius;
}

function heroTile(sim: Sim): { x: number; y: number } {
  const h = hero(sim);
  return occupyTile(h.x, h.y);
}

function pushLog(sim: Sim, line: string): void {
  sim.save.log.unshift(line);
  sim.save.log = sim.save.log.slice(0, 200);
  sim.flash = line;
}

function cue(sim: Sim, kind: FxKind, label?: string): void {
  const now = Date.now();
  const last = sim.fx[sim.fx.length - 1];
  if (last && last.kind === kind && last.label === label && now - last.at < 180) return;
  sim.fx.push(label ? { kind, at: now, label } : { kind, at: now });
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
  const travelLine = `${hero(sim).name} walks farther, and more of the hidden country comes into view.`;
  if (after >= before + 12 && sim.save.log[0] !== travelLine) {
    pushLog(sim, travelLine);
  }
  noteFoundVillages(sim);
}

function hero(sim: Sim): Hero {
  return sim.save.hero;
}

function stashList(sim: Sim): DeathStash[] {
  sim.save.stashes ??= [];
  return sim.save.stashes;
}

function noteHp(sim: Sim): void {
  sim.hpTrail.push(hero(sim).hp);
  if (sim.hpTrail.length > HP_TRAIL) sim.hpTrail.splice(0, sim.hpTrail.length - HP_TRAIL);
}

function lifeFallingFast(sim: Sim): boolean {
  if (sim.hpTrail.length < 3) return false;
  const oldest = sim.hpTrail[0]!;
  const newest = hero(sim).hp;
  const drop = oldest - newest;
  if (drop < Math.max(8, Math.ceil(hero(sim).maxHp * FAST_DROP_SHARE))) return false;
  return newest <= hero(sim).maxHp * 0.4;
}

function monstersNear(sim: Sim, x: number, y: number, range: number): MonsterActor[] {
  return sim.monsters.filter((actor) => actor.alive && dist(actor.x, actor.y, x, y) <= range);
}

function monsterTooStrongForHero(sim: Sim, actor: MonsterActor): boolean {
  const def = monsterDef(actor);
  const level = hero(sim).level;
  if (def.elite) return level < def.level + 1;
  return def.level >= level + 2;
}

function heroCanFaceStash(sim: Sim, stash: DeathStash): boolean {
  const h = hero(sim);
  if (h.weaponId <= 0 || h.inventory.length === 0) return false;
  if (h.level < regionMobFloor(stash.x, stash.y)) return false;
  const nearby = monstersNear(sim, stash.x, stash.y, STASH_DANGER_RANGE);
  if (nearby.some((actor) => monsterTooStrongForHero(sim, actor))) return false;
  return true;
}

function recoveringFacedStash(sim: Sim): boolean {
  if (sim.save.portalRecovery) return false;
  const stash = nearestStash(sim);
  return Boolean(stash && heroCanFaceStash(sim, stash));
}

function heroStrongEnoughForStash(sim: Sim, stash: DeathStash, nearby: MonsterActor[]): boolean {
  const h = hero(sim);
  if (h.hp < h.maxHp * 0.42) return false;
  if (h.weaponId <= 0 || h.inventory.length === 0) return false;
  if (h.level < regionMobFloor(stash.x, stash.y)) return false;
  if (nearby.some((actor) => monsterTooStrongForHero(sim, actor))) return false;
  return true;
}

function stashTooDangerous(sim: Sim, stash: DeathStash): boolean {
  const h = hero(sim);
  if (h.hp < h.maxHp * 0.42) return true;
  const nearby = monstersNear(sim, stash.x, stash.y, STASH_DANGER_RANGE);
  const unarmed = h.weaponId <= 0 || h.inventory.length === 0;
  if (unarmed && nearby.length > 0) return true;
  if (nearby.some((actor) => monsterTooStrongForHero(sim, actor))) return true;
  if (nearby.length >= 3 && !heroStrongEnoughForStash(sim, stash, nearby)) return true;
  const onPath = monstersNear(sim, h.x, h.y, unarmed ? 12 : 8);
  if (unarmed && onPath.length > 0 && dist(h.x, h.y, stash.x, stash.y) > 4) return true;
  if (onPath.length >= 3 && dist(h.x, h.y, stash.x, stash.y) > 6 && !heroStrongEnoughForStash(sim, stash, onPath)) return true;
  return false;
}

function cityDanger(village: Village): number {
  return regionByVillageId(village.id).danger;
}

function regionMobFloor(x: number, y: number): number {
  const village = nearestVillage({ seed: 0 }, x, y);
  const fromHome = Math.abs(village.x - VILLAGE_X) + Math.abs(village.y - VILLAGE_Y);
  const rise = Math.floor(regionAt(x, y).danger / 2);
  return Math.max(1, 1 + rise + Math.floor(fromHome / 80));
}

function easierHuntCity(from: Village): Village | null {
  const fromDanger = cityDanger(from);
  let best: Village | null = null;
  for (const city of pathVillages()) {
    if (city.id === from.id) continue;
    const danger = cityDanger(city);
    if (danger >= fromDanger) continue;
    if (!best || danger < cityDanger(best) || (danger === cityDanger(best) && city.id < best.id)) {
      best = city;
    }
  }
  return best;
}

function villageByCoord(x: number, y: number): Village {
  return pathVillages().find((village) => village.x === x && village.y === y) ?? nearestVillage({ seed: 0 }, x, y);
}

function canSafelyRecoverStash(sim: Sim, stash: DeathStash): boolean {
  const h = hero(sim);
  if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45))) return false;
  if (stashTooDangerous(sim, stash)) return false;
  const gap = dist(h.x, h.y, stash.x, stash.y);
  if (gap <= 56) return true;
  if (h.weaponId <= 0 || h.inventory.length === 0) return false;
  if (h.level < regionMobFloor(stash.x, stash.y)) return false;
  return true;
}

function needsRecoveryHeal(sim: Sim): boolean {
  const h = hero(sim);
  return h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45)) || (h.poisoned > 0 && h.hp < h.maxHp * 0.55);
}

function preyTooStrong(sim: Sim, actor: MonsterActor): boolean {
  const def = monsterDef(actor);
  const level = hero(sim).level;
  if (def.level > level + 2) return true;
  if (def.elite && def.level > level) return true;
  return false;
}

function pickEasierPrey(sim: Sim, dest: Village): MonsterActor | null {
  const h = hero(sim);
  let best: MonsterActor | null = null;
  let bestScore = -Infinity;
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    if (regionIndexAt(actor.x, actor.y) !== regionIndexAt(dest.x, dest.y)) continue;
    if (preyTooStrong(sim, actor)) continue;
    const gap = dist(h.x, h.y, actor.x, actor.y);
    if (gap > 70) continue;
    const def = monsterDef(actor);
    const score = -gap - def.level * 3 - (def.elite ? 12 : 0);
    if (score > bestScore) {
      best = actor;
      bestScore = score;
    }
  }
  return best;
}

function stashNeedingPortal(sim: Sim): DeathStash | null {
  let best: DeathStash | null = null;
  let bestDanger = -1;
  for (const stash of stashList(sim)) {
    if (canSafelyRecoverStash(sim, stash)) continue;
    const city = nearestVillage(sim.world, stash.x, stash.y);
    if (!easierHuntCity(city)) continue;
    const danger = cityDanger(city);
    if (danger > bestDanger) {
      best = stash;
      bestDanger = danger;
    }
  }
  return best;
}

function nearestStash(sim: Sim): DeathStash | null {
  const h = hero(sim);
  let best: DeathStash | null = null;
  let bestDist = Infinity;
  for (const stash of stashList(sim)) {
    const gap = dist(h.x, h.y, stash.x, stash.y);
    if (gap >= bestDist) continue;
    best = stash;
    bestDist = gap;
  }
  return best;
}

function collectDroppedItems(h: Hero): InventorySlot[] {
  const items: InventorySlot[] = [];
  const add = (itemId: number, qty: number) => {
    if (itemId <= 0 || qty <= 0) return;
    const slot = items.find((entry) => entry.itemId === itemId);
    if (slot) slot.qty += qty;
    else items.push({ itemId, qty });
  };
  for (const slot of h.inventory) add(slot.itemId, slot.qty);
  if (h.weaponId > 0 && !items.some((slot) => slot.itemId === h.weaponId)) add(h.weaponId, 1);
  if (h.armorId && !items.some((slot) => slot.itemId === h.armorId)) add(h.armorId, 1);
  return items;
}

function equipFromBag(h: Hero): void {
  const catalog = getCatalog();
  let bestWeapon = 0;
  let bestWeaponPower = -1;
  let bestArmor: number | null = null;
  let bestArmorPower = -1;
  for (const slot of h.inventory) {
    const item = catalog.itemById.get(slot.itemId);
    if (!item || slot.qty <= 0) continue;
    if (item.kind === "weapon" && item.power > bestWeaponPower) {
      bestWeapon = item.id;
      bestWeaponPower = item.power;
    }
    if (item.kind === "armor" && item.power > bestArmorPower) {
      bestArmor = item.id;
      bestArmorPower = item.power;
    }
  }
  h.weaponId = bestWeapon;
  h.armorId = bestArmor;
}

function dropDeathStash(sim: Sim): DeathStash {
  const h = hero(sim);
  const spot = canStand(sim.world, h.x, h.y) ? { x: h.x, y: h.y } : findNearestWalkable(sim.world, h.x, h.y);
  const stash: DeathStash = {
    x: spot.x,
    y: spot.y,
    gold: h.gold,
    items: collectDroppedItems(h),
    weaponId: h.weaponId,
    armorId: h.armorId,
  };
  stashList(sim).push(stash);
  return stash;
}

function wakeInNearestCity(sim: Sim, fromX: number, fromY: number): void {
  const h = hero(sim);
  const village = nearestVillage(sim.world, fromX, fromY);
  const spot = resumeHeroSpot(sim.world, village.x, village.y);
  h.x = spot.x;
  h.y = spot.y;
  h.hp = h.maxHp;
  h.mp = h.maxMp;
  h.poisoned = 0;
  h.gold = 0;
  h.inventory = [];
  h.weaponId = 0;
  h.armorId = null;
  sim.save.foundVillages ??= [{ x: VILLAGE_X, y: VILLAGE_Y }];
  if (!sim.save.foundVillages.some((entry) => entry.x === village.x && entry.y === village.y)) {
    sim.save.foundVillages.push({ x: village.x, y: village.y });
  }
  sim.heroFromX = h.x;
  sim.heroFromY = h.y;
  sim.trail = [{ x: h.x, y: h.y }];
  sim.wanderGoal = null;
  sim.course = null;
  sim.fleeGoal = null;
  sim.fleeUntil = 0;
  sim.hpTrail = [h.hp];
  sim.houseTarget = null;
  sim.shopVisit = null;
  sim.leavingVillage = false;
  restoreEngaged(sim);
  leaveFight(sim);
  clearChases(sim);
  sim.mode = "village";
  sim.returnVillage = { x: village.x, y: village.y };
  sim.returnKind = "village";
}

function die(sim: Sim): void {
  const h = hero(sim);
  const fromX = h.x;
  const fromY = h.y;
  dropDeathStash(sim);
  sim.save.portalRecovery = null;
  sim.save.deaths = (sim.save.deaths ?? 0) + 1;
  const village = nearestVillage(sim.world, fromX, fromY);
  const villageName = regionAt(village.x, village.y).villageName;
  pushLog(sim, `${h.name} falls. Every belonging stays on the ground.`);
  wakeInNearestCity(sim, fromX, fromY);
  pushLog(sim, `${h.name} wakes in ${villageName} with empty hands.`);
  if (sim.battle) {
    sim.battle = {
      title: sim.battle.title,
      lines: [...sim.battle.lines, `${h.name} falls, and the belongings stay behind.`].slice(-8),
      holdUntil: sim.tick + 8,
    };
  }
  cue(sim, "hurt", "Fallen");
}

function maybeDie(sim: Sim): boolean {
  if (hero(sim).hp >= 0) return false;
  die(sim);
  return true;
}

function tryPickupStash(sim: Sim): boolean {
  const h = hero(sim);
  const stashes = stashList(sim);
  let picked = false;
  for (let i = stashes.length - 1; i >= 0; i--) {
    const stash = stashes[i]!;
    if (dist(h.x, h.y, stash.x, stash.y) > STASH_PICKUP) continue;
    if (stashTooDangerous(sim, stash) && !heroCanFaceStash(sim, stash)) continue;
    h.gold += stash.gold;
    stash.gold = 0;
    const leftover: InventorySlot[] = [];
    for (const slot of stash.items) {
      let remaining = slot.qty;
      while (remaining > 0) {
        if (!canHoldStashItem(h, slot.itemId)) break;
        addItem(h, slot.itemId, 1);
        remaining -= 1;
      }
      if (remaining > 0) leftover.push({ itemId: slot.itemId, qty: remaining });
    }
    stash.items = leftover;
    equipFromBag(h);
    if (stash.gold <= 0 && stash.items.length === 0) {
      stashes.splice(i, 1);
      pushLog(sim, `${h.name} gathers the fallen belongings.`);
      cue(sim, "loot");
    } else {
      pushLog(sim, `${h.name} gathers what the bag can hold and leaves the rest.`);
    }
    picked = true;
  }
  sim.save.stashes = stashes;
  return picked;
}

function pickFleeGoal(sim: Sim): { x: number; y: number } {
  const h = hero(sim);
  const threats = monstersNear(sim, h.x, h.y, 18);
  let ax = 0;
  let ay = 0;
  if (threats.length > 0) {
    for (const actor of threats) {
      ax += actor.x;
      ay += actor.y;
    }
    ax /= threats.length;
    ay /= threats.length;
  } else {
    ax = h.x - (sim.lastDx || 1);
    ay = h.y - (sim.lastDy || 0);
  }
  const away = Math.atan2(h.y - ay, h.x - ax);
  const angles = [away, away + 0.5, away - 0.5, away + 1.1, away - 1.1, away + Math.PI / 2, away - Math.PI / 2];
  let best: { x: number; y: number; score: number } | null = null;
  for (const angle of angles) {
    for (const reach of [10, 14, 18]) {
      const tx = h.x + Math.cos(angle) * reach;
      const ty = h.y + Math.sin(angle) * reach;
      if (!canStand(sim.world, tx, ty) || hasTree(sim.world, tx + 0.5, ty + 0.5)) continue;
      let threat = 0;
      for (const actor of threats) threat += 1 / Math.max(0.6, dist(tx, ty, actor.x, actor.y));
      const score = dist(tx, ty, ax, ay) - threat * 4;
      if (!best || score > best.score) best = { x: tx, y: ty, score };
    }
  }
  if (best) return { x: best.x, y: best.y };
  return { x: h.x + Math.cos(away) * 8, y: h.y + Math.sin(away) * 8 };
}

function beginFlee(sim: Sim, line: string): void {
  const h = hero(sim);
  if (sim.mode === "fleeing" && sim.fleeGoal) {
    sim.fleeUntil = Math.max(sim.fleeUntil, sim.tick + 18);
    return;
  }
  restoreEngaged(sim);
  leaveFight(sim);
  sim.mode = "fleeing";
  sim.fleeGoal = pickFleeGoal(sim);
  sim.fleeUntil = sim.tick + 32;
  sim.course = null;
  cue(sim, "retreat");
  if (sim.battle) sim.battle = { ...sim.battle, holdUntil: sim.tick + 8 };
  pushLog(sim, line || `${h.name} sees life falling too fast and flees.`);
}

function fleeing(sim: Sim): void {
  const h = hero(sim);
  drinkIfNeeded(sim);
  tryPickupStash(sim);
  const close = monstersNear(sim, h.x, h.y, 7);
  if (sim.tick >= sim.fleeUntil && close.length === 0 && !lifeFallingFast(sim)) {
    sim.fleeGoal = null;
    if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32))) {
      sim.mode = "returning";
      sim.returnKind = "village";
      sim.returnVillage = nearestFoundVillage(sim);
      cue(sim, "retreat");
      pushLog(sim, `${h.name} is weakened and turns back toward the village.`);
      return;
    }
    sim.mode = "explore";
    sim.resumeWalk = true;
    return;
  }
  if (!sim.fleeGoal || arrivedAt(h.x, h.y, sim.fleeGoal.x, sim.fleeGoal.y, 0.6) || close.some((actor) => dist(h.x, h.y, actor.x, actor.y) < 3.2)) {
    sim.fleeGoal = pickFleeGoal(sim);
    sim.course = null;
  }
  if (!walkTo(sim, sim.fleeGoal.x, sim.fleeGoal.y, FLEE_SPEED)) {
    const alt = findNearestWalkable(sim.world, sim.fleeGoal.x, sim.fleeGoal.y);
    if (!walkTo(sim, alt.x, alt.y, FLEE_SPEED)) unstickToward(sim, alt.x, alt.y);
  }
}

function noteFoundCity(sim: Sim, village: Village): void {
  sim.save.foundVillages ??= [{ x: VILLAGE_X, y: VILLAGE_Y }];
  if (sim.save.foundVillages.some((entry) => entry.x === village.x && entry.y === village.y)) return;
  sim.save.foundVillages.push({ x: village.x, y: village.y });
}

function clearPortalRecovery(sim: Sim): void {
  sim.save.portalRecovery = null;
}

function travelThroughPortal(sim: Sim, dest: Village, line: string): void {
  const h = hero(sim);
  const portal = portalOf(dest);
  const spot = resumeHeroSpot(sim.world, portal.x, portal.y);
  h.x = spot.x;
  h.y = spot.y;
  sim.heroFromX = h.x;
  sim.heroFromY = h.y;
  sim.trail = [{ x: h.x, y: h.y }];
  sim.wanderGoal = null;
  sim.course = null;
  sim.fleeGoal = null;
  sim.houseTarget = null;
  sim.shopVisit = null;
  sim.leavingVillage = true;
  sim.returnVillage = { x: dest.x, y: dest.y };
  noteFoundCity(sim, dest);
  restoreEngaged(sim);
  leaveFight(sim);
  clearChases(sim);
  cue(sim, "portal", dest.x === sim.save.portalRecovery?.originX ? "Return" : "Portal");
  pushLog(sim, line);
}

function beginPortalSeek(sim: Sim, dest: Village, stash: DeathStash, origin: Village): void {
  const h = hero(sim);
  sim.save.portalRecovery = {
    phase: "seek",
    destX: dest.x,
    destY: dest.y,
    originX: origin.x,
    originY: origin.y,
    stashX: stash.x,
    stashY: stash.y,
    huntFromKills: hero(sim).kills,
  };
  sim.mode = "returning";
  sim.returnKind = "portal";
  const portal = portalOf(origin);
  sim.returnVillage = { x: portal.x, y: portal.y };
  sim.leavingVillage = false;
  const destName = regionAt(dest.x, dest.y).villageName;
  const line = `${h.name} walks to the city portal, seeking easier hunting near ${destName}.`;
  if (sim.save.log[0] !== line) pushLog(sim, line);
}

function huntEasierPrey(sim: Sim, dest: Village): void {
  const h = hero(sim);
  drinkIfNeeded(sim);
  tryPickupStash(sim);
  if (h.poisoned > 0) {
    h.poisoned -= 1;
    h.hp -= 1;
    noteHp(sim);
    if (maybeDie(sim)) return;
  }
  if (needsRecoveryHeal(sim)) {
    sim.mode = "returning";
    sim.returnKind = "village";
    sim.returnVillage = { x: dest.x, y: dest.y };
    if (!walkTo(sim, dest.x, dest.y)) {
      const alt = findNearestWalkable(sim.world, dest.x, dest.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, dest.x, dest.y);
    }
    return;
  }
  const nearby = adjacentThreat(sim);
  if (nearby && villageDistance(sim.world, h.x, h.y) > 14) {
    if (preyTooStrong(sim, nearby)) {
      beginFlee(sim, `${h.name} leaves a stronger foe and keeps hunting easier prey.`);
      return;
    }
    beginCombat(sim, nearby);
    return;
  }
  const hunt = pickEasierPrey(sim, dest);
  if (hunt) {
    if (inHeroRange(h, hunt)) {
      beginCombat(sim, hunt);
      return;
    }
    if (walkTo(sim, hunt.x, hunt.y)) return;
  }
  const homeGap = dist(h.x, h.y, dest.x, dest.y);
  const huntSpot = (angle: number) => wildernessSpot(sim.world, dest.x + Math.cos(angle) * 36, dest.y + Math.sin(angle) * 36);
  if (homeGap <= 30 || villageDistance(sim.world, h.x, h.y) < 28) {
    sim.leavingVillage = true;
    if (!sim.wanderGoal || dist(h.x, h.y, sim.wanderGoal.x, sim.wanderGoal.y) < 3 || (sim.trail.length >= 10 && recentUnique(sim, 10) < 4)) {
      sim.wanderGoal = huntSpot((sim.tick % 8) * (Math.PI / 4) + sim.tick * 0.01);
    }
    if (walkTo(sim, sim.wanderGoal.x, sim.wanderGoal.y)) return;
    unstickToward(sim, sim.wanderGoal.x, sim.wanderGoal.y);
    return;
  }
  if (homeGap > 52) {
    sim.wanderGoal = huntSpot(0.4);
    if (!walkTo(sim, sim.wanderGoal.x, sim.wanderGoal.y)) unstickToward(sim, dest.x, dest.y);
    return;
  }
  if (sim.wanderGoal && (regionIndexAt(sim.wanderGoal.x, sim.wanderGoal.y) !== regionIndexAt(dest.x, dest.y) || dist(sim.wanderGoal.x, sim.wanderGoal.y, dest.x, dest.y) > 52)) {
    sim.wanderGoal = null;
  }
  if (!sim.wanderGoal || (sim.trail.length >= 10 && recentUnique(sim, 10) < 4)) {
    sim.wanderGoal = huntSpot((sim.tick % 8) * (Math.PI / 4) + 0.7);
  }
  if (sim.wanderGoal && walkTo(sim, sim.wanderGoal.x, sim.wanderGoal.y)) return;
  wanderExplore(sim);
}

function continuePortalRecovery(sim: Sim): boolean {
  const rec = sim.save.portalRecovery;
  if (!rec) return false;
  const stash = stashList(sim).find((entry) => dist(entry.x, entry.y, rec.stashX, rec.stashY) <= 1.2)
    ?? stashNeedingPortal(sim)
    ?? nearestStash(sim);
  if (!stash) {
    clearPortalRecovery(sim);
    return false;
  }
  rec.stashX = stash.x;
  rec.stashY = stash.y;
  const h = hero(sim);
  const dest = villageByCoord(rec.destX, rec.destY);
  const origin = villageByCoord(rec.originX, rec.originY);
  const destName = regionAt(dest.x, dest.y).villageName;
  const originName = regionAt(origin.x, origin.y).villageName;

  if (rec.phase === "hunt" && needsRecoveryHeal(sim)) {
    if (villageAt(sim.world, h.x, h.y)?.x === dest.x && villageAt(sim.world, h.x, h.y)?.y === dest.y) {
      sim.mode = "village";
      return true;
    }
    sim.mode = "returning";
    sim.returnKind = "village";
    sim.returnVillage = { x: dest.x, y: dest.y };
    if (!walkTo(sim, dest.x, dest.y)) {
      const alt = findNearestWalkable(sim.world, dest.x, dest.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, dest.x, dest.y);
    }
    return true;
  }

  if (rec.phase === "hunt" && heroCanFaceStash(sim, stash) && canSafelyRecoverStash(sim, stash) && !stashTooDangerous(sim, stash)) {
    rec.phase = "return";
    const line = `${h.name} is strong enough to reclaim the fallen belongings and seeks the portal back to ${originName}.`;
    if (sim.save.log[0] !== line) pushLog(sim, line);
  }

  if (rec.phase === "seek") {
    const here = villageAt(sim.world, h.x, h.y) ?? nearestVillage(sim.world, h.x, h.y);
    const portal = portalOf(here);
    sim.mode = "returning";
    sim.returnKind = "portal";
    sim.returnVillage = { x: portal.x, y: portal.y };
    if (dist(h.x, h.y, portal.x, portal.y) <= 0.7) {
      travelThroughPortal(sim, dest, `${h.name} steps through the portal to ${destName}.`);
      rec.phase = "hunt";
      rec.huntFromKills = h.kills;
      pushLog(sim, `${h.name} hunts the weaker creatures near ${destName} until strong enough to reclaim the fallen belongings.`);
      sim.mode = "explore";
      sim.returnKind = "village";
      return true;
    }
    if (!walkTo(sim, portal.x, portal.y)) {
      const alt = findNearestWalkable(sim.world, portal.x, portal.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, alt.x, alt.y);
    }
    return true;
  }

  if (rec.phase === "return") {
    const here = villageAt(sim.world, h.x, h.y) ?? nearestVillage(sim.world, h.x, h.y);
    const portal = portalOf(here.id === dest.id || dist(h.x, h.y, dest.x, dest.y) < 40 ? dest : here);
    sim.mode = "returning";
    sim.returnKind = "portal";
    sim.returnVillage = { x: portal.x, y: portal.y };
    if (dist(h.x, h.y, portal.x, portal.y) <= 0.7 && (here.x === dest.x && here.y === dest.y || dist(h.x, h.y, dest.x, dest.y) <= 12)) {
      travelThroughPortal(sim, origin, `${h.name} steps through the portal back to ${originName}.`);
      clearPortalRecovery(sim);
      sim.mode = "explore";
      sim.returnKind = "village";
      return true;
    }
    if (here.x !== dest.x || here.y !== dest.y) {
      if (!walkTo(sim, dest.x, dest.y)) {
        const alt = findNearestWalkable(sim.world, dest.x, dest.y);
        if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, alt.x, alt.y);
      }
      return true;
    }
    if (!walkTo(sim, portal.x, portal.y)) {
      const alt = findNearestWalkable(sim.world, portal.x, portal.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, alt.x, alt.y);
    }
    return true;
  }

  huntEasierPrey(sim, dest);
  return true;
}

function maybeStartPortalRecovery(sim: Sim): boolean {
  if (sim.save.portalRecovery) return continuePortalRecovery(sim);
  const nearest = nearestStash(sim);
  if (!nearest) return false;
  if (dist(hero(sim).x, hero(sim).y, nearest.x, nearest.y) <= 4) return false;
  if (canSafelyRecoverStash(sim, nearest)) return false;
  if (heroCanFaceStash(sim, nearest)) return false;
  if ((sim.save.log[0] ?? "").includes("steps through the portal back") && dist(hero(sim).x, hero(sim).y, nearest.x, nearest.y) <= 40) {
    return false;
  }
  const stash = stashNeedingPortal(sim);
  if (!stash) return false;
  const stashCity = nearestVillage(sim.world, stash.x, stash.y);
  const easier = easierHuntCity(stashCity);
  if (!easier) return false;
  const origin = nearestVillage(sim.world, hero(sim).x, hero(sim).y);
  beginPortalSeek(sim, easier, stash, origin.x === stashCity.x && origin.y === stashCity.y ? origin : stashCity);
  return continuePortalRecovery(sim);
}

function maybeFetchStash(sim: Sim): boolean {
  const stash = nearestStash(sim);
  if (!stash) return false;
  if (sim.save.portalRecovery) return false;
  if (heroCanFaceStash(sim, stash) && hero(sim).hp <= Math.max(4, Math.floor(hero(sim).maxHp * 0.45)) && dist(hero(sim).x, hero(sim).y, stash.x, stash.y) > 12) {
    const city = nearestVillage(sim.world, hero(sim).x, hero(sim).y);
    sim.mode = "returning";
    sim.returnKind = "village";
    sim.returnVillage = { x: city.x, y: city.y };
    return true;
  }
  if (heroCanFaceStash(sim, stash)) {
    const h = hero(sim);
    if (dist(h.x, h.y, stash.x, stash.y) <= STASH_PICKUP) {
      tryPickupStash(sim);
      return true;
    }
    sim.mode = "returning";
    sim.returnKind = "stash";
    sim.returnVillage = { x: stash.x, y: stash.y };
    const line = `${h.name} heads back for the fallen belongings.`;
    if (sim.save.log[0] !== line) pushLog(sim, line);
    return true;
  }
  if (!canSafelyRecoverStash(sim, stash)) return false;
  if (hero(sim).hp <= Math.max(4, Math.floor(hero(sim).maxHp * 0.45))) return false;
  if (stashTooDangerous(sim, stash)) return false;
  const h = hero(sim);
  if (dist(h.x, h.y, stash.x, stash.y) <= STASH_PICKUP) {
    tryPickupStash(sim);
    return true;
  }
  sim.mode = "returning";
  sim.returnKind = "stash";
  sim.returnVillage = { x: stash.x, y: stash.y };
  const line = `${h.name} heads back for the fallen belongings.`;
  if (sim.save.log[0] !== line) pushLog(sim, line);
  return true;
}

function monsterDef(actor: MonsterActor): MonsterDef {
  return getCatalog().monsterById.get(actor.defId)!;
}

export function setSimView(sim: Sim, viewW: number, viewH: number): void {
  const zoom = viewW < 700 ? 2 : 3;
  sim.viewHalfW = Math.max(4, viewW / zoom / TILE / 2);
  sim.viewHalfH = Math.max(4, viewH / zoom / TILE / 2);
}

export function monsterOnScreen(sim: Sim, x: number, y: number, margin = VIEW_MARGIN): boolean {
  const h = hero(sim);
  return Math.abs(x - h.x) <= sim.viewHalfW + margin && Math.abs(y - h.y) <= sim.viewHalfH + margin;
}

function pruneClearedAreas(sim: Sim): void {
  const now = Date.now();
  sim.save.clearedAreas = (sim.save.clearedAreas ?? []).filter((zone) => zone.until > now).slice(-40);
}

function areaCooling(sim: Sim, x: number, y: number): boolean {
  pruneClearedAreas(sim);
  return (sim.save.clearedAreas ?? []).some((zone) => Math.hypot(zone.x - x, zone.y - y) <= CLEAR_RADIUS);
}

function noteClearedArea(sim: Sim, x: number, y: number): void {
  pruneClearedAreas(sim);
  const until = Date.now() + SPAWN_COOLDOWN_MS;
  const areas = sim.save.clearedAreas ?? [];
  const existing = areas.find((zone) => Math.hypot(zone.x - x, zone.y - y) <= 8);
  if (existing) {
    existing.x = x;
    existing.y = y;
    existing.until = Math.max(existing.until, until);
  } else {
    areas.push({ x, y, until });
  }
  sim.save.clearedAreas = areas.slice(-40);
}

function canPlaceMonster(sim: Sim, x: number, y: number): boolean {
  if (!monsterGround(sim.world, x, y)) return false;
  if (monsterOnScreen(sim, x, y)) return false;
  if (areaCooling(sim, x, y)) return false;
  return true;
}

function spawnMonsters(seed: number, world: WorldMap, hx: number, hy: number, startKey = 0, minDist = 6, maxDist = 24, limit = 18, heroLevel = 1): MonsterActor[] {
  const catalog = getCatalog();
  const rng = rngFrom(seed, `spawns:${hx}:${hy}:${startKey}:${minDist}:${maxDist}`);
  const actors: MonsterActor[] = [];
  let placed = 0;
  let guard = 0;
  const span = Math.max(8, maxDist + 4);
  while (placed < limit && guard < 900) {
    guard += 1;
    const x = hx + Math.floor(rng() * (span * 2 + 1)) - span;
    const y = hy + Math.floor(rng() * (span * 2 + 1)) - span;
    if (!monsterGround(world, x, y)) continue;
    const dist = Math.abs(x - hx) + Math.abs(y - hy);
    if (dist < minDist || dist > maxDist) continue;
    const biome = biomeAt(world, x, y);
    const village = nearestVillage(world, x, y);
    const fromHome = Math.abs(village.x - VILLAGE_X) + Math.abs(village.y - VILLAGE_Y);
    const region = regionAt(x, y);
    const rise = Math.floor(region.danger / 2);
    const levelHint = Math.max(1, Math.min(48, heroLevel + rise + Math.floor(fromHome / 80)));
    const pool = catalog.monsters.filter(
      (monster) => monster.level >= Math.max(1, levelHint - 1) && monster.level <= levelHint + 1,
    );
    const biomePool = pool.filter((monster) => monster.biome === biome);
    const regionPool = catalog.monsters.filter((monster) => monster.biome === biome && monster.level <= levelHint + 1);
    const choices = biomePool.length > 0 ? biomePool : regionPool.length > 0 ? regionPool : pool;
    const scaled = choices[Math.floor(rng() * choices.length)] ?? catalog.monsters[0]!;
    actors.push({
      key: `m${startKey + placed}`,
      defId: scaled.id,
      x,
      y,
      prevX: x,
      prevY: y,
      hp: scaled.hp,
      alive: true,
      respawnAt: 0,
      chasing: false,
      lostSight: 0,
      wanderHeading: 0,
      wanderUntil: 0,
    });
    placed += 1;
  }
  return actors;
}

function refreshMonsters(sim: Sim): void {
  const h = hero(sim);
  const tile = heroTile(sim);
  const wanted = activeKillTarget(sim.save);
  pruneClearedAreas(sim);
  sim.monsters = sim.monsters.filter((actor) => {
    if (!actor.alive && sim.targetKey !== actor.key && !sim.engagedKeys.includes(actor.key)) {
      const fallenGap = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
      if (fallenGap > 14) return false;
    }
    const gap = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    if (gap <= 56) return true;
    if (stashList(sim).some((stash) => dist(actor.x, actor.y, stash.x, stash.y) <= STASH_DANGER_RANGE + 2)) return true;
    if (sim.targetKey === actor.key) return true;
    if (sim.engagedKeys.includes(actor.key)) return true;
    if (wanted !== null && monsterDef(actor).id === wanted && !sim.save.portalRecovery) return true;
    return false;
  });
  const livingActors = sim.monsters.filter((actor) => actor.alive);
  if (livingActors.length >= MAX_LIVING_MONSTERS) return;
  const nearby = livingActors.filter((actor) => Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y) <= NEARBY_RANGE).length;
  if (nearby >= MAX_NEARBY_MONSTERS) return;
  const need = Math.min(SPAWN_BATCH, MAX_NEARBY_MONSTERS - nearby, MAX_LIVING_MONSTERS - livingActors.length);
  const minOff = Math.ceil(Math.max(sim.viewHalfW, sim.viewHalfH) + VIEW_MARGIN + 1);
  const extra = spawnMonsters(
    sim.save.worldSeed,
    sim.world,
    tile.x,
    tile.y,
    sim.tick * 40 + sim.monsters.length,
    minOff,
    minOff + 14,
    need + 10,
    h.level,
  );
  extra.sort((left, right) => Number(isExplored(sim.explored, left.x, left.y)) - Number(isExplored(sim.explored, right.x, right.y)));
  let added = 0;
  for (const actor of extra) {
    if (!canPlaceMonster(sim, actor.x, actor.y)) continue;
    if (sim.monsters.some((entry) => dist(entry.x, entry.y, actor.x, actor.y) < 0.7)) continue;
    if (monsterOnScreen(sim, actor.x, actor.y)) {
      sim.spawnedOnScreen += 1;
      continue;
    }
    sim.monsters.push(actor);
    added += 1;
    const pack = isExplored(sim.explored, actor.x, actor.y) ? 1 : PACK_SIZE;
    const offsets = [[2, 0], [-2, 1], [1, 2], [-1, -2], [2, 2], [-2, -1]] as const;
    for (let n = 1; n < pack; n++) {
      if (sim.monsters.filter((entry) => entry.alive).length >= MAX_LIVING_MONSTERS) break;
      let placedPack = false;
      for (const [dx, dy] of offsets) {
        const px = actor.x + dx;
        const py = actor.y + dy;
        if (!canPlaceMonster(sim, px, py) || !canStand(sim.world, px, py) || hasTree(sim.world, px + 0.5, py + 0.5)) continue;
        if (monsterOnScreen(sim, px, py)) {
          sim.spawnedOnScreen += 1;
          continue;
        }
        if (sim.monsters.some((entry) => dist(entry.x, entry.y, px, py) < 0.7)) continue;
        sim.monsters.push({
          ...actor,
          key: `${actor.key}p${n}`,
          x: px,
          y: py,
          prevX: px,
          prevY: py,
        });
        added += 1;
        placedPack = true;
        break;
      }
      if (!placedPack) break;
    }
    if (added >= need + PACK_SIZE) break;
    if (sim.monsters.filter((entry) => entry.alive).length >= MAX_LIVING_MONSTERS) break;
  }
}

function monsterGround(world: WorldMap, x: number, y: number): boolean {
  if (!walkable(world, x, y) || inVillage(world, x, y) || houseAt(world, x, y) || villageDistance(world, x, y) < 28) return false;
  if (onRoad(x, y)) return false;
  return !wildNpcs(world).some((npc) => Math.abs(npc.x - x) + Math.abs(npc.y - y) <= 2);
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
  const village = nearestVillage(world, x, y);
  return { x: village.x, y: village.y + 16 };
}

function keepMonstersWild(world: WorldMap, monsters: MonsterActor[]): void {
  for (const actor of monsters) {
    if (monsterGround(world, actor.x, actor.y) && canStand(world, actor.x, actor.y)) continue;
    const spot = wildernessSpot(world, actor.x, actor.y);
    actor.x = spot.x;
    actor.y = spot.y;
    actor.prevX = spot.x;
    actor.prevY = spot.y;
    actor.chasing = false;
    actor.lostSight = 0;
    actor.wanderUntil = 0;
  }
}

function sightBlocked(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  return tile === 5 || tile === 7 || hasTree(world, x, y);
}

export function monsterSeesHero(world: WorldMap, mx: number, my: number, hx: number, hy: number): boolean {
  const dx = hx - mx;
  const dy = hy - my;
  if (dx * dx + dy * dy > MONSTER_SIGHT * MONSTER_SIGHT) return false;
  if (dx === 0 && dy === 0) return true;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
  for (let i = 1; i < steps; i++) {
    const x = mx + (dx * i) / steps;
    const y = my + (dy * i) / steps;
    if (tileIndex(x) === tileIndex(mx) && tileIndex(y) === tileIndex(my)) continue;
    if (tileIndex(x) === tileIndex(hx) && tileIndex(y) === tileIndex(hy)) continue;
    if (sightBlocked(world, x, y)) return false;
  }
  return true;
}

function occupiedByMonster(sim: Sim, x: number, y: number, ignoreKey: string): boolean {
  return sim.monsters.some((actor) => actor.alive && actor.key !== ignoreKey && dist(actor.x, actor.y, x, y) < 0.62);
}

function dropChase(actor: MonsterActor): void {
  actor.chasing = false;
  actor.lostSight = 0;
}

function clearChases(sim: Sim): void {
  for (const actor of sim.monsters) dropChase(actor);
}

function chaseToward(sim: Sim, actor: MonsterActor): void {
  const h = hero(sim);
  const gap = dist(actor.x, actor.y, h.x, h.y);
  if (gap <= COMBAT_RANGE) return;
  const step = Math.min(CHASE_SPEED, gap - COMBAT_RANGE * 0.72);
  const heading = Math.atan2(h.y - actor.y, h.x - actor.x);
  const nx = actor.x + Math.cos(heading) * step;
  const ny = actor.y + Math.sin(heading) * step;
  const slid = trySlide(sim.world, actor.x, actor.y, nx, ny);
  if (!monsterGround(sim.world, slid.x, slid.y) || occupiedByMonster(sim, slid.x, slid.y, actor.key)) {
    const side = heading + Math.PI / 2;
    const left = trySlide(sim.world, actor.x, actor.y, actor.x + Math.cos(side) * step, actor.y + Math.sin(side) * step);
    const right = trySlide(sim.world, actor.x, actor.y, actor.x - Math.cos(side) * step, actor.y - Math.sin(side) * step);
    const leftOk = monsterGround(sim.world, left.x, left.y) && !occupiedByMonster(sim, left.x, left.y, actor.key);
    const rightOk = monsterGround(sim.world, right.x, right.y) && !occupiedByMonster(sim, right.x, right.y, actor.key);
    if (leftOk && (!rightOk || dist(left.x, left.y, h.x, h.y) <= dist(right.x, right.y, h.x, h.y))) {
      actor.x = left.x;
      actor.y = left.y;
    } else if (rightOk) {
      actor.x = right.x;
      actor.y = right.y;
    }
    return;
  }
  actor.x = slid.x;
  actor.y = slid.y;
}

function inFight(sim: Sim): boolean {
  return sim.mode === "direct" || sim.mode === "turns";
}

function livingEngaged(sim: Sim): MonsterActor[] {
  const living: MonsterActor[] = [];
  for (const key of sim.engagedKeys) {
    const actor = sim.monsters.find((entry) => entry.key === key);
    if (actor?.alive) living.push(actor);
  }
  return living;
}

function dropEngaged(sim: Sim, key: string): void {
  sim.engagedKeys = sim.engagedKeys.filter((entry) => entry !== key);
}

function pickCombatTarget(sim: Sim): MonsterActor | null {
  const h = hero(sim);
  const engaged = livingEngaged(sim);
  const nearby = engaged.filter((actor) => inHeroRange(h, actor));
  const pool = nearby.length > 0 ? nearby : engaged;
  let best: MonsterActor | null = null;
  let bestDist = Infinity;
  for (const actor of pool) {
    const gap = dist(actor.x, actor.y, h.x, h.y);
    if (gap >= bestDist) continue;
    best = actor;
    bestDist = gap;
  }
  return best;
}

function restoreEngaged(sim: Sim): void {
  for (const actor of livingEngaged(sim)) {
    actor.hp = monsterDef(actor).hp;
  }
}

function leaveFight(sim: Sim): void {
  sim.engagedKeys = [];
  sim.targetKey = null;
  sim.turn = null;
}

function packLeaderKey(key: string): string | null {
  const match = /^(.*)p\d+$/.exec(key);
  return match ? match[1]! : null;
}

function wanderIdle(sim: Sim, actor: MonsterActor): void {
  if (inFight(sim) && sim.engagedKeys.includes(actor.key)) return;
  const leaderKey = packLeaderKey(actor.key);
  const leader = leaderKey ? sim.monsters.find((entry) => entry.key === leaderKey && entry.alive) : null;
  if (leader && dist(actor.x, actor.y, leader.x, leader.y) > 2.4) {
    actor.wanderHeading = Math.atan2(leader.y - actor.y, leader.x - actor.x);
    actor.wanderUntil = sim.tick + 4;
  } else if (leader) {
    actor.wanderHeading = leader.wanderHeading;
    actor.wanderUntil = leader.wanderUntil;
  } else if (actor.wanderUntil <= sim.tick) {
    const rng = rngFrom(sim.save.worldSeed, `idle:${actor.key}:${sim.tick}`);
    actor.wanderHeading = rng() * Math.PI * 2;
    actor.wanderUntil = sim.tick + 8 + Math.floor(rng() * 10);
  }
  const nx = actor.x + Math.cos(actor.wanderHeading) * WANDER_SPEED;
  const ny = actor.y + Math.sin(actor.wanderHeading) * WANDER_SPEED;
  const slid = trySlide(sim.world, actor.x, actor.y, nx, ny);
  if (
    (slid.x === actor.x && slid.y === actor.y)
    || !monsterGround(sim.world, slid.x, slid.y)
    || occupiedByMonster(sim, slid.x, slid.y, actor.key)
  ) {
    actor.wanderUntil = sim.tick;
    return;
  }
  actor.x = slid.x;
  actor.y = slid.y;
}

function chaseSeenHero(sim: Sim): void {
  const h = hero(sim);
  const hidden = inVillage(sim.world, h.x, h.y) || isInsideHouse(sim.world, h.x, h.y) || sim.mode === "village" || sim.mode === "shop";
  if (hidden) clearChases(sim);
  for (const actor of sim.monsters) {
    if (!actor.alive) {
      dropChase(actor);
      continue;
    }
    if (!hidden) {
      const engaged = inFight(sim) && sim.engagedKeys.includes(actor.key);
      const sees = monsterSeesHero(sim.world, actor.x, actor.y, h.x, h.y);
      if (engaged || sees) {
        actor.chasing = true;
        actor.lostSight = 0;
      } else if (actor.chasing) {
        actor.lostSight += 1;
        if (actor.lostSight > LOST_SIGHT_LIMIT) dropChase(actor);
      }
      if (!engaged && actor.chasing && dist(h.x, h.y, actor.x, actor.y) > MONSTER_SIGHT + 8) {
        dropChase(actor);
      }
      if (actor.chasing) {
        chaseToward(sim, actor);
        continue;
      }
    }
    wanderIdle(sim, actor);
  }
  keepMonstersWild(sim.world, sim.monsters);
}

function adjacentThreat(sim: Sim): MonsterActor | null {
  const h = hero(sim);
  let best: MonsterActor | null = null;
  let bestDist = Infinity;
  for (const actor of sim.monsters) {
    if (!actor.alive || !inHeroRange(h, actor)) continue;
    if (!actor.chasing && !monsterSeesHero(sim.world, actor.x, actor.y, h.x, h.y) && dist(actor.x, actor.y, h.x, h.y) > 0.2) continue;
    const gap = dist(actor.x, actor.y, h.x, h.y);
    if (gap >= bestDist) continue;
    best = actor;
    bestDist = gap;
  }
  return best;
}

function joinFight(sim: Sim, actor: MonsterActor): void {
  if (sim.engagedKeys.includes(actor.key)) return;
  sim.engagedKeys.push(actor.key);
  actor.chasing = true;
  actor.lostSight = 0;
  if (chooseCombat(sim, actor) === "turns") sim.mode = "turns";
  if (!sim.targetKey) sim.targetKey = actor.key;
  const joinLine = `${plainName(monsterDef(actor).name)} joins the fight.`;
  noteBattle(sim, battleTitle(sim), joinLine);
}

function engageAdjacent(sim: Sim): void {
  const h = hero(sim);
  if (recoveringFacedStash(sim)) return;
  if (villageDistance(sim.world, h.x, h.y) <= 14 || inVillage(sim.world, h.x, h.y)) return;
  const wildGoal = currentWildGoal(sim);
  if ((sim.mode === "explore" || sim.mode === "returning") && wildGoal && (onRoad(h.x, h.y) || dist(h.x, h.y, wildGoal.x, wildGoal.y) <= 10)) return;
  if (inFight(sim)) {
    for (const actor of sim.monsters) {
      if (!actor.alive || sim.engagedKeys.includes(actor.key) || !inHeroRange(h, actor)) continue;
      if (livingEngaged(sim).length >= ENGAGE_LIMIT) break;
      if (!actor.chasing && !monsterSeesHero(sim.world, actor.x, actor.y, h.x, h.y) && dist(actor.x, actor.y, h.x, h.y) > 0.2) continue;
      joinFight(sim, actor);
    }
    return;
  }
  if (sim.mode === "fleeing") return;
  if (sim.mode !== "explore" && sim.mode !== "returning") return;
  if (sim.battle && sim.battle.holdUntil > sim.tick) return;
  const foe = adjacentThreat(sim);
  if (foe) beginCombat(sim, foe);
}

export function createSim(save: SaveBlob): Sim {
  const world = generateWorld(save.worldSeed);
  const spot = resumeHeroSpot(world, save.hero.x, save.hero.y);
  save.hero.x = spot.x;
  save.hero.y = spot.y;
  const explored = unpackExplored(save.explored);
  revealAround(explored, save.hero.x, save.hero.y);
  save.explored = packExplored(explored);
  if (save.log.length === 0 || !save.log.some((line) => line.includes("map starts hidden") || line.includes("Kartan"))) {
    save.log.unshift("The map starts hidden and grows as the hero explores.");
  }
  save.foundVillages ??= [{ x: VILLAGE_X, y: VILLAGE_Y }];
  save.pathStep ??= 0;
  save.metNpcs ??= [];
  save.clearedAreas = (save.clearedAreas ?? []).filter((zone) => zone.until > Date.now()).slice(-40);
  save.stashes = (save.stashes ?? []).filter((stash) => Number.isFinite(stash.x) && Number.isFinite(stash.y));
  save.deaths ??= 0;
  if (save.portalRecovery) {
    const rec = save.portalRecovery;
    const valid = rec && (rec.phase === "seek" || rec.phase === "hunt" || rec.phase === "return")
      && Number.isFinite(rec.destX) && Number.isFinite(rec.destY)
      && Number.isFinite(rec.originX) && Number.isFinite(rec.originY);
    save.portalRecovery = valid && (save.stashes?.length ?? 0) > 0 ? rec : null;
  }
  const monsters: MonsterActor[] = [];
  const startView: Sim = {
    save,
    world,
    monsters,
    explored,
    viewHalfW: DEFAULT_VIEW_HALF_W,
    viewHalfH: DEFAULT_VIEW_HALF_H,
  } as Sim;
  for (const actor of [
    ...spawnMonsters(save.worldSeed, world, tileIndex(save.hero.x), tileIndex(save.hero.y), 0, 16, 36, 8, save.hero.level),
    ...spawnMonsters(save.worldSeed, world, tileIndex(save.hero.x), tileIndex(save.hero.y), 40, 24, 48, 8, save.hero.level),
    ...spawnMonsters(save.worldSeed, world, tileIndex(save.hero.x), tileIndex(save.hero.y), 80, 18, 40, 6, save.hero.level),
  ]) {
    if (monsters.some((entry) => dist(entry.x, entry.y, actor.x, actor.y) < 0.7)) continue;
    if (monsterOnScreen(startView, actor.x, actor.y)) continue;
    if ((save.clearedAreas ?? []).some((zone) => Math.hypot(zone.x - actor.x, zone.y - actor.y) <= CLEAR_RADIUS)) continue;
    monsters.push(actor);
    if (monsters.length >= 10) break;
  }
  const packOffsets = [[2, 0], [-2, 1], [1, 2], [-1, -2]] as const;
  for (const leader of [...monsters]) {
    if (monsters.length >= MAX_LIVING_MONSTERS) break;
    if (isExplored(explored, leader.x, leader.y)) continue;
    for (let n = 1; n < PACK_SIZE; n++) {
      if (monsters.length >= MAX_LIVING_MONSTERS) break;
      for (const [dx, dy] of packOffsets) {
        const px = leader.x + dx;
        const py = leader.y + dy;
        if (!monsterGround(world, px, py) || !canStand(world, px, py) || hasTree(world, px + 0.5, py + 0.5)) continue;
        if (monsterOnScreen(startView, px, py)) continue;
        if ((save.clearedAreas ?? []).some((zone) => Math.hypot(zone.x - px, zone.y - py) <= CLEAR_RADIUS)) continue;
        if (monsters.some((entry) => dist(entry.x, entry.y, px, py) < 0.7)) continue;
        monsters.push({ ...leader, key: `${leader.key}p${n}`, x: px, y: py, prevX: px, prevY: py });
        break;
      }
    }
  }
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
    mode: save.portalRecovery && save.portalRecovery.phase !== "hunt" ? "returning" : "explore",
    targetKey: null,
    engagedKeys: [],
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
    course: null,
    roadApproach: null,
    heroFromX: save.hero.x,
    heroFromY: save.hero.y,
    drawBlend: 1,
    leavingVillage: true,
    questPatience: 0,
    returnVillage: { x: VILLAGE_X, y: VILLAGE_Y },
    returnKind: save.portalRecovery && save.portalRecovery.phase !== "hunt" ? "portal" : "village",
    npcWait: 0,
    resumeWalk: false,
    shopVisit: null,
    shopBuys: 0,
    shopSellBuys: 0,
    lastShopTick: -1000,
    stillTicks: 0,
    paceTicks: 0,
    recoveries: 0,
    lastRecoverTick: -1000,
    holdGoalUntil: 0,
    viewHalfW: DEFAULT_VIEW_HALF_W,
    viewHalfH: DEFAULT_VIEW_HALF_H,
    spawnedOnScreen: 0,
    hpTrail: [save.hero.hp],
    fleeGoal: null,
    fleeUntil: 0,
  };
}

function noteFoundVillages(sim: Sim): void {
  const h = hero(sim);
  sim.save.foundVillages ??= [{ x: VILLAGE_X, y: VILLAGE_Y }];
  for (const village of villagesNear(sim.world, h.x, h.y, 1)) {
    const seen = isExplored(sim.explored, village.x, village.y) || villageAt(sim.world, h.x, h.y)?.x === village.x && villageAt(sim.world, h.x, h.y)?.y === village.y;
    if (!seen) continue;
    if (sim.save.foundVillages.some((entry) => entry.x === village.x && entry.y === village.y)) continue;
    sim.save.foundVillages.push({ x: village.x, y: village.y });
    pushLog(sim, `${h.name} finds another village and remembers the road back.`);
  }
}

function nearestUnfoundVillage(sim: Sim): { x: number; y: number } | null {
  const h = hero(sim);
  const found = sim.save.foundVillages ?? [{ x: VILLAGE_X, y: VILLAGE_Y }];
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (const village of villagesNear(sim.world, h.x, h.y, 2)) {
    if (found.some((entry) => entry.x === village.x && entry.y === village.y)) continue;
    const dist = Math.abs(h.x - village.x) + Math.abs(h.y - village.y);
    if (dist >= bestDist) continue;
    best = village;
    bestDist = dist;
  }
  return best;
}

function nearestFoundVillage(sim: Sim): { x: number; y: number } {
  const h = hero(sim);
  const found = sim.save.foundVillages?.length ? sim.save.foundVillages : [{ x: VILLAGE_X, y: VILLAGE_Y }];
  let best = found[0]!;
  let bestDist = Math.abs(h.x - best.x) + Math.abs(h.y - best.y);
  for (const village of found) {
    const dist = Math.abs(h.x - village.x) + Math.abs(h.y - village.y);
    if (dist < bestDist) {
      best = village;
      bestDist = dist;
    }
  }
  return best;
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
  const candidates: Array<{ actor: MonsterActor; score: number }> = [];
  for (const actor of sim.monsters) {
    if (!actor.alive) continue;
    const def = monsterDef(actor);
    if (wanted !== null && def.id !== wanted) continue;
    if (wanted === null && def.level > h.level + 4) continue;
    const dist = Math.abs(actor.x - h.x) + Math.abs(actor.y - h.y);
    const fog = fogScore(sim.explored, actor.x, actor.y);
    const score = fog * 5 - dist * 0.22 - trailHits(sim, actor.x, actor.y) * 4;
    candidates.push({ actor, score });
  }
  if (candidates.length === 0) return wanted === null ? null : livingNear(sim);
  const fresh = candidates.filter((entry) => fogScore(sim.explored, entry.actor.x, entry.actor.y) > 0);
  const pool = fresh.length > 0 ? fresh : candidates;
  pool.sort((a, b) => b.score - a.score || a.actor.key.localeCompare(b.actor.key));
  return pool[0]!.actor;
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

function fogScore(explored: FogMap, x: number, y: number): number {
  let score = 0;
  const r2 = VISION * VISION;
  const ox = tileIndex(x);
  const oy = tileIndex(y);
  for (let dy = -VISION; dy <= VISION; dy += 2) {
    for (let dx = -VISION; dx <= VISION; dx += 2) {
      if (dx * dx + dy * dy > r2) continue;
      const nx = ox + dx;
      const ny = oy + dy;
      if (!inBounds(nx, ny)) continue;
      if (!isExplored(explored, nx, ny)) score += 1;
    }
  }
  return score;
}

function trailHits(sim: Sim, x: number, y: number): number {
  let hits = 0;
  const tx = tileIndex(x);
  const ty = tileIndex(y);
  for (const step of sim.trail) if (tileIndex(step.x) === tx && tileIndex(step.y) === ty) hits += 1;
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

function unseenInside(explored: FogMap, x: number, y: number): boolean {
  return inBounds(x, y) && !isExplored(explored, x, y);
}

function isFrontier(explored: FogMap, x: number, y: number): boolean {
  if (unseenInside(explored, x, y)) return true;
  return (
    unseenInside(explored, x + 1, y)
    || unseenInside(explored, x - 1, y)
    || unseenInside(explored, x, y + 1)
    || unseenInside(explored, x, y - 1)
  );
}

function frontierGoals(sim: Sim): Array<{ x: number; y: number; dist: number }> {
  const h = heroTile(sim);
  const seen = new Set<string>([`${h.x},${h.y}`]);
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: h.x, y: h.y, dist: 0 }];
  let head = 0;
  const goals: Array<{ x: number; y: number; dist: number }> = [];
  while (head < queue.length && goals.length < 36) {
    const current = queue[head]!;
    head += 1;
    if (current.dist > 0 && isFrontier(sim.explored, current.x, current.y) && walkable(sim.world, current.x, current.y)) {
      goals.push(current);
    }
    if (current.dist >= 88) continue;
    for (const [dx, dy] of STEP_DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny) || !walkable(sim.world, nx, ny)) continue;
      const id = `${nx},${ny}`;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ x: nx, y: ny, dist: current.dist + 1 });
    }
  }
  return goals;
}

function pickWanderGoal(sim: Sim): { x: number; y: number } {
  const h = hero(sim);
  const looping = sim.trail.length >= 12 && recentUnique(sim, 12) < 6;
  const goals = frontierGoals(sim);
  if (goals.length > 0) {
    const leavingVillage = sim.leavingVillage || villageDistance(sim.world, h.x, h.y) <= 18;
    const open = goals.filter((goal) => villageDistance(sim.world, goal.x, goal.y) >= 18 && !inVillage(sim.world, goal.x, goal.y));
    const source = open.length > 0 ? open : goals;
    const scored = source.map((goal) => {
      const fog = fogScore(sim.explored, goal.x, goal.y);
      const outward = leavingVillage ? villageDistance(sim.world, goal.x, goal.y) * 1.4 : 0;
      const onward = (goal.x - VILLAGE_X) * 0.18;
      const score = fog * 4 + outward + onward - goal.dist * (looping ? 0.08 : 0.32) - trailHits(sim, goal.x, goal.y) * 6;
      return { ...goal, score };
    });
    scored.sort((a, b) => b.score - a.score || a.dist - b.dist || a.x - b.x || a.y - b.y);
    const pool = leavingVillage
      ? scored.filter((goal) => villageDistance(sim.world, goal.x, goal.y) >= Math.max(26, villageDistance(sim.world, h.x, h.y) + 8))
      : scored;
    const picked = (pool.length > 0 ? pool : scored)[0]!;
    return { x: picked.x, y: picked.y };
  }
  const tile = heroTile(sim);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const tx = tile.x + dx * 16;
    const ty = tile.y + dy * 16;
    if (!walkable(sim.world, tx, ty)) continue;
    if (trailHits(sim, tx, ty) > 0) continue;
    return { x: tx, y: ty };
  }
  return { x: tile.x, y: tile.y };
}

function cacheIsOnward(sim: Sim, cache: { x: number; y: number }): boolean {
  if (sim.tick < sim.holdGoalUntil) return false;
  const h = hero(sim);
  const heroHome = Math.hypot(h.x - VILLAGE_X, h.y - VILLAGE_Y);
  const cacheHome = Math.hypot(cache.x - VILLAGE_X, cache.y - VILLAGE_Y);
  return cacheHome + 6 >= heroHome;
}

function lineOpen(world: Sim["world"], x0: number, y0: number, x1: number, y1: number): boolean {
  const span = dist(x0, y0, x1, y1);
  const steps = Math.max(1, Math.ceil(span / 0.16));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!canStand(world, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

function unstickToward(sim: Sim, tx: number, ty: number): boolean {
  const h = hero(sim);
  const steps = [0.28, 0.46, 0.72];
  let best: { x: number; y: number; score: number } | null = null;
  for (const step of steps) {
    for (let i = 0; i < 16; i++) {
      const heading = (Math.PI * 2 * i) / 16;
      const nx = h.x + Math.cos(heading) * step;
      const ny = h.y + Math.sin(heading) * step;
      if (!canStand(sim.world, nx, ny) || !lineOpen(sim.world, h.x, h.y, nx, ny)) continue;
      const closer = dist(h.x, h.y, tx, ty) - dist(nx, ny, tx, ty);
      const score = closer * 4 + (canStepAway(sim.world, nx, ny) ? 0.4 : 0);
      if (!best || score > best.score) best = { x: nx, y: ny, score };
    }
    if (best && best.score > 0) break;
  }
  if (!best) return false;
  sim.lastDx = best.x - h.x;
  sim.lastDy = best.y - h.y;
  h.x = best.x;
  h.y = best.y;
  sim.course = null;
  return true;
}

function expectedPause(sim: Sim): boolean {
  if (sim.mode === "village") return true;
  if (sim.mode === "shop" && sim.shopVisit && sim.shopVisit.phase !== "walk" && sim.shopVisit.phase !== "leave") return true;
  if (sim.houseTarget && sim.enteredHouse) return true;
  if ((sim.mode === "direct" || sim.mode === "turns") && sim.targetKey) {
    const foe = sim.monsters.find((actor) => actor.key === sim.targetKey);
    if (foe && inHeroRange(hero(sim), foe)) return true;
  }
  return false;
}

function trailSpan(sim: Sim, window: number): number {
  const start = Math.max(0, sim.trail.length - window);
  if (sim.trail.length - start < 6) return Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = start; i < sim.trail.length; i++) {
    const step = sim.trail[i]!;
    minX = Math.min(minX, step.x);
    maxX = Math.max(maxX, step.x);
    minY = Math.min(minY, step.y);
    maxY = Math.max(maxY, step.y);
  }
  return maxX - minX + maxY - minY;
}

function recoverIfStuck(sim: Sim, fromX: number, fromY: number): void {
  const h = hero(sim);
  const moved = dist(h.x, h.y, fromX, fromY);
  if (expectedPause(sim)) {
    sim.stillTicks = 0;
    sim.paceTicks = 0;
    return;
  }
  if (moved < 0.04) sim.stillTicks += 1;
  else sim.stillTicks = 0;
  if (moved >= 0.04 && trailSpan(sim, 14) < 1.6) sim.paceTicks += 1;
  else if (moved >= 0.04) sim.paceTicks = 0;
  const stalled = sim.stillTicks >= 10 || sim.paceTicks >= 18;
  if (!stalled) return;
  if (sim.tick - sim.lastRecoverTick < 8) return;
  const recovery = sim.save.portalRecovery;
  const portalGoal = recovery
    ? portalOf(villageByCoord(recovery.phase === "return" ? recovery.destX : recovery.originX, recovery.phase === "return" ? recovery.destY : recovery.originY))
    : null;
  const goal = sim.mode === "fleeing"
    ? sim.fleeGoal ?? sim.returnVillage
    : sim.mode === "returning"
    ? sim.returnVillage
    : portalGoal ?? sim.wanderGoal ?? sim.returnVillage;
  sim.course = null;
  sim.wanderGoal = null;
  sim.holdGoalUntil = sim.tick + 24;
  const recovered = unstickToward(sim, goal.x, goal.y);
  if (!recovered && !canStepAway(sim.world, h.x, h.y)) {
    const open = resumeHeroSpot(sim.world, h.x, h.y);
    if ((open.x !== h.x || open.y !== h.y) && canStand(sim.world, open.x, open.y) && lineOpen(sim.world, h.x, h.y, open.x, open.y) && dist(h.x, h.y, open.x, open.y) <= 2.4) {
      h.x = open.x;
      h.y = open.y;
    }
  }
  if (sim.mode === "explore") {
    sim.wanderGoal = pickWanderGoal(sim);
    sim.wanderAge = 0;
    walkTo(sim, sim.wanderGoal.x, sim.wanderGoal.y);
  } else if (sim.mode === "fleeing" && sim.fleeGoal) {
    walkTo(sim, sim.fleeGoal.x, sim.fleeGoal.y, FLEE_SPEED);
  } else if (sim.mode === "returning") {
    walkTo(sim, sim.returnVillage.x, sim.returnVillage.y);
  } else if (sim.mode === "direct" || sim.mode === "turns") {
    const foe = sim.monsters.find((actor) => actor.key === sim.targetKey && actor.alive);
    if (foe) walkTo(sim, foe.x, foe.y);
  } else if (sim.mode === "shop" && sim.shopVisit) {
    const tx = sim.shopVisit.phase === "leave" ? sim.shopVisit.exitX : sim.shopVisit.standX;
    const ty = sim.shopVisit.phase === "leave" ? sim.shopVisit.exitY : sim.shopVisit.standY;
    walkTo(sim, tx, ty);
  }
  sim.stillTicks = 0;
  sim.paceTicks = 0;
  sim.lastRecoverTick = sim.tick;
  sim.recoveries += 1;
  const line = `${h.name} finds another way after the path stalls.`;
  if (sim.save.log[0] !== line) pushLog(sim, line);
}

function courseStillGood(sim: Sim, tx: number, ty: number): boolean {
  const course = sim.course;
  const h = hero(sim);
  if (!course) return false;
  if (dist(course.goalX, course.goalY, tx, ty) > 0.4) return false;
  if (course.distance <= 0.04) return false;
  if (!canStand(sim.world, course.destX, course.destY) && !walkable(sim.world, course.destX, course.destY)) return false;
  const remain = dist(h.x, h.y, course.destX, course.destY);
  if (remain <= 0.12) return false;
  const toward = (course.destX - h.x) * Math.cos(course.heading) + (course.destY - h.y) * Math.sin(course.heading);
  return toward > 0.02;
}

function roadApproachTile(sim: Sim, tx: number, ty: number): { x: number; y: number } | null {
  const h = hero(sim);
  const origin = heroTile(sim);
  const heroGap = dist(h.x, h.y, tx, ty);
  let bestX = 0;
  let bestY = 0;
  let bestScore = Infinity;
  for (let r = 1; r <= 18; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = origin.x + dx;
        const y = origin.y + dy;
        if (!onRoad(x, y) || !walkable(sim.world, x, y)) continue;
        const goalGap = dist(x, y, tx, ty);
        if (goalGap >= heroGap - 0.4) continue;
        const score = dist(h.x, h.y, x, y) + goalGap * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestX = x;
          bestY = y;
        }
      }
    }
    if (bestScore < Infinity) return { x: bestX, y: bestY };
  }
  return null;
}

function roadAheadTile(sim: Sim, tx: number, ty: number): { x: number; y: number } | null {
  const h = hero(sim);
  const origin = heroTile(sim);
  const heroGap = dist(h.x, h.y, tx, ty);
  let bestX = 0;
  let bestY = 0;
  let bestGap = heroGap;
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const step = Math.abs(dx) + Math.abs(dy);
      if (step < 6 || step > 12) continue;
      const x = origin.x + dx;
      const y = origin.y + dy;
      if (!onRoad(x, y) || !walkable(sim.world, x, y)) continue;
      const goalGap = dist(x, y, tx, ty);
      if (goalGap < bestGap - 2) {
        bestGap = goalGap;
        bestX = x;
        bestY = y;
      }
    }
  }
  if (bestGap >= heroGap) return null;
  return { x: bestX, y: bestY };
}

function walkWildGoal(sim: Sim, tx: number, ty: number): boolean {
  const h = hero(sim);
  const gap = dist(h.x, h.y, tx, ty);
  if (gap <= 18) {
    sim.roadApproach = null;
    return walkTo(sim, tx, ty);
  }
  if (onRoad(h.x, h.y)) {
    sim.roadApproach = null;
    const ahead = roadAheadTile(sim, tx, ty);
    if (ahead && walkTo(sim, ahead.x, ahead.y)) return true;
    return walkTo(sim, tx, ty);
  }
  const approach = sim.roadApproach;
  if (!approach || arrivedAt(h.x, h.y, approach.x, approach.y, 0.8) || dist(approach.x, approach.y, tx, ty) >= gap) {
    sim.roadApproach = roadApproachTile(sim, tx, ty);
  }
  if (sim.roadApproach && walkTo(sim, sim.roadApproach.x, sim.roadApproach.y)) return true;
  sim.roadApproach = null;
  return walkTo(sim, tx, ty);
}

function walkTo(sim: Sim, tx: number, ty: number, speed = HERO_SPEED): boolean {
  const h = hero(sim);
  if (arrivedAt(h.x, h.y, tx, ty)) {
    sim.course = null;
    return false;
  }
  if (!courseStillGood(sim, tx, ty)) {
    sim.course = planHeroCourse(sim.world, sim.explored, h.x, h.y, tx, ty);
  }
  const course = sim.course;
  if (!course || course.distance <= 0.02) return false;
  const step = Math.min(speed, dist(h.x, h.y, course.destX, course.destY), Math.max(0.08, course.distance));
  const nx = h.x + Math.cos(course.heading) * step;
  const ny = h.y + Math.sin(course.heading) * step;
  const slid = trySlide(sim.world, h.x, h.y, nx, ny);
  if (slid.x === h.x && slid.y === h.y) {
    sim.course = planHeroCourse(sim.world, sim.explored, h.x, h.y, tx, ty);
    const retry = sim.course;
    if (!retry) return false;
    const retryStep = Math.min(speed, dist(h.x, h.y, retry.destX, retry.destY));
    const rx = h.x + Math.cos(retry.heading) * retryStep;
    const ry = h.y + Math.sin(retry.heading) * retryStep;
    const again = trySlide(sim.world, h.x, h.y, rx, ry);
    if (again.x === h.x && again.y === h.y) return unstickToward(sim, tx, ty);
    sim.lastDx = again.x - h.x;
    sim.lastDy = again.y - h.y;
    h.x = again.x;
    h.y = again.y;
    return true;
  }
  sim.lastDx = slid.x - h.x;
  sim.lastDy = slid.y - h.y;
  h.x = slid.x;
  h.y = slid.y;
  if (arrivedAt(h.x, h.y, course.destX, course.destY, 0.12)) sim.course = null;
  return true;
}

function stepQuest(sim: Sim, tx: number, ty: number): boolean {
  return walkTo(sim, tx, ty);
}

function wanderExplore(sim: Sim): void {
  const h = hero(sim);
  const goal = sim.wanderGoal;
  const arrived = Boolean(goal && arrivedAt(h.x, h.y, goal.x, goal.y));
  const staleFog = Boolean(goal && sim.wanderAge > 8 && fogScore(sim.explored, goal.x, goal.y) === 0);
  const looping = sim.trail.length >= 8 && recentUnique(sim, 8) < 4;
  if (!goal || arrived || staleFog || looping || sim.wanderAge > 56) {
    sim.wanderGoal = pickWanderGoal(sim);
    sim.wanderAge = 0;
  }
  sim.wanderAge += 1;
  const target = sim.wanderGoal!;
  if (!walkTo(sim, target.x, target.y)) {
    sim.wanderGoal = pickWanderGoal(sim);
    walkTo(sim, sim.wanderGoal.x, sim.wanderGoal.y);
  }
}

function meetWildNpc(sim: Sim): boolean {
  const h = hero(sim);
  if (sim.npcWait > 0) {
    sim.npcWait -= 1;
    return false;
  }
  const npc = wildNpcAt(sim.world, h.x, h.y, 1);
  if (!npc) return false;
  sim.save.metNpcs ??= [];
  const firstMeet = !sim.save.metNpcs.includes(npc.id);
  if (firstMeet) {
    sim.save.metNpcs.push(npc.id);
    pushLog(sim, `${h.name} meets ${npc.name} on the wild road.`);
    pushLog(sim, `${npc.name} points onward. ${onwardHint(npc.region)}`);
    cue(sim, "quest");
  }
  const turned = turnInWildQuests(sim.save, npc.name);
  for (const line of turned) pushLog(sim, line);
  cueQuest(sim, turned);
  if (turned.some((line) => line.includes(" gold"))) cue(sim, "gold");
  if (turned.some((line) => line.includes(" gives "))) cue(sim, "loot");
  const offered = offerWildQuest(sim.save, sim.world, sim.monsters, npc.name);
  for (const line of offered) pushLog(sim, line);
  cueQuest(sim, offered);
  if (npc.region >= (sim.save.pathStep ?? 0)) {
    sim.save.pathStep = npc.region + 1;
    const next = nextRegion(npc.region);
    if (next) pushLog(sim, `${h.name} may take the road into ${next.name}.`);
  }
  sim.npcWait = 18;
  sim.wanderGoal = null;
  return firstMeet || turned.length > 0 || offered.length > 0;
}

function currentWildGoal(sim: Sim): { x: number; y: number } | null {
  const h = hero(sim);
  const wildReady = readyWildTurnIn(sim.save);
  if (wildReady) {
    const npc = wildNpcByName(sim.world, wildReady.npc);
    if (npc) return { x: npc.x, y: npc.y };
  }
  const pathStep = sim.save.pathStep ?? 0;
  const region = regionIndexAt(h.x, h.y);
  sim.save.metNpcs ??= [];
  const localNpc = regionNpc(sim.world, region);
  if (!sim.save.metNpcs.includes(localNpc.id) && region <= pathStep) {
    return { x: localNpc.x, y: localNpc.y };
  }
  const targetRegion = Math.min(pathStep, wildNpcs(sim.world).length - 1);
  const targetNpc = regionNpc(sim.world, targetRegion);
  if (!sim.save.metNpcs.includes(targetNpc.id)) return { x: targetNpc.x, y: targetNpc.y };
  const next = nextRegion(targetRegion);
  if (next) return { x: next.villageX, y: next.villageY };
  const onwardNpc = wildNpcs(sim.world).find((entry) => !sim.save.metNpcs!.includes(entry.id));
  if (onwardNpc) return { x: onwardNpc.x, y: onwardNpc.y };
  return null;
}

function rememberTrail(sim: Sim): void {
  const h = hero(sim);
  const last = sim.trail[sim.trail.length - 1];
  if (last && dist(last.x, last.y, h.x, h.y) < 0.45) return;
  sim.trail.push({ x: h.x, y: h.y });
  if (sim.trail.length > TRAIL_LIMIT) sim.trail.shift();
}

function adjacent(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return dist(a.x, a.y, b.x, b.y) <= COMBAT_RANGE;
}

function heroAttackRange(h: Hero): number {
  const item = getCatalog().itemById.get(h.weaponId);
  return isRangedWeapon(item) ? RANGED_RANGE : COMBAT_RANGE;
}

function inHeroRange(h: Hero, foe: { x: number; y: number }): boolean {
  return dist(h.x, h.y, foe.x, foe.y) <= heroAttackRange(h);
}

function weaponPower(h: Hero): number {
  const item = getCatalog().itemById.get(h.weaponId);
  return (item?.power ?? 3) + Math.floor(h.attributes.strength / 3) + Math.floor(h.attributes.precision / 4);
}

function armorPower(h: Hero): number {
  const item = h.armorId ? getCatalog().itemById.get(h.armorId) : null;
  return (item?.power ?? 0) + Math.floor(h.attributes.resilience / 4) + Math.floor(h.attributes.constitution / 5);
}

function canTakeLoot(h: Hero, itemId: number): boolean {
  if (h.inventory.some((entry) => entry.itemId === itemId)) return true;
  return h.inventory.length < ITEM_BAG_LIMIT - 1;
}

function canHoldStashItem(h: Hero, itemId: number): boolean {
  if (h.inventory.some((entry) => entry.itemId === itemId)) return true;
  return h.inventory.length < ITEM_BAG_LIMIT + 4;
}

function addItem(h: Hero, itemId: number, qty = 1): void {
  const slot = h.inventory.find((entry) => entry.itemId === itemId);
  if (slot) slot.qty += qty;  else h.inventory.push({ itemId, qty });
}

function grantXp(sim: Sim, amount: number): void {
  const h = hero(sim);
  if (amount > 0) cue(sim, "exp", `+${amount} exp`);
  h.xp += amount;
  const progress = levelFromXp(h.xp);
  if (progress.level > h.level) {
    h.level = progress.level;
    refreshVitals(h);
    h.hp = h.maxHp;
    h.mp = h.maxMp;
    cue(sim, "level", "Level up");
    pushLog(sim, `${h.name} grows stronger and reaches a new level.`);
  }
}

function chooseCombat(sim: Sim, actor: MonsterActor): "direct" | "turns" {
  const def = monsterDef(actor);
  const h = hero(sim);
  if (def.elite || def.level >= h.level + 2) return "turns";
  return "direct";
}

function beginCombat(sim: Sim, actor: MonsterActor): void {
  const mode = chooseCombat(sim, actor);
  sim.targetKey = actor.key;
  sim.engagedKeys = [actor.key];
  sim.mode = mode;
  actor.chasing = true;
  actor.lostSight = 0;
  const def = monsterDef(actor);
  const opening = mode === "turns"
    ? `${hero(sim).name} meets ${plainName(def.name)} and settles into a careful fight.`
    : `${hero(sim).name} clashes with ${plainName(def.name)} on the open road.`;
  sim.turn = {
    monsterKey: actor.key,
    round: 1,
    heroHp: hero(sim).hp,
    foeHp: actor.hp,
    lines: [opening],
    done: false,
    beat: "hero",
  };
  sim.battle = { title: mode === "turns" ? "Turn-based battle" : "Battle in the world", lines: [opening], holdUntil: 0 };
  pushLog(sim, opening);
}

function foeMaxHp(actor: MonsterActor): number {
  return Math.max(1, monsterDef(actor).hp);
}

function cappedBlow(raw: number, maxHp: number): number {
  const cap = Math.max(2, Math.ceil(maxHp * 0.22));
  return Math.max(1, Math.min(Math.max(1, raw), cap));
}

function cappedIncoming(raw: number, maxHp: number): number {
  const cap = Math.max(2, Math.ceil(maxHp * 0.16));
  return Math.max(2, Math.min(Math.max(2, raw), cap));
}

function battleTitle(sim: Sim): string {
  return sim.mode === "turns" ? "Turn-based battle" : "Battle in the world";
}

function endFight(sim: Sim): void {
  sim.mode = "explore";
  leaveFight(sim);
  sim.resumeWalk = true;
  sim.course = null;
}

function continueFight(sim: Sim): boolean {
  const next = pickCombatTarget(sim);
  if (!next || !inFight(sim)) return false;
  sim.targetKey = next.key;
  sim.turn = {
    monsterKey: next.key,
    round: 1,
    heroHp: hero(sim).hp,
    foeHp: next.hp,
    lines: sim.turn?.lines.slice(-8) ?? [],
    done: false,
    beat: "hero",
  };
  if (sim.battle) sim.battle = { title: battleTitle(sim), lines: sim.battle.lines, holdUntil: 0 };
  return true;
}

function finishKill(sim: Sim, actor: MonsterActor): void {
  const h = hero(sim);
  const def = monsterDef(actor);
  actor.alive = false;
  actor.hp = 0;
  actor.respawnAt = 0;
  noteClearedArea(sim, actor.x, actor.y);
  noteClearedArea(sim, h.x, h.y);
  h.kills += 1;
  grantXp(sim, def.xp);
  const drop = lootFor(def, sim.save.worldSeed, h.kills);
  const extra = lootFor(def, sim.save.worldSeed, h.kills + 97);
  const dropQty = 1 + (h.kills % 3 === 0 ? 1 : 0);
  const parts = [`${def.gold}x gold coins`];
  if (canTakeLoot(h, drop.id)) {
    addItem(h, drop.id, dropQty);
    h.lootCount += dropQty;
    parts.push(`${dropQty}x ${plainName(drop.name)}`);
  }
  if (extra.id !== drop.id && h.kills % 2 === 0 && canTakeLoot(h, extra.id)) {
    addItem(h, extra.id, 1);
    h.lootCount += 1;
    parts.push(`1x ${plainName(extra.name)}`);
  }
  h.gold += def.gold;
  cue(sim, "loot");
  if (def.gold > 0) cue(sim, "gold");
  if (canTakeLoot(h, drop.id) && drop.kind === "weapon" && drop.power > (getCatalog().itemById.get(h.weaponId)?.power ?? 0)) {
    h.weaponId = drop.id;
    pushLog(sim, `${h.name} picks up ${plainName(drop.name)}.`);
  } else if (canTakeLoot(h, drop.id) && drop.kind === "armor" && drop.power > (h.armorId ? getCatalog().itemById.get(h.armorId)?.power ?? 0 : 0)) {
    h.armorId = drop.id;
    pushLog(sim, `${h.name} equips ${plainName(drop.name)}.`);
  }
  const lootLine = `${h.name} gathers gold and ${plainName(drop.name)} from the fallen foe.`;
  const fallLine = `${plainName(def.name)} falls, and ${h.name} is left standing.`;
  dropEngaged(sim, actor.key);
  dropChase(actor);
  for (const foe of livingEngaged(sim)) {
    if (!inHeroRange(h, foe)) dropEngaged(sim, foe.key);
  }
  const remaining = livingEngaged(sim);
  if (sim.battle) {
    sim.battle = {
      title: sim.battle.title,
      lines: [...sim.battle.lines, fallLine, lootLine].slice(-8),
      holdUntil: remaining.length > 0 ? 0 : sim.tick + 10,
    };
  }
  pushLog(sim, fallLine);
  pushLog(sim, lootLine);
  const killNotes = noteKill(sim.save, def.id);
  const fetchNotes = noteFetch(sim.save, h.x, h.y);
  for (const line of killNotes) pushLog(sim, line);
  for (const line of fetchNotes) pushLog(sim, line);
  cueQuest(sim, killNotes);
  cueQuest(sim, fetchNotes);
  if (remaining.length > 0 && continueFight(sim)) return;
  endFight(sim);
  clearChases(sim);
}

function wound(sim: Sim, amount: number): void {
  const h = hero(sim);
  h.hp = h.hp - Math.max(1, amount);
  noteHp(sim);
  if (maybeDie(sim)) return;
  if (lifeFallingFast(sim) && !recoveringFacedStash(sim)) {
    beginFlee(sim, `${h.name} sees life falling too fast and flees.`);
    return;
  }
  if (h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32)) && !recoveringFacedStash(sim)) {
    sim.mode = "returning";
    sim.returnVillage = nearestFoundVillage(sim);
    sim.returnKind = "village";
    restoreEngaged(sim);
    leaveFight(sim);
    if (sim.battle) sim.battle = { ...sim.battle, holdUntil: sim.tick + 8 };
    cue(sim, "retreat");
    pushLog(sim, `${h.name} is weakened and turns back toward the village.`);
  }
}

function castOrStrike(sim: Sim, actor: MonsterActor): { power: number; magic: boolean } {
  const h = hero(sim);
  const catalog = getCatalog();
  const mage = h.classId === "mage" || h.classId === "cleric" || h.classId === "alchemist";
  if (mage && h.mp >= 4) {
    const spell = catalog.spells[(h.level + h.kills) % catalog.spells.length]!;
    if (h.mp >= spell.mana) {
      h.mp -= spell.mana;
      const spellLine = `${h.name} casts ${plainName(spell.name)} at ${plainName(monsterDef(actor).name)}.`;
      if (sim.mode === "direct" || sim.mode === "turns") noteBattle(sim, sim.mode === "turns" ? "Turn-based battle" : "Battle in the world", spellLine);
      else pushLog(sim, spellLine);
      cue(sim, "spell", "Spell");
      return {
        power: spell.power + Math.floor(h.attributes.arcana / 2) + Math.floor(h.attributes.faith / 3),
        magic: true,
      };
    }
  }
  if (h.classId === "alchemist" || h.classId === "rogue") {
    const poisonItem = h.inventory.find((slot) => catalog.itemById.get(slot.itemId)?.kind === "poison" && slot.qty > 0);
    if (poisonItem) {
      poisonItem.qty -= 1;
      if (poisonItem.qty <= 0) h.inventory = h.inventory.filter((slot) => slot.qty > 0);
      const poison = catalog.poisons[poisonItem.itemId % catalog.poisons.length]!;
      actor.hp -= Math.max(1, Math.min(poison.damage, Math.ceil(foeMaxHp(actor) * 0.08)));
      const poisonLine = `${h.name} coats the weapon with ${plainName(poison.name)}.`;
      if (sim.mode === "direct" || sim.mode === "turns") noteBattle(sim, battleTitle(sim), poisonLine);
      else pushLog(sim, poisonLine);
      cue(sim, "poison", "Poison");
    }
  }
  return { power: weaponPower(h) + (h.classId === "warrior" ? 2 : 0), magic: false };
}

function applyHeroBlow(sim: Sim, actor: MonsterActor, power: number, defenseDivisor: number, magic: boolean): void {
  const h = hero(sim);
  const def = monsterDef(actor);
  const turn = sim.turn;
  const raw = Math.max(1, power - Math.floor(def.defense / defenseDivisor));
  const dmg = cappedBlow(raw, foeMaxHp(actor));
  actor.hp -= dmg;
  if (turn && sim.targetKey === actor.key) {
    turn.foeHp = actor.hp;
    turn.heroHp = h.hp;
  }
  const gap = dist(h.x, h.y, actor.x, actor.y);
  const strike = magic
    ? `${h.name} hits ${plainName(def.name)} with magic.`
    : isRangedWeapon(getCatalog().itemById.get(h.weaponId))
      ? gap > COMBAT_RANGE + 0.35
        ? `${h.name} shoots ${plainName(def.name)} from a distance.`
        : `${h.name} shoots ${plainName(def.name)}, and the foe reels from the shot.`
      : sim.mode === "turns"
        ? `${h.name} attacks ${plainName(def.name)}, pressing the fight.`
        : `${h.name} strikes ${plainName(def.name)}, and the foe reels from the blow.`;
  if (turn) turn.lines.push(strike);
  noteBattle(sim, battleTitle(sim), strike);
  cue(sim, magic ? "spell" : "hit", magic ? "Spell" : "Hit");
}

function heroStrike(sim: Sim, actor: MonsterActor, defenseDivisor: number): void {
  const h = hero(sim);
  const turn = sim.turn;
  const blow = castOrStrike(sim, actor);
  const splash = blow.magic
    ? livingEngaged(sim).filter((foe) => foe.alive && inHeroRange(h, foe))
    : [];
  const targets = splash.length > 0 ? splash : [actor];
  if (blow.magic && targets.length > 1) {
    noteBattle(sim, battleTitle(sim), `${h.name}'s magic bursts across the nearby foes.`);
  }
  for (const foe of targets) {
    if (!foe.alive) continue;
    applyHeroBlow(sim, foe, blow.power, defenseDivisor, blow.magic);
  }
  const fallen = targets.filter((foe) => foe.hp <= 0);
  if (fallen.length > 0) {
    if (turn) {
      for (const foe of fallen) turn.lines.push(`${plainName(monsterDef(foe).name)} is defeated.`);
      turn.done = true;
    }
    for (const foe of fallen) {
      if (!foe.alive) continue;
      finishKill(sim, foe);
      if (!inFight(sim)) return;
    }
    return;
  }
  if (turn) {
    turn.beat = "foe";
    turn.lines = turn.lines.slice(-8);
  }
}

function foeStrike(sim: Sim, actor: MonsterActor, magicBonus: number): void {
  const h = hero(sim);
  const def = monsterDef(actor);
  const turn = sim.turn;
  let incoming = Math.max(2, def.attack - armorPower(h) + (def.magic ? magicBonus : 0));
  incoming = cappedIncoming(incoming, h.maxHp);
  if (def.poison && rngFrom(sim.save.worldSeed, `poison:${sim.tick}`)() > 0.6) {
    h.poisoned = 3;
    noteBattle(sim, battleTitle(sim), `${plainName(def.name)} poisons ${h.name}, and the venom starts to burn.`);
    cue(sim, "poison", "Poison");
  }
  const reply = sim.mode === "turns"
    ? `${plainName(def.name)} answers, and ${h.name} staggers from the hit.`
    : `${plainName(def.name)} strikes back, and ${h.name} feels the wound.`;
  if (turn) turn.lines.push(reply);
  noteBattle(sim, battleTitle(sim), reply);
  cue(sim, "hurt", "Hurt");
  wound(sim, incoming);
  if (turn) {
    turn.heroHp = h.hp;
    turn.foeHp = actor.hp;
  }
  if (sim.mode !== "direct" && sim.mode !== "turns") return;
  if (lifeFallingFast(sim) && !recoveringFacedStash(sim)) {
    const flee = `${h.name} breaks off and flees.`;
    noteBattle(sim, battleTitle(sim), flee);
    beginFlee(sim, flee);
    return;
  }
  if (sim.mode === "turns" && h.hp <= Math.max(4, Math.floor(h.maxHp * 0.32)) && !recoveringFacedStash(sim)) {
    const flee = `${h.name} breaks off and flees toward the village.`;
    cue(sim, "retreat");
    noteBattle(sim, "Turn-based battle", flee);
    if (sim.battle) sim.battle.holdUntil = sim.tick + 8;
    sim.mode = "returning";
    sim.returnVillage = nearestFoundVillage(sim);
    sim.returnKind = "village";
    restoreEngaged(sim);
    leaveFight(sim);
  }
}

function foesInReach(sim: Sim): MonsterActor[] {
  const h = hero(sim);
  return livingEngaged(sim).filter((actor) => adjacent(h, actor));
}

function foesAnswering(sim: Sim): MonsterActor[] {
  const close = foesInReach(sim);
  if (close.length > 0) return close;
  const h = hero(sim);
  if (!isRangedWeapon(getCatalog().itemById.get(h.weaponId))) return close;
  return foesInHeroReach(sim);
}

function foesInHeroReach(sim: Sim): MonsterActor[] {
  const h = hero(sim);
  return livingEngaged(sim).filter((actor) => inHeroRange(h, actor));
}

function settleFoeBeat(sim: Sim): void {
  const turn = sim.turn;
  if (!turn || !inFight(sim)) return;
  turn.lines = turn.lines.slice(-8);
  turn.round += 1;
  turn.beat = "hero";
}

function currentCombatant(sim: Sim): MonsterActor | null {
  const current = sim.monsters.find((entry) => entry.key === sim.targetKey);
  if (current?.alive) return current;
  return pickCombatTarget(sim);
}

function resolveDirect(sim: Sim): void {
  const actor = currentCombatant(sim);
  if (!actor) {
    endFight(sim);
    return;
  }
  sim.targetKey = actor.key;
  const h = hero(sim);
  if (!inHeroRange(h, actor)) {
    walkTo(sim, actor.x, actor.y);
    return;
  }
  if (!sim.turn || sim.turn.monsterKey !== actor.key) {
    sim.turn = {
      monsterKey: actor.key,
      round: 1,
      heroHp: h.hp,
      foeHp: actor.hp,
      lines: [],
      done: false,
      beat: "hero",
    };
  }
  if (sim.turn.beat === "hero") {
    const target = foesInHeroReach(sim).find((foe) => foe.key === actor.key) ?? foesInHeroReach(sim)[0] ?? actor;
    heroStrike(sim, target, 3);
    if (!inFight(sim)) return;
    if (sim.turn) sim.turn.beat = "foe";
    return;
  }
  const foes = foesAnswering(sim);
  if (foes.length === 0) {
    if (!isRangedWeapon(getCatalog().itemById.get(h.weaponId))) walkTo(sim, actor.x, actor.y);
    else settleFoeBeat(sim);
    return;
  }
  const answering = foes[((sim.turn?.round ?? 1) - 1) % foes.length]!;
  foeStrike(sim, answering, 1);
  if (!inFight(sim)) return;
  settleFoeBeat(sim);
}

function resolveTurn(sim: Sim): void {
  const turn = sim.turn;
  const actor = currentCombatant(sim);
  if (!turn || !actor) {
    endFight(sim);
    return;
  }
  sim.targetKey = actor.key;
  if (turn.monsterKey !== actor.key) turn.monsterKey = actor.key;
  const h = hero(sim);
  if (!inHeroRange(h, actor)) {
    walkTo(sim, actor.x, actor.y);
    return;
  }
  if (turn.beat === "hero") {
    const target = foesInHeroReach(sim).find((foe) => foe.key === actor.key) ?? foesInHeroReach(sim)[0] ?? actor;
    heroStrike(sim, target, 4);
    if (!inFight(sim)) return;
    if (sim.turn) sim.turn.beat = "foe";
    return;
  }
  const foes = foesAnswering(sim);
  if (foes.length === 0) {
    if (!isRangedWeapon(getCatalog().itemById.get(h.weaponId))) walkTo(sim, actor.x, actor.y);
    else settleFoeBeat(sim);
    return;
  }
  const answering = foes[((turn.round ?? 1) - 1) % foes.length]!;
  foeStrike(sim, answering, 2);
  if (!inFight(sim)) return;
  settleFoeBeat(sim);
}

function drinkIfNeeded(sim: Sim): void {
  const h = hero(sim);
  if (h.hp > h.maxHp * 0.55) return;
  const catalog = getCatalog();
  const choices: Array<{ slot: Hero["inventory"][number]; item: ItemDef }> = [];
  for (const slot of h.inventory) {
    const item = catalog.itemById.get(slot.itemId);
    if (!item || slot.qty <= 0 || !isHealPotion(item) || !healPotionHelps(h, item)) continue;
    choices.push({ slot, item });
  }
  choices.sort((a, b) => healShareOf(b.item) - healShareOf(a.item) || (b.item.healCap ?? 1) - (a.item.healCap ?? 1) || a.item.id - b.item.id);
  const chosen = choices[0];
  if (!chosen) return;
  chosen.slot.qty -= 1;
  if (chosen.slot.qty <= 0) h.inventory = h.inventory.filter((slot) => slot.qty > 0);
  const result = applyHealPotion(h, chosen.item);
  h.mp = Math.min(h.maxMp, h.mp + 6);
  const label = healAnimLabel(chosen.item, result.capped);
  cue(sim, "heal", label);
  const potionName = plainName(chosen.item.name);
  if (result.capped) {
    pushLog(sim, `${h.name} drinks ${potionName} and heals to ${h.hp}/${h.maxHp}.`);
  } else {
    pushLog(sim, `${h.name} drinks ${potionName} and restores ${result.gained} life.`);
  }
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
  mergeInventory(h);
  h.hp = h.maxHp;
  h.mp = h.maxMp;
  h.poisoned = 0;
  h.villageVisits += 1;
  cue(sim, "heal", "Heal");
  const villageName = regionAt(h.x, h.y).villageName;
  pushLog(sim, `${villageName} tends ${h.name}'s wounds.`);
  const turnedIn = turnInQuests(sim.save);
  const offered = offerQuests(sim.save, sim.world, sim.monsters);
  for (const line of turnedIn) pushLog(sim, line);
  for (const line of offered) pushLog(sim, line);
  cueQuest(sim, turnedIn);
  cueQuest(sim, offered);
  if (turnedIn.some((line) => line.includes(" gold"))) cue(sim, "gold");
  if (turnedIn.some((line) => line.includes(" gives "))) cue(sim, "loot");
  sim.wanderGoal = null;
  sim.questPatience = 0;
  sim.houseTarget = null;
  const recovery = sim.save.portalRecovery;
  if (recovery && recovery.phase !== "hunt") {
    sim.mode = "returning";
    sim.returnKind = "portal";
    sim.leavingVillage = false;
    return;
  }
  if (recovery?.phase === "hunt") {
    equipFromBag(h);
    if ((h.weaponId <= 0 || h.inventory.length >= ITEM_BAG_LIMIT) && beginShopVisit(sim)) return;
    sim.mode = "explore";
    sim.leavingVillage = true;
    return;
  }
  if (!beginShopVisit(sim)) {
    sim.mode = "explore";
    sim.leavingVillage = true;
  }
}

function stockItems(visit: ShopVisit): ItemDef[] {
  const catalog = getCatalog();
  return visit.stock.map((id) => catalog.itemById.get(id)).filter((item): item is ItemDef => Boolean(item));
}

function beginShopVisit(sim: Sim): boolean {
  const h = hero(sim);
  const village = villageAt(sim.world, h.x, h.y) ?? nearestVillage(sim.world, h.x, h.y);
  const houses = housesOf(village);
  const kind = pickShopKind(sim.save, houses.map((house) => house.shop));
  const house = shopHouse(village, kind) ?? houses[0];
  if (!house) return false;
  const stock = shopStock(house.shop, h, sim.save.worldSeed, h.villageVisits);
  const wanted = wantedItem(house.shop, h, stock, sim.save);
  const overflow = h.inventory.length >= ITEM_BAG_LIMIT;
  if (!wanted && !overflow) return false;
  const stand = shopStand(house);
  const exit = shopExit(house);
  sim.shopVisit = {
    shop: house.shop,
    title: house.title,
    npc: house.npc,
    houseId: house.id,
    stock: stock.map((item) => item.id),
    browseIndex: 0,
    selectedId: null,
    sellQueue: [],
    phase: "walk",
    phaseTick: 0,
    soldCount: 0,
    sellingId: null,
    boughtId: null,
    neededSell: false,
    trade: null,
    standX: stand.x,
    standY: stand.y,
    exitX: exit.x,
    exitY: exit.y,
    caption: `${h.name} walks to the ${house.title.toLowerCase()}.`,
  };
  sim.mode = "shop";
  pushLog(sim, `${h.name} walks to the ${house.title.toLowerCase()} to trade with ${house.npc}.`);
  return true;
}

function walkShop(sim: Sim, tx: number, ty: number): boolean {
  const h = hero(sim);
  if (arrivedAt(h.x, h.y, tx, ty, 0.28)) return true;
  walkTo(sim, tx, ty);
  return arrivedAt(h.x, h.y, tx, ty, 0.28);
}

function planShopTrade(sim: Sim): void {
  const visit = sim.shopVisit;
  if (!visit) return;
  const h = hero(sim);
  const stock = stockItems(visit);
  const wanted = wantedItem(visit.shop, h, stock, sim.save);
  visit.sellQueue = [];
  visit.selectedId = wanted?.id ?? null;
  visit.neededSell = false;
  if (wanted) {
    const price = shopPrice(wanted);
    const goldShort = h.gold < price;
    const queue = goldShort || !canCarryItem(h, wanted.id) ? sellQueueFor(sim.save, wanted, 1) : [];
    const canAfford = h.gold >= price || goldAfterSelling(sim.save) >= price;
    const canHold = canCarryItem(h, wanted.id) || queue.length > 0;
    if (canAfford && canHold) {
      visit.sellQueue = queue;
      visit.neededSell = goldShort && queue.length > 0;
      visit.trade = visit.neededSell ? "sell-then-buy" : "buy";
      visit.caption = visit.neededSell
        ? `${h.name} chooses ${plainName(wanted.name)} and needs more gold.`
        : `${h.name} chooses ${plainName(wanted.name)}.`;
    } else if (queue.length > 0 || sellableSlots(sim.save).length > 0) {
      visit.trade = "sell";
      visit.selectedId = null;
      visit.sellQueue = sellQueueFor(sim.save, null);
      if (visit.sellQueue.length === 0) {
        for (const slot of sellableSlots(sim.save)) {
          for (let i = 0; i < slot.qty; i++) visit.sellQueue.push(slot.itemId);
        }
      }
      visit.caption = `${h.name} looks over the stock, then offers spare goods.`;
    } else {
      visit.trade = "browse";
      visit.caption = `${h.name} looks through the stock and leaves the ${plainName(wanted.name)} behind.`;
    }
    return;
  }
  const overflow = h.inventory.length >= ITEM_BAG_LIMIT ? sellQueueFor(sim.save, null) : [];
  if (overflow.length > 0) {
    visit.trade = "sell";
    visit.sellQueue = overflow;
    visit.caption = `${h.name} offers spare goods to ${visit.npc}.`;
    return;
  }
  visit.trade = "browse";
  visit.caption = `${h.name} looks through the stock at the ${visit.title.toLowerCase()}.`;
}

function finishShopVisit(sim: Sim): void {
  const h = hero(sim);
  let guard = 0;
  while (guard < 40) {
    guard += 1;
    const extra = sellableSlots(sim.save)[0];
    if (!extra) break;
    sellOne(h, extra.itemId);
  }
  sim.shopVisit = null;
  sim.mode = "explore";
  sim.leavingVillage = true;
  sim.lastShopTick = sim.tick;
}

function shopTurn(sim: Sim): void {
  const visit = sim.shopVisit;
  const h = hero(sim);
  if (!visit) {
    finishShopVisit(sim);
    return;
  }
  visit.phaseTick += 1;
  if (visit.phase === "walk") {
    if (walkShop(sim, visit.standX, visit.standY)) {
      visit.phase = "enter";
      visit.phaseTick = 0;
      visit.caption = `${h.name} steps into the ${visit.title.toLowerCase()}.`;
      pushLog(sim, `${h.name} steps into the ${visit.title.toLowerCase()}.`);
    } else if (visit.phaseTick > 64) {
      finishShopVisit(sim);
    }
    return;
  }
  if (visit.phase === "enter") {
    if (visit.phaseTick >= 4) {
      visit.phase = "browse";
      visit.phaseTick = 0;
      visit.browseIndex = 0;
      visit.caption = `${h.name} looks through the wares.`;
      pushLog(sim, `${h.name} looks through the stock at the ${visit.title.toLowerCase()}.`);
    }
    return;
  }
  if (visit.phase === "browse") {
    const stock = visit.stock;
    if (stock.length > 0) visit.browseIndex = Math.min(stock.length - 1, Math.floor((visit.phaseTick - 1) / 4));
    const shown = getCatalog().itemById.get(stock[visit.browseIndex] ?? -1);
    if (shown) visit.caption = `${h.name} looks at ${plainName(shown.name)}.`;
    if (visit.phaseTick >= Math.max(12, stock.length * 4)) {
      planShopTrade(sim);
      visit.phase = visit.selectedId ? "select" : visit.sellQueue.length > 0 ? "sell" : "leave";
      visit.phaseTick = 0;
      visit.sellingId = visit.phase === "sell" ? visit.sellQueue[0] ?? null : null;
      if (visit.selectedId) {
        const chosen = getCatalog().itemById.get(visit.selectedId);
        pushLog(sim, `${h.name} chooses ${plainName(chosen?.name ?? "an item")}.`);
        cue(sim, "shop");
      } else if (visit.phase === "leave") {
        visit.caption = `${h.name} leaves the ${visit.title.toLowerCase()}.`;
      }
    }
    return;
  }
  if (visit.phase === "select") {
    const chosen = getCatalog().itemById.get(visit.selectedId ?? -1);
    visit.caption = chosen
      ? `${h.name} holds up ${plainName(chosen.name)}.`
      : `${h.name} chooses an item.`;
    if (visit.phaseTick >= 8) {
      visit.phase = visit.sellQueue.length > 0 ? "sell" : "buy";
      visit.phaseTick = 0;
      visit.sellingId = visit.sellQueue[0] ?? null;
    }
    return;
  }
  if (visit.phase === "sell") {
    if (visit.selectedId && visit.neededSell) {
      const wanted = getCatalog().itemById.get(visit.selectedId);
      if (wanted && h.gold >= shopPrice(wanted) && canCarryItem(h, wanted.id)) {
        visit.sellQueue = [];
        visit.sellingId = null;
        visit.phase = "buy";
        visit.phaseTick = 0;
        return;
      }
    }
    if (visit.sellQueue.length === 0) {
      visit.sellingId = null;
      visit.phase = visit.selectedId ? "buy" : "leave";
      visit.phaseTick = 0;
      return;
    }
    if (visit.sellingId == null) visit.sellingId = visit.sellQueue[0]!;
    const itemId = visit.sellingId;
    const item = getCatalog().itemById.get(itemId);
    if (visit.phaseTick === 1) {
      visit.caption = `${h.name} offers ${plainName(item?.name ?? "goods")} to ${visit.npc}.`;
    }
    if (visit.phaseTick === 3) {
      if (visit.sellQueue[0] === itemId) visit.sellQueue.shift();
      const earned = sellOne(h, itemId);
      if (earned > 0) {
        visit.soldCount += 1;
        cue(sim, "gold");
        visit.caption = `${h.name} sells ${plainName(item?.name ?? "goods")} for ${earned} gold.`;
        pushLog(sim, `${h.name} sells ${plainName(item?.name ?? "goods")} to ${visit.npc}.`);
      }
      if (visit.selectedId) {
        const wanted = getCatalog().itemById.get(visit.selectedId);
        if (wanted && h.gold >= shopPrice(wanted) && canCarryItem(h, wanted.id)) {
          visit.sellQueue = [];
          visit.sellingId = null;
          visit.phase = "buy";
          visit.phaseTick = 0;
          return;
        }
      }
    }
    if (visit.phaseTick >= 5) {
      visit.sellingId = visit.sellQueue[0] ?? null;
      visit.phaseTick = 0;
      if (visit.sellQueue.length === 0) {
        visit.phase = visit.selectedId ? "buy" : "leave";
      }
    }
    return;
  }
  if (visit.phase === "buy") {
    const item = getCatalog().itemById.get(visit.selectedId ?? -1);
    if (visit.phaseTick === 1 && item) {
      visit.caption = `${h.name} pays ${visit.npc} for ${plainName(item.name)}.`;
    }
    if (visit.phaseTick === 3 && item) {
      if (buyItem(h, item)) {
        visit.boughtId = item.id;
        if (visit.neededSell) sim.shopSellBuys += 1;
        else sim.shopBuys += 1;
        cue(sim, "gold");
        cue(sim, "loot");
        visit.caption = `${h.name} buys ${plainName(item.name)} for ${shopPrice(item)} gold.`;
        pushLog(sim, `${h.name} buys ${plainName(item.name)} from ${visit.npc}.`);
      } else {
        visit.caption = `${h.name} cannot buy ${plainName(item.name)} yet.`;
      }
    }
    if (visit.phaseTick >= 6 && item?.kind === "potion" && keptPotionCount(h) < 3 && h.gold >= shopPrice(item) && canCarryItem(h, item.id)) {
      if (buyItem(h, item)) {
        visit.boughtId = item.id;
        sim.shopBuys += 1;
        cue(sim, "gold");
        visit.caption = `${h.name} buys another ${plainName(item.name)} for ${shopPrice(item)} gold.`;
        pushLog(sim, `${h.name} buys ${plainName(item.name)} from ${visit.npc}.`);
      }
    }
    if (visit.phaseTick >= 10) {
      visit.phase = "leave";
      visit.phaseTick = 0;
      visit.caption = `${h.name} leaves the ${visit.title.toLowerCase()}.`;
    }
    return;
  }
  if (visit.phase === "leave") {
    if (walkShop(sim, visit.exitX, visit.exitY) || visit.phaseTick > 32) {
      pushLog(sim, `${h.name} leaves the ${visit.title.toLowerCase()} and walks on.`);
      finishShopVisit(sim);
    }
  }
}

function visitHouse(sim: Sim): boolean {
  const h = hero(sim);
  if (!sim.houseTarget) return false;
  if (sim.enteredHouse && sim.tick >= sim.houseUntil) {
    sim.houseTarget = null;
    return false;
  }
  if (arrivedAt(h.x, h.y, sim.houseTarget.x, sim.houseTarget.y, 0.28)) {
    if (!sim.enteredHouse) {
      sim.enteredHouse = true;
      sim.houseUntil = sim.tick + 6;
      pushLog(sim, `${h.name} steps inside a house.`);
    }
    return true;
  }
  if (!walkTo(sim, sim.houseTarget.x, sim.houseTarget.y)) {
    sim.houseTarget = null;
    return false;
  }
  if (sim.trail.length >= 8 && recentUnique(sim, 8) < 4) {
    sim.houseTarget = null;
    return false;
  }
  return true;
}

function explore(sim: Sim): void {
  const h = hero(sim);
  drinkIfNeeded(sim);
  tryPickupStash(sim);
  if ((sim.save.stashes?.length ?? 0) === 0) sim.save.portalRecovery = null;
  if (maybeStartPortalRecovery(sim)) return;
  if (maybeFetchStash(sim)) return;
  if (h.poisoned > 0) {
    h.poisoned -= 1;
    h.hp -= 1;
    noteHp(sim);
    if (maybeDie(sim)) return;
  }
  const fetchNotes = noteFetch(sim.save, h.x, h.y);
  for (const line of fetchNotes) pushLog(sim, line);
  cueQuest(sim, fetchNotes);
  if (visitHouse(sim)) return;
  const needsHeal = h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45)) || (h.poisoned > 0 && h.hp < h.maxHp * 0.55);
  const bagFull = h.inventory.length >= ITEM_BAG_LIMIT;
  const needsVillageTurnIn = readyVillageTurnIn(sim.save);
  const wildReady = readyWildTurnIn(sim.save);
  const nearbyGoal = currentWildGoal(sim);
  const finishNearbyGoal = Boolean(nearbyGoal && dist(h.x, h.y, nearbyGoal.x, nearbyGoal.y) <= 14 && h.hp > Math.max(4, Math.floor(h.maxHp * 0.32)));
  if ((needsHeal && !finishNearbyGoal) || bagFull || needsVillageTurnIn) {
    sim.mode = "returning";
    sim.returnKind = "village";
    sim.returnVillage = nearestFoundVillage(sim);
    if (needsVillageTurnIn) pushLog(sim, `${h.name} heads for the village to turn in a quest.`);
    else if (needsHeal) {
      cue(sim, "retreat");
      pushLog(sim, `${h.name} heads for the village to heal.`);
    } else pushLog(sim, `${h.name} heads for the village because the bag is full.`);
    return;
  }
  if (wildReady) {
    const npc = wildNpcByName(sim.world, wildReady.npc);
    if (npc) {
      sim.mode = "returning";
      sim.returnKind = "npc";
      sim.returnVillage = { x: npc.x, y: npc.y };
      pushLog(sim, `${h.name} heads back to ${npc.name} on the wild road.`);
      return;
    }
  }
  if (meetWildNpc(sim)) return;
  const nearby = adjacentThreat(sim);
  const traveling = Boolean(currentWildGoal(sim)) || sim.leavingVillage || sim.resumeWalk;
  if (nearby && villageDistance(sim.world, h.x, h.y) > 14 && !traveling) {
    beginCombat(sim, nearby);
    return;
  }
  sim.resumeWalk = false;
  if (sim.leavingVillage) {
    if (villageDistance(sim.world, h.x, h.y) > 18) sim.leavingVillage = false;
    else {
      const guide = regionNpc(sim.world, regionIndexAt(h.x, h.y));
      sim.save.metNpcs ??= [];
      if (!sim.save.metNpcs.includes(guide.id) && walkTo(sim, guide.x, guide.y)) return;
      const onwardFirst = (sim.save.pathStep ?? 0) >= 1 && (sim.save.questsDone ?? 0) >= 1;
      const wildGoal = currentWildGoal(sim);
      if (onwardFirst && wildGoal && walkWildGoal(sim, wildGoal.x, wildGoal.y)) return;
      const cache = activeFetchCache(sim.save);
      if (cache && walkTo(sim, cache.x, cache.y)) return;
      if (wildGoal && walkWildGoal(sim, wildGoal.x, wildGoal.y)) return;
      wanderExplore(sim);
      return;
    }
  }
  const region = regionIndexAt(h.x, h.y);
  const regionGuide = regionNpc(sim.world, region);
  sim.save.metNpcs ??= [];
  if (!sim.save.metNpcs.includes(regionGuide.id) && walkTo(sim, regionGuide.x, regionGuide.y)) return;
  const killTarget = activeKillTarget(sim.save);
  const cache = activeFetchCache(sim.save);
  const onwardFirst = (sim.save.pathStep ?? 0) >= 1 && (sim.save.questsDone ?? 0) >= 1;
  sim.questPatience += 1;
  if (!onwardFirst && cache && stepQuest(sim, cache.x, cache.y)) return;
  if (!onwardFirst && killTarget !== null) {
    const foe = pickHuntTarget(sim);
    if (foe) {
      if (inHeroRange(h, foe)) {
        beginCombat(sim, foe);
        return;
      }
      if (stepQuest(sim, foe.x, foe.y)) return;
    }
  }
  const wildGoal = currentWildGoal(sim);
  if (wildGoal && walkWildGoal(sim, wildGoal.x, wildGoal.y)) return;
  if (onwardFirst && cache && cacheIsOnward(sim, cache) && stepQuest(sim, cache.x, cache.y)) return;
  if (onwardFirst && killTarget !== null) {
    const foe = pickHuntTarget(sim);
    if (foe) {
      if (inHeroRange(h, foe)) {
        beginCombat(sim, foe);
        return;
      }
      if (stepQuest(sim, foe.x, foe.y)) return;
    }
  }
  if ((sim.save.foundVillages?.length ?? 1) < 2 && (sim.save.pathStep ?? 0) >= 1 && villageDistance(sim.world, h.x, h.y) > 22) {
    const unfound = nearestUnfoundVillage(sim);
    if (unfound && walkTo(sim, unfound.x, unfound.y)) return;
  }
  if (sim.trail.length >= 12 && recentUnique(sim, 12) < 6) {
    sim.wanderGoal = null;
    wanderExplore(sim);
    return;
  }
  if (nearby && stepQuest(sim, nearby.x, nearby.y)) return;
  wanderExplore(sim);
}

function returning(sim: Sim): void {
  const h = hero(sim);
  const target = sim.returnVillage ?? nearestFoundVillage(sim);
  if (sim.returnKind === "portal" || sim.save.portalRecovery) {
    if (continuePortalRecovery(sim)) return;
    sim.mode = "explore";
    sim.returnKind = "village";
    return;
  }
  if (sim.returnKind === "stash") {
    const stash = nearestStash(sim);
    if (!stash) {
      sim.mode = "explore";
      sim.returnKind = "village";
      return;
    }
    drinkIfNeeded(sim);
    if (!heroCanFaceStash(sim, stash) && (stashTooDangerous(sim, stash) || !canSafelyRecoverStash(sim, stash)) && dist(h.x, h.y, stash.x, stash.y) > 4) {
      sim.mode = "explore";
      sim.returnKind = "village";
      return;
    }
    if (heroCanFaceStash(sim, stash) && h.hp <= Math.max(4, Math.floor(h.maxHp * 0.45)) && dist(h.x, h.y, stash.x, stash.y) > 12) {
      const city = nearestVillage(sim.world, h.x, h.y);
      sim.mode = "returning";
      sim.returnKind = "village";
      sim.returnVillage = { x: city.x, y: city.y };
      return;
    }
    if ((h.weaponId <= 0 || h.inventory.length === 0) && monstersNear(sim, h.x, h.y, 8).length > 0 && dist(h.x, h.y, stash.x, stash.y) > 3) {
      beginFlee(sim, `${h.name} leaves the dangerous road and waits to recover the fallen belongings.`);
      return;
    }
    sim.returnVillage = { x: stash.x, y: stash.y };
    if (dist(h.x, h.y, stash.x, stash.y) <= STASH_PICKUP) {
      tryPickupStash(sim);
      sim.mode = "explore";
      sim.returnKind = "village";
      return;
    }
    if (!walkTo(sim, stash.x, stash.y)) {
      const alt = findNearestWalkable(sim.world, stash.x, stash.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, alt.x, alt.y);
    }
    tryPickupStash(sim);
    return;
  }
  if (sim.returnKind === "npc") {
    if (dist(h.x, h.y, target.x, target.y) <= 1.2) {
      meetWildNpc(sim);
      sim.mode = "explore";
      sim.returnKind = "village";
      return;
    }
    if (!walkTo(sim, target.x, target.y)) {
      const alt = findNearestWalkable(sim.world, target.x, target.y);
      if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, target.x, target.y);
    }
    return;
  }
  if (arrivedAt(h.x, h.y, target.x, target.y, 0.35) || (inVillage(sim.world, h.x, h.y) && villageAt(sim.world, h.x, h.y)?.x === target.x && villageAt(sim.world, h.x, h.y)?.y === target.y && dist(h.x, h.y, target.x, target.y) <= 1.4)) {
    sim.mode = "village";
    return;
  }
  if (!walkTo(sim, target.x, target.y)) {
    const alt = findNearestWalkable(sim.world, target.x, target.y);
    if (!walkTo(sim, alt.x, alt.y)) unstickToward(sim, target.x, target.y);
  }
}

export function stepSim(sim: Sim): void {
  sim.tick += 1;
  const fromX = hero(sim).x;
  const fromY = hero(sim).y;
  sim.heroFromX = fromX;
  sim.heroFromY = fromY;
  sim.drawBlend = 0;
  for (const actor of sim.monsters) {
    actor.prevX = actor.x;
    actor.prevY = actor.y;
  }
  refreshMonsters(sim);
  keepMonstersWild(sim.world, sim.monsters);
  const h = hero(sim);
  noteHp(sim);
  if (maybeDie(sim)) {
    rememberTrail(sim);
    rememberExplored(sim);
    sim.drawBlend = 1;
    return;
  }
  if (sim.mode !== "village" && sim.mode !== "shop" && sim.mode !== "fleeing" && lifeFallingFast(sim) && !recoveringFacedStash(sim)) {
    beginFlee(sim, `${h.name} sees life falling too fast and flees.`);
  }
  if (recoveringFacedStash(sim) && inFight(sim)) {
    const stash = nearestStash(sim);
    leaveFight(sim);
    if (stash) {
      sim.mode = "returning";
      sim.returnKind = "stash";
      sim.returnVillage = { x: stash.x, y: stash.y };
    }
  }
  if (sim.mode === "direct") resolveDirect(sim);
  else if (sim.mode === "turns") resolveTurn(sim);
  else if (sim.mode === "fleeing") fleeing(sim);
  else if (sim.mode === "returning") returning(sim);
  else if (sim.mode === "village") {
    villageTurn(sim);
    if (!sim.shopVisit && !sim.save.portalRecovery) {
      const village = villageAt(sim.world, h.x, h.y) ?? nearestVillage(sim.world, h.x, h.y);
      const houses = housesOf(village);
      const house = houses[(h.villageVisits + sim.world.seed) % Math.max(1, houses.length)];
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
  }
  else if (sim.mode === "shop") shopTurn(sim);
  else explore(sim);
  chaseSeenHero(sim);
  engageAdjacent(sim);
  tryPickupStash(sim);
  rememberTrail(sim);
  recoverIfStuck(sim, fromX, fromY);
  rememberExplored(sim);
  sim.fx = sim.fx.filter((entry) => {
    const age = Date.now() - entry.at;
    if (entry.kind === "heal" || entry.kind === "level") return age < 2600;
    return age < 1800;
  });
  if (sim.mode !== "village") {
    const fetchNotes = noteFetch(sim.save, sim.save.hero.x, sim.save.hero.y);
    for (const line of fetchNotes) pushLog(sim, line);
    cueQuest(sim, fetchNotes);
  }
  if (sim.battle && sim.battle.holdUntil > 0 && sim.tick >= sim.battle.holdUntil && sim.mode !== "direct" && sim.mode !== "turns") {
    sim.battle = null;
  }
  h.mp = Math.min(h.maxMp, h.mp + (sim.tick % 4 === 0 ? 1 : 0));
  if (dist(h.x, h.y, fromX, fromY) < 0.01) {
    sim.lastDx = 0;
    sim.lastDy = 0;
  } else if (sim.lastDx === 0 && sim.lastDy === 0) {
    sim.lastDx = h.x - fromX;
    sim.lastDy = h.y - fromY;
  }
  sim.drawBlend = 1;
}

export function modeLabel(mode: CombatMode): string {
  if (mode === "direct") return "Battle in the world";
  if (mode === "turns") return "Turn-based battle";
  if (mode === "returning") return "Returning";
  if (mode === "fleeing") return "Fleeing";
  if (mode === "village") return "In the village";
  if (mode === "shop") return "Shopping";
  return "Wandering";
}

export function recoveryLabel(sim: Sim): string | null {
  const phase = sim.save.portalRecovery?.phase;
  if (phase === "seek") return "Seeking the portal";
  if (phase === "hunt") return "Hunting easier prey";
  if (phase === "return") return "Returning through the portal";
  return null;
}

export function placeLabel(sim: Sim): string {
  if (sim.shopVisit && isInsideHouse(sim.world, hero(sim).x, hero(sim).y)) return sim.shopVisit.title;
  if (isInsideHouse(sim.world, hero(sim).x, hero(sim).y)) return "Inside a house";
  const village = villageAt(sim.world, hero(sim).x, hero(sim).y);
  if (village) return regionAt(village.x, village.y).villageName;
  return regionAt(hero(sim).x, hero(sim).y).name;
}

export function classLabel(sim: Sim): string {
  return CLASS_SV[hero(sim).classId];
}
