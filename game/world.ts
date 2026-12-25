import { rngFrom, valueNoise } from "./rng";
import type { BiomeId, TileId } from "./types";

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
};

export type WorldMap = {
  seed: number;
  tiles?: Map<string, TileId>;
  biomes?: Map<string, BiomeId>;
};

const HOUSE_OFFSETS: Array<Omit<House, "id">> = [
  { x: -6, y: -7, w: 5, h: 4, doorX: -4, doorY: -4, style: 0 },
  { x: 2, y: -7, w: 5, h: 4, doorX: 4, doorY: -4, style: 1 },
  { x: -6, y: 3, w: 5, h: 4, doorX: -4, doorY: 6, style: 2 },
  { x: 2, y: 3, w: 5, h: 4, doorX: 4, doorY: 6, style: 3 },
];

export function inBounds(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= WORLD_LIMIT && Math.abs(y) <= WORLD_LIMIT;
}

function cellOf(value: number): number {
  return Math.floor(value / VILLAGE_SPACING);
}

function rawVillage(seed: number, cx: number, cy: number): Village | null {
  if (cx === 0 && cy === 0) return { id: 0, x: VILLAGE_X, y: VILLAGE_Y };
  const rng = rngFrom(seed, `village:${cx}:${cy}`);
  if (rng() < 0.18) return null;
  const x = cx * VILLAGE_SPACING + 28 + Math.floor(rng() * 40);
  const y = cy * VILLAGE_SPACING + 28 + Math.floor(rng() * 40);
  if (!inBounds(x, y)) return null;
  const id = ((cx + 4096) * 8192 + (cy + 4096)) | 0;
  return { id, x, y };
}

export function villageInCell(seed: number, cx: number, cy: number): Village | null {
  const village = rawVillage(seed, cx, cy);
  if (!village || village.id === 0) return village;
  const home = rawVillage(seed, 0, 0)!;
  if (Math.abs(village.x - home.x) + Math.abs(village.y - home.y) < 56) return null;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (ox === 0 && oy === 0) continue;
      const other = rawVillage(seed, cx + ox, cy + oy);
      if (!other) continue;
      if (Math.abs(village.x - other.x) + Math.abs(village.y - other.y) < 56) return null;
    }
  }
  return village;
}

export function villagesNear(world: WorldMap, x: number, y: number, cellRadius = 1): Village[] {
  const cx = cellOf(x);
  const cy = cellOf(y);
  const found: Village[] = [];
  for (let oy = -cellRadius; oy <= cellRadius; oy++) {
    for (let ox = -cellRadius; ox <= cellRadius; ox++) {
      const village = villageInCell(world.seed, cx + ox, cy + oy);
      if (village) found.push(village);
    }
  }
  return found;
}

export function villageAt(world: WorldMap, x: number, y: number): Village | null {
  for (const village of villagesNear(world, x, y, 1)) {
    const dx = x - village.x;
    const dy = y - village.y;
    if (dx * dx + dy * dy <= 121) return village;
  }
  return null;
}

export function nearestVillage(world: WorldMap, x: number, y: number): Village {
  let best = villageInCell(world.seed, 0, 0)!;
  let bestDist = Math.abs(x - best.x) + Math.abs(y - best.y);
  for (const village of villagesNear(world, x, y, 2)) {
    const dist = Math.abs(x - village.x) + Math.abs(y - village.y);
    if (dist < bestDist) {
      best = village;
      bestDist = dist;
    }
  }
  return best;
}

export function housesOf(village: Village): House[] {
  return HOUSE_OFFSETS.map((spec, index) => ({
    id: village.id * 8 + index,
    x: village.x + spec.x,
    y: village.y + spec.y,
    w: spec.w,
    h: spec.h,
    doorX: village.x + spec.doorX,
    doorY: village.y + spec.doorY,
    style: spec.style,
  }));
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

function biomeNoise(seed: number, x: number, y: number): BiomeId {
  const height = valueNoise(seed, x, y, 14);
  const moist = valueNoise(seed ^ 0x9e3779b9, x + 40, y - 20, 12);
  const heat = valueNoise(seed ^ 0x85ebca6b, x - 15, y + 30, 16);
  if (height < 0.28) return "coast";
  if (height > 0.74) return "mountain";
  if (heat < 0.28) return "tundra";
  if (heat > 0.72 && moist < 0.4) return "desert";
  if (moist > 0.68) return "swamp";
  if (moist > 0.46) return "forest";
  return "plains";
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

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function keyOf(x: number, y: number): string {
  return `${x},${y}`;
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

function nearestWalkableTarget(world: WorldMap, x: number, y: number): { x: number; y: number } {
  if (walkable(world, x, y)) return { x, y };
  return findNearestWalkable(world, x, y);
}

export function stepToward(
  world: WorldMap,
  x: number,
  y: number,
  tx: number,
  ty: number,
): { x: number; y: number } {
  const goal = nearestWalkableTarget(world, tx, ty);
  if (x === goal.x && y === goal.y) return { x, y };
  const span = Math.abs(goal.x - x) + Math.abs(goal.y - y);
  const waypoint = span > 48
    ? nearestWalkableTarget(
      world,
      x + Math.sign(goal.x - x) * Math.min(36, Math.abs(goal.x - x)),
      y + Math.sign(goal.y - y) * Math.min(36, Math.abs(goal.y - y)),
    )
    : goal;
  const prev = new Map<string, string>();
  const queue: Array<{ x: number; y: number }> = [{ x, y }];
  prev.set(keyOf(x, y), keyOf(x, y));
  let found = false;
  let head = 0;
  const minX = Math.min(x, waypoint.x) - 18;
  const maxX = Math.max(x, waypoint.x) + 18;
  const minY = Math.min(y, waypoint.y) - 18;
  const maxY = Math.max(y, waypoint.y) + 18;
  while (head < queue.length && head < 6000) {
    const current = queue[head]!;
    head += 1;
    if (current.x === waypoint.x && current.y === waypoint.y) {
      found = true;
      break;
    }
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      if (!inBounds(nx, ny) || !walkable(world, nx, ny)) continue;
      const id = keyOf(nx, ny);
      if (prev.has(id)) continue;
      prev.set(id, keyOf(current.x, current.y));
      queue.push({ x: nx, y: ny });
    }
  }
  if (!found) {
    let best: { x: number; y: number; dist: number } | null = null;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(world, nx, ny)) continue;
      const dist = Math.abs(nx - goal.x) + Math.abs(ny - goal.y);
      if (!best || dist < best.dist) best = { x: nx, y: ny, dist };
    }
    return best ? { x: best.x, y: best.y } : { x, y };
  }
  let cx = waypoint.x;
  let cy = waypoint.y;
  let px = cx;
  let py = cy;
  while (!(cx === x && cy === y)) {
    px = cx;
    py = cy;
    const parent = prev.get(keyOf(cx, cy));
    if (!parent) return { x, y };
    const [sx, sy] = parent.split(",").map(Number);
    cx = sx!;
    cy = sy!;
  }
  return { x: px, y: py };
}
