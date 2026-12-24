import { valueNoise } from "./rng";
import type { BiomeId, TileId } from "./types";

export const MAP_SIZE = 96;
export const VILLAGE_X = 48;
export const VILLAGE_Y = 48;
export const TILE = 16;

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
  tiles: TileId[];
  biomes: BiomeId[];
  houses: House[];
};

function idx(x: number, y: number): number {
  return y * MAP_SIZE + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;
}

export function biomeAtNoise(seed: number, x: number, y: number): BiomeId {
  const dx = x - VILLAGE_X;
  const dy = y - VILLAGE_Y;
  if (dx * dx + dy * dy <= 121) return "village";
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

const HOUSE_SPECS: Array<Omit<House, "id">> = [
  { x: 42, y: 41, w: 5, h: 4, doorX: 44, doorY: 44, style: 0 },
  { x: 50, y: 41, w: 5, h: 4, doorX: 52, doorY: 44, style: 1 },
  { x: 42, y: 51, w: 5, h: 4, doorX: 44, doorY: 54, style: 2 },
  { x: 50, y: 51, w: 5, h: 4, doorX: 52, doorY: 54, style: 3 },
];

function stampHouse(tiles: TileId[], house: House): void {
  for (let y = house.y; y < house.y + house.h; y++) {
    for (let x = house.x; x < house.x + house.w; x++) {
      if (!inBounds(x, y)) continue;
      const edge = x === house.x || y === house.y || x === house.x + house.w - 1 || y === house.y + house.h - 1;
      tiles[idx(x, y)] = edge ? 7 : 8;
    }
  }
  if (inBounds(house.doorX, house.doorY)) tiles[idx(house.doorX, house.doorY)] = 9;
}

function stampVillage(tiles: TileId[]): House[] {
  for (let y = VILLAGE_Y - 11; y <= VILLAGE_Y + 11; y++) {
    for (let x = VILLAGE_X - 11; x <= VILLAGE_X + 11; x++) {
      if (!inBounds(x, y)) continue;
      const dx = x - VILLAGE_X;
      const dy = y - VILLAGE_Y;
      if (dx * dx + dy * dy > 121) continue;
      const path = x === VILLAGE_X || y === VILLAGE_Y || y === 45 || y === 50;
      tiles[idx(x, y)] = path ? 6 : 10;
    }
  }
  const houses = HOUSE_SPECS.map((spec, id) => ({ ...spec, id }));
  for (const house of houses) stampHouse(tiles, house);
  tiles[idx(VILLAGE_X, VILLAGE_Y)] = 6;
  return houses;
}

export function generateWorld(seed: number): WorldMap {
  const tiles: TileId[] = new Array(MAP_SIZE * MAP_SIZE);
  const biomes: BiomeId[] = new Array(MAP_SIZE * MAP_SIZE);
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const biome = biomeAtNoise(seed, x, y);
      biomes[idx(x, y)] = biome;
      tiles[idx(x, y)] = tileFor(biome, seed, x, y);
    }
  }
  const houses = stampVillage(tiles);
  return { seed, tiles, biomes, houses };
}

export function tileAt(world: WorldMap, x: number, y: number): TileId {
  if (!inBounds(x, y)) return 5;
  return world.tiles[idx(x, y)]!;
}

export function biomeAt(world: WorldMap, x: number, y: number): BiomeId {
  if (!inBounds(x, y)) return "coast";
  return world.biomes[idx(x, y)]!;
}

export function walkable(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  return tile !== 5 && tile !== 7;
}

export function houseAt(world: WorldMap, x: number, y: number): House | null {
  for (const house of world.houses) {
    if (x >= house.x && y >= house.y && x < house.x + house.w && y < house.y + house.h) return house;
  }
  return null;
}

export function isInsideHouse(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  return tile === 8 || tile === 9;
}

export function treeKind(seed: number, x: number, y: number): number {
  if (x === 47 && y === 47) return 0;
  if (x === 49 && y === 47) return 1;
  if (x === 47 && y === 49) return 2;
  if (x === 49 && y === 49) return 3;
  return (x * 13 + y * 7 + seed) % 4;
}

function hostsTree(tile: number): boolean {
  return tile === 0 || tile === 1 || tile === 2;
}

export function hasTree(world: WorldMap, x: number, y: number): boolean {
  const tile = tileAt(world, x, y);
  if (tile === 10) {
    return (x === 47 && y === 47) || (x === 49 && y === 47) || (x === 47 && y === 49) || (x === 49 && y === 49);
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

export function villageDistance(x: number, y: number): number {
  return Math.abs(x - VILLAGE_X) + Math.abs(y - VILLAGE_Y);
}

export function inVillage(world: WorldMap, x: number, y: number): boolean {
  if (houseAt(world, x, y)) return true;
  if (!inBounds(x, y)) return false;
  return biomeAt(world, x, y) === "village";
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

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
  const prev = new Int16Array(MAP_SIZE * MAP_SIZE);
  prev.fill(-1);
  const qx = new Int16Array(MAP_SIZE * MAP_SIZE);
  const qy = new Int16Array(MAP_SIZE * MAP_SIZE);
  let head = 0;
  let tail = 0;
  qx[tail] = x;
  qy[tail] = y;
  tail += 1;
  prev[idx(x, y)] = idx(x, y);
  let found = false;
  while (head < tail) {
    const cx = qx[head]!;
    const cy = qy[head]!;
    head += 1;
    if (cx === goal.x && cy === goal.y) {
      found = true;
      break;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny) || !walkable(world, nx, ny)) continue;
      const id = idx(nx, ny);
      if (prev[id] !== -1) continue;
      prev[id] = idx(cx, cy);
      qx[tail] = nx;
      qy[tail] = ny;
      tail += 1;
    }
  }
  if (!found) return { x, y };
  let cx = goal.x;
  let cy = goal.y;
  let px = cx;
  let py = cy;
  while (!(cx === x && cy === y)) {
    px = cx;
    py = cy;
    const parent = prev[idx(cx, cy)]!;
    cx = parent % MAP_SIZE;
    cy = Math.floor(parent / MAP_SIZE);
  }
  return { x: px, y: py };
}

export function findNearestWalkable(world: WorldMap, x: number, y: number): { x: number; y: number } {
  if (walkable(world, x, y)) return { x, y };
  for (let r = 1; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (walkable(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x: VILLAGE_X, y: VILLAGE_Y };
}
