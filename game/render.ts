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

function blit(ctx: CanvasRenderingContext2D, sx: number, sy: number, rows: string[], palette: Record<string, string>): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]!];
      if (color) px(ctx, sx + x, sy + y, color);
    }
  }
}

function drawGrass(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number, dark: string, mid: string, light: string): void {
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const n = hash(seed, wx, wy);
      const wave = hash(seed ^ 0x9e3779b9, Math.floor(wx / 6), Math.floor(wy / 5));
      const tone = (wave >>> 5) % 6;
      let color = mid;
      if (tone === 0) color = light;
      else if (tone === 1) color = dark;
      if ((n >>> 3) % 17 === 0) color = ((n >>> 2) & 1) ? light : dark;
      px(ctx, sx + px_, sy + py, color);
    }
  }
  const n = hash(seed, x, y);
  if (n % 4 === 0) {
    px(ctx, sx + 3, sy + 11, dark);
    px(ctx, sx + 4, sy + 9, light);
    px(ctx, sx + 5, sy + 12, dark);
    px(ctx, sx + 4, sy + 13, mid);
  }
  if (n % 5 === 0) {
    px(ctx, sx + 4, sy + 6, "#f0d24a");
    px(ctx, sx + 5, sy + 6, "#f4e28a");
    px(ctx, sx + 4, sy + 7, "#3d7a32");
  }
  if (n % 7 === 0) {
    px(ctx, sx + 11, sy + 10, "#e07090");
    px(ctx, sx + 12, sy + 10, "#f0a0b4");
    px(ctx, sx + 11, sy + 11, "#8a4060");
  }
  if (n % 9 === 0) {
    px(ctx, sx + 9, sy + 4, "#f4f0d8");
    px(ctx, sx + 10, sy + 4, "#efe6b0");
  }
}

function drawCobble(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  const n = hash(seed, x, y);
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const wx = x * TILE + px_;
      const wy = y * TILE + py;
      const grain = hash(seed, wx, wy);
      let color = grain % 6 === 0 ? "#9a7044" : grain % 5 === 0 ? "#6e4c2c" : "#846038";
      if ((wy + (grain % 3)) % 7 === 0) color = "#5c3e24";
      px(ctx, sx + px_, sy + py, color);
    }
  }
  if (n % 3 === 0) {
    rect(ctx, sx + 3, sy + 5, 4, 3, "#b7b1a6");
    px(ctx, sx + 4, sy + 5, "#e4dfd4");
  }
  if (n % 4 === 0) {
    rect(ctx, sx + 10, sy + 10, 3, 2, "#c8c2b6");
  }
}

function drawWater(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, x: number, y: number): void {
  for (let py = 0; py < TILE; py++) {
    const deep = py > 10 ? "#1d5270" : py > 5 ? "#2a6a8c" : "#3480a0";
    rect(ctx, sx, sy + py, TILE, 1, deep);
  }
  for (let i = 0; i < 4; i++) {
    const wave = (tick + x * 2 + y + i * 4) % 14;
    rect(ctx, sx + wave, sy + 3 + i * 3, 5, 1, i % 2 ? "#9fd0de" : "#1c4e68");
    px(ctx, sx + ((wave + 6) % 16), sy + 4 + i * 3, "#d7f2f6");
  }
}

function drawSand(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#d2b56a");
  const n = hash(seed, x, y);
  for (let i = 0; i < 8; i++) px(ctx, sx + ((n + i * 5) % 16), sy + ((n + i * 9) % 16), i % 2 ? "#e6d08a" : "#b8924a");
}

function drawSnow(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#e7e4dc");
  const n = hash(seed, x, y);
  for (let i = 0; i < 6; i++) px(ctx, sx + ((n + i * 6) % 16), sy + ((n + i * 4) % 16), "#ffffff");
  rect(ctx, sx, sy + 14, TILE, 2, "#cfcabe");
}

function drawSwamp(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  drawGrass(ctx, sx, sy, seed, x, y, "#2f4030", "#4a5c38", "#5d7348");
  rect(ctx, sx + 2, sy + 9, 7, 4, "#345048");
  px(ctx, sx + 4, sy + 10, "#6a8a78");
  if (hash(seed, x, y) % 2 === 0) {
    rect(ctx, sx + 6, sy + 3, 1, 8, "#2a3824");
    rect(ctx, sx + 10, sy + 5, 1, 7, "#31442c");
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  for (let py = 0; py < TILE; py++) {
    const plank = py % 4 === 0 ? "#6a4324" : py % 4 === 1 ? "#a06a38" : "#8c5830";
    rect(ctx, sx, sy + py, TILE, 1, plank);
  }
  rect(ctx, sx + 8, sy, 1, TILE, "#5a381c");
  px(ctx, sx + 3, sy + 2, "#c4894a");
  px(ctx, sx + 12, sy + 6, "#c4894a");
}

function drawWall(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  const n = hash(seed, x, y);
  for (let py = 0; py < TILE; py++) {
    for (let px_ = 0; px_ < TILE; px_++) {
      const row = Math.floor(py / 4);
      const shift = row % 2 ? 3 : 0;
      const local = (px_ + shift) % 6;
      let color = "#8d8678";
      if (py % 4 === 0 || local === 0) color = "#5c564c";
      else if ((px_ + py + n) % 7 === 0) color = "#a39b8c";
      else if ((px_ * 3 + py + n) % 5 === 0) color = "#746e62";
      px(ctx, sx + px_, sy + py, color);
    }
  }
}

const DOOR = [
  "................",
  "...##########...",
  "..##dddddddd##..",
  "..##dDddddDd##..",
  "..##dddddddd##..",
  "..##dd####dd##..",
  "..##dddddddd##..",
  "..##ddddkddd##..",
  "..##dddddddd##..",
  "..##dDddddDd##..",
  "..##dddddddd##..",
  "..##dddddddd##..",
  "..##dddddddd##..",
  "..############..",
  "................",
  "................",
];

const WINDOW = [
  "................",
  "..############..",
  "..#wwww#wwwww#..",
  "..#wWWw#wWWww#..",
  "..#wwww#wwwww#..",
  "..############..",
  "..#wwww#wwwww#..",
  "..#wwWw#wwWWw#..",
  "..############..",
  "..bbbbbbbbbbbb..",
  "..bffb.bb.bffb..",
  "...ff......ff...",
  "................",
  "................",
  "................",
  "................",
];

const BARREL = [
  "................",
  "....######......",
  "...#oooooo#.....",
  "..#oOOooOOo#....",
  "..#oooooooo#....",
  "..#hhhhhhhh#....",
  "..#oOOooOOo#....",
  "..#oooooooo#....",
  "..#hhhhhhhh#....",
  "..#oOOooOOo#....",
  "...#oooooo#.....",
  "....######......",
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
  w: "#6aa0c4",
  W: "#d7eef8",
  b: "#5a3a22",
  f: "#d06088",
  o: "#8a5a30",
  O: "#b07a42",
  h: "#d8c48a",
  p: "#8a5a32",
  P: "#5a3a22",
  r: "#6a4528",
};

function drawDoor(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  drawWall(ctx, sx, sy, seed, x, y);
  blit(ctx, sx, sy, DOOR, PAL);
}

function drawWindow(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, WINDOW, PAL);
}

function drawBarrel(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, BARREL, PAL);
}

function drawFence(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  blit(ctx, sx, sy, FENCE_H, PAL);
}

function drawWell(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  rect(ctx, sx + 3, sy + 7, 10, 7, "#6d675c");
  rect(ctx, sx + 4, sy + 8, 8, 5, "#2a4a62");
  px(ctx, sx + 6, sy + 9, "#7eb6cc");
  rect(ctx, sx + 3, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 11, sy + 2, 2, 6, "#6a4528");
  rect(ctx, sx + 2, sy + 1, 12, 2, "#8a5a32");
  rect(ctx, sx + 2, sy + 13, 12, 1, "#4a453c");
}

function drawRoof(ctx: CanvasRenderingContext2D, house: House, camX: number, camY: number): void {
  const x0 = house.x * TILE - camX - 4;
  const y0 = house.y * TILE - camY - 10;
  const w = house.w * TILE + 8;
  const h = (house.h - 1) * TILE + 8;
  const thatch = house.style % 2 === 0;
  const base = thatch ? "#c9a24a" : house.style === 1 ? "#b85a3a" : "#8a6238";
  const dark = thatch ? "#8a6828" : house.style === 1 ? "#7a3424" : "#5a3c22";
  const light = thatch ? "#e6cc78" : house.style === 1 ? "#d47852" : "#b88850";
  const edge = thatch ? "#6a4e1c" : "#3e2418";
  rect(ctx, x0 + 3, y0 + h - 1, w, 4, "rgba(20,12,8,0.38)");
  for (let py = 0; py < h; py++) {
    const inset = py < 8 ? 8 - py : 0;
    for (let px_ = inset; px_ < w - inset; px_++) {
      const border = px_ === inset || px_ === w - inset - 1 || py === 0 || py === h - 1;
      const row = thatch ? py % 3 === 0 : py % 4 === 0;
      const grain = thatch ? (px_ + py) % 4 === 0 : px_ % 5 === 0;
      let color = base;
      if (border) color = edge;
      else if (row) color = dark;
      else if (grain) color = light;
      px(ctx, x0 + px_, y0 + py, color);
    }
  }
  if (thatch) {
    for (let px_ = 2; px_ < w - 2; px_ += 2) {
      const hang = 1 + ((px_ + house.id) % 3);
      rect(ctx, x0 + px_, y0 + h - 1, 1, hang, px_ % 4 === 0 ? light : dark);
    }
  }
  rect(ctx, x0 + Math.floor(w / 2) - 1, y0 + 1, 2, h - 2, edge);
  rect(ctx, x0 + w - 13, y0 + 2, 5, 10, "#6d675c");
  rect(ctx, x0 + w - 14, y0 + 1, 7, 2, "#3e3830");
  px(ctx, x0 + w - 11, y0 + 5, "#c4b8a4");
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

const OAK = [
  "................",
  ".....ggGGgg.....",
  "...ggGggggGGg...",
  "..gGgghhggggGg..",
  ".gGgghgggggggGg.",
  ".ggggggGGgggggg.",
  "..gGggggggggGg..",
  "...ggGggggGgg...",
  ".....ggTTgg.....",
  "......tTTt......",
  "......tTTt......",
  "......tTTt......",
  ".....ttTTtt.....",
  "................",
];

const PINE = [
  ".......G........",
  "......gGg.......",
  ".....ggGgg......",
  "....gGgggGg.....",
  ".....ggGgg......",
  "....gGgggGg.....",
  "...ggGggggGgg...",
  "....gGgggGg.....",
  "...gGgggggGg....",
  "..ggGggggggGgg..",
  "......tTt.......",
  "......tTt.......",
  ".....ttTtt......",
  "................",
];

const BIRCH = [
  "................",
  ".....yyyyyy.....",
  "...yyYYyyyyYy...",
  "..yYyyyyyyyyYy..",
  "...yyyyYYyyyy...",
  ".....yyTyy......",
  "......T.T.......",
  "......TTT.......",
  "......T.T.......",
  "......TTT.......",
  "......T.T.......",
  ".....TT.TT......",
  "................",
  "................",
];

const WILLOW = [
  "................",
  "....gggggggg....",
  "...gGggggggGg...",
  "..gGgghhhhggGg..",
  ".g.gGggggggGg.g.",
  ".g..gGggggGg..g.",
  ".G...ggTTgg...G.",
  ".g....tTTt....g.",
  ".G....tTTt....G.",
  ".g....tTTt....g.",
  "......tTTt......",
  ".....ttTTtt.....",
  "................",
  "................",
];

const TREE_PAL = {
  g: "#2f8a38",
  G: "#1d5a28",
  h: "#6dcc62",
  t: "#6a4528",
  T: "#3e2818",
  y: "#8fbf4a",
  Y: "#d4ee78",
};

function tileVisible(explored: Uint8Array, camX: number, camY: number, px: number, py: number): boolean {
  const tx = Math.floor((px + camX) / TILE);
  const ty = Math.floor((py + camY) / TILE);
  return isExplored(explored, tx, ty);
}

function plotClipped(
  ctx: CanvasRenderingContext2D,
  explored: Uint8Array,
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
  explored: Uint8Array,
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
  explored: Uint8Array,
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
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const nx = x / rx;
      const ny = y / ry;
      const edge = nx * nx + ny * ny;
      if (edge > 1) continue;
      const n = hash(seed, cx + x, cy + y);
      let color = mid;
      if (edge > 0.72) color = dark;
      else if (ny > 0.35) color = dark;
      else if (ny < -0.25 && nx < 0.15 && n % 3 !== 0) color = light;
      else if (n % 6 === 0) color = dark;
      else if (n % 8 === 0) color = light;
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
  explored: Uint8Array,
  camX: number,
  camY: number,
  compact: boolean,
): void {
  const sway = ((tick >> 4) + seed) % 3 - 1;
  const cx = sx + 8 + sway;
  const s = compact ? 0.62 : 1;
  const r = (n: number) => Math.max(4, Math.round(n * s));
  if (kind === 1) {
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(20), r(12), r(9), "#1a4a24", "#2f7a38", "#5aaa52", seed);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(11), r(16), r(10), "#184820", "#2a7034", "#4e9a48", seed + 3);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(2), r(20), r(11), "#143c1c", "#266830", "#468c42", seed + 7);
    return;
  }
  if (kind === 2) {
    canopyBlob(ctx, explored, camX, camY, cx - r(6), sy - r(16), r(13), r(11), "#6a9a38", "#b5d45a", "#e4f08a", seed);
    canopyBlob(ctx, explored, camX, camY, cx + r(8), sy - r(14), r(12), r(10), "#5e8e32", "#a8cc52", "#d8ea78", seed + 2);
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(24), r(11), r(9), "#78a840", "#c4de68", "#f0f6a4", seed + 5);
    return;
  }
  if (kind === 3) {
    canopyBlob(ctx, explored, camX, camY, cx, sy - r(16), r(24), r(13), "#1f5a30", "#3d8a42", "#6cbc62", seed);
    const reach = r(20);
    for (let i = -reach; i <= reach; i += 3) {
      const hang = 6 + (hash(seed, i, 2) % 8);
      for (let y = 0; y < hang; y++) {
        plotClipped(ctx, explored, camX, camY, cx + i, sy - 8 + y, y % 2 ? "#2f7a38" : "#245e30");
      }
    }
    return;
  }
  canopyBlob(ctx, explored, camX, camY, cx - r(9), sy - r(13), r(16), r(12), "#1d5a28", "#2f8a38", "#6dcc62", seed);
  canopyBlob(ctx, explored, camX, camY, cx + r(10), sy - r(12), r(15), r(11), "#1a5224", "#348e3c", "#62c058", seed + 4);
  canopyBlob(ctx, explored, camX, camY, cx, sy - r(22), r(17), r(12), "#174820", "#2a7a34", "#78d46c", seed + 8);
}

function drawTreeTrunk(
  ctx: CanvasRenderingContext2D,
  kind: number,
  sx: number,
  sy: number,
  explored: Uint8Array,
  camX: number,
  camY: number,
): void {
  const bark = kind === 2 ? "#efe6d6" : "#7a5230";
  const shade = kind === 2 ? "#c4b49e" : "#3e2818";
  const light = kind === 2 ? "#fffaf0" : "#a87440";
  fillClipped(ctx, explored, camX, camY, sx - 1, sy + 12, 18, 4, "rgba(16, 28, 12, 0.32)");
  fillClipped(ctx, explored, camX, camY, sx + 5, sy - 2, 6, 16, bark);
  fillClipped(ctx, explored, camX, camY, sx + 5, sy - 2, 2, 16, shade);
  fillClipped(ctx, explored, camX, camY, sx + 9, sy, 1, 12, light);
  fillClipped(ctx, explored, camX, camY, sx + 2, sy + 12, 4, 2, shade);
  fillClipped(ctx, explored, camX, camY, sx + 10, sy + 12, 4, 2, shade);
  if (kind === 2) {
    plotClipped(ctx, explored, camX, camY, sx + 8, sy + 3, "#3a342c");
    plotClipped(ctx, explored, camX, camY, sx + 7, sy + 8, "#3a342c");
  } else {
    plotClipped(ctx, explored, camX, camY, sx + 7, sy + 4, shade);
    plotClipped(ctx, explored, camX, camY, sx + 8, sy + 9, shade);
  }
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: Uint8Array,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  const tile = tileAt(world, x, y);
  if (tile === 5 || tile === 6 || tile === 7 || tile === 8 || tile === 9) return;
  const n = hash(world.seed, x, y);
  if (n % 11 === 0) {
    rect(ctx, sx + 3, sy + 10, 5, 3, "#6d675c");
    rect(ctx, sx + 4, sy + 9, 3, 2, "#8d8678");
    px(ctx, sx + 5, sy + 10, "#c4b8a4");
  } else if (n % 13 === 0) {
    rect(ctx, sx + 9, sy + 8, 4, 5, "#6a4528");
    rect(ctx, sx + 9, sy + 8, 4, 1, "#c4a060");
    px(ctx, sx + 11, sy + 10, "#3e2818");
  } else if (n % 17 === 0 && tile !== 1) {
    rect(ctx, sx + 6, sy + 7, 5, 4, "#3d7a38");
    rect(ctx, sx + 7, sy + 6, 3, 2, "#6aaa52");
    rect(ctx, sx + 8, sy + 11, 1, 3, "#5a3a22");
  }
  const shore = tileAt(world, x + 1, y) === 5 || tileAt(world, x - 1, y) === 5 || tileAt(world, x, y + 1) === 5 || tileAt(world, x, y - 1) === 5;
  if (shore && isExplored(explored, x, y)) {
    px(ctx, sx + 2, sy + 12, "#d8c48a");
    rect(ctx, sx + 12, sy + 8, 1, 6, "#3d6a38");
    px(ctx, sx + 12, sy + 7, "#8fbf4a");
  }
}

function drawDock(
  ctx: CanvasRenderingContext2D,
  world: WorldMap,
  explored: Uint8Array,
  x: number,
  y: number,
  sx: number,
  sy: number,
): void {
  if (tileAt(world, x, y) !== 5 || !isExplored(explored, x, y)) return;
  const land = tileAt(world, x, y - 1) !== 5 && isExplored(explored, x, y - 1);
  if (!land || hash(world.seed, x, y) % 9 !== 0) return;
  rect(ctx, sx + 2, sy + 1, 12, 10, "#8a5a32");
  rect(ctx, sx + 2, sy + 1, 12, 1, "#c4a060");
  rect(ctx, sx + 2, sy + 5, 12, 1, "#5a3a22");
  rect(ctx, sx + 2, sy + 9, 12, 1, "#5a3a22");
  rect(ctx, sx + 3, sy + 10, 2, 4, "#5a3a22");
  rect(ctx, sx + 11, sy + 10, 2, 4, "#5a3a22");
}

const HERO = [
  "................",
  ".....hhhhhh.....",
  "....hhHHHHhh....",
  "....hssssssh....",
  "....hseseesh....",
  "....hssssssh....",
  ".....sSSSSs.....",
  "....rrBBBBrr....",
  "...r.BBBBB.r....",
  ".....BBBBBB.....",
  ".....BBccBB.w...",
  ".....BB..BB.W...",
  ".....bb..bb.w...",
  ".....bb..bb.....",
  "....bbb..bbb....",
  "................",
];

const HERO_PAL = {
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

function drawHero(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  blit(ctx, x, y - 2, HERO, HERO_PAL);
}

function drawMonster(ctx: CanvasRenderingContext2D, x: number, y: number, elite: boolean, magic: boolean): void {
  if (magic) {
    rect(ctx, x + 4, y, 8, 7, "#5a4880");
    rect(ctx, x + 5, y + 7, 6, 7, "#3a3058");
    px(ctx, x + 6, y + 2, "#f0e2b0");
    px(ctx, x + 9, y + 2, "#f0e2b0");
    return;
  }
  const body = elite ? "#8a4034" : "#3f6a38";
  rect(ctx, x + 2, y + 6, 10, 6, body);
  rect(ctx, x + 9, y + 3, 5, 5, body);
  px(ctx, x + 12, y + 5, "#f4e6b8");
  rect(ctx, x + 3, y + 12, 2, 2, "#1a120c");
  rect(ctx, x + 8, y + 12, 2, 2, "#1a120c");
}

function groundTone(tile: number): string {
  if (tile === 5) return "#2a6a8c";
  if (tile === 6) return "#846038";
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
  explored: Uint8Array,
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
      const jag = 1 + (hash(world.seed + 3, x + i, y + dx - dy) % 3);
      for (let d = 0; d < jag; d++) {
        if (hash(world.seed, x + i + d, y + dx) % 7 === 0) continue;
        const px_ = dx === 0 ? sx + i : sx + ex - dx * d;
        const py_ = dy === 0 ? sy + i : sy + ey - dy * d;
        px(ctx, px_, py_, tone);
      }
    }
    if (here !== 5 && other === 5) {
      for (let i = 1; i < TILE; i += 3) {
        const px_ = dx === 0 ? sx + i : sx + ex;
        const py_ = dy === 0 ? sy + i : sy + ey;
        px(ctx, px_, py_, "#d7efe4");
      }
    }
  }
  if (here === 0 || here === 1 || here === 10) {
    const n = hash(world.seed, x, y);
    if (n % 4 === 0) {
      px(ctx, sx + (n % 12), sy + 15, "#3f7a32");
      px(ctx, sx + (n % 12) + 1, sy + 14, "#6aaa42");
      px(ctx, sx + ((n >> 3) % 12), sy - 1, "#4e8a38");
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
  if (tile === 5) drawWater(ctx, sx, sy, tick, x, y);
  else if (tile === 6) drawCobble(ctx, sx, sy, world.seed, x, y);
  else if (tile === 3) drawSand(ctx, sx, sy, world.seed, x, y);
  else if (tile === 4) drawSnow(ctx, sx, sy, world.seed, x, y);
  else if (tile === 2) drawSwamp(ctx, sx, sy, world.seed, x, y);
  else if (tile === 8 || tile === 9) drawFloor(ctx, sx, sy);
  else if (tile === 7) drawGrass(ctx, sx, sy, world.seed, x, y, "#3d6a30", "#5f9440", "#7cb356");
  else if (tile === 1) drawGrass(ctx, sx, sy, world.seed, x, y, "#2a4e2c", "#3d6e38", "#528a48");
  else if (tile === 10) drawGrass(ctx, sx, sy, world.seed, x, y, "#4e8a34", "#6aaa42", "#86c45a");
  else drawGrass(ctx, sx, sy, world.seed, x, y, "#457a32", "#62a03e", "#7cbc52");
}

export function drawWorld(ctx: CanvasRenderingContext2D, sim: Sim, viewW: number, viewH: number): void {
  const hero = sim.save.hero;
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
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      if (!isExplored(sim.explored, x, y)) {
        rect(ctx, sx, sy, TILE, TILE, FOG);
        continue;
      }
      drawGround(ctx, sim.world, tileAt(sim.world, x, y), sx, sy, x, y, sim.tick);
      blendGroundEdges(ctx, sim.world, sim.explored, x, y, sx, sy);
      drawDock(ctx, sim.world, sim.explored, x, y, sx, sy);
      drawProp(ctx, sim.world, sim.explored, x, y, sx, sy);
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
        if (house && (heroInside && inside?.id === house.id) && y === house.y + house.h - 1 && x !== house.doorX && (x === house.x + 1 || x === house.x + house.w - 2)) {
          drawWindow(ctx, sx, sy);
        }
      } else if (tile === 9 && heroInside) {
        drawDoor(ctx, sx, sy, sim.world.seed, x, y);
      }
      if (tile === 10 && (y === 46 || y === 49) && x !== 48 && x > 40 && x < 56) drawFence(ctx, sx, sy);
      if (tile === 6 && (x === 43 || x === 53) && (y === 45 || y === 50)) drawBarrel(ctx, sx, sy);
      if (x === 48 && y === 47) drawWell(ctx, sx, sy);
    }
  }

  const treeX0 = x0 - 2;
  const treeY0 = y0 - 3;
  const treeX1 = x1 + 2;
  const treeY1 = y1 + 2;
  for (let y = treeY0; y <= treeY1; y++) {
    for (let x = treeX0; x <= treeX1; x++) {
      if (!hasTree(sim.world, x, y)) continue;
      if (!isExplored(sim.explored, x, y)) continue;
      drawTreeTrunk(ctx, treeKind(sim.world.seed, x, y), x * TILE - camX, y * TILE - camY, sim.explored, camX, camY);
    }
  }

  for (const house of sim.world.houses) {
    if (heroInside && inside?.id === house.id) continue;
    const hx = house.x * TILE - camX;
    const hy = house.y * TILE - camY;
    if (hx > worldViewW + 20 || hy > worldViewH + 24 || hx + house.w * TILE < -20 || hy + house.h * TILE < -28) continue;
    const south = house.y + house.h - 1;
    for (let x = house.x; x < house.x + house.w; x++) {
      if (!isExplored(sim.explored, x, south)) continue;
      const sx = x * TILE - camX;
      const sy = south * TILE - camY;
      if (tileAt(sim.world, x, south) === 9) drawDoor(ctx, sx, sy, sim.world.seed, x, south);
      else {
        drawWall(ctx, sx, sy, sim.world.seed, x, south);
        if (x === house.x + 1 || x === house.x + house.w - 2) drawWindow(ctx, sx, sy);
      }
    }
    drawRoof(ctx, house, camX, camY);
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
  for (let y = treeY0; y <= treeY1; y++) {
    for (let x = treeX0; x <= treeX1; x++) {
      if (!hasTree(sim.world, x, y)) continue;
      if (!isExplored(sim.explored, x, y)) continue;
      drawTreeCanopy(
        ctx,
        treeKind(sim.world.seed, x, y),
        x * TILE - camX,
        y * TILE - camY,
        sim.tick,
        hash(sim.world.seed, x, y),
        sim.explored,
        camX,
        camY,
        tileAt(sim.world, x, y) === 10,
      );
    }
  }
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
    }
  }
  const hx = originX + sim.save.hero.x * scale;
  const hy = originY + sim.save.hero.y * scale;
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
  const scale = Math.max(1, Math.floor((size - 4) / 16));
  const ox = Math.floor((size - 16 * scale) / 2);
  const oy = Math.floor((size - 16 * scale) / 2);
  stamp(ctx, rows, scale, ox, oy);
  const border = rarity === "legendary" ? "#e0b040" : rarity === "epic" ? "#b070e0" : rarity === "rare" ? "#60a0e0" : "#6a5438";
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}
