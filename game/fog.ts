import { inBounds, tileIndex } from "./world";

export const VISION = 16;
const CHUNK = 32;

export type FogMap = {
  chunks: Map<string, Uint8Array>;
  count: number;
};

function chunkCoord(value: number): number {
  return Math.floor(value / CHUNK);
}

function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function localIndex(x: number, y: number): number {
  const lx = ((x % CHUNK) + CHUNK) % CHUNK;
  const ly = ((y % CHUNK) + CHUNK) % CHUNK;
  return ly * CHUNK + lx;
}

export function emptyExplored(): FogMap {
  return { chunks: new Map(), count: 0 };
}

export function isExplored(explored: FogMap, x: number, y: number): boolean {
  const tx = tileIndex(x);
  const ty = tileIndex(y);
  if (!inBounds(tx, ty)) return false;
  const chunk = explored.chunks.get(chunkKey(chunkCoord(tx), chunkCoord(ty)));
  if (!chunk) return false;
  return chunk[localIndex(tx, ty)] === 1;
}

function markExplored(explored: FogMap, x: number, y: number): boolean {
  const tx = tileIndex(x);
  const ty = tileIndex(y);
  const key = chunkKey(chunkCoord(tx), chunkCoord(ty));
  let chunk = explored.chunks.get(key);
  if (!chunk) {
    chunk = new Uint8Array(CHUNK * CHUNK);
    explored.chunks.set(key, chunk);
  }
  const index = localIndex(tx, ty);
  if (chunk[index]) return false;
  chunk[index] = 1;
  explored.count += 1;
  return true;
}

export function revealAround(explored: FogMap, cx: number, cy: number, radius = VISION): number {
  let added = 0;
  const ox = tileIndex(cx);
  const oy = tileIndex(cy);
  const r2 = radius * radius;
  for (let y = oy - radius; y <= oy + radius; y++) {
    for (let x = ox - radius; x <= ox + radius; x++) {
      if (!inBounds(x, y)) continue;
      const dx = x - ox;
      const dy = y - oy;
      if (dx * dx + dy * dy > r2) continue;
      if (markExplored(explored, x, y)) added += 1;
    }
  }
  return added;
}

export function countExplored(explored: FogMap): number {
  return explored.count;
}

export function packExplored(explored: FogMap): string {
  const packed: Record<string, string> = {};
  for (const [key, chunk] of explored.chunks) {
    let binary = "";
    for (let i = 0; i < chunk.length; i++) binary += String.fromCharCode(chunk[i] ?? 0);
    packed[key] = btoa(binary);
  }
  return JSON.stringify({ v: 2, chunks: packed });
}

export function unpackExplored(packed: string | undefined): FogMap {
  const explored = emptyExplored();
  if (!packed) return explored;
  try {
    if (packed.startsWith("{")) {
      const parsed = JSON.parse(packed) as { v?: number; chunks?: Record<string, string> };
      if (parsed?.v !== 2 || !parsed.chunks) return explored;
      for (const [key, value] of Object.entries(parsed.chunks)) {
        const binary = atob(value);
        const chunk = new Uint8Array(CHUNK * CHUNK);
        for (let i = 0; i < Math.min(binary.length, chunk.length); i++) {
          chunk[i] = binary.charCodeAt(i) ? 1 : 0;
          if (chunk[i]) explored.count += 1;
        }
        explored.chunks.set(key, chunk);
      }
      return explored;
    }
  } catch {
    return emptyExplored();
  }
  return explored;
}
