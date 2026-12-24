import { getCatalog } from "./catalog";
import { isExplored } from "./fog";
import {
  MAP_SIZE,
  TILE,
  biomeAt,
  hasTree,
  houseAt,
  isInsideHouse,
  tileAt,
  treeKind,
  type House,
  type WorldMap,
} from "./world";
import type { Sim } from "./sim";

const BIOME_MINI: Record<string, string> = {
  village: "#c4a46a",
  plains: "#6f9a45",
  forest: "#3d6a38",
  swamp: "#4d6240",
  desert: "#c2a15a",
  tundra: "#d5d2c8",
  mountain: "#8a8374",
  coast: "#3d7390",
};
const FOG = "#0b0908";
const INK = "#1a120c";

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function hash(seed: number, x: number, y: number): number {
  return Math.abs((x * 374761 + y * 668265 + seed * 127) | 0);
}

function drawGrass(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number, tone: string): void {
  rect(ctx, sx, sy, TILE, TILE, tone);
  const n = hash(seed, x, y);
  rect(ctx, sx + (n % 11), sy + ((n >> 3) % 11), 1, 2, "#8fbf55");
  rect(ctx, sx + ((n >> 2) % 12), sy + ((n >> 5) % 12), 2, 1, "#4e7a32");
  if (n % 7 === 0) rect(ctx, sx + 6, sy + 5, 2, 2, n % 2 ? "#e7d36a" : "#d9788a");
}

function drawCobble(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#8d8a82");
  const n = hash(seed, x, y);
  for (let i = 0; i < 5; i++) {
    const ox = (n + i * 17) % 12;
    const oy = (n + i * 29) % 12;
    rect(ctx, sx + ox, sy + oy, 3, 2, i % 2 ? "#a7a39a" : "#757168");
    rect(ctx, sx + ox, sy + oy, 3, 1, "#c2beb4");
  }
}

function drawWater(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#2f6d8c");
  const wave = (tick + x * 3 + y * 5) % 8;
  rect(ctx, sx + wave, sy + 4, 5, 1, "#7eb7cf");
  rect(ctx, sx + ((wave + 4) % 10), sy + 10, 4, 1, "#24586f");
}

function drawSand(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#d2b56a");
  const n = hash(seed, x, y);
  rect(ctx, sx + (n % 10), sy + ((n >> 2) % 10), 2, 1, "#e6d08a");
  rect(ctx, sx + ((n >> 4) % 11), sy + 9, 1, 1, "#b8924a");
}

function drawSnow(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#e4e1d8");
  const n = hash(seed, x, y);
  rect(ctx, sx + (n % 12), sy + ((n >> 3) % 12), 2, 1, "#ffffff");
  rect(ctx, sx + 3, sy + 11, 4, 1, "#c9c4b8");
}

function drawSwamp(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#4a5c38");
  rect(ctx, sx + 2, sy + 8, 6, 3, "#3a5348");
  if (hash(seed, x, y) % 3 === 0) {
    rect(ctx, sx + 5, sy + 4, 1, 7, "#2a3824");
    rect(ctx, sx + 9, sy + 6, 1, 6, "#31442c");
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#8a5a32");
  rect(ctx, sx, sy + 4, TILE, 1, "#6e4524");
  rect(ctx, sx, sy + 9, TILE, 1, "#6e4524");
  rect(ctx, sx, sy + 14, TILE, 1, "#6e4524");
  rect(ctx, sx + 7, sy, 1, TILE, "#7a4e2a");
}

function drawWall(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#6d675c");
  const n = hash(seed, x, y);
  for (let row = 0; row < 4; row++) {
    const shift = row % 2 ? 4 : 0;
    for (let col = -1; col < 3; col++) {
      const px = sx + shift + col * 8;
      const py = sy + row * 4;
      rect(ctx, px, py, 7, 3, (n + row + col) % 2 ? "#8a8376" : "#7a7368");
      rect(ctx, px, py, 7, 1, "#a39b8c");
    }
  }
}

function drawDoor(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  drawWall(ctx, sx, sy, 1, 0, 0);
  rect(ctx, sx + 3, sy + 2, 10, 14, INK);
  rect(ctx, sx + 4, sy + 3, 8, 13, "#6a3e22");
  rect(ctx, sx + 5, sy + 4, 6, 5, "#7a4a28");
  rect(ctx, sx + 10, sy + 9, 1, 2, "#e0c070");
}

function drawWindow(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 3, sy + 4, 10, 8, INK);
  rect(ctx, sx + 4, sy + 5, 8, 6, "#7eb4d4");
  rect(ctx, sx + 7, sy + 5, 1, 6, "#d8c8a0");
  rect(ctx, sx + 4, sy + 7, 8, 1, "#d8c8a0");
  rect(ctx, sx + 3, sy + 12, 10, 2, "#5a3a22");
  rect(ctx, sx + 4, sy + 12, 2, 2, "#c45a78");
  rect(ctx, sx + 10, sy + 12, 2, 2, "#c45a78");
}

function drawRoof(ctx: CanvasRenderingContext2D, house: House, camX: number, camY: number): void {
  const sx = house.x * TILE - camX - 4;
  const sy = house.y * TILE - camY - 10;
  const w = house.w * TILE + 8;
  const h = Math.max(TILE * 2, house.h * TILE - 8);
  const plank = house.style % 2 === 0 ? "#c4923a" : "#b07a32";
  const dark = house.style % 2 === 0 ? "#8a6424" : "#7a5420";
  rect(ctx, sx + 2, sy + h - 4, w, 6, "rgba(20,12,8,0.28)");
  rect(ctx, sx, sy + 8, w, h - 8, dark);
  for (let row = 0; row < h - 10; row += 3) {
    rect(ctx, sx + 1, sy + 9 + row, w - 2, 2, row % 6 === 0 ? plank : "#d0a24a");
    rect(ctx, sx + 1, sy + 10 + row, w - 2, 1, dark);
  }
  rect(ctx, sx + 4, sy, w - 8, 10, plank);
  rect(ctx, sx + w / 2 - 2, sy - 2, 4, h - 2, "#6a4018");
  rect(ctx, sx + w - 14, sy + 2, 6, 12, "#5c564c");
  rect(ctx, sx + w - 15, sy, 8, 3, "#3e3830");
  rect(ctx, sx, sy + 8, w, 2, "#5a3814");
}

function drawInterior(ctx: CanvasRenderingContext2D, house: House, camX: number, camY: number): void {
  const ix = (house.x + 1) * TILE - camX;
  const iy = (house.y + 1) * TILE - camY;
  rect(ctx, ix + 4, iy + 6, 18, 10, "#6a3040");
  rect(ctx, ix + 6, iy + 8, 14, 6, "#8a4050");
  rect(ctx, ix + 22, iy + 4, 10, 8, "#5a3a22");
  rect(ctx, ix + 24, iy + 2, 6, 3, "#d8c8a0");
  rect(ctx, ix + 2, iy + 18, 8, 6, "#7a4a28");
  rect(ctx, ix + 3, iy + 16, 6, 3, "#c4a46a");
  if (house.style % 2 === 0) {
    rect(ctx, ix + 28, iy + 16, 8, 10, "#4a3420");
    rect(ctx, ix + 29, iy + 14, 6, 3, "#efe6c8");
  } else {
    rect(ctx, ix + 26, iy + 14, 10, 12, "#3a3028");
    rect(ctx, ix + 28, iy + 16, 6, 4, "#d07030");
  }
}

function drawOak(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 6, sy + 6, 5, 12, "#6a4528");
  rect(ctx, sx - 2, sy - 8, 20, 16, "#1f4a22");
  rect(ctx, sx, sy - 6, 16, 13, "#2f7a34");
  rect(ctx, sx + 3, sy - 10, 11, 7, "#49a048");
  rect(ctx, sx + 2, sy, 6, 5, "#5cb85a");
  rect(ctx, sx + 9, sy - 1, 6, 5, "#246428");
}

function drawPine(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 7, sy + 10, 3, 8, "#5a3a22");
  rect(ctx, sx + 1, sy + 4, 14, 8, "#163828");
  rect(ctx, sx + 3, sy - 2, 10, 8, "#1f5a3c");
  rect(ctx, sx + 5, sy - 8, 6, 8, "#2d7a52");
  rect(ctx, sx + 7, sy - 12, 3, 5, "#3d9464");
}

function drawBirch(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 7, sy - 2, 3, 18, "#f4efe2");
  rect(ctx, sx + 7, sy + 3, 3, 1, "#2a2420");
  rect(ctx, sx + 7, sy + 8, 3, 1, "#2a2420");
  rect(ctx, sx + 7, sy + 13, 3, 1, "#2a2420");
  rect(ctx, sx + 2, sy - 10, 12, 10, "#8fbf4a");
  rect(ctx, sx + 4, sy - 13, 8, 5, "#b6dc68");
  rect(ctx, sx + 3, sy - 4, 4, 3, "#6f9a34");
}

function drawWillow(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 7, sy + 2, 3, 14, "#4a3420");
  rect(ctx, sx + 1, sy - 6, 14, 8, "#3d7a48");
  rect(ctx, sx + 3, sy - 9, 10, 4, "#5a9a58");
  rect(ctx, sx + 1, sy + 1, 2, 12, "#2f6a3c");
  rect(ctx, sx + 5, sy + 2, 2, 13, "#347848");
  rect(ctx, sx + 10, sy + 1, 2, 12, "#2a6238");
  rect(ctx, sx + 13, sy + 2, 2, 10, "#245830");
}

function drawTree(ctx: CanvasRenderingContext2D, kind: number, sx: number, sy: number): void {
  if (kind === 1) drawPine(ctx, sx, sy);
  else if (kind === 2) drawBirch(ctx, sx, sy);
  else if (kind === 3) drawWillow(ctx, sx, sy);
  else drawOak(ctx, sx, sy);
}

function drawBarrel(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 4, sy + 5, 8, 10, INK);
  rect(ctx, sx + 5, sy + 6, 6, 8, "#8a5a30");
  rect(ctx, sx + 5, sy + 8, 6, 1, "#d0b070");
  rect(ctx, sx + 5, sy + 12, 6, 1, "#d0b070");
  rect(ctx, sx + 6, sy + 6, 1, 8, "#6a4020");
}

function drawFence(ctx: CanvasRenderingContext2D, sx: number, sy: number, vertical: boolean): void {
  if (vertical) {
    rect(ctx, sx + 7, sy, 2, TILE, "#6a4528");
    rect(ctx, sx + 4, sy + 3, 8, 2, "#8a5a32");
    rect(ctx, sx + 4, sy + 10, 8, 2, "#8a5a32");
  } else {
    rect(ctx, sx, sy + 7, TILE, 2, "#6a4528");
    rect(ctx, sx + 2, sy + 4, 2, 8, "#8a5a32");
    rect(ctx, sx + 12, sy + 4, 2, 8, "#8a5a32");
  }
}

function drawWell(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 2, sy + 6, 12, 8, "#6d675c");
  rect(ctx, sx + 4, sy + 8, 8, 5, "#2a4a62");
  rect(ctx, sx + 3, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 11, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 3, sy + 1, 10, 2, "#8a5a32");
}

function drawHero(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x + 4, y + 14, 3, 3, INK);
  rect(ctx, x + 9, y + 14, 3, 3, INK);
  rect(ctx, x + 3, y + 5, 10, 10, "#3d5a8a");
  rect(ctx, x + 2, y + 6, 3, 8, "#c45040");
  rect(ctx, x + 4, y - 3, 8, 8, "#f0d2b0");
  rect(ctx, x + 3, y - 5, 10, 4, "#3a2418");
  rect(ctx, x + 5, y - 1, 2, 2, INK);
  rect(ctx, x + 9, y - 1, 2, 2, INK);
  rect(ctx, x + 13, y + 1, 2, 12, "#c0c4cc");
  rect(ctx, x + 12, y - 1, 4, 3, "#e0c070");
}

function drawMonster(ctx: CanvasRenderingContext2D, x: number, y: number, elite: boolean, magic: boolean): void {
  if (magic) {
    rect(ctx, x + 3, y - 2, 10, 8, "#5a4880");
    rect(ctx, x + 4, y + 6, 8, 9, "#3a3058");
    rect(ctx, x + 5, y + 1, 2, 2, "#f0e2b0");
    rect(ctx, x + 9, y + 1, 2, 2, "#f0e2b0");
    return;
  }
  rect(ctx, x + 1, y + 5, 12, 8, elite ? "#8a4034" : "#3f6a38");
  rect(ctx, x + 10, y + 2, 6, 6, elite ? "#8a4034" : "#3f6a38");
  rect(ctx, x + 13, y + 4, 2, 2, "#f4e6b8");
  rect(ctx, x + 2, y + 13, 3, 3, INK);
  rect(ctx, x + 8, y + 13, 3, 3, INK);
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  tile: number,
  sx: number,
  sy: number,
  x: number,
  y: number,
  tick: number,
): void {
  if (tile === 5) drawWater(ctx, sx, sy, tick, x, y);
  else if (tile === 6) drawCobble(ctx, sx, sy, world.seed, x, y);
  else if (tile === 3) drawSand(ctx, sx, sy, world.seed, x, y);
  else if (tile === 4) drawSnow(ctx, sx, sy, world.seed, x, y);
  else if (tile === 2) drawSwamp(ctx, sx, sy, world.seed, x, y);
  else if (tile === 8 || tile === 9) drawFloor(ctx, sx, sy);
  else if (tile === 7) drawGrass(ctx, sx, sy, world.seed, x, y, "#6a9a42");
  else if (tile === 1) drawGrass(ctx, sx, sy, world.seed, x, y, "#3f6e38");
  else if (tile === 10) drawGrass(ctx, sx, sy, world.seed, x, y, "#74a848");
  else drawGrass(ctx, sx, sy, world.seed, x, y, "#6aa344");
}

function exploredBounds(explored: Uint8Array): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = MAP_SIZE;
  let minY = MAP_SIZE;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      if (!isExplored(explored, x, y)) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (minX > maxX) return { minX: 0, minY: 0, maxX: 8, maxY: 8 };
  return {
    minX: Math.max(0, minX - 2),
    minY: Math.max(0, minY - 2),
    maxX: Math.min(MAP_SIZE - 1, maxX + 2),
    maxY: Math.min(MAP_SIZE - 1, maxY + 2),
  };
}

export function drawWorld(ctx: CanvasRenderingContext2D, sim: Sim, viewW: number, viewH: number): void {
  const hero = sim.save.hero;
  const zoom = Math.max(3, Math.ceil(Math.max(viewW, viewH) / (TILE * 10)));
  const worldViewW = viewW / zoom;
  const worldViewH = viewH / zoom;
  const camX = hero.x * TILE + TILE / 2 - worldViewW / 2;
  const camY = hero.y * TILE + TILE / 2 - worldViewH / 2;
  const inside = houseAt(sim.world, hero.x, hero.y);
  const heroInside = Boolean(inside && isInsideHouse(sim.world, hero.x, hero.y));
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = FOG;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.scale(zoom, zoom);
  const x0 = Math.floor(camX / TILE) - 2;
  const y0 = Math.floor(camY / TILE) - 2;
  const x1 = Math.ceil((camX + worldViewW) / TILE) + 2;
  const y1 = Math.ceil((camY + worldViewH) / TILE) + 2;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, TILE, TILE, FOG);
        continue;
      }
      drawGround(ctx, sim.world, tileAt(sim.world, x, y), sx, sy, x, y, sim.tick);
    }
  }

  for (const house of sim.world.houses) {
    if (heroInside && inside?.id === house.id) drawInterior(ctx, house, camX, camY);
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!isExplored(sim.explored, x, y)) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      const tile = tileAt(sim.world, x, y);
      if (tile === 7) {
        drawWall(ctx, sx, sy, sim.world.seed, x, y);
        const house = houseAt(sim.world, x, y);
        if (house && y === house.y + house.h - 1 && x !== house.doorX && (x === house.x + 1 || x === house.x + house.w - 2)) {
          drawWindow(ctx, sx, sy);
        }
      } else if (tile === 9) {
        drawDoor(ctx, sx, sy);
      }
      if (tile === 10 && (y === 46 || y === 49) && x !== 48 && x > 40 && x < 56) drawFence(ctx, sx, sy, false);
      if (tile === 6 && (x === 43 || x === 53) && (y === 45 || y === 50)) drawBarrel(ctx, sx, sy);
      if (x === 48 && y === 47) drawWell(ctx, sx, sy);
    }
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!isExplored(sim.explored, x, y)) continue;
      if (!hasTree(sim.world, x, y)) continue;
      drawTree(ctx, treeKind(sim.world.seed, x, y), x * TILE - camX, y * TILE - camY);
    }
  }

  for (const house of sim.world.houses) {
    if (heroInside && inside?.id === house.id) continue;
    const hx = house.x * TILE - camX;
    const hy = house.y * TILE - camY;
    if (hx > worldViewW + 20 || hy > worldViewH + 20 || hx + house.w * TILE < -20 || hy + house.h * TILE < -24) continue;
    drawRoof(ctx, house, camX, camY);
    const south = house.y + house.h - 1;
    for (let x = house.x; x < house.x + house.w; x++) {
      const sx = x * TILE - camX;
      const sy = south * TILE - camY;
      if (tileAt(sim.world, x, south) === 9) drawDoor(ctx, sx, sy);
      else {
        drawWall(ctx, sx, sy, sim.world.seed, x, south);
        if (x === house.x + 1 || x === house.x + house.w - 2) drawWindow(ctx, sx, sy);
      }
    }
  }

  for (const actor of sim.monsters) {
    if (!actor.alive || !isExplored(sim.explored, actor.x, actor.y)) continue;
    const sx = actor.x * TILE - camX;
    const sy = actor.y * TILE - camY;
    if (sx < -TILE || sy < -TILE || sx > worldViewW + TILE || sy > worldViewH + TILE) continue;
    const def = getCatalog().monsterById.get(actor.defId);
    drawMonster(ctx, sx, sy, Boolean(def?.elite), Boolean(def?.magic));
  }
  drawHero(ctx, hero.x * TILE - camX, hero.y * TILE - camY);
  ctx.restore();
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: Uint8Array,
  hx: number,
  hy: number,
  monsters: Sim["monsters"],
): void {
  const scale = 2;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const tile = tileAt(world, x, y);
      let color = isExplored(explored, x, y) ? (BIOME_MINI[biomeAt(world, x, y)] ?? "#222") : FOG;
      if (isExplored(explored, x, y) && (tile === 7 || tile === 8 || tile === 9)) color = "#8a5a32";
      if (isExplored(explored, x, y) && tile === 6) color = "#b0aaa0";
      rect(ctx, x * scale, y * scale, scale, scale, color);
    }
  }
  ctx.fillStyle = "#f0e2b0";
  for (const actor of monsters) {
    if (!actor.alive || !isExplored(explored, actor.x, actor.y)) continue;
    ctx.fillRect(actor.x * scale, actor.y * scale, 1, 1);
  }
  rect(ctx, hx * scale - 1, hy * scale - 1, 3, 3, "#d04040");
}

export type MapCamera = {
  x: number;
  y: number;
  scale: number;
};

export function drawFullMap(ctx: CanvasRenderingContext2D, sim: Sim, camera: MapCamera): void {
  const canvas = ctx.canvas;
  const scale = Math.max(2, camera.scale);
  const originX = canvas.width / 2 - camera.x * scale;
  const originY = canvas.height / 2 - camera.y * scale;
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, canvas.width, canvas.height, FOG);
  const x0 = Math.max(0, Math.floor(-originX / scale) - 1);
  const y0 = Math.max(0, Math.floor(-originY / scale) - 1);
  const x1 = Math.min(MAP_SIZE - 1, Math.ceil((canvas.width - originX) / scale) + 1);
  const y1 = Math.min(MAP_SIZE - 1, Math.ceil((canvas.height - originY) / scale) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = originX + x * scale;
      const sy = originY + y * scale;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, Math.ceil(scale), Math.ceil(scale), FOG);
        continue;
      }
      const tile = tileAt(sim.world, x, y);
      let color = BIOME_MINI[biomeAt(sim.world, x, y)] ?? "#333";
      if (tile === 6) color = "#b0aaa0";
      if (tile === 7 || tile === 9) color = "#7a7368";
      if (tile === 8) color = "#8a5a32";
      rect(ctx, sx, sy, Math.ceil(scale), Math.ceil(scale), color);
      if (scale >= 8 && hasTree(sim.world, x, y)) {
        const kind = treeKind(sim.world.seed, x, y);
        rect(ctx, sx + scale / 2 - 1, sy + scale / 2, 2, Math.max(2, scale / 2 - 1), "#5a3a22");
        rect(ctx, sx + 2, sy + 2, Math.max(2, scale - 4), Math.max(2, scale / 2), kind === 1 ? "#1f4a34" : kind === 2 ? "#7aaa48" : "#2f6a32");
      }
    }
  }
  const hx = originX + sim.save.hero.x * scale;
  const hy = originY + sim.save.hero.y * scale;
  rect(ctx, hx + 1, hy + 1, Math.max(3, scale - 2), Math.max(3, scale - 2), "#d04040");
}

export function drawItemIcon(ctx: CanvasRenderingContext2D, kind: string, id: number, rarity?: string): void {
  const size = ctx.canvas.width;
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, size, size, "#24180f");
  const hue = (id * 37) % 50;
  if (kind === "weapon") {
    rect(ctx, 14, 4, 4, 20, "#d0d4dc");
    rect(ctx, 10, 20, 12, 3, "#c4a060");
    rect(ctx, 15, 23, 2, 5, "#6a4528");
  } else if (kind === "armor") {
    rect(ctx, 8, 8, 16, 16, "#6a7388");
    rect(ctx, 10, 10, 12, 4, "#8a93a8");
    rect(ctx, 12, 16, 8, 6, "#4a5368");
  } else if (kind === "potion") {
    rect(ctx, 12, 6, 8, 4, "#d8c8a0");
    rect(ctx, 10, 10, 12, 14, "#3a8a62");
    rect(ctx, 12, 14, 8, 6, "#62c48a");
  } else if (kind === "poison") {
    rect(ctx, 12, 6, 8, 4, "#d8c8a0");
    rect(ctx, 10, 10, 12, 14, "#5a3068");
    rect(ctx, 13, 15, 6, 5, "#8a50a0");
  } else if (kind === "scroll") {
    rect(ctx, 8, 6, 16, 20, "#efe2b8");
    rect(ctx, 10, 10, 12, 1, "#8a7040");
    rect(ctx, 10, 14, 12, 1, "#8a7040");
    rect(ctx, 10, 18, 8, 1, "#8a7040");
  } else if (kind === "material") {
    rect(ctx, 8, 12, 16, 10, `rgb(${90 + hue}, ${110 + (hue % 20)}, 60)`);
    rect(ctx, 11, 8, 10, 6, "#c4b48a");
  } else {
    rect(ctx, 10, 10, 12, 12, "#c4a060");
    rect(ctx, 13, 13, 6, 6, "#efe2b8");
  }
  const border = rarity === "legendary" ? "#e0b040" : rarity === "epic" ? "#b070e0" : rarity === "rare" ? "#60a0e0" : "#6a5438";
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}
