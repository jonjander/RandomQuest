import { astarStep } from "./path";
import { valueNoise } from "./rng";
import { REGIONS, regionAt, regionByVillageId } from "./regions";
import type { BiomeId, ShopKind, TileId } from "./types";

export const WORLD_LIMIT = 2147483647;
export const VILLAGE_X = 48;
export const VILLAGE_Y = 48;
export const VILLAGE_SPACING = 96;
export const TILE = 16;
export const MAP_SIZE = WORLD_LIMIT;

export type Village = {
  id: number;
  x: number;
  y: number;
};

export type House = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  style: number;
  shop: ShopKind;
  npc: string;
  title: string;
};

const SHOP_FACE: Record<ShopKind, { npc: string; title: string }> = {
  weaponsmith: { npc: "Brynja the Smith", title: "Weaponsmith" },
  shieldmaker: { npc: "Yrsa the Shieldmaker", title: "Shieldmaker" },
  baker: { npc: "Nanna the Baker", title: "Baker" },
  mage: { npc: "Eira the Mage", title: "Mage" },
  druid: { npc: "Disa the Herbalist", title: "Druid" },
  alchemist: { npc: "Siv the Alchemist", title: "Alchemist" },
};

const VILLAGE_SHOPS: ShopKind[][] = [
  ["weaponsmith", "shieldmaker", "baker", "mage"],
  ["druid", "alchemist", "baker"],
  ["mage", "shieldmaker", "weaponsmith", "druid"],
  ["alchemist", "baker", "shieldmaker"],
  ["weaponsmith", "mage", "druid"],
  ["alchemist", "shieldmaker"],
];

export type WorldMap = {
  seed: number;
  tiles?: Map<string, TileId>;
  biomes?: Map<string, BiomeId>;
};

export function inBounds(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= WORLD_LIMIT && Math.abs(y) <= WORLD_LIMIT;
}

export function pathVillages(): Village[] {
  return REGIONS.map((region, id) => ({ id, x: region.villageX, y: region.villageY }));
}

export function villageInCell(seed: number, cx: number, cy: number): Village | null {
  void seed;
  return pathVillages().find((village) => Math.floor(village.x / VILLAGE_SPACING) === cx && Math.floor(village.y / VILLAGE_SPACING) === cy) ?? null;
}

export function villagesNear(world: WorldMap, x: number, y: number, cellRadius = 1): Village[] {
  void world;
  const reach = Math.max(1, cellRadius) * VILLAGE_SPACING + 24;
  return pathVillages().filter((village) => Math.abs(village.x - x) + Math.abs(village.y - y) <= reach);
}

export function villageAt(world: WorldMap, x: number, y: number): Village | null {
  void world;
  for (const village of pathVillages()) {
    const dx = x - village.x;
    const dy = y - village.y;
    if (dx * dx + dy * dy <= 121) return village;
  }
  return null;
}

export function nearestVillage(world: WorldMap, x: number, y: number): Village {
  void world;
  let best = pathVillages()[0]!;
  let bestDist = Math.abs(x - best.x) + Math.abs(y - best.y);
  for (const village of pathVillages()) {
    const dist = Math.abs(x - village.x) + Math.abs(y - village.y);
    if (dist < bestDist) {
      best = village;
      bestDist = dist;
    }
  }
  return best;
}

export function housesOf(village: Village): House[] {
  const layout = regionByVillageId(village.id).houses;
  const shops = VILLAGE_SHOPS[Math.max(0, Math.min(VILLAGE_SHOPS.length - 1, village.id))] ?? VILLAGE_SHOPS[0]!;
  return layout.map((spec, index) => {
    const shop = shops[index % shops.length]!;
    const face = SHOP_FACE[shop];
    return {
      id: village.id * 8 + index,
      x: village.x + spec.x,
      y: village.y + spec.y,
      w: spec.w,
      h: spec.h,
      doorX: village.x + spec.doorX,
      doorY: village.y + spec.doorY,
      style: spec.style,
      shop,
      npc: face.npc,
      title: face.title,
    };
  });
}

export function shopHouse(village: Village, shop: ShopKind): House | undefined {
  return housesOf(village).find((house) => house.shop === shop);
}

export function shopStand(house: House): { x: number; y: number } {
  return {
    x: house.doorX,
    y: house.doorY === house.y ? house.y + 1 : house.y + house.h - 2,
  };
}

export function shopExit(house: House): { x: number; y: number } {
  if (house.doorY === house.y) return { x: house.doorX, y: house.doorY - 1 };
  return { x: house.doorX, y: house.doorY + 1 };
}

export function housesInView(world: WorldMap, x0: number, y0: number, x1: number, y1: number): House[] {
  const houses: House[] = [];
  const seen = new Set<number>();
  for (const village of villagesNear(world, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2), 2)) {
    if (seen.has(village.id)) continue;
    seen.add(village.id);
    for (const house of housesOf(village)) {
      if (house.x + house.w < x0 || house.y + house.h < y0 || house.x > x1 || house.y > y1) continue;
      houses.push(house);
    }
  }
  return houses;
}

function lakeAt(seed: number, x: number, y: number): boolean {
  if (onRoad(x, y) || villageAt({ seed }, x, y)) return false;
  const height = valueNoise(seed, x, y, 14);
  return height < 0.2;
}

export function onRoad(x: number, y: number): boolean {
  const villages = pathVillages();
  for (let i = 0; i < villages.length - 1; i++) {
    const a = villages[i]!;
    const b = villages[i + 1]!;
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let s = 0; s <= steps; s++) {
      const px = Math.round(a.x + ((b.x - a.x) * s) / steps);
      const py = Math.round(a.y + ((b.y - a.y) * s) / steps);
      if (Math.abs(x - px) + Math.abs(y - py) <= 1) return true;
    }
  }
  return false;
}

function biomeNoise(seed: number, x: number, y: number): BiomeId {
  if (lakeAt(seed, x, y)) return "coast";
  const region = regionAt(x, y);
  if (region.biome === "mountain" && valueNoise(seed ^ 99, x, y, 5) > 0.7) return "mountain";
  return region.biome;
}

export function biomeAtNoise(seed: number, x: number, y: number): BiomeId {
  return biomeAt({ seed }, x, y);
}

function tileFor(biome: BiomeId, seed: number, x: number, y: number): TileId {
  if (biome === "village") return 10;
  if (biome === "coast") return valueNoise(seed, x, y, 5) < 0.45 ? 5 : 0;
  if (biome === "forest") return 1;
  if (biome === "swamp") return 2;
  if (biome === "desert") return 3;
  if (biome === "tundra") return 4;
  if (biome === "mountain") return valueNoise(seed ^ 99, x, y, 4) > 0.62 ? 5 : 3;
  return 0;
}

function houseTile(house: House, x: number, y: number): TileId | null {
  if (x < house.x || y < house.y || x >= house.x + house.w || y >= house.y + house.h) return null;
  if (x === house.doorX && y === house.doorY) return 9;
  const edge = x === house.x || y === house.y || x === house.x + house.w - 1 || y === house.y + house.h - 1;
  return edge ? 7 : 8;
}

export function generateWorld(seed: number): WorldMap {
  return { seed, tiles: new Map(), biomes: new Map() };
}

function remember<T>(cache: Map<string, T> | undefined, key: string, value: T): T {
  if (!cache) return value;
  if (cache.size > 24000) cache.clear();
  cache.set(key, value);
  return value;
}

export function biomeAt(world: WorldMap, x: number, y: number): BiomeId {
  if (!inBounds(x, y)) return "coast";
  const key = `${x},${y}`;
  const cached = world.biomes?.get(key);
  if (cached) return cached;
  const biome = villageAt(world, x, y) ? "village" : biomeNoise(world.seed, x, y);
  return remember(world.biomes, key, biome);
}

export function tileAt(world: WorldMap, x: number, y: number): TileId {
  if (!inBounds(x, y)) return 5;
  const key = `${x},${y}`;
  const cached = world.tiles?.get(key);
  if (cached !== undefined) return cached;
  const village = villageAt(world, x, y);
  let tile: TileId;
  if (village) {
    tile = 10;
    for (const house of housesOf(village)) {
      const houseTileId = houseTile(house, x, y);
      if (houseTileId !== null) {
        tile = houseTileId;
        break;
      }
    }
    if (tile === 10) {
      if (x === village.x && y === village.y) tile = 6;
      else if (x === village.x || y === village.y || y === village.y - 3 || y === village.y + 2) tile = 6;
    }
  } else if (onRoad(x, y) && !lakeAt(world.seed, x, y)) {
    tile = 6;
  } else {
    tile = tileFor(biomeNoise(world.seed, x, y), world.seed, x, y);
  }
  return remember(world.tiles, key, tile);
}

export function walkable(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  if (tile === 5 || tile === 7) return false;
  return !hasTree(world, x, y);
}

export function houseAt(world: WorldMap, x: number, y: number): House | null {
  const village = villageAt(world, x, y);
  if (!village) return null;
  for (const house of housesOf(village)) {
    if (x >= house.x && y >= house.y && x < house.x + house.w && y < house.y + house.h) return house;
  }
  return null;
}

export function isInsideHouse(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  return tile === 8 || tile === 9;
}

export function treeKind(seed: number, x: number, y: number): number {
  return Math.abs((x * 13 + y * 7 + seed) | 0) % 4;
}

function hostsTree(tile: number): boolean {
  return tile === 0 || tile === 1 || tile === 2;
}

export function hasTree(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  const village = villageAt(world, x, y);
  if (tile === 10 && village) {
    return (x === village.x - 1 && y === village.y - 1)
      || (x === village.x + 1 && y === village.y - 1)
      || (x === village.x - 1 && y === village.y + 1)
      || (x === village.x + 1 && y === village.y + 1);
  }
  if (!hostsTree(tile)) return false;
  const spacing = tile === 1 ? 3 : tile === 2 ? 4 : 6;
  const cellX = Math.floor(x / spacing);
  const cellY = Math.floor(y / spacing);
  const pick = Math.abs((cellX * 374761 + cellY * 668265 + world.seed * 91) | 0);
  const anchorX = cellX * spacing + (pick % spacing);
  const anchorY = cellY * spacing + (Math.floor(pick / spacing) % spacing);
  if (x !== anchorX || y !== anchorY) return false;
  return hostsTree(tileAt(world, anchorX, anchorY));
}

export function villageDistance(world: WorldMap, x: number, y: number): number {
  const village = nearestVillage(world, x, y);
  return Math.abs(x - village.x) + Math.abs(y - village.y);
}

export function inVillage(world: WorldMap, x: number, y: number): boolean {
  if (!inBounds(x, y)) return false;
  return villageAt(world, x, y) !== null;
}

export function stepToward(world: WorldMap, x: number, y: number, tx: number, ty: number): { x: number; y: number } {
  return astarStep(world, x, y, tx, ty);
}

export function findNearestWalkable(world: WorldMap, x: number, y: number): { x: number; y: number } {
  if (walkable(world, x, y)) return { x, y };
  for (let r = 1; r < 16; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (walkable(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x: VILLAGE_X, y: VILLAGE_Y };
}

export function resumeHeroSpot(world: WorldMap, x: number, y: number): { x: number; y: number } {
  if (walkable(world, x, y)) return { x, y };
  for (let r = 1; r < 48; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (walkable(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x, y };
}

