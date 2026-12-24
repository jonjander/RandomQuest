import { valueNoise } from "./rng";
import type { BiomeId, TileId } from "./types";

export const MAP_SIZE = 96;
export const VILLAGE_X = 48;
export const VILLAGE_Y = 48;
export const TILE = 16;

export type WorldMap = {
  seed: number;
  tiles: TileId[];
  biomes: BiomeId[];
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
  if (dx * dx + dy * dy <= 36) return "village";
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
  if (biome === "village") {
    const dx = Math.abs(x - VILLAGE_X);
    const dy = Math.abs(y - VILLAGE_Y);
    if (dx <= 1 && dy <= 1) return 8;
    if ((x + y + seed) % 7 === 0) return 7;
    return 6;
  }
  if (biome === "coast") return valueNoise(seed, x, y, 5) < 0.45 ? 5 : 0;
  if (biome === "forest") return 1;
  if (biome === "swamp") return 2;
  if (biome === "desert") return 3;
  if (biome === "tundra") return 4;
  if (biome === "mountain") return valueNoise(seed ^ 99, x, y, 4) > 0.62 ? 5 : 3;
  return 0;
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
  return { seed, tiles, biomes };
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
  return tile !== 5;
}

export function villageDistance(x: number, y: number): number {
  return Math.abs(x - VILLAGE_X) + Math.abs(y - VILLAGE_Y);
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function stepToward(
  world: WorldMap,
  x: number,
  y: number,
  tx: number,
  ty: number,
): { x: number; y: number } {
  if (x === tx && y === ty) return { x, y };
  let best = { x, y, score: Infinity };
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (!walkable(world, nx, ny)) continue;
    const score = Math.abs(nx - tx) + Math.abs(ny - ty);
    if (score < best.score) best = { x: nx, y: ny, score };
  }
  if (best.score === Infinity) return { x, y };
  return { x: best.x, y: best.y };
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
