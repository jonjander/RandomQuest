import { getCatalog } from "./catalog";
import { rngFrom } from "./rng";
import { plainName, RARITY_SV } from "./names";
import { VILLAGE_X, VILLAGE_Y, findNearestWalkable, nearestVillage, villageDistance, walkable, type WorldMap } from "./world";
import type { Hero, Quest, SaveBlob } from "./types";
import type { MonsterActor } from "./sim";

export const MAX_QUESTS = 3;

const NPCS = [
  { name: "Brynja the Smith", kind: "fetch" as const },
  { name: "Holm the Hunter", kind: "kill" as const },
  { name: "Disa the Herbalist", kind: "fetch" as const },
  { name: "Sten the Guard", kind: "kill" as const },
];

function rewardFor(hero: Hero, seed: number, salt: string): Pick<Quest, "rewardKind" | "rewardItemId" | "rewardGold"> {
  const catalog = getCatalog();
  const rng = rngFrom(seed, salt);
  const roll = rng();
  if (roll < 0.34) {
    const weapon = catalog.weapons
      .filter((item) => item.level <= hero.level + 2)
      .sort((a, b) => b.power - a.power)[Math.floor(rng() * 8)] ?? catalog.weapons[0]!;
    return { rewardKind: "weapon", rewardItemId: weapon.id, rewardGold: 0 };
  }
  if (roll < 0.67) {
    const armor = catalog.items.filter((item) => item.kind === "armor" && item.level <= hero.level + 2);
    const piece = armor[Math.floor(rng() * Math.max(1, armor.length))] ?? catalog.items.find((item) => item.kind === "armor")!;
    return { rewardKind: "armor", rewardItemId: piece.id, rewardGold: 0 };
  }
  return { rewardKind: "money", rewardItemId: null, rewardGold: 18 + hero.level * 8 };
}

function placeCache(world: WorldMap, seed: number, salt: string, hx = VILLAGE_X, hy = VILLAGE_Y): { x: number; y: number } {
  const rng = rngFrom(seed, salt);
  const origin = nearestVillage(world, hx, hy);
  for (let attempt = 0; attempt < 80; attempt++) {
    const x = origin.x + Math.floor(rng() * 73) - 36;
    const y = origin.y + Math.floor(rng() * 73) - 36;
    const dist = villageDistance(world, x, y);
    if (dist < 20 || dist > 36) continue;
    if (!walkable(world, x, y)) continue;
    return { x, y };
  }
  return findNearestWalkable(world, origin.x + 10, origin.y);
}

export function ensureQuests(save: SaveBlob): Quest[] {
  save.quests ??= [];
  save.questsDone ??= 0;
  return save.quests;
}

export function offerQuests(save: SaveBlob, world: WorldMap, monsters: MonsterActor[]): string[] {
  const quests = ensureQuests(save);
  const lines: string[] = [];
  const catalog = getCatalog();
  let guard = 0;
  while (quests.length < MAX_QUESTS && guard < 12) {
    guard += 1;
    const npc = NPCS[(save.questsDone! + quests.length + guard) % NPCS.length]!;
    const id = `q${save.worldSeed}-${save.questsDone}-${quests.length}-${guard}`;
    if (quests.some((quest) => quest.id === id)) continue;
    const reward = rewardFor(save.hero, save.worldSeed, id);
    if (npc.kind === "kill") {
      const living = monsters.filter((actor) => actor.alive);
      const actor = living[(save.questsDone! + guard) % Math.max(1, living.length)];
      if (!actor) continue;
      const monster = catalog.monsterById.get(actor.defId);
      if (!monster || monster.level > save.hero.level + 3) continue;
      if (quests.some((quest) => quest.kind === "kill" && quest.targetId === monster.id)) continue;
      const needed = 1 + ((save.questsDone! + guard) % 2);
      quests.push({
        id,
        npc: npc.name,
        kind: "kill",
        title: `Slay ${needed}x ${monster.name}`,
        targetId: monster.id,
        targetName: monster.name,
        needed,
        progress: 0,
        ...reward,
        cacheX: null,
        cacheY: null,
        complete: false,
      });
      lines.push(`${npc.name} asks for a hunt against ${plainName(monster.name)}.`);
    } else {
      const pool = catalog.items.filter((item) => item.kind !== "weapon" && item.level <= save.hero.level + 3);
      const item = pool[(save.worldSeed + guard * 17) % Math.max(1, pool.length)] ?? catalog.items[10]!;
      if (quests.some((quest) => quest.kind === "fetch" && quest.targetId === item.id)) continue;
      const cache = placeCache(world, save.worldSeed, id, save.hero.x, save.hero.y);
      quests.push({
        id,
        npc: npc.name,
        kind: "fetch",
        title: `Find ${plainName(item.name)}`,
        targetId: item.id,
        targetName: plainName(item.name),
        needed: 1,
        progress: 0,
        ...reward,
        cacheX: cache.x,
        cacheY: cache.y,
        complete: false,
      });
      lines.push(`${npc.name} asks for ${plainName(item.name)} to be found.`);
    }
  }
  return lines;
}

export function noteKill(save: SaveBlob, monsterId: number): string[] {
  const lines: string[] = [];
  for (const quest of ensureQuests(save)) {
    if (quest.kind !== "kill" || quest.complete || quest.targetId !== monsterId) continue;
    quest.progress = Math.min(quest.needed, quest.progress + 1);
    lines.push(`The hunt for ${plainName(quest.targetName)} moves forward.`);
    if (quest.progress >= quest.needed) {
      quest.complete = true;
      lines.push(`The hunt is finished. ${quest.npc} will want to hear of it.`);
    }
  }
  return lines;
}

export function noteFetch(save: SaveBlob, x: number, y: number): string[] {
  const lines: string[] = [];
  const hero = save.hero;
  for (const quest of ensureQuests(save)) {
    if (quest.kind !== "fetch" || quest.complete) continue;
    const onCache = quest.cacheX === x && quest.cacheY === y;
    const carried = hero.inventory.some((slot) => slot.itemId === quest.targetId && slot.qty > 0);
    if (!onCache && !carried) continue;
    if (onCache && !carried) {
      const slot = hero.inventory.find((entry) => entry.itemId === quest.targetId);
      if (slot) slot.qty += 1;
      else hero.inventory.push({ itemId: quest.targetId, qty: 1 });
    }
    quest.progress = quest.needed;
    quest.complete = true;
    lines.push(`${hero.name} finds ${plainName(quest.targetName)}.`);
    lines.push(`The search is done. ${quest.npc} is waiting in the village.`);
  }
  return lines;
}

export function questItemIds(save: SaveBlob): Set<number> {
  return new Set(ensureQuests(save).filter((quest) => quest.kind === "fetch").map((quest) => quest.targetId));
}

export function readyToTurnIn(save: SaveBlob): boolean {
  return ensureQuests(save).some((quest) => quest.complete);
}

export function turnInQuests(save: SaveBlob): string[] {
  const catalog = getCatalog();
  const lines: string[] = [];
  const kept: Quest[] = [];
  for (const quest of ensureQuests(save)) {
    if (!quest.complete) {
      kept.push(quest);
      continue;
    }
    if (quest.kind === "fetch") {
      const slot = save.hero.inventory.find((entry) => entry.itemId === quest.targetId);
      if (slot) {
        slot.qty -= 1;
        if (slot.qty <= 0) save.hero.inventory = save.hero.inventory.filter((entry) => entry.qty > 0);
      }
    }
    if (quest.rewardKind === "money") {
      save.hero.gold += quest.rewardGold;
      lines.push(`${quest.npc} thanks ${save.hero.name} with a purse of gold.`);
    } else if (quest.rewardItemId) {
      const item = catalog.itemById.get(quest.rewardItemId);
      const rewardSlot = save.hero.inventory.find((entry) => entry.itemId === quest.rewardItemId);
      if (rewardSlot) rewardSlot.qty += 1;
      else save.hero.inventory.push({ itemId: quest.rewardItemId, qty: 1 });
      if (item?.kind === "weapon" && item.power > (catalog.itemById.get(save.hero.weaponId)?.power ?? 0)) {
        save.hero.weaponId = item.id;
      }
      if (item?.kind === "armor" && item.power > (save.hero.armorId ? catalog.itemById.get(save.hero.armorId)?.power ?? 0 : 0)) {
        save.hero.armorId = item.id;
      }
      const rarityWord = item?.rarity && item.rarity !== "common" ? RARITY_SV[item.rarity] : "";
      const rarity = rarityWord ? `, ${rarityWord === "epic" ? "an" : "a"} ${rarityWord} piece` : "";
      lines.push(`${quest.npc} gives ${save.hero.name} ${plainName(item?.name ?? "a gift")}${rarity}.`);
    }
    save.questsDone = (save.questsDone ?? 0) + 1;
  }
  save.quests = kept;
  return lines;
}

export function activeKillTarget(save: SaveBlob): number | null {
  const quest = ensureQuests(save).find((entry) => entry.kind === "kill" && !entry.complete);
  return quest?.targetId ?? null;
}

export function activeFetchCache(save: SaveBlob): { x: number; y: number } | null {
  const quest = ensureQuests(save).find((entry) => entry.kind === "fetch" && !entry.complete && entry.cacheX !== null && entry.cacheY !== null);
  if (!quest || quest.cacheX === null || quest.cacheY === null) return null;
  return { x: quest.cacheX, y: quest.cacheY };
}
