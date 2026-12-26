type Ctx = CanvasRenderingContext2D;

const INK = "#3a2416";

export type MobLook = {
  name: string;
  elite?: boolean;
  magic?: boolean;
  poison?: boolean;
};

const CORES = [
  "werewolf",
  "skeleton",
  "scorpion",
  "goblin",
  "spider",
  "spirit",
  "wraith",
  "harpy",
  "golem",
  "grouse",
  "lizard",
  "bandit",
  "slime",
  "snake",
  "whelp",
  "wolf",
  "bear",
  "troll",
  "crow",
  "wasp",
] as const;

type Core = (typeof CORES)[number];

type Palette = {
  fill: string;
  shade: string;
  light: string;
  accent: string;
  eye: string;
};

function hasWord(name: string, word: string): boolean {
  return name.toLowerCase().includes(word);
}

function coreOf(name: string): Core {
  const lower = name.toLowerCase();
  return CORES.find((core) => lower.includes(core)) ?? "wolf";
}

function ink(ctx: Ctx, width = 1.55): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function fillStroke(ctx: Ctx, fill: string, width = 1.55): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, width);
  ctx.stroke();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function eyes(ctx: Ctx, lx: number, ly: number, rx: number, ry: number, color: string, size = 1.15): void {
  ctx.fillStyle = "#f7efd8";
  ellipse(ctx, lx, ly, size + 0.35, size + 0.2);
  ctx.fill();
  ellipse(ctx, rx, ry, size + 0.35, size + 0.2);
  ctx.fill();
  ctx.fillStyle = color;
  ellipse(ctx, lx + 0.15, ly + 0.1, size * 0.55, size * 0.7);
  ctx.fill();
  ellipse(ctx, rx + 0.15, ry + 0.1, size * 0.55, size * 0.7);
  ctx.fill();
}

function paletteFor(core: Core, name: string, elite: boolean, magic: boolean, poison: boolean): Palette {
  const frost = hasWord(name, "frost") || hasWord(name, "tundra");
  const sand = hasWord(name, "sand") || hasWord(name, "desert") || hasWord(name, "scorched");
  const marsh = hasWord(name, "marsh") || hasWord(name, "swamp");
  const night = hasWord(name, "night") || hasWord(name, "shade") || hasWord(name, "silent");
  const mountain = hasWord(name, "mountain");
  const old = hasWord(name, "old");

  let pal: Palette;
  if (core === "wolf") pal = { fill: "#8a6a48", shade: "#5a4030", light: "#c4a078", accent: "#d8c4a0", eye: "#2a1810" };
  else if (core === "goblin") pal = { fill: "#6a9a48", shade: "#3d642c", light: "#9ccc6a", accent: "#c45a38", eye: "#1a120c" };
  else if (core === "skeleton") pal = { fill: "#e6dcc4", shade: "#b8aa8c", light: "#f6f0de", accent: "#8a7a5c", eye: "#3a2416" };
  else if (core === "spider") pal = { fill: "#4a3428", shade: "#2a1c16", light: "#7a5840", accent: "#c45040", eye: "#f0d878" };
  else if (core === "snake") pal = { fill: "#4f8a42", shade: "#2f5a2c", light: "#86c46a", accent: "#d8c45a", eye: "#1a120c" };
  else if (core === "bear") pal = { fill: "#6a4a32", shade: "#3f2a1c", light: "#9a7050", accent: "#d8b090", eye: "#1a120c" };
  else if (core === "bandit") pal = { fill: "#6a4038", shade: "#3f241e", light: "#c4a078", accent: "#3d4a6a", eye: "#1a120c" };
  else if (core === "spirit") pal = { fill: "#c8d8f0", shade: "#7a90b8", light: "#eef4fc", accent: "#f0e2b0", eye: "#3a58a0" };
  else if (core === "troll") pal = { fill: "#6a7a48", shade: "#3f4a2c", light: "#9aaa68", accent: "#8a5a32", eye: "#f0d878" };
  else if (core === "lizard") pal = { fill: "#3f8a58", shade: "#245838", light: "#78c484", accent: "#d8a040", eye: "#1a120c" };
  else if (core === "crow") pal = { fill: "#3a3a48", shade: "#1e1e28", light: "#6a6a7c", accent: "#c4a060", eye: "#f0d878" };
  else if (core === "slime") pal = { fill: "#4cba68", shade: "#2d7a42", light: "#9ee0a8", accent: "#d8f0c8", eye: "#1a3a22" };
  else if (core === "wasp") pal = { fill: "#e0b040", shade: "#8a6420", light: "#f4d878", accent: "#2a2218", eye: "#1a120c" };
  else if (core === "werewolf") pal = { fill: "#5a4638", shade: "#32241c", light: "#8a6a52", accent: "#c45040", eye: "#f0d878" };
  else if (core === "harpy") pal = { fill: "#c47858", shade: "#7a4030", light: "#e8b090", accent: "#6a4a78", eye: "#1a120c" };
  else if (core === "golem") pal = { fill: "#8a8478", shade: "#5a564c", light: "#c4beb0", accent: "#6a8a58", eye: "#7ad0e8" };
  else if (core === "wraith") pal = { fill: "#4a3a68", shade: "#2a2040", light: "#7a68a0", accent: "#c8b0e8", eye: "#f0e2b0" };
  else if (core === "grouse") pal = { fill: "#a07048", shade: "#6a4428", light: "#d0a070", accent: "#c45040", eye: "#1a120c" };
  else if (core === "scorpion") pal = { fill: "#c47838", shade: "#7a441c", light: "#e8a860", accent: "#3a2416", eye: "#1a120c" };
  else pal = { fill: "#c45040", shade: "#7a2820", light: "#e88868", accent: "#f0d878", eye: "#1a120c" };

  if (frost) pal = { ...pal, fill: mix(pal.fill, "#c5d8e8", 0.45), shade: mix(pal.shade, "#6a8498", 0.4), light: mix(pal.light, "#eef6fa", 0.4) };
  if (sand) pal = { ...pal, fill: mix(pal.fill, "#d2b06a", 0.4), shade: mix(pal.shade, "#8a6a38", 0.35), light: mix(pal.light, "#f0dca0", 0.35) };
  if (marsh) pal = { ...pal, fill: mix(pal.fill, "#4d6240", 0.35), shade: mix(pal.shade, "#2a3824", 0.3) };
  if (night) pal = { ...pal, fill: mix(pal.fill, "#2a2438", 0.4), shade: mix(pal.shade, "#14101c", 0.35), light: mix(pal.light, "#5a5470", 0.3) };
  if (mountain) pal = { ...pal, fill: mix(pal.fill, "#8a8374", 0.3), shade: mix(pal.shade, "#5a564c", 0.25) };
  if (old) pal = { ...pal, fill: mix(pal.fill, "#9a9080", 0.28), light: mix(pal.light, "#d8d0c0", 0.2) };
  if (poison) pal = { ...pal, accent: mix(pal.accent, "#7ad04a", 0.45) };
  if (magic) pal = { ...pal, eye: "#d8c8ff", accent: mix(pal.accent, "#b070e0", 0.35) };
  if (elite) pal = { ...pal, accent: "#e0b85a" };
  return pal;
}

function mix(a: string, b: string, t: number): string {
  const pa = hex(a);
  const pb = hex(b);
  const ch = (i: number) => Math.round(pa[i]! + (pb[i]! - pa[i]!) * t);
  return `#${[ch(0), ch(1), ch(2)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function hex(color: string): [number, number, number] {
  const n = color.replace("#", "");
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

function scaleFor(core: Core, name: string, elite: boolean): number {
  let scale = 0.92;
  if (core === "troll" || core === "bear" || core === "golem" || core === "werewolf") scale = 1.04;
  if (core === "slime" || core === "spider" || core === "wasp" || core === "grouse" || core === "crow") scale = 0.86;
  if (hasWord(name, "young")) scale *= 0.86;
  if (elite) scale *= 1.08;
  return scale;
}

function shadow(ctx: Ctx, wide: number): void {
  ctx.fillStyle = "rgba(16, 12, 8, 0.28)";
  ellipse(ctx, 0, 1.2, wide, 2.1);
  ctx.fill();
}

function glow(ctx: Ctx, magic: boolean, elite: boolean): void {
  if (!magic && !elite) return;
  ctx.save();
  ctx.globalAlpha = magic ? 0.28 : 0.2;
  ctx.fillStyle = magic ? "#b070e0" : "#e0b85a";
  ellipse(ctx, 0, -12, 13, 14);
  ctx.fill();
  ctx.restore();
}

function drawWolf(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-11, -4);
  ctx.quadraticCurveTo(-14, -8, -10, -11);
  ctx.quadraticCurveTo(-4, -8, 2, -10);
  ctx.quadraticCurveTo(8, -12, 12, -8);
  ctx.lineTo(14, -5);
  ctx.quadraticCurveTo(10, -3, 8, -4);
  ctx.lineTo(7, 0);
  ctx.lineTo(4, 0);
  ctx.lineTo(3, -3);
  ctx.lineTo(-2, -3);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-6, -3);
  ctx.quadraticCurveTo(-10, -2, -11, -4);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(8, -12);
  ctx.lineTo(9.5, -17);
  ctx.lineTo(12, -12);
  ctx.closePath();
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(12, -11);
  ctx.lineTo(15, -15);
  ctx.lineTo(15.5, -9);
  ctx.closePath();
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.quadraticCurveTo(-16, -10, -13, -14);
  ctx.quadraticCurveTo(-10, -10, -9, -7);
  fillStroke(ctx, pal.light, 1.3);
  eyes(ctx, 10.2, -8.2, 12.4, -7.6, pal.eye, 0.85);
  ctx.fillStyle = pal.shade;
  ellipse(ctx, 14.4, -6.2, 1.1, 0.7);
  ctx.fill();
}

function drawGoblin(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.quadraticCurveTo(-14, -12, -11, -16);
  ctx.quadraticCurveTo(-6, -13, -5, -10);
  fillStroke(ctx, pal.light, 1.3);
  ctx.beginPath();
  ctx.moveTo(6, -10);
  ctx.quadraticCurveTo(13, -16, 12, -11);
  ctx.quadraticCurveTo(8, -12, 6, -8);
  fillStroke(ctx, pal.light, 1.3);
  ellipse(ctx, 0, -13, 6.2, 5.6);
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-2, -6);
  ctx.lineTo(2, -6);
  ctx.lineTo(3, 0);
  ctx.lineTo(7, 0);
  ctx.lineTo(6, -8);
  ctx.closePath();
  fillStroke(ctx, pal.shade);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-5.5, -8.5, 11, 3.2);
  ink(ctx, 1.2);
  ctx.strokeRect(-5.5, -8.5, 11, 3.2);
  eyes(ctx, -2.2, -13.4, 2.4, -13.4, pal.eye, 1.05);
  ctx.strokeStyle = pal.shade;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2, -10.6);
  ctx.quadraticCurveTo(0, -9.4, 2.2, -10.6);
  ctx.stroke();
}

function drawSkeleton(ctx: Ctx, pal: Palette): void {
  ellipse(ctx, 0, -16, 5.4, 5.2);
  fillStroke(ctx, pal.fill);
  ctx.fillStyle = pal.eye;
  ellipse(ctx, -1.8, -16.4, 1.3, 1.6);
  ctx.fill();
  ellipse(ctx, 1.9, -16.4, 1.3, 1.6);
  ctx.fill();
  ctx.fillStyle = pal.shade;
  ctx.fillRect(-1.1, -13.4, 2.2, 1.4);
  ctx.beginPath();
  ctx.moveTo(-1.2, -11);
  ctx.lineTo(-1.2, -4);
  ctx.moveTo(1.2, -11);
  ctx.lineTo(1.2, -4);
  ink(ctx, 1.4);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-5.5, -10 + i * 2.1);
    ctx.quadraticCurveTo(0, -9 + i * 2.1, 5.5, -10 + i * 2.1);
    ink(ctx, 1.25);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-5.5, -9);
  ctx.lineTo(-8, -3);
  ctx.moveTo(5.5, -9);
  ctx.lineTo(8.5, -2);
  ctx.moveTo(-2.4, -4);
  ctx.lineTo(-3.2, 0);
  ctx.moveTo(2.4, -4);
  ctx.lineTo(3.4, 0);
  ink(ctx, 1.45);
  ctx.stroke();
}

function drawSpider(ctx: Ctx, pal: Palette): void {
  const legs: Array<[number, number, number, number]> = [
    [-4, -8, -13, -14],
    [-5, -6, -14, -6],
    [-4, -4, -13, 0],
    [-3, -3, -10, 2],
    [4, -8, 13, -14],
    [5, -6, 14, -6],
    [4, -4, 13, 0],
    [3, -3, 10, 2],
  ];
  ctx.strokeStyle = pal.shade;
  ctx.lineWidth = 1.35;
  ctx.lineCap = "round";
  for (const [x1, y1, x2, y2] of legs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, y1 - 2, x2, y2);
    ctx.stroke();
  }
  ellipse(ctx, 0, -6, 6.4, 5.2);
  fillStroke(ctx, pal.fill);
  ellipse(ctx, 0, -12, 4.2, 3.6);
  fillStroke(ctx, pal.light);
  eyes(ctx, -1.6, -12.2, 1.7, -12.2, pal.eye, 0.8);
  ctx.fillStyle = pal.accent;
  ellipse(ctx, 0, -5, 1.6, 1.2);
  ctx.fill();
}

function drawSnake(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-10, -1);
  ctx.quadraticCurveTo(-12, -8, -4, -9);
  ctx.quadraticCurveTo(4, -10, 2, -15);
  ctx.quadraticCurveTo(0, -20, 8, -18);
  ctx.quadraticCurveTo(14, -16, 12, -12);
  ctx.lineWidth = 4.4;
  ctx.strokeStyle = pal.fill;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = pal.light;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-8, -3);
  ctx.quadraticCurveTo(-8, -7, -3, -8);
  ctx.stroke();
  ellipse(ctx, 11.5, -13.2, 3.4, 2.6, 0.3);
  fillStroke(ctx, pal.fill, 1.35);
  eyes(ctx, 10.6, -13.6, 12.6, -13.2, pal.eye, 0.7);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(14.4, -12.4);
  ctx.lineTo(17, -11.6);
  ctx.lineTo(14.2, -11.2);
  ctx.fill();
}

function drawBear(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-12, -5);
  ctx.quadraticCurveTo(-13, -13, -4, -14);
  ctx.quadraticCurveTo(4, -15, 8, -11);
  ctx.quadraticCurveTo(14, -12, 14, -7);
  ctx.quadraticCurveTo(12, -4, 8, -5);
  ctx.lineTo(7, 0);
  ctx.lineTo(3.5, 0);
  ctx.lineTo(3, -4);
  ctx.lineTo(-3, -4);
  ctx.lineTo(-3.5, 0);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-8, -4);
  ctx.quadraticCurveTo(-12, -3, -12, -5);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ellipse(ctx, -6.5, -15.2, 2.4, 2.3);
  fillStroke(ctx, pal.shade, 1.25);
  ellipse(ctx, 1.2, -16.2, 2.5, 2.4);
  fillStroke(ctx, pal.shade, 1.25);
  ellipse(ctx, 11.2, -7.4, 3.1, 2.2);
  ctx.fillStyle = pal.light;
  ctx.fill();
  ink(ctx, 1.2);
  ctx.stroke();
  eyes(ctx, 6.4, -10.6, 9.4, -10.2, pal.eye, 0.85);
  ctx.fillStyle = pal.shade;
  ellipse(ctx, 13.2, -7.2, 1.1, 0.8);
  ctx.fill();
}

function drawBandit(ctx: Ctx, pal: Palette): void {
  ellipse(ctx, 0, -15, 5, 5);
  fillStroke(ctx, pal.light);
  ctx.beginPath();
  ctx.moveTo(-6, -16);
  ctx.quadraticCurveTo(0, -22, 6, -16);
  ctx.lineTo(5, -13);
  ctx.lineTo(-5, -13);
  ctx.closePath();
  fillStroke(ctx, pal.shade);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-4.6, -15.4, 9.2, 2.2);
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-2, -8);
  ctx.lineTo(2, -8);
  ctx.lineTo(2.5, 0);
  ctx.lineTo(7, 0);
  ctx.lineTo(6, -10);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(6, -9);
  ctx.lineTo(12, -4);
  ctx.lineTo(10.5, -2.5);
  ctx.lineTo(5, -7);
  fillStroke(ctx, "#c5ced8", 1.25);
  eyes(ctx, -1.8, -14.4, 1.9, -14.4, pal.eye, 0.8);
}

function drawSpirit(ctx: Ctx, pal: Palette): void {
  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.quadraticCurveTo(-10, -18, 0, -22);
  ctx.quadraticCurveTo(10, -18, 7, -8);
  ctx.quadraticCurveTo(4, -2, 2, -6);
  ctx.quadraticCurveTo(0, -1, -2, -6);
  ctx.quadraticCurveTo(-4, -2, -7, -8);
  ctx.closePath();
  fillStroke(ctx, pal.fill, 1.4);
  ctx.restore();
  eyes(ctx, -2.2, -14, 2.3, -14, pal.eye, 1.05);
  ctx.fillStyle = pal.accent;
  ellipse(ctx, 0, -10.5, 1.4, 0.8);
  ctx.fill();
}

function drawTroll(ctx: Ctx, pal: Palette): void {
  ellipse(ctx, 0, -9, 8.5, 7.4);
  fillStroke(ctx, pal.fill);
  ellipse(ctx, 1, -17, 6, 5.2);
  fillStroke(ctx, pal.light);
  ctx.beginPath();
  ctx.moveTo(-8, -10);
  ctx.quadraticCurveTo(-14, -6, -12, 0);
  ctx.lineTo(-8, 0);
  ctx.quadraticCurveTo(-8, -6, -6, -8);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(8, -10);
  ctx.quadraticCurveTo(14, -5, 12, 0);
  ctx.lineTo(8, 0);
  ctx.quadraticCurveTo(8, -6, 6, -8);
  fillStroke(ctx, pal.shade, 1.3);
  eyes(ctx, -1.6, -17.4, 2.6, -17.2, pal.eye, 1);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-3, -14.2, 6.4, 1.6);
  ctx.fillStyle = pal.shade;
  ellipse(ctx, -3.4, -1, 2.4, 1.5);
  ctx.fill();
  ellipse(ctx, 3.6, -1, 2.4, 1.5);
  ctx.fill();
}

function drawLizard(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-15, -2);
  ctx.quadraticCurveTo(-18, -7, -12, -8);
  ctx.quadraticCurveTo(-6, -11, 2, -9);
  ctx.lineTo(8, -12);
  ctx.quadraticCurveTo(15, -12, 15, -8);
  ctx.lineTo(10, -6);
  ctx.lineTo(8, 0);
  ctx.lineTo(5, 0);
  ctx.lineTo(5, -4);
  ctx.lineTo(-2, -4);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-6, -4);
  ctx.quadraticCurveTo(-12, -3, -15, -2);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-11, -8);
  ctx.lineTo(-8, -13);
  ctx.lineTo(-5, -9);
  ctx.lineTo(-2, -13.5);
  ctx.lineTo(1, -9);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.45;
  ctx.stroke();
  eyes(ctx, 10.2, -10.2, 12.6, -9.6, pal.eye, 0.75);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(14.6, -8.2);
  ctx.lineTo(17.2, -7.4);
  ctx.lineTo(14.4, -7);
  ctx.fill();
}

function drawCrow(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-1, -11);
  ctx.quadraticCurveTo(-16, -18, -14, -7);
  ctx.quadraticCurveTo(-8, -9, -2, -8);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(1, -11);
  ctx.quadraticCurveTo(15, -17, 13, -6);
  ctx.quadraticCurveTo(8, -8, 2, -8);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(-4, -14, 2, -14);
  ctx.quadraticCurveTo(7, -14, 7, -10);
  ctx.lineTo(5, -6);
  ctx.quadraticCurveTo(-2, -3, -7, -6);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.lineTo(-12, -3);
  ctx.lineTo(-6, -5);
  fillStroke(ctx, pal.shade, 1.2);
  ellipse(ctx, 5.2, -13.2, 3.1, 2.7);
  fillStroke(ctx, pal.fill, 1.3);
  ctx.beginPath();
  ctx.moveTo(7.6, -13.2);
  ctx.lineTo(12.4, -12.1);
  ctx.lineTo(7.5, -11.1);
  ctx.closePath();
  fillStroke(ctx, pal.accent, 1.2);
  eyes(ctx, 5.1, -13.6, 6.6, -13.3, pal.eye, 0.65);
  ctx.beginPath();
  ctx.moveTo(-1.2, -4);
  ctx.lineTo(-2.2, 0);
  ctx.moveTo(1.6, -4);
  ctx.lineTo(2.2, 0);
  ink(ctx, 1.3);
  ctx.stroke();
}

function drawSlime(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-12, -12, -4, -16);
  ctx.quadraticCurveTo(0, -19, 5, -16);
  ctx.quadraticCurveTo(12, -12, 10, -2);
  ctx.quadraticCurveTo(0, 1, -10, -2);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.fillStyle = pal.light;
  ellipse(ctx, -3, -12, 2.6, 1.8, -0.4);
  ctx.fill();
  eyes(ctx, -2.4, -8.5, 2.6, -8.5, pal.eye, 1.15);
  ctx.fillStyle = pal.accent;
  ellipse(ctx, 4.5, -5, 1.5, 1);
  ctx.fill();
}

function drawWasp(ctx: Ctx, pal: Palette): void {
  ctx.save();
  ctx.globalAlpha = 0.7;
  ellipse(ctx, -5, -14, 5.5, 3.2, -0.5);
  fillStroke(ctx, "#d7eef8", 1.2);
  ellipse(ctx, 5, -14, 5.5, 3.2, 0.5);
  fillStroke(ctx, "#d7eef8", 1.2);
  ctx.restore();
  ellipse(ctx, 0, -8, 4.2, 6.2);
  fillStroke(ctx, pal.fill);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-3.6, -10.5, 7.2, 1.6);
  ctx.fillRect(-3.8, -7.2, 7.6, 1.6);
  ctx.fillRect(-3.4, -4, 6.8, 1.5);
  ellipse(ctx, 0, -15, 3.2, 2.8);
  fillStroke(ctx, pal.shade, 1.25);
  eyes(ctx, -1.2, -15.2, 1.3, -15.2, pal.eye, 0.65);
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, 1.5);
  ink(ctx, 1.3);
  ctx.stroke();
}

function drawWerewolf(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-2, -8);
  ctx.lineTo(2, -8);
  ctx.lineTo(3, 0);
  ctx.lineTo(7, 0);
  ctx.lineTo(6, -10);
  ctx.closePath();
  fillStroke(ctx, pal.shade);
  ellipse(ctx, 0, -12, 6.4, 5.6);
  fillStroke(ctx, pal.fill);
  ellipse(ctx, 1, -18, 5, 4.6);
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-3, -21);
  ctx.lineTo(-5, -26);
  ctx.lineTo(-1, -21);
  ctx.closePath();
  fillStroke(ctx, pal.shade, 1.25);
  ctx.beginPath();
  ctx.moveTo(3, -21);
  ctx.lineTo(6, -26);
  ctx.lineTo(5, -20);
  ctx.closePath();
  fillStroke(ctx, pal.shade, 1.25);
  ctx.beginPath();
  ctx.moveTo(4, -17);
  ctx.lineTo(9, -16);
  ctx.lineTo(4, -15);
  fillStroke(ctx, pal.light, 1.2);
  eyes(ctx, -0.6, -18.4, 2.6, -18.2, pal.eye, 0.85);
  ctx.beginPath();
  ctx.moveTo(-6, -11);
  ctx.lineTo(-11, -6);
  ctx.moveTo(6, -11);
  ctx.lineTo(11, -5);
  ink(ctx, 1.5);
  ctx.stroke();
}

function drawHarpy(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-3, -12);
  ctx.quadraticCurveTo(-16, -18, -13, -6);
  ctx.quadraticCurveTo(-8, -8, -4, -8);
  fillStroke(ctx, pal.accent, 1.3);
  ctx.beginPath();
  ctx.moveTo(3, -12);
  ctx.quadraticCurveTo(16, -18, 13, -6);
  ctx.quadraticCurveTo(8, -8, 4, -8);
  fillStroke(ctx, pal.accent, 1.3);
  ellipse(ctx, 0, -11, 5, 5.4);
  fillStroke(ctx, pal.fill);
  ellipse(ctx, 0.4, -17.5, 3.8, 3.4);
  fillStroke(ctx, pal.light);
  ctx.beginPath();
  ctx.moveTo(3.4, -17.4);
  ctx.lineTo(7.2, -16.4);
  ctx.lineTo(3.2, -15.6);
  fillStroke(ctx, "#e0b040", 1.15);
  eyes(ctx, -1.2, -17.8, 1.6, -17.6, pal.eye, 0.7);
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(-3.5, 0);
  ctx.moveTo(2, -6);
  ctx.lineTo(3.6, 0);
  ink(ctx, 1.35);
  ctx.stroke();
}

function drawGolem(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.roundRect(-7.5, -14, 15, 13, 2);
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.roundRect(-5.5, -21, 11, 8, 1.6);
  fillStroke(ctx, pal.light);
  ctx.beginPath();
  ctx.roundRect(-11, -13, 4, 9, 1.2);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.roundRect(7, -13, 4, 9, 1.2);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-2, -10, 4, 5);
  eyes(ctx, -2, -17.4, 2.2, -17.4, pal.eye, 0.9);
  ctx.strokeStyle = pal.shade;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(3, -6);
  ctx.stroke();
}

function drawWraith(ctx: Ctx, pal: Palette): void {
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.quadraticCurveTo(-10, -16, 0, -22);
  ctx.quadraticCurveTo(10, -16, 8, -4);
  ctx.lineTo(5, -7);
  ctx.lineTo(2, -3);
  ctx.lineTo(0, -7);
  ctx.lineTo(-3, -3);
  ctx.lineTo(-5, -7);
  ctx.closePath();
  fillStroke(ctx, pal.fill, 1.4);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-5, -16);
  ctx.quadraticCurveTo(0, -20, 5, -16);
  ctx.lineTo(4, -12);
  ctx.lineTo(-4, -12);
  ctx.closePath();
  fillStroke(ctx, pal.shade, 1.25);
  eyes(ctx, -1.8, -15.2, 1.9, -15.2, pal.eye, 0.85);
  ctx.beginPath();
  ctx.moveTo(-7, -10);
  ctx.lineTo(-11, -6);
  ctx.moveTo(7, -10);
  ctx.lineTo(11, -5);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawGrouse(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-8, -6);
  ctx.quadraticCurveTo(-10, -13, -2, -13);
  ctx.quadraticCurveTo(5, -13, 6, -8);
  ctx.quadraticCurveTo(4, -3, -2, -3);
  ctx.quadraticCurveTo(-8, -3, -8, -6);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-8, -7);
  ctx.quadraticCurveTo(-15, -12, -12, -3);
  ctx.lineTo(-8, -5);
  fillStroke(ctx, pal.shade, 1.25);
  ellipse(ctx, 6.2, -12.4, 3.5, 3.1);
  fillStroke(ctx, pal.light);
  ctx.beginPath();
  ctx.moveTo(9, -12.2);
  ctx.lineTo(13, -11.1);
  ctx.lineTo(9, -10.2);
  fillStroke(ctx, pal.accent, 1.15);
  ctx.fillStyle = pal.accent;
  ellipse(ctx, 6.4, -15.2, 1.4, 1.8);
  ctx.fill();
  eyes(ctx, 6.2, -12.6, 7.8, -12.3, pal.eye, 0.6);
  ctx.beginPath();
  ctx.moveTo(-2.2, -3);
  ctx.lineTo(-2.6, 0);
  ctx.moveTo(1.6, -3);
  ctx.lineTo(2, 0);
  ink(ctx, 1.25);
  ctx.stroke();
}

function drawScorpion(ctx: Ctx, pal: Palette): void {
  ctx.strokeStyle = pal.shade;
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";
  for (const [x1, y1, x2, y2] of [[-3, -6, -10, -2], [-2, -5, -8, 1], [2, -6, 8, -2], [3, -5, 9, 1]] as Array<[number, number, number, number]>) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(5, -8);
  ctx.quadraticCurveTo(13, -11, 12, -17);
  ctx.quadraticCurveTo(11, -21, 6.5, -19.5);
  ctx.strokeStyle = pal.fill;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(6.5, -19.5);
  ctx.lineTo(4.4, -23);
  ctx.lineTo(8.2, -19.6);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.1);
  ctx.stroke();
  ellipse(ctx, -1, -7, 7.2, 4.2);
  fillStroke(ctx, pal.fill);
  ctx.beginPath();
  ctx.moveTo(-7, -9);
  ctx.quadraticCurveTo(-14, -13, -15, -8);
  ctx.quadraticCurveTo(-13, -5, -8, -6);
  fillStroke(ctx, pal.light, 1.25);
  ctx.beginPath();
  ctx.moveTo(-7, -5);
  ctx.quadraticCurveTo(-14, -2, -15, 1);
  ctx.quadraticCurveTo(-11, 0, -7, -3);
  fillStroke(ctx, pal.light, 1.25);
  eyes(ctx, -3.6, -8.1, -1.5, -8.1, pal.eye, 0.7);
}

function drawWhelp(ctx: Ctx, pal: Palette): void {
  ctx.beginPath();
  ctx.moveTo(-1, -11);
  ctx.quadraticCurveTo(-16, -20, -13, -7);
  ctx.quadraticCurveTo(-7, -9, -2, -8);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(2, -11);
  ctx.quadraticCurveTo(15, -19, 12, -6);
  ctx.quadraticCurveTo(7, -8, 2, -8);
  fillStroke(ctx, pal.shade, 1.3);
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.quadraticCurveTo(-6, -13, 1, -13);
  ctx.quadraticCurveTo(6, -12, 6, -7);
  ctx.lineTo(4, -2);
  ctx.lineTo(1, 0);
  ctx.lineTo(-1, -3);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-5, -3);
  ctx.closePath();
  fillStroke(ctx, pal.fill);
  ellipse(ctx, 6.2, -13.4, 4.1, 3.5);
  fillStroke(ctx, pal.fill, 1.3);
  ctx.beginPath();
  ctx.moveTo(9.4, -13.2);
  ctx.lineTo(14.2, -11.8);
  ctx.lineTo(9.2, -10.8);
  fillStroke(ctx, pal.light, 1.15);
  ctx.beginPath();
  ctx.moveTo(4.2, -16.4);
  ctx.lineTo(3.2, -21);
  ctx.lineTo(6.4, -16.2);
  fillStroke(ctx, pal.accent, 1.15);
  ctx.beginPath();
  ctx.moveTo(7.2, -16.2);
  ctx.lineTo(8.4, -20.4);
  ctx.lineTo(9.2, -15.6);
  fillStroke(ctx, pal.accent, 1.15);
  eyes(ctx, 5.6, -13.8, 7.6, -13.4, pal.eye, 0.7);
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.quadraticCurveTo(-13, -3, -11, 0);
  ctx.quadraticCurveTo(-8, -1, -5, -3);
  ink(ctx, 1.4);
  ctx.stroke();
}

function drawCore(ctx: Ctx, core: Core, pal: Palette): void {
  if (core === "wolf") drawWolf(ctx, pal);
  else if (core === "goblin") drawGoblin(ctx, pal);
  else if (core === "skeleton") drawSkeleton(ctx, pal);
  else if (core === "spider") drawSpider(ctx, pal);
  else if (core === "snake") drawSnake(ctx, pal);
  else if (core === "bear") drawBear(ctx, pal);
  else if (core === "bandit") drawBandit(ctx, pal);
  else if (core === "spirit") drawSpirit(ctx, pal);
  else if (core === "troll") drawTroll(ctx, pal);
  else if (core === "lizard") drawLizard(ctx, pal);
  else if (core === "crow") drawCrow(ctx, pal);
  else if (core === "slime") drawSlime(ctx, pal);
  else if (core === "wasp") drawWasp(ctx, pal);
  else if (core === "werewolf") drawWerewolf(ctx, pal);
  else if (core === "harpy") drawHarpy(ctx, pal);
  else if (core === "golem") drawGolem(ctx, pal);
  else if (core === "wraith") drawWraith(ctx, pal);
  else if (core === "grouse") drawGrouse(ctx, pal);
  else if (core === "scorpion") drawScorpion(ctx, pal);
  else drawWhelp(ctx, pal);
}

export function mobBarLift(look: MobLook): number {
  const core = coreOf(look.name);
  if (core === "werewolf" || core === "spirit" || core === "wraith" || core === "harpy") return 18;
  if (core === "troll" || core === "golem" || core === "goblin" || core === "bandit" || core === "skeleton") return 16;
  return 13;
}

export function paintMob(ctx: Ctx, x: number, y: number, look: MobLook): void {
  const core = coreOf(look.name);
  const elite = Boolean(look.elite);
  const magic = Boolean(look.magic);
  const poison = Boolean(look.poison);
  const pal = paletteFor(core, look.name, elite, magic, poison);
  const scale = scaleFor(core, look.name, elite);
  ctx.save();
  ctx.translate(x + 8, y + 14);
  ctx.scale(scale, scale);
  shadow(ctx, core === "snake" || core === "spider" || core === "scorpion" ? 11 : 8);
  glow(ctx, magic, elite);
  drawCore(ctx, core, pal);
  if (elite) {
    ctx.strokeStyle = "#e0b85a";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(6, -1);
    ctx.stroke();
  }
  if (hasWord(look.name, "armored") || elite) {
    ctx.fillStyle = "rgba(196, 160, 96, 0.85)";
    ellipse(ctx, -5.5, -9, 2.2, 2.6);
    ctx.fill();
    ink(ctx, 1.05);
    ctx.stroke();
  }
  ctx.restore();
}
