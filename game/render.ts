import { getCatalog } from "./catalog";
import { isExplored, type FogMap } from "./fog";
import { wildNpcs } from "./npcs";
import { regionByVillageId } from "./regions";
import { valueNoise } from "./rng";
import {
  TILE,
  biomeAt,
  hasTree,
  houseAt,
  housesInView,
  inVillage,
  isInsideHouse,
  tileAt,
  treeKind,
  villageAt,
  type House,
  type WorldMap,
} from "./world";
import type { FxKind, Sim } from "./sim";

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

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function hash(seed: number, x: number, y: number): number {
  return Math.abs((x * 374761 + y * 668265 + seed * 127) | 0);
}

function blit(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rows: string[],
  palette: Record<string, string>,
  flip = false,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const src = flip ? row.length - 1 - x : x;
      const color = palette[row[src]!];
      if (color) px(ctx, sx + x, sy + y, color);
    }
  }
}

function shadeGrass(seed: number, wx: number, wy: number, dark: string, mid: string, light: string, lush: string): string {
  const broad = valueNoise(seed, wx, wy, 11);
  const fine = valueNoise(seed ^ 0x51ed, wx, wy, 4);
  const fleck = hash(seed, wx, wy);
  if (broad > 0.68 && fine > 0.52) return lush;
  if (fine < 0.28) return dark;
  if (fine > 0.74 || broad > 0.8) return light;
  if (fleck % 31 === 0) return light;
  if (fleck % 37 === 0) return dark;
  return mid;
}

function drawGrass(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  seed: number,
  x: number,
  y: number,
  dark: string,
  mid: string,
  light: string,
): void {
  const lush = light;
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      px(ctx, sx + px_, sy + py, shadeGrass(seed, x * TILE + px_, y * TILE + py, dark, mid, light, lush));
    }
  }
  const n = hash(seed, x, y);
  if (n % 3 === 0) {
    const bx = 2 + (n % 11);
    const by = 6 + ((n >> 3) % 7);
    px(ctx, sx + bx, sy + by, dark);
    px(ctx, sx + bx, sy + by - 1, light);
    px(ctx, sx + bx + 1, sy + by - 2, mid);
  }
  if (n % 5 === 1) {
    px(ctx, sx + 4 + (n % 6), sy + 5 + ((n >> 2) % 6), "#e7c84a");
    px(ctx, sx + 5 + (n % 6), sy + 5 + ((n >> 2) % 6), "#f3e39a");
  }
  if (n % 7 === 2) {
    px(ctx, sx + 9, sy + 9, "#d46888");
    px(ctx, sx + 10, sy + 9, "#f0a0b4");
    px(ctx, sx + 9, sy + 10, "#7a3858");
  }
  if (n % 8 === 3) {
    px(ctx, sx + 11, sy + 4, "#f4f0d8");
    px(ctx, sx + 12, sy + 5, "#efe6b0");
  }
}

function drawCobble(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const cellX = Math.floor((wx + ((wy >> 2) & 1) * 2) / 5);
      const cellY = Math.floor((wy + ((wx >> 2) & 1)) / 4);
      const n = hash(seed, cellX, cellY);
      const edge = (wx + ((wy >> 2) & 1) * 2) % 5 === 0 || (wy + ((wx >> 2) & 1)) % 4 === 0;
      let color = edge ? "#6a6258" : n % 3 === 0 ? "#c8c0b2" : n % 3 === 1 ? "#b3aa9c" : "#9e9588";
      if (!edge && hash(seed, wx, wy) % 11 === 0) color = "#ddd6ca";
      if (edge && hash(seed, wx, wy) % 4 === 0) color = "#7d7468";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

function drawWater(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, seed: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const depth = valueNoise(seed ^ 19, wx, wy, 14);
      const ripple = valueNoise(seed ^ 3, wx + tick * 0.4, wy, 7);
      let color = depth > 0.55 ? "#1d5474" : depth > 0.38 ? "#2a6d90" : "#3b86a6";
      if (ripple > 0.72 && (wy + Math.floor(tick / 5)) % 5 === 0) color = "#8ec4d4";
      else if (ripple > 0.6) color = "#4f96b0";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

function drawSand(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const n = valueNoise(seed, wx, wy, 10);
      const fleck = hash(seed, wx, wy);
      let color = n > 0.62 ? "#e4cc86" : n < 0.34 ? "#c4a45c" : "#d4b56c";
      if (fleck % 17 === 0) color = "#f0e0a8";
      if (fleck % 21 === 0) color = "#b8924e";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

function drawSnow(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const n = valueNoise(seed ^ 7, wx, wy, 12);
      let color = n > 0.6 ? "#f7f5f0" : n < 0.34 ? "#d5d0c6" : "#e8e4dc";
      if (hash(seed, wx, wy) % 19 === 0) color = "#ffffff";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

function drawSwamp(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  drawGrass(ctx, sx, sy, seed, x, y, "#2a3c2c", "#455838", "#5c7044");
  const n = hash(seed, x, y);
  if (n % 2 === 0) {
    rect(ctx, sx + 2, sy + 8, 8, 5, "#2c4844");
    px(ctx, sx + 4, sy + 9, "#6d8f7c");
    px(ctx, sx + 7, sy + 10, "#1d3330");
  }
  if (n % 3 === 0) {
    rect(ctx, sx + 6, sy + 2, 1, 9, "#2a3824");
    rect(ctx, sx + 11, sy + 4, 1, 8, "#31442c");
    px(ctx, sx + 6, sy + 1, "#6f8a40");
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    const plank = py % 4 === 0 ? "#6a4324" : py % 4 === 1 ? "#a06a38" : "#8c5830";
    rect(ctx, sx, sy + py, TILE, 1, plank);
  }
  const shift = (hash(seed, x, y) % 2) * 8;
  rect(ctx, sx + shift, sy, 1, TILE, "#5a381c");
  px(ctx, sx + 3, sy + 2, "#c4894a");
  px(ctx, sx + 12, sy + 7, "#c4894a");
}

function drawWall(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number, timber: boolean): void {
  const n = hash(seed, x, y);
  if (timber) {
    for (let py = 0; py < TILE; py++) {
      for (let px_ = 0; px_ < TILE; px_++) {
        const beam = px_ < 2 || px_ > 13 || py < 2 || py > 13 || px_ === 8;
        let color = beam ? "#6a4528" : "#c4a06a";
        if (!beam && (px_ + py + n) % 6 === 0) color = "#d8b888";
        if (beam && py % 5 === 0) color = "#4a301c";
        px(ctx, sx + px_, sy + py, color);
      }
    }
    return;
  }
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const row = Math.floor(py / 4);
      const shift = row % 2 ? 3 : 0;
      const local = (px_ + shift) % 6;
      let color = "#8d8678";
      if (py % 4 === 0 || local === 0) color = "#5c564c";
      else if ((px_ + py + n) % 7 === 0) color = "#b0a898";
      else if ((px_ * 3 + py + n) % 5 === 0) color = "#746e62";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

const DOOR = [
  "................",
  "..############..",
  ".##dddddddddd##.",
  ".##dDddddddDd##.",
  ".##dddddddddd##.",
  ".##ddd####ddd##.",
  ".##dddddddddd##.",
  ".##ddddddkddd##.",
  ".##dddddddddd##.",
  ".##dDddddddDd##.",
  ".##dddddddddd##.",
  ".##dddddddddd##.",
  ".##############.",
  "...ssssssssss...",
  "..ssssssssssss..",
  "................",
];

const WINDOW = [
  "................",
  "..############..",
  "..#wwww##wwww#..",
  "..#wWWw##wWWw#..",
  "..#wwww##wwww#..",
  "..############..",
  "..#wwww##wwww#..",
  "..#wwWw##wwWw#..",
  "..############..",
  "..bbbbbbbbbbbb..",
  "..bfbfbbbbfbfb..",
  "...ff......ff...",
  "................",
  "................",
  "................",
  "................",
];

const BARREL = [
  "................",
  "....########....",
  "...#oooooooo#...",
  "..#oOOooooOOo#..",
  "..#oooooooooo#..",
  "..#hhhhhhhhhh#..",
  "..#oOOooooOOo#..",
  "..#oooooooooo#..",
  "..#hhhhhhhhhh#..",
  "..#oOOooooOOo#..",
  "...#oooooooo#...",
  "....########....",
  "................",
  "................",
  "................",
  "................",
];

const CRATE = [
  "................",
  "..############..",
  "..#nnnnnnnnnn#..",
  "..#nNnnnnnnNn#..",
  "..#nnnnnnnnnn#..",
  "..#nnnn##nnnn#..",
  "..#nnnnnnnnnn#..",
  "..#nNnnnnnnNn#..",
  "..#nnnnnnnnnn#..",
  "..############..",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const FENCE_H = [
  "................",
  "..p..........p..",
  "..p..........p..",
  ".ppp........ppp.",
  "rrrrrrrrrrrrrrrr",
  "..p..........p..",
  "..p..........p..",
  "rrrrrrrrrrrrrrrr",
  "..p..........p..",
  "..P..........P..",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const PAL = {
  "#": "#2a1c12",
  d: "#7a4a28",
  D: "#9a6234",
  k: "#e0c070",
  s: "#8a8174",
  w: "#6aa0c4",
  W: "#d7eef8",
  b: "#5a3a22",
  f: "#d06088",
  o: "#8a5a30",
  O: "#b07a42",
  h: "#d8c48a",
  n: "#8a5a32",
  N: "#c4a060",
  p: "#8a5a32",
  P: "#5a3a22",
  r: "#6a4528",
};

function drawDoor(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number, timber: boolean): void {
  drawWall(ctx, sx, sy, seed, x, y, timber);
  blit(ctx, sx, sy, DOOR, PAL);
}

function drawWindow(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, WINDOW, PAL);
}

function drawBarrel(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, BARREL, PAL);
}

function drawCrate(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, CRATE, PAL);
}

function drawFence(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, FENCE_H, PAL);
}

function drawWell(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 1, sy + 12, 14, 3, "rgba(20,16,10,0.28)");
  rect(ctx, sx + 3, sy + 7, 10, 7, "#6d675c");
  rect(ctx, sx + 4, sy + 8, 8, 5, "#1e3c52");
  px(ctx, sx + 6, sy + 9, "#8ec4d4");
  px(ctx, sx + 8, sy + 10, "#4a7a90");
  rect(ctx, sx + 2, sy + 6, 12, 2, "#8d8678");
  rect(ctx, sx + 3, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 11, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 2, sy + 1, 12, 2, "#8a5a32");
  rect(ctx, sx + 7, sy + 3, 2, 3, "#c4a060");
  rect(ctx, sx + 2, sy + 13, 12, 1, "#4a453c");
}

type RoofPaint = { base: string; dark: string; light: string; edge: string; ridge: string };

function roofPaint(style: number): RoofPaint {
  if (style % 4 === 0) return { base: "#c9a24a", dark: "#8a6828", light: "#e6cc78", edge: "#6a4e1c", ridge: "#f0dca0" };
  if (style % 4 === 1) return { base: "#b5523c", dark: "#7a3024", light: "#d4785c", edge: "#4a2018", ridge: "#e8a090" };
  if (style % 4 === 2) return { base: "#8a6238", dark: "#5a3c22", light: "#b88850", edge: "#3e2418", ridge: "#d4b080" };
  return { base: "#6d7380", dark: "#454b56", light: "#9aa3b0", edge: "#2c3138", ridge: "#c5ced8" };
}

function drawRoof(ctx: CanvasRenderingContext2D, house: House, camX: number, camY: number, tick: number): void {
  const paint = roofPaint(house.style);
  const thatch = house.style % 4 === 0;
  const slate = house.style % 4 === 3;
  const x0 = house.x * TILE - camX - 8;
  const y0 = house.y * TILE - camY - 18;
  const w = house.w * TILE + 16;
  const south = (house.y + house.h - 1) * TILE - camY;
  const h = Math.max(22, south - y0 - 2);
  const ridge = Math.max(8, Math.floor(h * 0.28));
  rect(ctx, x0 + 6, y0 + h - 1, w - 8, 6, "rgba(16,10,8,0.38)");
  for (let py = 0; py < h; py++) {
    const back = py < ridge;
    const inset = back
      ? Math.round(((ridge - py) / ridge) * 10)
      : Math.round(((py - ridge) / Math.max(1, h - ridge)) * 2);
    for (let px_ = inset; px_ < w - inset; px_++) {
      const border = px_ <= inset + 1 || px_ >= w - inset - 2 || py === 0 || py >= h - 2;
      const n = hash(house.id + 17, px_, py);
      let color = back ? paint.dark : paint.base;
      if (!back && px_ < w * 0.46) color = paint.light;
      if (!back && px_ > w * 0.72) color = paint.dark;
      if (thatch) {
        if ((px_ + py * 3) % 5 === 0) color = back ? paint.edge : paint.dark;
        if (n % 7 === 0) color = paint.light;
      } else if (slate) {
        const row = Math.floor(Math.max(0, py - ridge) / 3);
        const shift = row % 2 ? 2 : 0;
        if (!back && (px_ + shift) % 4 === 0) color = paint.edge;
        else if (!back && (py - ridge) % 3 === 2) color = paint.dark;
      } else {
        const row = Math.floor(Math.max(0, py - ridge) / 4);
        const shift = row % 2 ? 3 : 0;
        if (!back && (py - ridge) % 4 === 3) color = paint.dark;
        else if (!back && (px_ + shift) % 6 === 0) color = paint.edge;
        else if (!back && (px_ + shift) % 6 === 2) color = paint.light;
      }
      if (border) color = paint.edge;
      if (py === ridge || py === ridge + 1) color = paint.ridge;
      px(ctx, x0 + px_, y0 + py, color);
    }
  }
  if (thatch) {
    for (let px_ = 4; px_ < w - 4; px_ += 2) {
      const hang = 2 + ((px_ + house.id * 3) % 4);
      rect(ctx, x0 + px_, y0 + h - 2, 1, hang, px_ % 4 === 0 ? paint.light : paint.dark);
    }
  }
  const cx = x0 + w - 18;
  const cy = y0 + ridge - 2;
  rect(ctx, cx, cy, 6, 11, "#6d675c");
  rect(ctx, cx - 1, cy - 1, 8, 2, "#3e3830");
  px(ctx, cx + 2, cy + 3, "#c4b8a4");
  px(ctx, cx + 4, cy + 7, "#8d8678");
  const puff = (tick >> 3) % 7;
  px(ctx, cx + 2, cy - 3 - puff, "rgba(226,226,220,0.75)");
  px(ctx, cx + 4, cy - 6 - puff, "rgba(206,206,200,0.5)");
  px(ctx, cx + 1, cy - 8 - puff, "rgba(190,190,186,0.28)");
}

function drawInterior(ctx: CanvasRenderingContext2D, house: House, camX: number, camY: number): void {
  const ix = (house.x + 1) * TILE - camX;
  const iy = (house.y + 1) * TILE - camY;
  rect(ctx, ix + 3, iy + 4, 16, 9, "#6a3040");
  rect(ctx, ix + 5, iy + 6, 12, 5, "#8a4050");
  rect(ctx, ix + 20, iy + 3, 9, 7, "#5a3a22");
  rect(ctx, ix + 22, iy + 1, 5, 3, "#efe2b0");
  rect(ctx, ix + 2, iy + 16, 8, 6, "#7a4a28");
  rect(ctx, ix + 3, iy + 14, 6, 3, "#c4a46a");
  if (house.style % 2 === 0) {
    rect(ctx, ix + 24, iy + 14, 8, 9, "#4a3420");
    rect(ctx, ix + 25, iy + 12, 6, 3, "#efe6c8");
    px(ctx, ix + 27, iy + 16, "#d8c48a");
  } else {
    rect(ctx, ix + 22, iy + 13, 10, 11, "#3a3028");
    rect(ctx, ix + 24, iy + 16, 6, 4, "#e07030");
    px(ctx, ix + 26, iy + 17, "#f0c060");
  }
}

function tileVisible(explored: FogMap, camX: number, camY: number, px_: number, py: number): boolean {
  const tx = Math.floor((px_ + camX) / TILE);
  const ty = Math.floor((py + camY) / TILE);
  return isExplored(explored, tx, ty);
}

function plotClipped(
  ctx: CanvasRenderingContext2D,
  explored: FogMap,
  camX: number,
  camY: number,
  x: number,
  y: number,
  color: string,
): void {
  if (!tileVisible(explored, camX, camY, x, y)) return;
  px(ctx, x, y, color);
}

function fillClipped(
  ctx: CanvasRenderingContext2D,
  explored: FogMap,
  camX: number,
  camY: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  for (let py = 0; py < h; py++) {
    for (let px_ = 0; px_ < w; px_++) plotClipped(ctx, explored, camX, camY, x + px_, y + py, color);
  }
}

function canopyBlob(
  ctx: CanvasRenderingContext2D,
  explored: FogMap,
  camX: number,
  camY: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  dark: string,
  mid: string,
  light: string,
  seed: number,
): void {
  for (let y = -ry - 1; y <= ry + 1; y++) {
    for (let x = -rx - 1; x <= rx + 1; x++) {
      const nx = x / rx;
      const ny = y / ry;
      const wobble = ((hash(seed, cx + x, cy + y) % 7) - 3) * 0.035;
      const edge = nx * nx + ny * ny;
      if (edge > 1 + wobble) continue;
      const n = hash(seed, cx + x, cy + y);
      let color = mid;
      if (edge > 0.78) color = dark;
      else if (ny > 0.28) color = n % 3 === 0 ? dark : mid;
      else if (ny < -0.2 && nx < 0.2) color = light;
      else if (n % 5 === 0) color = dark;
      else if (n % 7 === 0) color = light;
      if (n % 11 === 0 && edge < 0.7) color = light;
      plotClipped(ctx, explored, camX, camY, cx + x, cy + y, color);
    }
  }
}

function drawTreeCanopy(
  ctx: CanvasRenderingContext2D,
  kind: number,
  sx: number,
  sy: number,
  tick: number,
  seed: number,
  explored: FogMap,
  camX: number,
  camY: number,
  compact: boolean,
): void {
  const sway = ((tick >> 4) + seed) % 3 - 1;
  const cx = sx + 8 + sway;
  const s = compact ? 0.7 : 1;
  const r = (n: number) => Math.max(5, Math.round(n * s));
  if (kind === 1) {
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(28), r(11), r(8), "#163e20", "#2a6e34", "#5aaa52", seed);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(18), r(16), r(9), "#143818", "#266830", "#4e9a48", seed + 3);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(8), r(22), r(10), "#102e16", "#215c2c", "#468c42", seed + 7);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(1), r(24), r(8), "#0e2814", "#1d5228", "#3d7a3c", seed + 11);
    return;
  }
  if (kind === 2) {
    canopyBlob(ctx, explored, camX, camY, cx - r(8), sy - r(20), r(14), r(12), "#6a9a38", "#c4de68", "#f0f6a4", seed);
    canopyBlob(ctx, explored, camX, camY, cx + r(10), sy - r(18), r(13), r(11), "#5e8e32", "#b5d45a", "#e4f08a", seed + 2);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(30), r(12), r(10), "#78a840", "#d4ea78", "#f7fbc0", seed + 5);
    return;
  }
  if (kind === 3) {
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(20), r(26), r(14), "#1f5a30", "#3d8a42", "#6cbc62", seed);
    const reach = r(22);
    for (let i = -reach; i <= reach; i += 2) {
      const hang = 8 + (hash(seed, i, 2) % 10);
      for (let y = 0; y < hang; y++) {
        const col = y % 3 === 0 ? "#6cbc62" : y % 2 ? "#2f7a38" : "#245e30";
        plotClipped(ctx, explored, camX, camY, cx + i + (y % 2), sy - 10 + y, col);
      }
    }
    return;
  }
  canopyBlob(ctx, explored, camX, camY, cx - r(12), sy - r(16), r(18), r(13), "#1d5a28", "#2f8a38", "#6dcc62", seed);
  canopyBlob(ctx, explored, camX, camY, cx + r(13), sy - r(14), r(17), r(12), "#1a5224", "#348e3c", "#62c058", seed + 4);
  canopyBlob(ctx, explored, camX, camY, cx, sy - r(28), r(18), r(13), "#174820", "#2a7a34", "#78d46c", seed + 8);
  canopyBlob(ctx, explored, camX, camY, cx - r(2), sy - r(20), r(12), r(9), "#246830", "#3d9a44", "#8ee07a", seed + 12);
}

function drawTreeTrunk(
  ctx: CanvasRenderingContext2D,
  kind: number,
  sx: number,
  sy: number,
  explored: FogMap,
  camX: number,
  camY: number,
): void {
  const bark = kind === 2 ? "#efe6d6" : "#6e4a2c";
  const shade = kind === 2 ? "#c4b49e" : "#3a2414";
  const light = kind === 2 ? "#fffaf0" : "#a87440";
  fillClipped(ctx, explored, camX, camY, sx - 4, sy + 12, 24, 5, "rgba(16, 28, 12, 0.28)");
  fillClipped(ctx, explored, camX, camY, sx + 4, sy - 8, 8, 22, bark);
  fillClipped(ctx, explored, camX, camY, sx + 4, sy - 8, 2, 22, shade);
  fillClipped(ctx, explored, camX, camY, sx + 10, sy - 4, 1, 16, light);
  fillClipped(ctx, explored, camX, camY, sx + 1, sy + 12, 5, 3, shade);
  fillClipped(ctx, explored, camX, camY, sx + 10, sy + 12, 5, 3, shade);
  fillClipped(ctx, explored, camX, camY, sx + 6, sy + 13, 4, 2, bark);
  if (kind === 2) {
    plotClipped(ctx, explored, camX, camY, sx + 8, sy + 1, "#3a342c");
    plotClipped(ctx, explored, camX, camY, sx + 7, sy + 6, "#3a342c");
    plotClipped(ctx, explored, camX, camY, sx + 9, sy + 10, "#3a342c");
  } else {
    plotClipped(ctx, explored, camX, camY, sx + 7, sy + 2, shade);
    plotClipped(ctx, explored, camX, camY, sx + 8, sy + 8, shade);
    plotClipped(ctx, explored, camX, camY, sx + 2, sy - 2, shade);
    plotClipped(ctx, explored, camX, camY, sx + 12, sy - 1, bark);
  }
}

const CANOPY_SORT = 0.25;
const ACTOR_FEET = 0.88;
const CANOPY_LAYER_W = 112;
const CANOPY_LAYER_H = 88;
const CANOPY_LAYER_LEFT = 48;
const CANOPY_LAYER_UP = 56;

let canopyLayer: HTMLCanvasElement | null = null;
let canopyLayerCtx: CanvasRenderingContext2D | null = null;

function canopySortLine(treeY: number): number {
  return treeY + CANOPY_SORT;
}

function actorFeetY(actorY: number): number {
  return actorY + ACTOR_FEET;
}

function behindCanopy(actorY: number, treeY: number): boolean {
  return actorFeetY(actorY) < canopySortLine(treeY);
}

function canopyOverlapsActor(treeX: number, treeY: number, actorX: number, actorY: number, compact: boolean): boolean {
  const reachX = compact ? 1 : 2;
  const reachNorth = compact ? 2 : 3;
  return Math.abs(actorX - treeX) <= reachX && actorY < treeY && treeY - actorY <= reachNorth;
}

function canopyFadeNeeded(
  treeX: number,
  treeY: number,
  compact: boolean,
  actors: Array<{ x: number; y: number }>,
): boolean {
  return actors.some((actor) => behindCanopy(actor.y, treeY) && canopyOverlapsActor(treeX, treeY, actor.x, actor.y, compact));
}

function canopyContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!canopyLayer) {
    canopyLayer = document.createElement("canvas");
    canopyLayer.width = CANOPY_LAYER_W;
    canopyLayer.height = CANOPY_LAYER_H;
    canopyLayerCtx = canopyLayer.getContext("2d");
  }
  if (!canopyLayerCtx) return null;
  canopyLayerCtx.imageSmoothingEnabled = false;
  canopyLayerCtx.clearRect(0, 0, CANOPY_LAYER_W, CANOPY_LAYER_H);
  return canopyLayerCtx;
}

function drawTreeCanopyMaybeFaded(
  ctx: CanvasRenderingContext2D,
  kind: number,
  sx: number,
  sy: number,
  tick: number,
  seed: number,
  explored: FogMap,
  camX: number,
  camY: number,
  compact: boolean,
  fade: boolean,
): void {
  if (!fade) {
    drawTreeCanopy(ctx, kind, sx, sy, tick, seed, explored, camX, camY, compact);
    return;
  }
  const layer = canopyContext();
  if (!layer || !canopyLayer) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawTreeCanopy(ctx, kind, sx, sy, tick, seed, explored, camX, camY, compact);
    ctx.restore();
    return;
  }
  const originX = Math.round(sx) - CANOPY_LAYER_LEFT;
  const originY = Math.round(sy) - CANOPY_LAYER_UP;
  drawTreeCanopy(
    layer,
    kind,
    sx - originX,
    sy - originY,
    tick,
    seed,
    explored,
    camX + originX,
    camY + originY,
    compact,
  );
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.drawImage(canopyLayer, originX, originY);
  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: FogMap,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  const tile = tileAt(world, x, y);
  if (tile === 5 || tile === 6 || tile === 7 || tile === 8 || tile === 9) return;
  const n = hash(world.seed, x, y);
  if (n % 9 === 0) {
    rect(ctx, sx + 2, sy + 10, 7, 4, "#6d675c");
    rect(ctx, sx + 3, sy + 8, 5, 3, "#8d8678");
    px(ctx, sx + 4, sy + 9, "#d0c8ba");
    px(ctx, sx + 7, sy + 11, "#4a453c");
  } else if (n % 11 === 0) {
    rect(ctx, sx + 9, sy + 8, 5, 6, "#6a4528");
    rect(ctx, sx + 9, sy + 8, 5, 1, "#c4a060");
    px(ctx, sx + 11, sy + 11, "#3e2818");
  } else if (n % 13 === 0 && tile !== 1) {
    rect(ctx, sx + 5, sy + 8, 7, 5, "#2f6a34");
    rect(ctx, sx + 6, sy + 6, 5, 3, "#4f9a48");
    px(ctx, sx + 8, sy + 5, "#78c468");
    rect(ctx, sx + 8, sy + 12, 1, 3, "#5a3a22");
  } else if (n % 15 === 0) {
    px(ctx, sx + 4, sy + 12, "#c45040");
    px(ctx, sx + 5, sy + 11, "#f0e2b0");
    px(ctx, sx + 6, sy + 12, "#8a3028");
    rect(ctx, sx + 5, sy + 13, 1, 2, "#efe6d0");
  } else if (n % 17 === 0 && tile === 1) {
    rect(ctx, sx + 3, sy + 11, 10, 2, "#5a3a22");
    rect(ctx, sx + 4, sy + 10, 8, 1, "#8a5a32");
    px(ctx, sx + 6, sy + 10, "#3d7a38");
  }
  const shore =
    tileAt(world, x + 1, y) === 5 ||
    tileAt(world, x - 1, y) === 5 ||
    tileAt(world, x, y + 1) === 5 ||
    tileAt(world, x, y - 1) === 5;
  if (shore && isExplored(explored, x, y)) {
    px(ctx, sx + 2, sy + 12, "#d8c48a");
    rect(ctx, sx + 12, sy + 7, 1, 7, "#3d6a38");
    px(ctx, sx + 12, sy + 6, "#8fbf4a");
    px(ctx, sx + 13, sy + 8, "#6aaa52");
  }
}

function drawDock(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: FogMap,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  if (tileAt(world, x, y) !== 5 || !isExplored(explored, x, y)) return;
  const land = tileAt(world, x, y - 1) !== 5 && isExplored(explored, x, y - 1);
  if (!land || hash(world.seed, x, y) % 7 !== 0) return;
  rect(ctx, sx + 1, sy, 14, 12, "#8a5a32");
  rect(ctx, sx + 1, sy, 14, 1, "#c4a060");
  rect(ctx, sx + 1, sy + 4, 14, 1, "#5a3a22");
  rect(ctx, sx + 1, sy + 8, 14, 1, "#5a3a22");
  rect(ctx, sx + 2, sy + 11, 2, 5, "#5a3a22");
  rect(ctx, sx + 12, sy + 11, 2, 5, "#5a3a22");
  px(ctx, sx + 7, sy + 2, "#d8c48a");
}

const HERO_IDLE = [
  [
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kbb..bbk.w..",
    "....kbb..bbk....",
    "...kbbb..bbbk...",
    "....kk....kk....",
  ],
  [
    "................",
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kssssssk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kbb..bbk.w..",
    "...kbbb..bbbk...",
    "....kk....kk....",
  ],
];

const HERO_WALK = [
  [
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kbb...bk.w..",
    "....kbb..bbk....",
    "...kbb...bbbk...",
    "....kk.....kk...",
  ],
  [
    "................",
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kbbb.bbk.w..",
    "....kbb..bbk....",
    ".....kk..kk.....",
  ],
  [
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kb...bbk.w..",
    "....kbb..bbk....",
    "...kbbb...bbk...",
    "...kk.....kk....",
  ],
  [
    "................",
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk.w..",
    "....kBB..BBk.W..",
    "....kbb.bbbk.w..",
    "....kbb..bbk....",
    ".....kk..kk.....",
  ],
];

const HERO_COMBAT = [
  [
    ".............w..",
    ".....kkkkkk..W..",
    "....khHHHHhk.w..",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk....",
    "....kBB..BBk....",
    "....kbb..bbk....",
    "....kbb..bbk....",
    "...kbbb..bbbk...",
    "....kk....kk....",
  ],
  [
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBkwwW.",
    "....kBB..BBk.w..",
    "....kbb..bbk....",
    "....kbb..bbk....",
    "...kbbb..bbbk...",
    "....kk....kk....",
  ],
  [
    "................",
    ".....kkkkkk.....",
    "....khHHHHhk....",
    "....khsssshk....",
    "....kseseesk....",
    "....khsssshk....",
    ".....kSSSSk.....",
    "....krBBBBrk....",
    "...kr.BBB.rk....",
    "....kBBBBBBk....",
    "....kBBccBBk....",
    "....kBB..BBk.w..",
    "....kbb..bbk.W..",
    "....kbb..bbk.w..",
    "...kbbb..bbbk...",
    "....kk....kk....",
  ],
];

const HERO_PAL = {
  k: "#1a120c",
  h: "#3a2418",
  H: "#5a3824",
  s: "#f0d2b0",
  S: "#d8b090",
  e: "#1a120c",
  r: "#c45040",
  B: "#3d5a9a",
  c: "#2a406e",
  b: "#2a2218",
  w: "#d0d4dc",
  W: "#f0e2b0",
};

function heroSprite(sim: Sim): { rows: string[]; flip: boolean; bob: number } {
  const walking = sim.lastDx !== 0 || sim.lastDy !== 0;
  const combat = sim.mode === "direct" || sim.mode === "turns";
  const flip = sim.lastDx < 0;
  const now = Date.now();
  if (combat && !walking) {
    const frame = Math.floor(now / 140) % HERO_COMBAT.length;
    return { rows: HERO_COMBAT[frame]!, flip, bob: frame === 1 ? 1 : 0 };
  }
  if (walking) {
    const frame = Math.floor(now / 120) % HERO_WALK.length;
    return { rows: HERO_WALK[frame]!, flip, bob: frame % 2 };
  }
  const frame = Math.floor(now / 420) % HERO_IDLE.length;
  return { rows: HERO_IDLE[frame]!, flip, bob: frame };
}

function drawHero(ctx: CanvasRenderingContext2D, sim: Sim, x: number, y: number): void {
  const pose = heroSprite(sim);
  rect(ctx, x + 3, y + 13, 10, 3, "rgba(16,12,8,0.28)");
  blit(ctx, x, y - 2 + pose.bob, pose.rows, HERO_PAL, pose.flip);
}

function drawNpc(ctx: CanvasRenderingContext2D, x: number, y: number, cloak: string, hood: string): void {
  rect(ctx, x + 3, y + 13, 10, 3, "rgba(16,12,8,0.28)");
  rect(ctx, x + 5, y + 2, 6, 5, "#e6c8a0");
  rect(ctx, x + 4, y + 1, 8, 3, hood);
  px(ctx, x + 6, y + 4, "#1a120c");
  px(ctx, x + 9, y + 4, "#1a120c");
  rect(ctx, x + 4, y + 7, 8, 6, cloak);
  rect(ctx, x + 3, y + 8, 2, 4, cloak);
  rect(ctx, x + 11, y + 8, 2, 4, cloak);
  rect(ctx, x + 5, y + 13, 2, 3, "#2a2218");
  rect(ctx, x + 9, y + 13, 2, 3, "#2a2218");
  rect(ctx, x + 12, y + 6, 2, 8, "#c4a060");
}

function drawVillageMark(ctx: CanvasRenderingContext2D, sx: number, sy: number, villageId: number): void {
  if (villageId === 0) {
    drawWell(ctx, sx, sy);
    return;
  }
  if (villageId === 1) {
    rect(ctx, sx + 7, sy + 2, 2, 12, "#5a3a22");
    rect(ctx, sx + 4, sy + 3, 8, 3, "#3d6a38");
    px(ctx, sx + 8, sy + 1, "#c4a060");
    return;
  }
  if (villageId === 2) {
    rect(ctx, sx + 3, sy + 10, 10, 3, "#6a5a32");
    rect(ctx, sx + 5, sy + 4, 2, 8, "#8fbf4a");
    rect(ctx, sx + 9, sy + 3, 2, 9, "#6aaa52");
    return;
  }
  if (villageId === 3) {
    rect(ctx, sx + 4, sy + 8, 8, 6, "#6d7380");
    rect(ctx, sx + 6, sy + 3, 4, 6, "#9aa3b0");
    px(ctx, sx + 8, sy + 2, "#c5ced8");
    return;
  }
  if (villageId === 4) {
    rect(ctx, sx + 5, sy + 6, 6, 8, "#d5d2c8");
    rect(ctx, sx + 4, sy + 4, 8, 3, "#8aa0b8");
    px(ctx, sx + 8, sy + 2, "#f0e2b0");
    return;
  }
  rect(ctx, sx + 3, sy + 9, 10, 5, "#c2a15a");
  rect(ctx, sx + 6, sy + 4, 4, 6, "#8a3028");
}

function drawMonster(ctx: CanvasRenderingContext2D, x: number, y: number, elite: boolean, magic: boolean, name: string): void {
  rect(ctx, x + 1, y + 2, 15, 14, "rgba(18, 12, 8, 0.55)");
  rect(ctx, x + 2, y + 13, 12, 3, "rgba(16,12,8,0.28)");
  const label = name.toLowerCase();
  if (magic || label.includes("spirit") || label.includes("wraith")) {
    rect(ctx, x + 5, y + 1, 7, 6, "#6a58a0");
    rect(ctx, x + 4, y + 6, 9, 8, "#3a3058");
    px(ctx, x + 6, y + 3, "#f0e2b0");
    px(ctx, x + 9, y + 3, "#f0e2b0");
    px(ctx, x + 7, y + 5, "#c8b0e8");
    rect(ctx, x + 3, y + 8, 2, 5, "#2a2440");
    rect(ctx, x + 12, y + 8, 2, 5, "#2a2440");
    return;
  }
  if (label.includes("slime")) {
    rect(ctx, x + 3, y + 7, 11, 7, "#3f9a58");
    rect(ctx, x + 4, y + 5, 9, 4, "#62c478");
    px(ctx, x + 6, y + 8, "#f4e6b8");
    px(ctx, x + 10, y + 8, "#f4e6b8");
    px(ctx, x + 7, y + 6, "#d8f0c8");
    return;
  }
  if (label.includes("spider")) {
    rect(ctx, x + 5, y + 6, 7, 6, "#3a3028");
    px(ctx, x + 7, y + 8, "#f0e2b0");
    px(ctx, x + 10, y + 8, "#f0e2b0");
    rect(ctx, x + 1, y + 7, 4, 1, "#2a2218");
    rect(ctx, x + 12, y + 7, 4, 1, "#2a2218");
    rect(ctx, x + 2, y + 10, 3, 1, "#2a2218");
    rect(ctx, x + 12, y + 10, 3, 1, "#2a2218");
    return;
  }
  const body = elite ? "#8a4034" : label.includes("wolf") || label.includes("bear") ? "#6a5340" : "#3f6a38";
  const head = elite ? "#a85848" : "#527848";
  rect(ctx, x + 2, y + 7, 10, 6, body);
  rect(ctx, x + 9, y + 3, 6, 5, head);
  px(ctx, x + 12, y + 5, "#f4e6b8");
  px(ctx, x + 13, y + 4, "#1a120c");
  rect(ctx, x + 3, y + 12, 2, 3, "#1a120c");
  rect(ctx, x + 8, y + 12, 2, 3, "#1a120c");
  if (label.includes("wolf")) {
    px(ctx, x + 10, y + 2, head);
    px(ctx, x + 14, y + 3, head);
  }
  if (elite) rect(ctx, x + 1, y + 6, 3, 4, "#c4a060");
}

function groundTone(tile: number): string {
  if (tile === 5) return "#2a6a8c";
  if (tile === 6) return "#b3aa9c";
  if (tile === 3) return "#d2b56a";
  if (tile === 4) return "#e7e4dc";
  if (tile === 2) return "#4a5c38";
  if (tile === 1) return "#3d6e38";
  if (tile === 10) return "#6aaa42";
  return "#62a03e";
}

function blendGroundEdges(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: FogMap,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  const here = tileAt(world, x, y);
  if (here === 7 || here === 8 || here === 9) return;
  const edges: Array<[number, number, number, number]> = [
    [1, 0, TILE - 1, 0],
    [-1, 0, 0, 0],
    [0, 1, 0, TILE - 1],
    [0, -1, 0, 0],
  ];
  for (const [dx, dy, ex, ey] of edges) {
    if (!isExplored(explored, x + dx, y + dy)) {
      for (let i = 0; i < TILE; i++) {
        const jag = hash(world.seed, x * 3 + i, y * 5 + dx + dy) % 3;
        for (let d = 0; d <= jag; d++) {
          const px_ = dx === 0 ? sx + i : sx + ex - dx * d;
          const py_ = dy === 0 ? sy + i : sy + ey - dy * d;
          px(ctx, px_, py_, FOG);
        }
      }
      continue;
    }
    const other = tileAt(world, x + dx, y + dy);
    if (other === here) continue;
    const tone = groundTone(other);
    for (let i = 0; i < TILE; i++) {
      const jag = 2 + (hash(world.seed + 3, x * TILE + i, y + dx - dy) % 4);
      for (let d = 0; d < jag; d++) {
        if (hash(world.seed, x * TILE + i + d, y * 3 + dx) % 6 === 0) continue;
        const px_ = dx === 0 ? sx + i : sx + ex - dx * d;
        const py_ = dy === 0 ? sy + i : sy + ey - dy * d;
        px(ctx, px_, py_, tone);
      }
    }
    if (here !== 5 && other === 5) {
      for (let i = 0; i < TILE; i++) {
        const jag = 2 + (hash(world.seed, x + i, y + 9) % 3);
        for (let d = 0; d < jag; d++) {
          const px_ = dx === 0 ? sx + i : sx + ex - dx * d;
          const py_ = dy === 0 ? sy + i : sy + ey - dy * d;
          px(ctx, px_, py_, d === 0 ? "#e7f6f2" : "#d2c48a");
        }
      }
    }
  }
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
  if (tile === 5) drawWater(ctx, sx, sy, tick, world.seed, x, y);
  else if (tile === 6) drawCobble(ctx, sx, sy, world.seed, x, y);
  else if (tile === 3) drawSand(ctx, sx, sy, world.seed, x, y);
  else if (tile === 4) drawSnow(ctx, sx, sy, world.seed, x, y);
  else if (tile === 2) drawSwamp(ctx, sx, sy, world.seed, x, y);
  else if (tile === 8 || tile === 9) drawFloor(ctx, sx, sy, world.seed, x, y);
  else if (tile === 7) drawGrass(ctx, sx, sy, world.seed, x, y, "#3d6a30", "#5f9440", "#7cb356");
  else if (tile === 1) drawGrass(ctx, sx, sy, world.seed, x, y, "#2a4e2c", "#3d6e38", "#528a48");
  else if (tile === 10) drawGrass(ctx, sx, sy, world.seed, x, y, "#4a8034", "#679c40", "#86c45a");
  else drawGrass(ctx, sx, sy, world.seed, x, y, "#3f7230", "#5c9840", "#78b850");
}

function houseTimber(house: House): boolean {
  return house.style % 2 === 1;
}

function drawHouseFront(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  house: House,
  camX: number,
  camY: number,
): void {
  const south = house.y + house.h - 1;
  const timber = houseTimber(house);
  for (let x = house.x; x < house.x + house.w; x++) {
    if (!isExplored(sim.explored, x, south)) continue;
    const sx = x * TILE - camX;
    const sy = south * TILE - camY;
    if (tileAt(sim.world, x, south) === 9) drawDoor(ctx, sx, sy, sim.world.seed, x, south, timber);
    else {
      drawWall(ctx, sx, sy, sim.world.seed, x, south, timber);
      if (x === house.x + 1 || x === house.x + house.w - 2) drawWindow(ctx, sx, sy);
    }
  }
  drawRoof(ctx, house, camX, camY, sim.tick);
}

function drawBlend(sim: Sim): number {
  return Math.max(0, Math.min(1, sim.drawBlend ?? 1));
}

function heroDrawPos(sim: Sim): { x: number; y: number } {
  const t = drawBlend(sim);
  const hero = sim.save.hero;
  return {
    x: (sim.heroFromX ?? hero.x) + (hero.x - (sim.heroFromX ?? hero.x)) * t,
    y: (sim.heroFromY ?? hero.y) + (hero.y - (sim.heroFromY ?? hero.y)) * t,
  };
}

function monsterDrawPos(sim: Sim, actor: Sim["monsters"][number]): { x: number; y: number } {
  const t = drawBlend(sim);
  return {
    x: (actor.prevX ?? actor.x) + (actor.x - (actor.prevX ?? actor.x)) * t,
    y: (actor.prevY ?? actor.y) + (actor.y - (actor.prevY ?? actor.y)) * t,
  };
}

export function drawWorld(ctx: CanvasRenderingContext2D, sim: Sim, viewW: number, viewH: number): void {
  const hero = heroDrawPos(sim);
  const zoom = viewW < 700 ? 2 : 3;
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
  const y0 = Math.floor(camY / TILE) - 3;
  const x1 = Math.ceil((camX + worldViewW) / TILE) + 2;
  const y1 = Math.ceil((camY + worldViewH) / TILE) + 2;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, TILE, TILE, FOG);
        continue;
      }
      const groundTile = tileAt(sim.world, x, y);
      const groundVillage = villageAt(sim.world, x, y);
      if (groundVillage && groundTile === 10) {
        const region = regionByVillageId(groundVillage.id);
        if (region.biome === "forest") drawGrass(ctx, sx, sy, sim.world.seed, x, y, "#243e28", "#355c34", "#4a7a42");
        else if (region.biome === "swamp") drawSwamp(ctx, sx, sy, sim.world.seed, x, y);
        else if (region.biome === "mountain") drawSand(ctx, sx, sy, sim.world.seed, x, y);
        else if (region.biome === "tundra") drawSnow(ctx, sx, sy, sim.world.seed, x, y);
        else if (region.biome === "desert") drawSand(ctx, sx, sy, sim.world.seed, x, y);
        else drawGround(ctx, sim.world, groundTile, sx, sy, x, y, sim.tick);
      } else {
        drawGround(ctx, sim.world, groundTile, sx, sy, x, y, sim.tick);
      }
      blendGroundEdges(ctx, sim.world, sim.explored, x, y, sx, sy);
      drawDock(ctx, sim.world, sim.explored, x, y, sx, sy);
      drawProp(ctx, sim.world, sim.explored, x, y, sx, sy);
    }
  }

  const viewHouses = housesInView(sim.world, x0, y0, x1, y1);
  for (const house of viewHouses) {
    if (heroInside && inside?.id === house.id) drawInterior(ctx, house, camX, camY);
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!isExplored(sim.explored, x, y)) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      const tile = tileAt(sim.world, x, y);
      const house = houseAt(sim.world, x, y);
      const timber = house ? houseTimber(house) : false;
      if (tile === 7 && !(house && y === house.y + house.h - 1)) {
        drawWall(ctx, sx, sy, sim.world.seed, x, y, timber);
      } else if (tile === 9 && heroInside && !(house && y === house.y + house.h - 1)) {
        drawDoor(ctx, sx, sy, sim.world.seed, x, y, timber);
      }
      const village = villageAt(sim.world, x, y);
      if (village && village.id === 0 && tile === 10 && (y === village.y - 2 || y === village.y + 1) && x !== village.x && x > village.x - 8 && x < village.x + 8) drawFence(ctx, sx, sy);
      if (village && village.id !== 2 && tile === 6 && (x === village.x - 5 || x === village.x + 5) && (y === village.y - 3 || y === village.y + 2)) drawBarrel(ctx, sx, sy);
      if (village && tile === 6 && (x === village.x - 3 || x === village.x + 3) && y === village.y) drawCrate(ctx, sx, sy);
      if (village && x === village.x && y === village.y - 1) drawVillageMark(ctx, sx, sy, village.id);
      if (village && village.id === 1 && tile === 10 && (x === village.x - 6 || x === village.x + 6) && y === village.y) {
        rect(ctx, sx + 7, sy + 4, 2, 10, "#5a3a22");
      }
    }
  }

  const treeX0 = x0 - 3;
  const treeY0 = y0 - 4;
  const treeX1 = x1 + 3;
  const treeY1 = y1 + 3;

  type Piece = { depth: number; draw: () => void };
  const pieces: Piece[] = [];
  const layerActors: Array<{ x: number; y: number }> = [{ x: hero.x, y: hero.y }];

  for (const npc of wildNpcs(sim.world)) {
    if (!isExplored(sim.explored, npc.x, npc.y)) continue;
    const sx = npc.x * TILE - camX;
    const sy = npc.y * TILE - camY;
    if (sx < -TILE || sy < -TILE || sx > worldViewW + TILE || sy > worldViewH + TILE) continue;
    layerActors.push({ x: npc.x, y: npc.y });
    pieces.push({
      depth: npc.y + 0.3,
      draw: () => drawNpc(ctx, sx, sy, npc.cloak, npc.hood),
    });
  }

  for (const actor of sim.monsters) {
    if (!actor.alive || !isExplored(sim.explored, actor.x, actor.y)) continue;
    if (inVillage(sim.world, actor.x, actor.y) || houseAt(sim.world, actor.x, actor.y)) continue;
    const drawn = monsterDrawPos(sim, actor);
    const sx = drawn.x * TILE - camX;
    const sy = drawn.y * TILE - camY;
    if (sx < -TILE || sy < -TILE || sx > worldViewW + TILE || sy > worldViewH + TILE) continue;
    layerActors.push({ x: drawn.x, y: drawn.y });
    const def = getCatalog().monsterById.get(actor.defId);
    const foeFlash = combatFlash(sim, "foe", actor.key);
    pieces.push({
      depth: drawn.y + 0.3,
      draw: () => {
        const ox = foeFlash ? 2 : 0;
        drawMonster(ctx, sx + ox, sy, Boolean(def?.elite), Boolean(def?.magic), def?.name ?? "");
        if (foeFlash) rect(ctx, sx + ox + 1, sy + 1, 15, 14, "rgba(240, 216, 120, 0.38)");
      },
    });
  }

  for (let y = treeY0; y <= treeY1; y++) {
    for (let x = treeX0; x <= treeX1; x++) {
      if (!hasTree(sim.world, x, y)) continue;
      if (!isExplored(sim.explored, x, y)) continue;
      const kind = treeKind(sim.world.seed, x, y);
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      const compact = tileAt(sim.world, x, y) === 10;
      const fade = canopyFadeNeeded(x, y, compact, layerActors);
      pieces.push({
        depth: y + 0.2,
        draw: () => drawTreeTrunk(ctx, kind, sx, sy, sim.explored, camX, camY),
      });
      pieces.push({
        depth: canopySortLine(y),
        draw: () => drawTreeCanopyMaybeFaded(
          ctx,
          kind,
          sx,
          sy,
          sim.tick,
          hash(sim.world.seed, x, y),
          sim.explored,
          camX,
          camY,
          compact,
          fade,
        ),
      });
    }
  }

  for (const house of viewHouses) {
    if (heroInside && inside?.id === house.id) continue;
    const hx = house.x * TILE - camX;
    const hy = house.y * TILE - camY;
    if (hx > worldViewW + 24 || hy > worldViewH + 28 || hx + house.w * TILE < -24 || hy + house.h * TILE < -32) continue;
    const south = house.y + house.h - 1;
    pieces.push({
      depth: south + 0.45,
      draw: () => drawHouseFront(ctx, sim, house, camX, camY),
    });
  }

  pieces.push({
    depth: hero.y + 0.3,
    draw: () => {
      const hx = hero.x * TILE - camX;
      const hy = hero.y * TILE - camY;
      const heroFlash = combatFlash(sim, "hero");
      const ox = heroFlash ? -2 : 0;
      drawHero(ctx, sim, hx + ox, hy);
      if (heroFlash) rect(ctx, hx + ox + 3, hy, 10, 14, "rgba(208, 64, 64, 0.4)");
    },
  });

  pieces.sort((a, b) => a.depth - b.depth);
  for (const piece of pieces) piece.draw();

  drawHeroFx(ctx, sim, hero.x * TILE - camX, hero.y * TILE - camY);
  const foe = combatFoe(sim);
  if (foe) {
    const foeActor = sim.monsters.find((entry) => entry.key === foe.key);
    const drawnFoe = foeActor ? monsterDrawPos(sim, foeActor) : foe;
    drawFoeFx(ctx, sim, drawnFoe.x * TILE - camX, drawnFoe.y * TILE - camY);
  }
  drawCombatLifeBars(ctx, sim, camX, camY);
  ctx.restore();
}

function combatFoe(sim: Sim): { x: number; y: number; key: string } | null {
  const key = sim.targetKey ?? sim.turn?.monsterKey;
  if (!key) return null;
  const actor = sim.monsters.find((entry) => entry.key === key);
  if (!actor) return null;
  return { x: actor.x, y: actor.y, key: actor.key };
}

function inBattle(sim: Sim): boolean {
  return sim.mode === "direct" || sim.mode === "turns";
}

function lifeFill(ratio: number, who: "hero" | "foe"): string {
  if (ratio <= 0.28) return "#d04040";
  if (ratio <= 0.55) return "#e0b040";
  return who === "hero" ? "#4caf62" : "#d06048";
}

function drawLifeBar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  hp: number,
  maxHp: number,
  who: "hero" | "foe",
): void {
  const width = 16;
  const inner = width - 2;
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const filled = hp <= 0 ? 0 : Math.max(1, Math.round(inner * ratio));
  const x = Math.round(cx - width / 2);
  const y = Math.round(top);
  rect(ctx, x, y, width, 4, "#1a120c");
  rect(ctx, x + 1, y + 1, inner, 2, "#2a1810");
  if (filled > 0) rect(ctx, x + 1, y + 1, filled, 2, lifeFill(ratio, who));
}

function drawCombatLifeBars(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  camX: number,
  camY: number,
): void {
  if (!inBattle(sim)) return;
  const hero = sim.save.hero;
  const heroFlash = combatFlash(sim, "hero");
  const pose = heroSprite(sim);
  const drawnHero = heroDrawPos(sim);
  const hx = drawnHero.x * TILE - camX + (heroFlash ? -2 : 0);
  const hy = drawnHero.y * TILE - camY;
  drawLifeBar(ctx, hx + 8, hy - 8 + pose.bob, hero.hp, hero.maxHp, "hero");

  const foe = combatFoe(sim);
  if (!foe) return;
  const actor = sim.monsters.find((entry) => entry.key === foe.key);
  if (!actor || !actor.alive) return;
  const def = getCatalog().monsterById.get(actor.defId);
  const foeFlash = combatFlash(sim, "foe", actor.key);
  const drawnFoe = monsterDrawPos(sim, actor);
  const fx = drawnFoe.x * TILE - camX + (foeFlash ? 2 : 0);
  const fy = drawnFoe.y * TILE - camY;
  drawLifeBar(ctx, fx + 8, fy - 6, actor.hp, Math.max(1, def?.hp ?? actor.hp), "foe");
}

function combatFlash(sim: Sim, who: "hero" | "foe", key?: string): boolean {
  const now = Date.now();
  if (who === "hero") {
    return sim.fx.some((entry) => entry.kind === "hurt" && now - entry.at < 280);
  }
  const foe = combatFoe(sim);
  if (!foe || (key && foe.key !== key)) return false;
  return sim.fx.some((entry) => (entry.kind === "hit" || entry.kind === "spell" || entry.kind === "poison") && now - entry.at < 280);
}

const FX_PAL: Record<string, string> = {
  k: "#1a120c",
  w: "#f4efe4",
  y: "#f0d878",
  g: "#e0b040",
  r: "#d04040",
  p: "#f0a0a8",
  e: "#3f9a58",
  l: "#8ee07a",
  b: "#6aa0e8",
  c: "#d7eef8",
  n: "#8a5a32",
  t: "#c4a060",
  v: "#b070e0",
  o: "#e07030",
  s: "#c5ced8",
  d: "#6d7684",
};

const FX_ICONS: Record<FxKind, string[]> = {
  hit: [
    "................",
    "..........kk....",
    ".........kyyk...",
    "........kyyyk...",
    ".......kyyyk....",
    "......kyyyk.....",
    "..k..kyyyk......",
    ".kykkyyyk.......",
    "..kyyyyk........",
    "...kyyk.........",
    "....kk..........",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  hurt: [
    "................",
    ".....kkkk.......",
    "....krrrrk......",
    "...krrwrrrk.....",
    "...krrrrrrk.....",
    "....krrrrk......",
    ".....krrk.......",
    "......kk........",
    "....k....k......",
    "...krk..krk.....",
    "....k....k......",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  spell: [
    "................",
    ".......vv.......",
    "......vccv......",
    ".....vcwwcv.....",
    "....vcwyywcv....",
    ".....vcwwcv.....",
    "......vccv......",
    ".......vv.......",
    "......v..v......",
    ".....v....v.....",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  poison: [
    "................",
    ".......kk.......",
    "......keeek.....",
    ".....keellek....",
    ".....kelwlek....",
    ".....keellek....",
    "......keeek.....",
    ".......kk.......",
    "......k..k......",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  loot: [
    "................",
    "....kkkkkkkk....",
    "...knnnnnnnnk...",
    "...knttttttnk...",
    "...knnnnnnnnk...",
    "...kkkkkkkkkk...",
    "...knnggggnnk...",
    "...knngyygnnk...",
    "...knnggggnnk...",
    "...knnnnnnnnk...",
    "....kkkkkkkk....",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  gold: [
    "................",
    "......kkkk......",
    ".....kgyygk.....",
    "....kgywwygk....",
    "....kgyyyygk....",
    ".....kgyygk.....",
    "......kkkk......",
    "....kkkkkkkk....",
    "...kgyyyyyygk...",
    "....kkkkkkkk....",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  heal: [
    "................",
    "......kkkk......",
    "......kwwk......",
    ".....kwwwwk.....",
    ".....keeeek.....",
    "....kellllek....",
    "....kelwwlek....",
    "....kellllek....",
    "....keeeeeek....",
    ".....kkkkkk.....",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  level: [
    "................",
    ".......kk.......",
    "......kyyk......",
    ".....kyyyyk.....",
    "..kkkyyyyyykkk..",
    "...kyyyyyyyyk...",
    "....kyyyyyyk....",
    "...kyyk..kyyk...",
    "..kyk......kyk..",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  quest: [
    "................",
    "...kkkkkkkkkk...",
    "..kwwwwwwwwwwk..",
    "..kwkkkkkkkkwk..",
    "..kwwwwwwwwwwk..",
    "..kwkkkkkkwwwk..",
    "..kwwwwwwwwwwk..",
    "..kwkkkkkkkkwk..",
    "..kwwwwwweewwk..",
    "..kwwwwwweeewk..",
    "...kkkkkkkkkk...",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  exp: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  retreat: [
    "................",
    "................",
    "..kkkk..........",
    ".kwwwwk.........",
    ".kw..wk.kkkk....",
    ".kwwwwkkwwwwk...",
    "..kkkk.kw..wk...",
    ".......kwwwwk...",
    "........kkkk....",
    ".....oooo.......",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  shop: [
    "................",
    "....kkkkkkkk....",
    "...kgyyyyyygk...",
    "...kgywwyyygk...",
    "...kgyyyyyygk...",
    "....kkkkkkkk....",
    "......kkkk......",
    ".....kgyygk.....",
    "....kgywwygk....",
    "....kgyyyygk....",
    ".....kgyygk.....",
    "......kkkk......",
    "................",
    "................",
    "................",
    "................",
  ],
};

const FX_SPARK: Record<FxKind, string[]> = {
  hit: ["#f0d878", "#f4efe4", "#e0b040"],
  hurt: ["#d04040", "#f0a0a8", "#8a2020"],
  spell: ["#b070e0", "#d7eef8", "#6aa0e8"],
  poison: ["#3f9a58", "#8ee07a", "#d8f0c8"],
  loot: ["#c4a060", "#8a5a32", "#f0d878"],
  gold: ["#e0b040", "#f0d878", "#fff1b0"],
  heal: ["#3f9a58", "#8ee07a", "#f4efe4"],
  level: ["#f0d878", "#fff1b0", "#e0b040"],
  quest: ["#f4efe4", "#c4a060", "#8ee07a"],
  retreat: ["#c4a060", "#8a8174", "#e07030"],
  exp: ["#f0d878", "#fff1b0", "#e0b040"],
  shop: ["#e0b040", "#f0d878", "#c4a060"],
};

function drawFloatingIcons(
  ctx: CanvasRenderingContext2D,
  live: Sim["fx"],
  hx: number,
  hy: number,
  now: number,
): void {
  live.forEach((entry, index) => {
    const age = (now - entry.at) / 1500;
    const rise = Math.round(age * 18);
    const x = Math.round(hx - 8 + (index - (live.length - 1) / 2) * 28);
    const y = Math.round(hy - 36 - rise - index * 3);
    const rows = FX_ICONS[entry.kind];
    if (age < 0.82) {
      for (let row = 0; row < rows.length; row++) {
        const line = rows[row]!;
        for (let col = 0; col < line.length; col++) {
          const color = FX_PAL[line[col]!];
          if (color) rect(ctx, x + col * 2, y + row * 2, 2, 2, color);
        }
      }
    }
    const sparks = FX_SPARK[entry.kind];
    for (let i = 0; i < 9; i++) {
      const spin = hash(entry.at, i, index);
      const px_ = x + 8 + Math.round(Math.cos((spin % 360) * 0.017 + age * 4) * (4 + age * 12));
      const py = y + 8 + Math.round(Math.sin((spin % 360) * 0.017 + age * 3) * (3 + age * 10) - age * 8);
      if (age > 0.9 && i % 2 === 0) continue;
      px(ctx, px_, py, sparks[i % sparks.length]!);
      if (i % 3 === 0) px(ctx, px_ + 1, py, sparks[(i + 1) % sparks.length]!);
    }
  });
}

function drawFloatingLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  tx: number,
  ty: number,
  fill: string,
): void {
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = Math.ceil(ctx.measureText(label).width) + 6;
  rect(ctx, tx - width / 2, ty - 6, width, 11, "rgba(18, 12, 8, 0.78)");
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#1a120c";
  ctx.fillStyle = fill;
  ctx.strokeText(label, tx, ty);
  ctx.fillText(label, tx, ty);
}

function drawHeroFx(ctx: CanvasRenderingContext2D, sim: Sim, hx: number, hy: number): void {
  const now = Date.now();
  const foeLive = Boolean(combatFoe(sim));
  const liveExp = sim.fx.filter((entry) => entry.kind === "exp" && now - entry.at < 1600);
  const live = sim.fx.filter((entry) => {
    if (entry.kind === "exp") return false;
    if (foeLive && (entry.kind === "hit" || entry.kind === "spell" || entry.kind === "poison")) return false;
    return now - entry.at < 1500;
  }).slice(-3);
  drawFloatingIcons(ctx, live, hx, hy, now);
  const combatLabels = sim.fx.filter((entry) => entry.label && entry.kind !== "exp" && now - entry.at < 1400 && (entry.kind === "hurt" || (!foeLive && (entry.kind === "hit" || entry.kind === "spell" || entry.kind === "poison"))));
  combatLabels.slice(-2).forEach((entry, index) => {
    if (!entry.label) return;
    const age = (now - entry.at) / 1400;
    const rise = Math.round(age * 16);
    drawFloatingLabel(ctx, entry.label, Math.round(hx - 10), Math.round(hy - 44 - rise - index * 12), entry.kind === "hurt" ? "#f0a0a8" : "#ffe28a");
  });
  liveExp.forEach((entry, index) => {
    if (!entry.label) return;
    const age = (now - entry.at) / 1600;
    const rise = Math.round(age * 16);
    drawFloatingLabel(ctx, entry.label, Math.round(hx + 8), Math.round(hy - 42 - rise - index * 12), "#ffe28a");
  });
}

function drawFoeFx(ctx: CanvasRenderingContext2D, sim: Sim, fx: number, fy: number): void {
  const now = Date.now();
  const live = sim.fx.filter((entry) => (entry.kind === "hit" || entry.kind === "spell" || entry.kind === "poison") && now - entry.at < 1500).slice(-3);
  drawFloatingIcons(ctx, live, fx, fy, now);
  live.filter((entry) => entry.label).slice(-2).forEach((entry, index) => {
    if (!entry.label) return;
    const age = (now - entry.at) / 1400;
    const rise = Math.round(age * 16);
    drawFloatingLabel(ctx, entry.label, Math.round(fx + 22), Math.round(fy - 58 - rise - index * 12), "#ffe28a");
  });
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: FogMap,
  hx: number,
  hy: number,
  monsters: Sim["monsters"],
): void {
  const scale = 2;
  const span = Math.floor(ctx.canvas.width / scale);
  const x0 = hx - Math.floor(span / 2);
  const y0 = hy - Math.floor(span / 2);
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < span; y++) {
    for (let x = 0; x < span; x++) {
      const wx = x0 + x;
      const wy = y0 + y;
      const tile = tileAt(world, wx, wy);
      let color = isExplored(explored, wx, wy) ? (BIOME_MINI[biomeAt(world, wx, wy)] ?? "#222") : FOG;
      if (isExplored(explored, wx, wy) && (tile === 7 || tile === 8 || tile === 9)) color = "#8a5a32";
      if (isExplored(explored, wx, wy) && tile === 6) color = "#b0aaa0";
      rect(ctx, x * scale, y * scale, scale, scale, color);
    }
  }
  ctx.fillStyle = "#e0b85a";
  for (const npc of wildNpcs(world)) {
    if (!isExplored(explored, npc.x, npc.y)) continue;
    const nx = npc.x - x0;
    const ny = npc.y - y0;
    if (nx < 0 || ny < 0 || nx >= span || ny >= span) continue;
    ctx.fillRect(nx * scale, ny * scale, 2, 2);
  }
  ctx.fillStyle = "#f0e2b0";
  for (const actor of monsters) {
    if (!actor.alive || !isExplored(explored, actor.x, actor.y)) continue;
    if (inVillage(world, actor.x, actor.y) || houseAt(world, actor.x, actor.y)) continue;
    const mx = actor.x - x0;
    const my = actor.y - y0;
    if (mx < 0 || my < 0 || mx >= span || my >= span) continue;
    ctx.fillRect(mx * scale, my * scale, 1, 1);
  }
  rect(ctx, (hx - x0) * scale - 1, (hy - y0) * scale - 1, 3, 3, "#d04040");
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
  const x0 = Math.floor(-originX / scale) - 1;
  const y0 = Math.floor(-originY / scale) - 1;
  const x1 = Math.ceil((canvas.width - originX) / scale) + 1;
  const y1 = Math.ceil((canvas.height - originY) / scale) + 1;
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
    }
  }
  const drawn = heroDrawPos(sim);
  const hx = originX + drawn.x * scale;
  const hy = originY + drawn.y * scale;
  rect(ctx, hx + 1, hy + 1, Math.max(3, scale - 2), Math.max(3, scale - 2), "#d04040");
}

const ICON_PAL: Record<string, string> = {
  k: "#1a120c",
  w: "#f4efe4",
  s: "#c5ced8",
  d: "#6d7684",
  g: "#e0b040",
  y: "#f0d878",
  b: "#6a4528",
  n: "#8a5a32",
  r: "#c44040",
  p: "#e07080",
  e: "#3f8a4a",
  l: "#7dca72",
  u: "#3a6ea8",
  c: "#7eb6cc",
  m: "#efe2b8",
  t: "#c4a060",
  v: "#7a4aa0",
  o: "#e07030",
  a: "#d8c8a0",
  h: "#2f6a48",
  i: "#3a3028",
};

function stamp(ctx: CanvasRenderingContext2D, rows: string[], scale: number, ox: number, oy: number): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const color = ICON_PAL[row[x]!];
      if (color) rect(ctx, ox + x * scale, oy + y * scale, scale, scale, color);
    }
  }
}

const MENU_ICONS: Record<string, string[]> = {
  stats: [
    "................",
    "....kk....kk....",
    "...krrk..krrk...",
    "..krprrkkrrprk..",
    "..krrrrrrrrrrk..",
    "..krrrrrrrrrrk..",
    "...krrrrrrrrk...",
    "....krrrrrrk....",
    ".....krrrrk.....",
    "......krrk......",
    ".......kk.......",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  log: [
    "................",
    "...kkkkkkkkkk...",
    "..kmmmmmmmmmmk..",
    "..kmbbbbbbbbmk..",
    "..kmmmmmmmmmmk..",
    "..kmbbbbbbmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmbbbbbbbbmk..",
    "..kmmmmmmmmmmk..",
    "..kmbbbbmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "...kkkkkkkkkk...",
    "................",
    "................",
    "................",
  ],
  inventory: [
    "................",
    "......kkkk......",
    ".....knnnnk.....",
    "...kkbbbbbbkk...",
    "..kbnnnnnnnnbk..",
    "..kbnnnggnnnbk..",
    "..kbbbbbbbbbbk..",
    "..kbnnnnnnnnbk..",
    "..kbnnnnnnnnbk..",
    "..kbnnnnnnnnbk..",
    "..kbbbbbbbbbbk..",
    "...kkkkkkkkkk...",
    "................",
    "................",
    "................",
    "................",
  ],
  map: [
    "................",
    "..kkkkkkkkkkkk..",
    "..kmmccccccmmk..",
    "..kmceeeeeecmk..",
    "..kmcellllecmk..",
    "..kmceelleecmk..",
    "..kmceelleecmk..",
    "..kmceeeeeecmk..",
    "..kmccttttccmk..",
    "..kmcccttcccmk..",
    "..kmmccccccmmk..",
    "..kkkkkkkkkkkk..",
    ".....kbbk.......",
    "......kk........",
    "................",
    "................",
  ],
  board: [
    "................",
    "....kkkkkkkk....",
    "...kgyyyyyygk...",
    "...kgyyyyyygk...",
    "..kkgyyyyyygkk..",
    ".kngkgyyyyygkgnk",
    ".kng.kgyyygk.gnk",
    "..kk..kgggk..kk.",
    ".......kgk......",
    ".......kgk......",
    "......kgggk.....",
    ".....kbbbbbk....",
    ".....kkkkkkk....",
    "................",
    "................",
    "................",
  ],
  quests: [
    "................",
    "..kk........kk..",
    ".kmmk......kmmk.",
    ".kmmkkkkkkkkmmk.",
    ".kmmmmmmmmmmmmk.",
    ".kmmbbbbbbbbmmk.",
    ".kmmmmmmmmmmmmk.",
    ".kmmbbbbbbmmmmk.",
    ".kmmmmmmrrmmmmk.",
    ".kmmmmmrrrrmmmk.",
    ".kmmmmmmrrmmmmk.",
    ".kmmkkkkkkkkmmk.",
    ".kmmk......kmmk.",
    "..kk........kk..",
    "................",
    "................",
  ],
  level: [
    "................",
    ".......kk.......",
    "......kyyk......",
    ".....kyyyyk.....",
    "....kyyyyyyk....",
    "...kyykkkkyyk...",
    "..kyyk....kyyk..",
    ".kyyk......kyyk.",
    "kyyk........kyyk",
    "kkk..........kkk",
    "................",
    "....kkkkkkkk....",
    "...kggggggggk...",
    "...kkkkkkkkkk...",
    "................",
    "................",
  ],
  attrs: [
    "................",
    ".......kk.......",
    "......kwwk......",
    ".....kwccwk.....",
    "....kwccccwk....",
    "...kwccuuccwk...",
    "..kwccuuuuccwk..",
    ".kwccuuuuuuccwk.",
    "..kwccuuuuccwk..",
    "...kwccuuccwk...",
    "....kwccccwk....",
    ".....kwccwk.....",
    "......kwwk......",
    ".......kk.......",
    "................",
    "................",
  ],
  minimap: [
    "................",
    "..kkkkkkkkkkkk..",
    "..keelleecccck..",
    "..keelleecccck..",
    "..kelllleeccck..",
    "..keellleeccck..",
    "..kttttttttttk..",
    "..keeeeteeeeek..",
    "..keeneeteeeek..",
    "..keeeeteeleek..",
    "..keeeetelllek..",
    "..kkkkkkkkkkkk..",
    "................",
    "................",
    "................",
    "................",
  ],
  battle: [
    "................",
    ".kk..........kk.",
    ".ksk........ksk.",
    "..ksk......ksk..",
    "...ksk....ksk...",
    "....ksk..ksk....",
    ".....kskksk.....",
    "......kssk......",
    ".....kskksk.....",
    "....ksk..ksk....",
    "...kbk....kbk...",
    "..kbk......kbk..",
    ".kgk........kgk.",
    ".kk..........kk.",
    "................",
    "................",
  ],
  close: [
    "................",
    "..kk........kk..",
    ".krrk......krrk.",
    ".krrrk....krrrk.",
    "..krrrk..krrrk..",
    "...krrrkkrrrk...",
    "....krrrrrrk....",
    ".....krrrrk.....",
    "....krrrrrrk....",
    "...krrrkkrrrk...",
    "..krrrk..krrrk..",
    ".krrrk....krrrk.",
    ".krrk......krrk.",
    "..kk........kk..",
    "................",
    "................",
  ],
  plus: [
    "................",
    "................",
    "................",
    "......kkkk......",
    "......kyyk......",
    "......kyyk......",
    "..kkkkkyykkkkk..",
    "..kyyyyyyyyyyk..",
    "..kyyyyyyyyyyk..",
    "..kkkkkyykkkkk..",
    "......kyyk......",
    "......kyyk......",
    "......kkkk......",
    "................",
    "................",
    "................",
  ],
  minus: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kyyyyyyyyyyk..",
    "..kyyyyyyyyyyk..",
    "..kkkkkkkkkkkk..",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
};

export function drawEmptySlot(ctx: CanvasRenderingContext2D): void {
  const size = ctx.canvas.width;
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, size, size, "#1a120c");
  rect(ctx, 2, 2, size - 4, size - 4, "#2a2018");
  rect(ctx, 4, 4, size - 8, size - 8, "#16110d");
}

export type MenuIconId = keyof typeof MENU_ICONS;

export function drawMenuIcon(ctx: CanvasRenderingContext2D, id: string): void {
  const size = ctx.canvas.width;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  const rows = MENU_ICONS[id];
  if (!rows) return;
  const scale = Math.max(1, Math.floor(size / 16));
  const ox = Math.floor((size - 16 * scale) / 2);
  const oy = Math.floor((size - 16 * scale) / 2);
  stamp(ctx, rows, scale, ox, oy);
}

const ITEM_SPRITES: Record<string, string[][]> = {
  weapon: [
    [
      "................",
      ".......kk.......",
      "......kswk......",
      "......kswk......",
      "......kswk......",
      "......kswk......",
      "......kswk......",
      "......kswk......",
      ".....kkkkkk.....",
      "....kttttttk....",
      "......kbbk......",
      "......kbbk......",
      "......kbbk......",
      ".......kk.......",
      "................",
      "................",
    ],
    [
      "................",
      "....kkkkk.......",
      "...kssssskk.....",
      "..ksswwsssbk....",
      "..kssssssbbk....",
      "...ksssskbbk....",
      "....kkkk.kbk....",
      ".........kbk....",
      ".........kbk....",
      ".........kbk....",
      ".........kbk....",
      ".........kbk....",
      ".........kbk....",
      "..........kk....",
      "................",
      "................",
    ],
    [
      "................",
      "......kkkk......",
      ".....kn..nk.....",
      "....kn....nk....",
      "...kn......nk...",
      "...kn..kk..nk...",
      "...kn.kbbk.nk...",
      "...kn..kk..nk...",
      "...kn......nk...",
      "....kn....nk....",
      ".....kn..nk.....",
      "......kkkk......",
      ".......aa.......",
      ".......aa.......",
      "................",
      "................",
    ],
    [
      "................",
      ".......kk.......",
      "......kvvk......",
      ".....kvwwvk.....",
      "......kvvk......",
      ".......kbk......",
      ".......kbk......",
      ".......kbk......",
      ".......kbk......",
      ".......kbk......",
      ".......kbk......",
      ".......kbk......",
      "......kbbbk.....",
      ".......kkk......",
      "................",
      "................",
    ],
  ],
  armor: [
    [
      "................",
      "....kk....kk....",
      "...kddk..kddk...",
      "..kddddkkddddk..",
      ".kddssddddssddk.",
      ".kddddddddddddk.",
      ".kdddkkkkkkdddk.",
      ".kddk......kddk.",
      "..kdk......kdk..",
      "..kdk......kdk..",
      "..kddkkkkkddk...",
      "...kdddddddk....",
      "....kkkkkkk.....",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      ".....kkkkkk.....",
      "....knnnnnnk....",
      "...knnnnnnnnk...",
      "..knnttnnttnnk..",
      "..knnnnnnnnnnk..",
      "..knnnkkkknnnk..",
      "..knnk....knnk..",
      "..knk......knk..",
      "..knk......knk..",
      "...knkkkkkknk...",
      "....knnnnnnk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      "......kkkk......",
      ".....kvvvvk.....",
      "....kvvvvvvk....",
      "...kvvwwwwvvk...",
      "...kvvvvvvvvk...",
      "...kvvvvvvvvk...",
      "...kvvvvvvvvk...",
      "...kvvvvvvvvk...",
      "....kvvvvvvk....",
      ".....kvvvvk.....",
      "......kvvk......",
      ".......kk.......",
      "................",
      "................",
      "................",
    ],
  ],
  potion: [
    [
      "................",
      "......kaak......",
      "......kaak......",
      ".....kwwwwk.....",
      ".....khhhhk.....",
      "....khllllhk....",
      "....khlwwlhk....",
      "....khllllhk....",
      "....khllllhk....",
      "....khhhhhhk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      "......kaak......",
      "......kaak......",
      ".....kwwwwk.....",
      ".....krrrrk.....",
      "....krpppprk....",
      "....krpwwprk....",
      "....krpppprk....",
      "....krpppprk....",
      "....krrrrrrk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      "......kaak......",
      "......kaak......",
      ".....kwwwwk.....",
      ".....kuuuuk.....",
      "....kuccccuk....",
      "....kucwwcuk....",
      "....kuccccuk....",
      "....kuccccuk....",
      "....kuuuuuuk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  ],
  poison: [
    [
      "................",
      "......kaak......",
      "......kaak......",
      ".....kwwwwk.....",
      ".....kvvvvk.....",
      "....kvwwwwvk....",
      "....kvwkkwvk....",
      "....kvwwwwvk....",
      "....kvvvvvvk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  ],
  scroll: [
    [
      "................",
      "....kkkkkkkk....",
      "...kmmmmmmmmk...",
      "...kmaaaaaamk...",
      "...kmmmmmmmmk...",
      "...kmbbbbbbmk...",
      "...kmmmmmmmmk...",
      "...kmbbbbbmmk...",
      "...kmmmmmmmmk...",
      "...kmbbbbmmmk...",
      "...kmmmmmmmmk...",
      "...kmmmmmmmmk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
  ],
  material: [
    [
      "................",
      "................",
      "......kkkk......",
      ".....kddddk.....",
      "....kddssddk....",
      "...kddssssddk...",
      "...kddssssddk...",
      "....kddddddk....",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      ".......kk.......",
      "......kellk.....",
      ".....keellek....",
      "....keelleek....",
      ".....kellek.....",
      "......kbk.......",
      "......kbk.......",
      ".....kbbbk......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  ],
  gold: [
    [
      "................",
      "................",
      "......kkkk......",
      ".....kgyygk.....",
      "....kgywwygk....",
      "....kgyyyygk....",
      ".....kgyygk.....",
      "......kkkk......",
      "....kkkkkkkk....",
      "...kgyyyyyygk...",
      "...kgywwyyygk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
      "................",
    ],
  ],
  trinket: [
    [
      "................",
      "......kkkk......",
      ".....kyyyyk.....",
      "....kyk..kyk....",
      "....kyk..kyk....",
      ".....kyyyyk.....",
      "......kggk......",
      ".....kgwwgk.....",
      "....kgwccwgk....",
      ".....kgwwgk.....",
      "......kggk......",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      ".......kk.......",
      "......kyyk......",
      ".....kyggyk.....",
      "....kygccgyk....",
      ".....kyggyk.....",
      "......kyyk......",
      "......kaak......",
      "......kaak......",
      ".......kk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  ],
};

export function drawItemIcon(ctx: CanvasRenderingContext2D, kind: string, id: number, rarity?: string): void {
  const size = ctx.canvas.width;
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, size, size, "#24180f");
  const variants = ITEM_SPRITES[kind] ?? ITEM_SPRITES.material!;
  const rows = variants[Math.abs(id) % variants.length]!;
  let minX = 16;
  let minY = 16;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "." || !ICON_PAL[row[x]!]) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const scale = Math.max(2, Math.floor((size - 4) / Math.max(bw, bh)));
  const ox = Math.floor((size - bw * scale) / 2) - minX * scale;
  const oy = Math.floor((size - bh * scale) / 2) - minY * scale;
  stamp(ctx, rows, scale, ox, oy);
  const border = rarity === "legendary" ? "#e0b040" : rarity === "epic" ? "#b070e0" : rarity === "rare" ? "#60a0e0" : "#6a5438";
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}
