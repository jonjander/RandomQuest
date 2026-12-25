import { isExplored, type FogMap } from "./fog";
import { findNearestWalkable, inBounds, walkable, type WorldMap } from "./world";

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

type Point = { x: number; y: number };

function keyOf(x: number, y: number): string {
  return `${x},${y}`;
}

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

class MinHeap {
  private data: Array<{ x: number; y: number; g: number; f: number }> = [];

  push(node: { x: number; y: number; g: number; f: number }): void {
    this.data.push(node);
    this.bubbleUp(this.data.length - 1);
  }

  pop(): { x: number; y: number; g: number; f: number } | undefined {
    const first = this.data[0];
    const last = this.data.pop();
    if (!first || !last) return first;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return first;
  }

  get size(): number {
    return this.data.length;
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.data[parent]!.f <= this.data[index]!.f) break;
      const swap = this.data[parent]!;
      this.data[parent] = this.data[index]!;
      this.data[index] = swap;
      index = parent;
    }
  }

  private sinkDown(index: number): void {
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      let smallest = index;
      if (left < this.data.length && this.data[left]!.f < this.data[smallest]!.f) smallest = left;
      if (right < this.data.length && this.data[right]!.f < this.data[smallest]!.f) smallest = right;
      if (smallest === index) break;
      const swap = this.data[smallest]!;
      this.data[smallest] = this.data[index]!;
      this.data[index] = swap;
      index = smallest;
    }
  }
}

function reconstruct(prev: Map<string, string>, start: Point, goal: Point): Point[] {
  const path: Point[] = [];
  let cx = goal.x;
  let cy = goal.y;
  while (!(cx === start.x && cy === start.y)) {
    path.push({ x: cx, y: cy });
    const parent = prev.get(keyOf(cx, cy));
    if (!parent) return [];
    const [sx, sy] = parent.split(",").map(Number);
    cx = sx!;
    cy = sy!;
  }
  path.reverse();
  return path;
}

export function astarPath(
  world: WorldMap,
  x: number,
  y: number,
  tx: number,
  ty: number,
  options?: {
    known?: FogMap;
    unknownWalkable?: boolean;
    limit?: number;
  },
): Point[] | null {
  const goal = walkable(world, tx, ty) ? { x: tx, y: ty } : findNearestWalkable(world, tx, ty);
  if (x === goal.x && y === goal.y) return [];
  const known = options?.known;
  const unknownWalkable = Boolean(options?.unknownWalkable);
  const limit = options?.limit ?? 9000;
  const open = new MinHeap();
  const prev = new Map<string, string>();
  const bestG = new Map<string, number>();
  open.push({ x, y, g: 0, f: manhattan(x, y, goal.x, goal.y) });
  prev.set(keyOf(x, y), keyOf(x, y));
  bestG.set(keyOf(x, y), 0);
  let seen = 0;
  while (open.size > 0 && seen < limit) {
    const current = open.pop()!;
    seen += 1;
    if (current.x === goal.x && current.y === goal.y) {
      return reconstruct(prev, { x, y }, goal);
    }
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny)) continue;
      const explored = !known || isExplored(known, nx, ny);
      if (!explored && !unknownWalkable) continue;
      if (explored && !walkable(world, nx, ny) && !(nx === goal.x && ny === goal.y)) continue;
      if (!explored && !walkable(world, nx, ny) && !(nx === goal.x && ny === goal.y)) continue;
      const id = keyOf(nx, ny);
      const g = current.g + 1;
      if ((bestG.get(id) ?? Infinity) <= g) continue;
      bestG.set(id, g);
      prev.set(id, keyOf(current.x, current.y));
      open.push({ x: nx, y: ny, g, f: g + manhattan(nx, ny, goal.x, goal.y) });
    }
  }
  return null;
}

export function astarStep(world: WorldMap, x: number, y: number, tx: number, ty: number): Point {
  const path = astarPath(world, x, y, tx, ty, { limit: 12000 });
  if (path && path.length > 0) return path[0]!;
  return { x, y };
}

function isFrontier(world: WorldMap, explored: FogMap, x: number, y: number): boolean {
  if (!walkable(world, x, y) || !isExplored(explored, x, y)) return false;
  for (const [dx, dy] of DIRS) {
    if (inBounds(x + dx, y + dy) && !isExplored(explored, x + dx, y + dy)) return true;
  }
  return false;
}

function unknownGain(explored: FogMap, x: number, y: number): number {
  let gain = 0;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (!inBounds(x + dx, y + dy)) continue;
      if (!isExplored(explored, x + dx, y + dy)) gain += 1;
    }
  }
  return gain;
}

function knownFrontiers(world: WorldMap, explored: FogMap, x: number, y: number): Point[] {
  const seen = new Set<string>([keyOf(x, y)]);
  const queue: Point[] = [{ x, y }];
  const found: Point[] = [];
  let head = 0;
  while (head < queue.length && found.length < 48 && head < 5000) {
    const current = queue[head]!;
    head += 1;
    if (isFrontier(world, explored, current.x, current.y)) found.push(current);
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny) || !isExplored(explored, nx, ny) || !walkable(world, nx, ny)) continue;
      const id = keyOf(nx, ny);
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ x: nx, y: ny });
    }
  }
  return found;
}

function pickFrontier(world: WorldMap, explored: FogMap, x: number, y: number, tx: number, ty: number): Point | null {
  const frontiers = knownFrontiers(world, explored, x, y);
  if (frontiers.length === 0) return null;
  let best: Point | null = null;
  let bestScore = -Infinity;
  for (const cell of frontiers) {
    const toward = -manhattan(cell.x, cell.y, tx, ty);
    const gain = unknownGain(explored, cell.x, cell.y);
    const dist = manhattan(x, y, cell.x, cell.y);
    const score = toward * 3 + gain * 2 - dist * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = cell;
    }
  }
  return best;
}

function stepIntoUnknown(world: WorldMap, explored: FogMap, x: number, y: number, tx: number, ty: number): Point | null {
  let best: Point | null = null;
  let bestScore = -Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(nx, ny) || isExplored(explored, nx, ny) || !walkable(world, nx, ny)) continue;
    const score = -manhattan(nx, ny, tx, ty) * 4 + unknownGain(explored, nx, ny);
    if (score > bestScore) {
      bestScore = score;
      best = { x: nx, y: ny };
    }
  }
  return best;
}

export function planHeroPath(
  world: WorldMap,
  explored: FogMap,
  x: number,
  y: number,
  tx: number,
  ty: number,
): Point[] {
  const goalKnown = isExplored(explored, tx, ty);
  if (goalKnown) {
    const knownPath = astarPath(world, x, y, tx, ty, { known: explored, limit: 12000 });
    if (knownPath) return knownPath;
  }
  const frontier = pickFrontier(world, explored, x, y, tx, ty);
  if (frontier) {
    if (frontier.x === x && frontier.y === y) {
      const into = stepIntoUnknown(world, explored, x, y, tx, ty);
      return into ? [into] : [];
    }
    const toFrontier = astarPath(world, x, y, frontier.x, frontier.y, { known: explored, limit: 12000 });
    if (toFrontier && toFrontier.length > 0) return toFrontier;
  }
  const optimistic = astarPath(world, x, y, tx, ty, { known: explored, unknownWalkable: true, limit: 12000 });
  if (optimistic && optimistic.length > 0) {
    const clipped: Point[] = [];
    for (const step of optimistic) {
      clipped.push(step);
      if (!isExplored(explored, step.x, step.y)) break;
    }
    return clipped;
  }
  return [];
}

export function planHeroStep(
  world: WorldMap,
  explored: FogMap,
  x: number,
  y: number,
  tx: number,
  ty: number,
): Point {
  const path = planHeroPath(world, explored, x, y, tx, ty);
  return path[0] ?? { x, y };
}
