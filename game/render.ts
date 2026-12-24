import { getCatalog } from "./catalog";
import { isExplored } from "./fog";
import { MAP_SIZE, TILE, biomeAt, tileAt, type WorldMap } from "./world";
import type { Sim } from "./sim";

const ZOOM = 3;
const TILE_COLORS = ["#4a5638", "#2c3a28", "#354038", "#7a6844", "#9a9488", "#2c3c4c", "#5a4634", "#6a543c", "#8a7854"];
const BIOME_MINI: Record<string, string> = {
  village: "#b89460",
  plains: "#6a784c",
  forest: "#3c5c40",
  swamp: "#465240",
  desert: "#8a7450",
  tundra: "#a8a49c",
  mountain: "#6e685c",
  coast: "#3c5c70",
};
const FOG = "#0b0908";
const INK = "#100c0a";

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function drawHero(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x + 1, y - 6, 14, 22, INK);
  rect(ctx, x + 3, y + 4, 10, 11, "#3a2c22");
  rect(ctx, x + 1, y + 5, 3, 10, "#6a3028");
  rect(ctx, x + 4, y - 4, 8, 7, "#d8c8a8");
  rect(ctx, x + 3, y - 6, 10, 4, "#1c1410");
  rect(ctx, x + 5, y - 2, 2, 2, INK);
  rect(ctx, x + 9, y - 2, 2, 2, INK);
  rect(ctx, x + 13, y - 2, 2, 14, "#9a7a48");
  rect(ctx, x + 12, y - 4, 4, 3, "#e0cc90");
  rect(ctx, x + 4, y + 15, 3, 3, INK);
  rect(ctx, x + 9, y + 15, 3, 3, INK);
}

function drawMonster(ctx: CanvasRenderingContext2D, x: number, y: number, elite: boolean, magic: boolean): void {
  if (magic) {
    rect(ctx, x + 2, y - 4, 12, 20, INK);
    rect(ctx, x + 4, y - 2, 8, 7, "#4a3860");
    rect(ctx, x + 5, y + 5, 6, 9, "#322844");
    rect(ctx, x + 5, y, 2, 2, "#f0e2b0");
    rect(ctx, x + 9, y, 2, 2, "#f0e2b0");
    rect(ctx, x + 1, y + 6, 3, 7, "#4a3860");
    rect(ctx, x + 12, y + 6, 3, 7, "#4a3860");
    return;
  }
  rect(ctx, x - 1, y + 2, 18, 13, INK);
  rect(ctx, x, y + 4, 12, 9, elite ? "#7a3830" : "#3e5234");
  rect(ctx, x + 10, y + 1, 6, 7, elite ? "#7a3830" : "#3e5234");
  rect(ctx, x + 13, y + 3, 2, 2, "#f4e6b8");
  rect(ctx, x + 2, y + 13, 3, 3, INK);
  rect(ctx, x + 8, y + 13, 3, 3, INK);
  rect(ctx, x - 2, y + 7, 3, 2, INK);
  if (elite) {
    rect(ctx, x + 11, y - 2, 2, 4, "#c4a060");
    rect(ctx, x + 14, y - 2, 2, 4, "#c4a060");
  }
}

function drawTree(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 7, sy + 8, 3, 10, INK);
  rect(ctx, sx + 8, sy + 9, 2, 8, "#4a3420");
  rect(ctx, sx + 1, sy - 2, 14, 12, INK);
  rect(ctx, sx + 2, sy - 1, 12, 10, "#243828");
  rect(ctx, sx + 4, sy - 5, 8, 6, INK);
  rect(ctx, sx + 5, sy - 4, 6, 4, "#315038");
  rect(ctx, sx + 3, sy + 2, 4, 3, "#3d6044");
  rect(ctx, sx + 9, sy + 1, 3, 3, "#1a2c1c");
}

function drawRock(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 3, sy + 8, 10, 6, INK);
  rect(ctx, sx + 4, sy + 9, 8, 4, "#5c564c");
  rect(ctx, sx + 6, sy + 7, 5, 3, "#6e685c");
  rect(ctx, sx + 5, sy + 10, 2, 1, "#8a8478");
}

function drawHouse(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 1, sy + 5, 14, 11, INK);
  rect(ctx, sx + 2, sy + 7, 12, 8, "#5a4030");
  rect(ctx, sx - 1, sy + 1, 18, 6, INK);
  rect(ctx, sx, sy + 2, 16, 4, "#7a4034");
  rect(ctx, sx + 3, sy, 10, 3, INK);
  rect(ctx, sx + 4, sy + 1, 8, 2, "#8a4c3c");
  rect(ctx, sx + 6, sy + 10, 4, 5, "#1a120e");
  rect(ctx, sx + 3, sy + 9, 2, 2, "#e0c070");
  rect(ctx, sx + 11, sy + 9, 2, 2, "#e0c070");
}

function drawReeds(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 4, sy + 6, 1, 8, "#1a2418");
  rect(ctx, sx + 7, sy + 4, 1, 10, "#243020");
  rect(ctx, sx + 10, sy + 7, 1, 7, "#1a2418");
}

function drawProp(ctx: CanvasRenderingContext2D, tile: number, sx: number, sy: number, seed: number, x: number, y: number): void {
  const mark = (x * 17 + y * 31 + seed) % 5;
  if (tile === 1 && mark < 3) drawTree(ctx, sx, sy);
  else if (tile === 2 && mark < 3) drawReeds(ctx, sx, sy);
  else if ((tile === 3 || tile === 4 || tile === 5) && mark < 2) drawRock(ctx, sx, sy);
  else if (tile === 7 || (tile === 8 && mark === 0)) drawHouse(ctx, sx, sy);
  else if (mark === 0) rect(ctx, sx + 3, sy + 12, 3, 1, "rgba(16,12,10,0.45)");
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
  const worldViewW = viewW / ZOOM;
  const worldViewH = viewH / ZOOM;
  const camX = hero.x * TILE + TILE / 2 - worldViewW / 2;
  const camY = hero.y * TILE + TILE / 2 - worldViewH / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = FOG;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.scale(ZOOM, ZOOM);
  const x0 = Math.floor(camX / TILE) - 1;
  const y0 = Math.floor(camY / TILE) - 1;
  const x1 = Math.ceil((camX + worldViewW) / TILE) + 1;
  const y1 = Math.ceil((camY + worldViewH) / TILE) + 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, TILE, TILE, FOG);
        continue;
      }
      const tile = tileAt(sim.world, x, y);
      rect(ctx, sx, sy, TILE, TILE, TILE_COLORS[tile] ?? "#333");
      rect(ctx, sx, sy + TILE - 1, TILE, 1, "rgba(12,8,6,0.35)");
      if ((x + y + sim.world.seed) % 3 === 0) rect(ctx, sx + 2, sy + 3, 1, 1, "rgba(20,16,12,0.35)");
      drawProp(ctx, tile, sx, sy, sim.world.seed, x, y);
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

  const glow = ctx.createRadialGradient(viewW / 2, viewH / 2, 40, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.62);
  glow.addColorStop(0, "rgba(8,6,4,0)");
  glow.addColorStop(0.62, "rgba(8,6,4,0.12)");
  glow.addColorStop(1, "rgba(4,3,2,0.55)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, viewW, viewH);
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
      rect(ctx, x * scale, y * scale, scale, scale, isExplored(explored, x, y) ? (BIOME_MINI[biomeAt(world, x, y)] ?? "#222") : FOG);
    }
  }
  ctx.fillStyle = "#d8c8a4";
  for (const actor of monsters) {
    if (!actor.alive || !isExplored(explored, actor.x, actor.y)) continue;
    ctx.fillRect(actor.x * scale, actor.y * scale, 1, 1);
  }
  rect(ctx, hx * scale - 1, hy * scale - 1, 3, 3, "#8a3030");
}

export function drawFullMap(ctx: CanvasRenderingContext2D, sim: Sim): void {
  const canvas = ctx.canvas;
  const bounds = exploredBounds(sim.explored);
  const tilesW = bounds.maxX - bounds.minX + 1;
  const tilesH = bounds.maxY - bounds.minY + 1;
  const scale = Math.max(8, Math.floor(Math.min(canvas.width / tilesW, canvas.height / tilesH)));
  const originX = Math.floor((canvas.width - tilesW * scale) / 2);
  const originY = Math.floor((canvas.height - tilesH * scale) / 2);
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, canvas.width, canvas.height, FOG);
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const sx = originX + (x - bounds.minX) * scale;
      const sy = originY + (y - bounds.minY) * scale;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, scale, scale, FOG);
        continue;
      }
      const biome = biomeAt(sim.world, x, y);
      rect(ctx, sx, sy, scale, scale, BIOME_MINI[biome] ?? "#333");
      if (scale >= 10) {
        const tile = tileAt(sim.world, x, y);
        if (tile === 1) {
          rect(ctx, sx + scale / 2 - 1, sy + scale / 2, 2, scale / 2 - 1, "#3a2818");
          rect(ctx, sx + 2, sy + 2, scale - 4, scale / 2, "#1c3020");
        }
        if (tile === 7 || tile === 8) {
          rect(ctx, sx + 2, sy + scale / 2, scale - 4, scale / 2 - 1, "#5a4030");
          rect(ctx, sx + 1, sy + 2, scale - 2, scale / 3, "#7a4034");
        }
        if (tile === 3 || tile === 5) rect(ctx, sx + 2, sy + scale - 5, 5, 3, "#6e685c");
      }
    }
  }
  const hx = originX + (sim.save.hero.x - bounds.minX) * scale;
  const hy = originY + (sim.save.hero.y - bounds.minY) * scale;
  rect(ctx, hx + 1, hy + 1, Math.max(3, scale - 2), Math.max(3, scale - 2), "#8a3030");
}
