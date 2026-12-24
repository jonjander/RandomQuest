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
  rect(ctx, sx, sy, TILE, TILE, mid);
  const n = hash(seed, x, y);
  for (let i = 0; i < 10; i++) {
    const ox = (n + i * 7) % 15;
    const oy = (n + i * 11) % 15;
    px(ctx, sx + ox, sy + oy, i % 2 ? light : dark);
    if (i % 3 === 0) px(ctx, sx + ox, sy + ((oy + 1) % 16), dark);
  }
  if (n % 5 === 0) {
    px(ctx, sx + 4, sy + 6, "#f0d24a");
    px(ctx, sx + 5, sy + 6, "#f4e28a");
    px(ctx, sx + 4, sy + 7, "#3d7a32");
  }
  if (n % 7 === 0) {
    px(ctx, sx + 11, sy + 10, "#e07090");
    px(ctx, sx + 12, sy + 10, "#f0a0b4");
  }
}

function drawCobble(ctx: CanvasRenderingContext2D, sx: number, sy: number, seed: number, x: number, y: number): void {
  const n = hash(seed, x, y);
  rect(ctx, sx, sy, TILE, TILE, "#7a756c");
  const stones = [
    [1, 1, 5, 4], [7, 0, 4, 5], [12, 2, 4, 4],
    [0, 6, 4, 4], [5, 6, 6, 4], [11, 7, 5, 4],
    [2, 11, 5, 4], [8, 11, 4, 5], [13, 12, 3, 4],
  ];
  for (let i = 0; i < stones.length; i++) {
    const [ox, oy, w, h] = stones[i]!;
    const shade = (n + i * 3) % 4;
    const color = shade === 0 ? "#d2cdc3" : shade === 1 ? "#bdb7ac" : shade === 2 ? "#a39d92" : "#c8c2b6";
    rect(ctx, sx + ((ox + (n % 2)) % 13), sy + oy, w, h, color);
    px(ctx, sx + ((ox + 1) % 15), sy + oy, "#efeae2");
  }
}

function drawWater(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, x: number, y: number): void {
  rect(ctx, sx, sy, TILE, TILE, "#2c6a88");
  for (let i = 0; i < 4; i++) {
    const wave = (tick + x * 2 + y + i * 4) % 12;
    rect(ctx, sx + wave, sy + 3 + i * 3, 4, 1, i % 2 ? "#7eb6cc" : "#24586e");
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
  const x0 = house.x * TILE - camX - 3;
  const y0 = house.y * TILE - camY - 8;
  const w = house.w * TILE + 6;
  const h = (house.h - 1) * TILE + 6;
  const plank = house.style % 2 === 0 ? "#d2a04a" : "#c08a3a";
  const dark = "#7a5420";
  const edge = "#4a3014";
  rect(ctx, x0 + 2, y0 + h - 1, w, 3, "rgba(20,12,8,0.35)");
  for (let py = 0; py < h; py++) {
    const inset = py < 6 ? 6 - py : 0;
    for (let px_ = inset; px_ < w - inset; px_++) {
      const border = px_ === inset || px_ === w - inset - 1 || py === 0 || py === h - 1;
      const grain = px_ % 3 === 0;
      const color = border ? edge : grain ? dark : py % 5 === 0 ? "#e0b45a" : plank;
      px(ctx, x0 + px_, y0 + py, color);
    }
  }
  rect(ctx, x0 + w / 2 - 1, y0 + 1, 2, h - 2, "#6a4018");
  rect(ctx, x0 + w - 12, y0 + 2, 5, 9, "#6d675c");
  rect(ctx, x0 + w - 13, y0 + 1, 7, 2, "#3e3830");
  px(ctx, x0 + w - 10, y0 + 4, "#8d8678");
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

function drawTree(ctx: CanvasRenderingContext2D, kind: number, sx: number, sy: number): void {
  const sprite = kind === 1 ? PINE : kind === 2 ? BIRCH : kind === 3 ? WILLOW : OAK;
  const palette = kind === 2 ? { ...TREE_PAL, T: "#f4efe4", t: "#c8bba8" } : TREE_PAL;
  blit(ctx, sx, sy - 2, sprite, palette);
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
    "...kkkkkkkkkk...",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmyymmmmk..",
    "..kmmmmyymmmmk..",
    "..kmmmmyymmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmyymmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "...kkkkkkkkkk...",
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
