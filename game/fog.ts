import { MAP_SIZE } from "./world";

export const VISION = 16;

export function emptyExplored(): Uint8Array {
  return new Uint8Array(MAP_SIZE * MAP_SIZE);
}

export function exploredIndex(x: number, y: number): number {
  return y * MAP_SIZE + x;
}

export function isExplored(explored: Uint8Array, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return false;
  return explored[exploredIndex(x, y)] === 1;
}

export function revealAround(explored: Uint8Array, cx: number, cy: number, radius = VISION): number {
  let added = 0;
  const r2 = radius * radius;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const index = exploredIndex(x, y);
      if (explored[index] === 0) {
        explored[index] = 1;
        added += 1;
      }
    }
  }
  return added;
}

export function countExplored(explored: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < explored.length; i++) if (explored[i]) count += 1;
  return count;
}

export function packExplored(explored: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < explored.length; i++) binary += String.fromCharCode(explored[i] ?? 0);
  return btoa(binary);
}

export function unpackExplored(packed: string | undefined): Uint8Array {
  const explored = emptyExplored();
  if (!packed) return explored;
  try {
    const binary = atob(packed);
    const limit = Math.min(binary.length, explored.length);
    for (let i = 0; i < limit; i++) explored[i] = binary.charCodeAt(i) ? 1 : 0;
  } catch {
    return emptyExplored();
  }
  return explored;
}
