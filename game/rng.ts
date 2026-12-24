export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFrom(seed: number, salt: string): () => number {
  return mulberry32((seed ^ hashString(salt)) >>> 0);
}

export function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)]!;
}

export function irange(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function valueNoise(seed: number, x: number, y: number, scale: number): number {
  const x0 = Math.floor(x / scale);
  const y0 = Math.floor(y / scale);
  const tx = (x / scale) - x0;
  const ty = (y / scale) - y0;
  const fade = (t: number) => t * t * (3 - 2 * t);
  const corner = (cx: number, cy: number) => {
    const n = Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263) ^ seed;
    return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 4294967296);
  };
  const sx = fade(tx);
  const sy = fade(ty);
  const a = corner(x0, y0);
  const b = corner(x0 + 1, y0);
  const c = corner(x0, y0 + 1);
  const d = corner(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
