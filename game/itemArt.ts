type Ctx = CanvasRenderingContext2D;

const INK = "#3a2416";
const PAPER = "#e7d3a4";
const PAPER_DARK = "#c9ae78";
const PAPER_STAIN = "#b89258";

function hash(id: number, salt: number): number {
  let n = Math.abs((id * 374761 + salt * 668265 + 127) | 0);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function wobble(id: number, salt: number, amp: number): number {
  return (hash(id, salt) - 0.5) * amp;
}

function hasWord(name: string, word: string): boolean {
  return name.toLowerCase().includes(word);
}

function hasToken(name: string, word: string): boolean {
  return new RegExp(`(?:^|[^a-z])${word}(?:[^a-z]|$)`).test(name.toLowerCase());
}

function firstWord(name: string, words: string[], tokens = false): string | undefined {
  const lower = name.toLowerCase();
  return words.find((word) => (tokens ? hasToken(lower, word) : lower.includes(word)));
}

function ink(ctx: Ctx, width = 2.1): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function fillStroke(ctx: Ctx, fill: string, width = 2.1): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, width);
  ctx.stroke();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function paper(ctx: Ctx, id: number, rarity?: string): void {
  const wash = rarity === "legendary" ? "#f0d48a" : rarity === "epic" ? "#e4c8e8" : rarity === "rare" ? "#d5dce8" : PAPER;
  const g = ctx.createRadialGradient(38, 30, 8, 48, 52, 62);
  g.addColorStop(0, wash);
  g.addColorStop(0.72, PAPER);
  g.addColorStop(1, PAPER_DARK);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);

  ctx.fillStyle = "rgba(90, 58, 28, 0.08)";
  for (let i = 0; i < 18; i++) {
    const x = hash(id, 20 + i) * 96;
    const y = hash(id, 50 + i) * 96;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  ctx.strokeStyle = "rgba(90, 58, 28, 0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(8, 10 + wobble(id, 3, 2));
  ctx.quadraticCurveTo(30, 6, 52, 11);
  ctx.stroke();

  ctx.fillStyle = PAPER_STAIN;
  ctx.globalAlpha = 0.16;
  ellipse(ctx, 18 + wobble(id, 4, 4), 78, 10, 6, 0.4);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function rarityFrame(ctx: Ctx, rarity?: string): void {
  const color = rarity === "legendary" ? "#c4922a" : rarity === "epic" ? "#8a4cb0" : rarity === "rare" ? "#3a78b8" : "#6a4a2c";
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(1.6, 1.6, 92.8, 92.8);
  ctx.strokeStyle = "rgba(58, 36, 22, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(4.2, 4.2, 87.6, 87.6);
}

function metalTone(name: string, id: number): { fill: string; shine: string; shade: string } {
  const lower = name.toLowerCase();
  if (lower.includes("gold") || lower.includes("gilded") || lower.includes("royal") || lower.includes("moonstone")) {
    return { fill: "#d4a84a", shine: "#f3e0a0", shade: "#8a6420" };
  }
  if (lower.includes("silver") || lower.includes("blessed") || lower.includes("icy")) {
    return { fill: "#c5d0d8", shine: "#f4f7fa", shade: "#6d7c88" };
  }
  if (lower.includes("bone")) return { fill: "#e6d7b8", shine: "#f7f0de", shade: "#9a8868" };
  if (lower.includes("rusty") || lower.includes("bloody") || lower.includes("cursed")) {
    return { fill: "#8a5a48", shine: "#c48870", shade: "#4a2c24" };
  }
  if (hash(id, 7) > 0.55) return { fill: "#b7c0c8", shine: "#eef2f5", shade: "#6a7480" };
  return { fill: "#9aa3ab", shine: "#dce3e8", shade: "#5c656e" };
}

function woodTone(name: string): { fill: string; shade: string } {
  const lower = name.toLowerCase();
  if (lower.includes("oak") || lower.includes("elf")) return { fill: "#8a5a32", shade: "#4e3018" };
  if (lower.includes("north") || lower.includes("bone")) return { fill: "#6a5340", shade: "#3a2a1c" };
  return { fill: "#7a4e2c", shade: "#3f2614" };
}

function drawSword(ctx: Ctx, id: number, name: string, long = false, curved = false): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  const tilt = -0.55 + wobble(id, 8, 0.08);
  ctx.save();
  ctx.translate(48, 50);
  ctx.rotate(tilt);
  const bladeLen = long ? 40 : 34;
  const bladeW = long ? 7.2 : 6.2;

  ctx.beginPath();
  if (curved) {
    ctx.moveTo(-bladeW * 0.3, 10);
    ctx.quadraticCurveTo(bladeW + 4, -8, 2, -bladeLen);
    ctx.quadraticCurveTo(-2, -8, -bladeW, 10);
  } else {
    ctx.moveTo(0, -bladeLen);
    ctx.lineTo(bladeW, 8);
    ctx.lineTo(-bladeW, 8);
    ctx.closePath();
  }
  fillStroke(ctx, metal.fill, 2.2);
  ctx.fillStyle = metal.shine;
  ctx.beginPath();
  ctx.moveTo(0.4, -bladeLen + 6);
  ctx.lineTo(bladeW * 0.35, 4);
  ctx.lineTo(-0.6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = metal.shade;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -bladeLen + 8);
  ctx.lineTo(0, 6);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-16, 9);
  ctx.quadraticCurveTo(-18, 13, -12, 14);
  ctx.lineTo(12, 14);
  ctx.quadraticCurveTo(18, 13, 16, 9);
  ctx.closePath();
  fillStroke(ctx, metal.shade, 2);

  ctx.beginPath();
  ctx.rect(-3.4, 14, 6.8, 16);
  fillStroke(ctx, wood.fill, 2);
  ctx.strokeStyle = wood.shade;
  ctx.lineWidth = 1.2;
  for (let y = 16; y < 29; y += 3.2) {
    ctx.beginPath();
    ctx.moveTo(-3.2, y);
    ctx.lineTo(3.2, y + 1);
    ctx.stroke();
  }

  ellipse(ctx, 0, 33, 5.2, 4.4);
  fillStroke(ctx, metal.fill, 2);
  ctx.restore();
}

function drawAxe(ctx: Ctx, id: number, name: string, twin = false): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(50, 50);
  ctx.rotate(-0.35 + wobble(id, 9, 0.08));

  ctx.beginPath();
  ctx.moveTo(-3.2, -38);
  ctx.lineTo(3.2, -38);
  ctx.lineTo(3.6, 38);
  ctx.lineTo(-3.6, 38);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2.1);
  ctx.strokeStyle = wood.shade;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-1, -34);
  ctx.lineTo(-1.4, 34);
  ctx.stroke();

  const head = (side: number) => {
    ctx.beginPath();
    ctx.moveTo(side * 3, -28);
    ctx.quadraticCurveTo(side * 28, -34, side * 30, -16);
    ctx.quadraticCurveTo(side * 26, -4, side * 3, -8);
    ctx.closePath();
    fillStroke(ctx, metal.fill, 2.2);
    ctx.fillStyle = metal.shine;
    ctx.beginPath();
    ctx.moveTo(side * 8, -26);
    ctx.quadraticCurveTo(side * 24, -28, side * 24, -18);
    ctx.quadraticCurveTo(side * 16, -16, side * 8, -18);
    ctx.closePath();
    ctx.fill();
  };
  head(1);
  if (twin) head(-1);
  else {
    ctx.beginPath();
    ctx.moveTo(-3, -26);
    ctx.lineTo(-12, -20);
    ctx.lineTo(-3, -14);
    ctx.closePath();
    fillStroke(ctx, metal.shade, 1.8);
  }
  ctx.restore();
}

function drawBlunt(ctx: Ctx, id: number, name: string, kind: "club" | "mace" | "hammer"): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(48, 50);
  ctx.rotate(-0.4 + wobble(id, 10, 0.08));

  ctx.beginPath();
  ctx.moveTo(-3.4, -8);
  ctx.lineTo(3.4, -8);
  ctx.lineTo(4, 38);
  ctx.lineTo(-4, 38);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2.1);

  if (kind === "hammer") {
    ctx.beginPath();
    ctx.roundRect(-22, -34, 44, 22, 4);
    fillStroke(ctx, metal.fill, 2.2);
    ctx.fillStyle = metal.shine;
    ctx.fillRect(-16, -30, 14, 6);
  } else if (kind === "mace") {
    ellipse(ctx, 0, -22, 16, 16);
    fillStroke(ctx, metal.fill, 2.2);
    ctx.fillStyle = metal.shade;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ellipse(ctx, Math.cos(a) * 14, -22 + Math.sin(a) * 14, 3.2, 3.2);
      ctx.fill();
      ink(ctx, 1.4);
      ctx.stroke();
    }
    ctx.fillStyle = metal.shine;
    ellipse(ctx, -4, -26, 5, 4);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-8, -6);
    ctx.quadraticCurveTo(-16, -22, -10, -36);
    ctx.quadraticCurveTo(0, -42, 12, -34);
    ctx.quadraticCurveTo(16, -18, 8, -6);
    ctx.closePath();
    fillStroke(ctx, wood.fill, 2.2);
    ctx.strokeStyle = wood.shade;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.quadraticCurveTo(2, -24, 8, -30);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDagger(ctx: Ctx, id: number, name: string): void {
  drawSword(ctx, id, name, false, false);
}

function drawSpear(ctx: Ctx, id: number, name: string, lance = false): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(48, 50);
  ctx.rotate(-0.7 + wobble(id, 11, 0.06));
  ctx.beginPath();
  ctx.moveTo(-2.6, -18);
  ctx.lineTo(2.6, -18);
  ctx.lineTo(3, 40);
  ctx.lineTo(-3, 40);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2);

  ctx.beginPath();
  ctx.moveTo(0, lance ? -42 : -40);
  ctx.lineTo(lance ? 7 : 9, -16);
  ctx.lineTo(0, -12);
  ctx.lineTo(lance ? -7 : -9, -16);
  ctx.closePath();
  fillStroke(ctx, metal.fill, 2.1);
  ctx.fillStyle = metal.shine;
  ctx.beginPath();
  ctx.moveTo(0, -36);
  ctx.lineTo(3, -18);
  ctx.lineTo(0, -16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStaff(ctx: Ctx, id: number, name: string): void {
  const wood = woodTone(name);
  const gem = name.toLowerCase().includes("glowing") || name.toLowerCase().includes("moon") ? "#7ec8e8" : hash(id, 12) > 0.5 ? "#7a4aa8" : "#3f8a62";
  ctx.save();
  ctx.translate(50, 50);
  ctx.rotate(-0.25 + wobble(id, 13, 0.06));
  ctx.beginPath();
  ctx.moveTo(-3.2, -28);
  ctx.quadraticCurveTo(-5, 8, -3.4, 40);
  ctx.lineTo(3.6, 40);
  ctx.quadraticCurveTo(4.4, 6, 3.2, -28);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2.1);

  ellipse(ctx, 0, -34, 11, 11);
  fillStroke(ctx, gem, 2.1);
  ctx.fillStyle = "rgba(255,255,240,0.55)";
  ellipse(ctx, -3, -37, 3.4, 2.6);
  ctx.fill();
  ctx.strokeStyle = "#d8c48a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -24, 7, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();
}

function drawBow(ctx: Ctx, id: number, name: string, long = false): void {
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(48, 48);
  ctx.rotate(0.15 + wobble(id, 14, 0.08));
  ctx.beginPath();
  ctx.moveTo(-8, long ? -40 : -34);
  ctx.quadraticCurveTo(28, 0, -8, long ? 40 : 34);
  ctx.quadraticCurveTo(8, 0, -8, long ? -40 : -34);
  fillStroke(ctx, wood.fill, 2.2);
  ctx.strokeStyle = "#efe4c4";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-8, long ? -38 : -32);
  ctx.lineTo(-8, long ? 38 : 32);
  ctx.stroke();
  ctx.strokeStyle = wood.shade;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(4, -10);
  ctx.quadraticCurveTo(16, 0, 4, 10);
  ctx.stroke();
  ctx.restore();
}

function drawCrossbow(ctx: Ctx, id: number, name: string): void {
  const wood = woodTone(name);
  const metal = metalTone(name, id);
  ctx.save();
  ctx.translate(48, 50);
  ctx.rotate(-0.18);
  ctx.beginPath();
  ctx.moveTo(-5, -6);
  ctx.lineTo(6, -6);
  ctx.lineTo(8, 36);
  ctx.lineTo(-4, 38);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2.1);
  ctx.beginPath();
  ctx.moveTo(-34, -10);
  ctx.quadraticCurveTo(-18, -28, 0, -16);
  ctx.quadraticCurveTo(18, -28, 34, -10);
  ctx.quadraticCurveTo(16, -8, 0, -12);
  ctx.quadraticCurveTo(-16, -8, -34, -10);
  fillStroke(ctx, wood.fill, 2.1);
  ctx.strokeStyle = "#efe4c4";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-32, -10);
  ctx.lineTo(0, -2);
  ctx.lineTo(32, -10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(0, 10);
  ink(ctx, 2);
  ctx.stroke();
  ctx.fillStyle = metal.fill;
  ctx.fillRect(-4, 8, 10, 6);
  ink(ctx, 1.5);
  ctx.strokeRect(-4, 8, 10, 6);
  ctx.restore();
}

function drawScythe(ctx: Ctx, id: number, name: string): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(50, 52);
  ctx.rotate(-0.2);
  ctx.beginPath();
  ctx.moveTo(-2, -10);
  ctx.quadraticCurveTo(2, 16, 0, 40);
  ctx.lineTo(6, 40);
  ctx.quadraticCurveTo(8, 14, 4, -10);
  ctx.closePath();
  fillStroke(ctx, wood.fill, 2);
  ctx.beginPath();
  ctx.moveTo(2, -12);
  ctx.quadraticCurveTo(-28, -18, -34, -36);
  ctx.quadraticCurveTo(-8, -28, 8, -8);
  ctx.closePath();
  fillStroke(ctx, metal.fill, 2.1);
  ctx.restore();
}

function drawWhip(ctx: Ctx, id: number): void {
  const wood = woodTone("");
  ctx.save();
  ctx.translate(48, 50);
  ctx.beginPath();
  ctx.moveTo(-18, 28);
  ctx.quadraticCurveTo(-8, 8, 6, 18);
  ctx.quadraticCurveTo(22, 30, 18, 4);
  ctx.quadraticCurveTo(14, -22, -6, -28);
  ctx.quadraticCurveTo(-24, -20, -10, -6);
  ink(ctx, 4.2);
  ctx.strokeStyle = "#6a3e22";
  ctx.stroke();
  ink(ctx, 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-24, 24, 12, 16, 3);
  fillStroke(ctx, wood.fill, 2);
  ctx.restore();
  void id;
}

function drawFlail(ctx: Ctx, id: number, name: string): void {
  const metal = metalTone(name, id);
  const wood = woodTone(name);
  ctx.save();
  ctx.translate(46, 52);
  ctx.rotate(-0.3);
  ctx.beginPath();
  ctx.roundRect(-4, -4, 8, 40, 3);
  fillStroke(ctx, wood.fill, 2);
  ctx.strokeStyle = metal.shade;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(10, -16, 4, -26);
  ctx.stroke();
  ellipse(ctx, 6, -34, 12, 12);
  fillStroke(ctx, metal.fill, 2.1);
  ctx.fillStyle = metal.shade;
  for (const [x, y] of [[6, -44], [16, -34], [6, -24], [-4, -34]] as const) {
    ellipse(ctx, x, y, 2.6, 2.6);
    ctx.fill();
  }
  ctx.restore();
}

function drawWeapon(ctx: Ctx, id: number, name: string): void {
  const core = firstWord(name, [
    "greatsword", "shortsword", "battleaxe", "longbow", "crossbow",
    "sword", "axe", "club", "dagger", "spear", "staff", "bow", "scythe",
    "hammer", "whip", "knife", "lance", "saber", "flail", "mace",
    "edge", "warden", "fang", "song", "claw", "blade", "point",
  ]) ?? ["sword", "axe", "staff", "bow"][Math.abs(id) % 4]!;

  if (core === "greatsword") drawSword(ctx, id, name, true, false);
  else if (core === "saber") drawSword(ctx, id, name, true, true);
  else if (core === "shortsword" || core === "sword" || core === "blade" || core === "edge" || core === "warden") drawSword(ctx, id, name, core === "warden", false);
  else if (core === "battleaxe") drawAxe(ctx, id, name, true);
  else if (core === "axe") drawAxe(ctx, id, name, false);
  else if (core === "club") drawBlunt(ctx, id, name, "club");
  else if (core === "mace") drawBlunt(ctx, id, name, "mace");
  else if (core === "hammer") drawBlunt(ctx, id, name, "hammer");
  else if (core === "dagger" || core === "knife" || core === "fang" || core === "claw" || core === "point") drawDagger(ctx, id, name);
  else if (core === "lance") drawSpear(ctx, id, name, true);
  else if (core === "spear") drawSpear(ctx, id, name, false);
  else if (core === "staff") drawStaff(ctx, id, name);
  else if (core === "longbow" || core === "song") drawBow(ctx, id, name, true);
  else if (core === "bow") drawBow(ctx, id, name, false);
  else if (core === "crossbow") drawCrossbow(ctx, id, name);
  else if (core === "scythe") drawScythe(ctx, id, name);
  else if (core === "whip") drawWhip(ctx, id);
  else if (core === "flail") drawFlail(ctx, id, name);
  else drawSword(ctx, id, name);
}

function clothTone(name: string, id: number): { fill: string; shade: string; trim: string } {
  const lower = name.toLowerCase();
  if (lower.includes("dark")) return { fill: "#3d342c", shade: "#221c18", trim: "#8a7048" };
  if (lower.includes("blessed") || lower.includes("bright")) return { fill: "#d8c48a", shade: "#8a7040", trim: "#f0e0b0" };
  if (lower.includes("wolf") || lower.includes("hide") || lower.includes("leather")) return { fill: "#8a5a34", shade: "#4e3018", trim: "#c4a070" };
  if (hash(id, 15) > 0.5) return { fill: "#6a4a38", shade: "#3a281c", trim: "#c4a060" };
  return { fill: "#5a4638", shade: "#2e2218", trim: "#b08958" };
}

function drawArmor(ctx: Ctx, id: number, name: string): void {
  const core = firstWord(name, ["leather", "mail", "plate", "cloak", "hood", "shield", "gloves", "boots", "helm", "belt"], true)
    ?? ["leather", "mail", "shield", "cloak"][Math.abs(id) % 4]!;
  const cloth = clothTone(name, id);
  const metal = metalTone(name, id);

  if (core === "shield") {
    ctx.beginPath();
    ctx.moveTo(48, 10);
    ctx.lineTo(80, 22);
    ctx.quadraticCurveTo(84, 50, 48, 86);
    ctx.quadraticCurveTo(12, 50, 16, 22);
    ctx.closePath();
    fillStroke(ctx, metal.fill, 2.4);
    ctx.beginPath();
    ctx.moveTo(48, 18);
    ctx.lineTo(72, 28);
    ctx.quadraticCurveTo(74, 50, 48, 76);
    ctx.quadraticCurveTo(22, 50, 24, 28);
    ctx.closePath();
    ctx.fillStyle = cloth.fill;
    ctx.fill();
    ink(ctx, 1.6);
    ctx.stroke();
    ellipse(ctx, 48, 46, 8, 8);
    fillStroke(ctx, metal.shine, 1.8);
    ctx.strokeStyle = metal.shade;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(48, 22);
    ctx.lineTo(48, 72);
    ctx.moveTo(28, 40);
    ctx.lineTo(68, 40);
    ctx.stroke();
    return;
  }

  if (core === "helm") {
    ctx.beginPath();
    ctx.moveTo(22, 50);
    ctx.quadraticCurveTo(20, 22, 48, 16);
    ctx.quadraticCurveTo(76, 22, 74, 50);
    ctx.lineTo(70, 62);
    ctx.quadraticCurveTo(48, 70, 26, 62);
    ctx.closePath();
    fillStroke(ctx, metal.fill, 2.3);
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(30, 42, 36, 8);
    ctx.fillStyle = metal.shine;
    ctx.beginPath();
    ctx.moveTo(30, 24);
    ctx.quadraticCurveTo(48, 18, 58, 26);
    ctx.quadraticCurveTo(44, 28, 30, 24);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, 16);
    ctx.lineTo(48, 8);
    ctx.lineTo(56, 14);
    fillStroke(ctx, cloth.trim, 1.6);
    return;
  }

  if (core === "hood") {
    ctx.beginPath();
    ctx.moveTo(48, 10);
    ctx.quadraticCurveTo(78, 18, 80, 48);
    ctx.quadraticCurveTo(76, 78, 62, 86);
    ctx.lineTo(34, 86);
    ctx.quadraticCurveTo(20, 78, 16, 48);
    ctx.quadraticCurveTo(18, 18, 48, 10);
    fillStroke(ctx, cloth.fill, 2.3);
    ctx.beginPath();
    ctx.moveTo(32, 36);
    ctx.quadraticCurveTo(48, 28, 64, 36);
    ctx.quadraticCurveTo(62, 62, 48, 68);
    ctx.quadraticCurveTo(34, 62, 32, 36);
    ctx.fillStyle = "#2a1c14";
    ctx.fill();
    ink(ctx, 1.6);
    ctx.stroke();
    ctx.fillStyle = cloth.trim;
    ctx.beginPath();
    ctx.moveTo(48, 10);
    ctx.lineTo(54, 20);
    ctx.lineTo(42, 20);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (core === "cloak") {
    ctx.beginPath();
    ctx.moveTo(48, 12);
    ctx.quadraticCurveTo(80, 24, 82, 52);
    ctx.lineTo(74, 86);
    ctx.lineTo(22, 86);
    ctx.lineTo(14, 52);
    ctx.quadraticCurveTo(16, 24, 48, 12);
    fillStroke(ctx, cloth.fill, 2.3);
    ctx.beginPath();
    ctx.moveTo(36, 22);
    ctx.quadraticCurveTo(48, 16, 60, 22);
    ctx.lineTo(56, 34);
    ctx.lineTo(40, 34);
    ctx.closePath();
    ctx.fillStyle = cloth.shade;
    ctx.fill();
    ctx.strokeStyle = cloth.trim;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(26, 48);
    ctx.quadraticCurveTo(48, 58, 70, 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, 34);
    ctx.lineTo(48, 84);
    ctx.stroke();
    return;
  }

  if (core === "gloves") {
    const glove = (x: number) => {
      ctx.beginPath();
      ctx.moveTo(x - 10, 70);
      ctx.lineTo(x - 12, 40);
      ctx.quadraticCurveTo(x - 14, 28, x - 6, 26);
      ctx.lineTo(x - 4, 38);
      ctx.lineTo(x - 2, 22);
      ctx.quadraticCurveTo(x + 2, 18, x + 4, 24);
      ctx.lineTo(x + 4, 38);
      ctx.lineTo(x + 8, 24);
      ctx.quadraticCurveTo(x + 14, 22, x + 12, 32);
      ctx.lineTo(x + 10, 42);
      ctx.lineTo(x + 16, 36);
      ctx.quadraticCurveTo(x + 20, 40, x + 14, 50);
      ctx.lineTo(x + 12, 70);
      ctx.closePath();
      fillStroke(ctx, cloth.fill, 2);
    };
    glove(32);
    glove(64);
    return;
  }

  if (core === "boots") {
    const boot = (x: number) => {
      ctx.beginPath();
      ctx.moveTo(x - 8, 22);
      ctx.lineTo(x + 8, 22);
      ctx.lineTo(x + 10, 58);
      ctx.quadraticCurveTo(x + 22, 62, x + 22, 74);
      ctx.lineTo(x - 12, 74);
      ctx.quadraticCurveTo(x - 14, 60, x - 8, 56);
      ctx.closePath();
      fillStroke(ctx, cloth.fill, 2.1);
      ctx.fillStyle = cloth.shade;
      ctx.fillRect(x - 12, 68, 34, 6);
    };
    boot(32);
    boot(64);
    return;
  }

  if (core === "belt") {
    ctx.beginPath();
    ctx.roundRect(12, 38, 72, 20, 6);
    fillStroke(ctx, cloth.fill, 2.2);
    ctx.beginPath();
    ctx.roundRect(38, 34, 20, 28, 4);
    fillStroke(ctx, metal.fill, 2);
    ctx.fillStyle = metal.shine;
    ctx.fillRect(44, 42, 8, 12);
    return;
  }

  ctx.beginPath();
  ctx.moveTo(28, 22);
  ctx.lineTo(38, 18);
  ctx.lineTo(42, 28);
  ctx.lineTo(54, 28);
  ctx.lineTo(58, 18);
  ctx.lineTo(68, 22);
  ctx.lineTo(78, 36);
  ctx.lineTo(70, 42);
  ctx.lineTo(72, 78);
  ctx.lineTo(24, 78);
  ctx.lineTo(26, 42);
  ctx.lineTo(18, 36);
  ctx.closePath();
  fillStroke(ctx, core === "plate" || core === "mail" ? metal.fill : cloth.fill, 2.3);

  if (core === "mail") {
    ctx.strokeStyle = metal.shade;
    ctx.lineWidth = 1.15;
    for (let y = 32; y < 74; y += 4.4) {
      for (let x = 28; x < 70; x += 4.4) {
        ctx.beginPath();
        ctx.arc(x + ((Math.round(y / 4.4) % 2) * 2.1), y, 1.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (core === "plate") {
    ctx.strokeStyle = metal.shade;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(48, 30);
    ctx.lineTo(48, 74);
    ctx.moveTo(30, 48);
    ctx.lineTo(66, 48);
    ctx.stroke();
    ctx.fillStyle = metal.shine;
    ctx.fillRect(32, 34, 10, 8);
  } else {
    ctx.strokeStyle = cloth.shade;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(32, 40);
    ctx.quadraticCurveTo(48, 46, 64, 40);
    ctx.stroke();
    ctx.fillStyle = cloth.trim;
    ctx.fillRect(28, 56, 40, 6);
    ctx.fillStyle = metal.fill;
    ctx.fillRect(44, 54, 8, 10);
    ink(ctx, 1.3);
    ctx.strokeRect(44, 54, 8, 10);
  }
}

function potionColor(name: string): { liquid: string; glow: string } {
  const lower = name.toLowerCase();
  if (lower.includes("mana")) return { liquid: "#3a6cb0", glow: "#8eb8e8" };
  if (lower.includes("antidote")) return { liquid: "#3f8a4a", glow: "#8fd48a" };
  if (lower.includes("strength")) return { liquid: "#b04a28", glow: "#e09060" };
  if (lower.includes("swift")) return { liquid: "#c4a030", glow: "#f0d878" };
  if (lower.includes("ward")) return { liquid: "#6a4aa0", glow: "#c0a0e0" };
  if (lower.includes("greater mending")) return { liquid: "#b06a28", glow: "#e8b060" };
  if (lower.includes("mending")) return { liquid: "#c48438", glow: "#f0c878" };
  if (lower.includes("greater healing")) return { liquid: "#8a1830", glow: "#e05068" };
  if (lower.includes("minor healing")) return { liquid: "#c45a68", glow: "#f0a0a8" };
  return { liquid: "#b03040", glow: "#e87880" };
}

function drawPotion(ctx: Ctx, id: number, name: string): void {
  const { liquid, glow } = potionColor(name);
  const skin = hasToken(name, "skin");
  const crystal = hasToken(name, "crystal");
  ctx.save();
  ctx.translate(48, 52);

  if (skin) {
    ctx.beginPath();
    ctx.moveTo(-8, -28);
    ctx.quadraticCurveTo(-22, -8, -18, 18);
    ctx.quadraticCurveTo(0, 34, 18, 18);
    ctx.quadraticCurveTo(22, -8, 8, -28);
    ctx.closePath();
    fillStroke(ctx, "#8a5a34", 2.2);
    ctx.fillStyle = liquid;
    ctx.beginPath();
    ctx.ellipse(0, 8, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c4a070";
    ctx.fillRect(-5, -34, 10, 8);
    ink(ctx, 1.6);
    ctx.strokeRect(-5, -34, 10, 8);
  } else if (crystal) {
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(16, -18);
    ctx.lineTo(18, 16);
    ctx.lineTo(0, 32);
    ctx.lineTo(-18, 16);
    ctx.lineTo(-16, -18);
    ctx.closePath();
    fillStroke(ctx, "rgba(210, 230, 236, 0.85)", 2.2);
    ctx.fillStyle = liquid;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.lineTo(12, 14);
    ctx.lineTo(0, 26);
    ctx.lineTo(-12, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(-8, -16);
    ctx.lineTo(-2, -28);
    ctx.lineTo(2, -14);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-7, -30);
    ctx.lineTo(7, -30);
    ctx.lineTo(8, -18);
    ctx.quadraticCurveTo(22, -10, 20, 12);
    ctx.quadraticCurveTo(18, 30, 0, 32);
    ctx.quadraticCurveTo(-18, 30, -20, 12);
    ctx.quadraticCurveTo(-22, -10, -8, -18);
    ctx.closePath();
    fillStroke(ctx, "rgba(220, 232, 230, 0.55)", 2.2);
    ctx.fillStyle = liquid;
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.quadraticCurveTo(-16, 26, 0, 28);
    ctx.quadraticCurveTo(16, 26, 16, 2);
    ctx.quadraticCurveTo(0, 8, -16, 2);
    ctx.fill();
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.45;
    ellipse(ctx, -6, 12, 5, 8);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.quadraticCurveTo(-14, 8, -8, 16);
    ctx.quadraticCurveTo(-6, 4, -8, -8);
    ctx.fill();
    ctx.fillStyle = "#c4a070";
    ctx.fillRect(-6, -38, 12, 10);
    ink(ctx, 1.7);
    ctx.strokeRect(-6, -38, 12, 10);
  }
  ctx.restore();
  void id;
}

function drawPoison(ctx: Ctx, id: number, name: string): void {
  const lower = name.toLowerCase();
  if (lower.includes("needle") || lower.includes("blade")) {
    ctx.save();
    ctx.translate(48, 50);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.lineTo(4, 10);
    ctx.lineTo(-4, 10);
    ctx.closePath();
    fillStroke(ctx, "#c5d0d4", 2);
    ctx.beginPath();
    ctx.roundRect(-5, 10, 10, 22, 2);
    fillStroke(ctx, "#5a3a22", 2);
    ctx.fillStyle = "#4a8a38";
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(2.4, -8);
    ctx.lineTo(-2.4, -8);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (lower.includes("smoke")) {
    ctx.fillStyle = "rgba(70, 90, 60, 0.55)";
    ellipse(ctx, 40, 36, 16, 12);
    ctx.fill();
    ellipse(ctx, 56, 30, 14, 11);
    ctx.fill();
    ellipse(ctx, 48, 22, 12, 10);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(34, 48, 28, 28, 6);
    fillStroke(ctx, "#6a4a30", 2.1);
    ctx.fillStyle = "#3f6a38";
    ellipse(ctx, 48, 62, 8, 6);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(48, 52);
  ctx.beginPath();
  ctx.roundRect(-16, -8, 32, 34, 4);
  fillStroke(ctx, "#5a6848", 2.2);
  ctx.fillStyle = "#2f4a28";
  ctx.fillRect(-12, 4, 24, 16);
  ctx.fillStyle = "#7aaa58";
  ellipse(ctx, -4, 10, 5, 4);
  ctx.fill();
  ctx.fillStyle = "#c4a070";
  ctx.fillRect(-8, -18, 16, 12);
  ink(ctx, 1.7);
  ctx.strokeRect(-8, -18, 16, 12);
  ctx.fillStyle = "#c4a060";
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(6, 12);
  ctx.lineTo(0, 20);
  ctx.lineTo(-6, 12);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.3);
  ctx.stroke();
  ctx.restore();
  void id;
}

function scrollSeal(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("fire")) return "#c44828";
  if (lower.includes("ice")) return "#5aa0c8";
  if (lower.includes("healing")) return "#3f8a4a";
  if (lower.includes("shadow")) return "#4a3a58";
  if (lower.includes("lightning")) return "#d0b040";
  return "#6a7a40";
}

function drawScroll(ctx: Ctx, id: number, name: string): void {
  const seal = scrollSeal(name);
  if (hasToken(name, "leaf")) {
    ctx.beginPath();
    ctx.moveTo(48, 14);
    ctx.quadraticCurveTo(78, 28, 74, 58);
    ctx.quadraticCurveTo(60, 84, 48, 86);
    ctx.quadraticCurveTo(36, 84, 22, 58);
    ctx.quadraticCurveTo(18, 28, 48, 14);
    fillStroke(ctx, "#6a8a40", 2.2);
    ctx.strokeStyle = "#3f5a24";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(48, 20);
    ctx.lineTo(48, 80);
    ctx.moveTo(48, 40);
    ctx.quadraticCurveTo(60, 44, 66, 52);
    ctx.moveTo(48, 52);
    ctx.quadraticCurveTo(36, 56, 30, 64);
    ctx.stroke();
    ellipse(ctx, 48, 48, 7, 7);
    fillStroke(ctx, seal, 1.6);
    return;
  }
  if (hasToken(name, "sigil") || hasToken(name, "charm")) {
    ellipse(ctx, 48, 48, 28, 28);
    fillStroke(ctx, "#e8d7a8", 2.3);
    ctx.strokeStyle = seal;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(48, 48, 16, 0.2, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, 28);
    ctx.lineTo(54, 48);
    ctx.lineTo(48, 68);
    ctx.lineTo(42, 48);
    ctx.closePath();
    fillStroke(ctx, seal, 1.6);
    return;
  }

  ctx.beginPath();
  ctx.moveTo(22, 18);
  ctx.quadraticCurveTo(18, 48, 24, 78);
  ctx.lineTo(72, 80);
  ctx.quadraticCurveTo(78, 48, 74, 16);
  ctx.closePath();
  fillStroke(ctx, "#efe0b4", 2.2);
  ctx.strokeStyle = "rgba(90, 58, 28, 0.45)";
  ctx.lineWidth = 1.3;
  for (let y = 30; y < 70; y += 8) {
    ctx.beginPath();
    ctx.moveTo(30, y + wobble(id, y, 1.2));
    ctx.quadraticCurveTo(48, y + 2, 66, y);
    ctx.stroke();
  }
  ellipse(ctx, 48, 22, 8, 8);
  fillStroke(ctx, seal, 1.8);
  ctx.fillStyle = "#efe0b4";
  ctx.fillRect(18, 74, 12, 10);
  ctx.fillRect(66, 76, 12, 10);
  ink(ctx, 1.5);
  ctx.strokeRect(18, 74, 12, 10);
  ctx.strokeRect(66, 76, 12, 10);
}

function drawMaterial(ctx: Ctx, id: number, name: string): void {
  const core = firstWord(name, ["herb", "ore", "hide", "crystal", "feather", "root", "mushroom", "stone", "cloth", "bone"], true)
    ?? ["herb", "ore", "crystal", "mushroom"][Math.abs(id) % 4]!;

  if (core === "herb") {
    ctx.strokeStyle = "#3f6a30";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(48, 82);
    ctx.quadraticCurveTo(46, 50, 50, 22);
    ctx.stroke();
    const leaf = (x: number, y: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(12, -8, 22, 0);
      ctx.quadraticCurveTo(12, 8, 0, 0);
      fillStroke(ctx, "#5a8a3c", 1.7);
      ctx.restore();
    };
    leaf(50, 30, -0.8);
    leaf(48, 42, 0.9);
    leaf(50, 54, -0.7);
    leaf(47, 64, 0.8);
    return;
  }
  if (core === "ore" || core === "stone") {
    ctx.beginPath();
    ctx.moveTo(22, 58);
    ctx.lineTo(30, 28);
    ctx.lineTo(52, 18);
    ctx.lineTo(76, 34);
    ctx.lineTo(74, 68);
    ctx.lineTo(48, 80);
    ctx.closePath();
    fillStroke(ctx, core === "ore" ? "#6a7078" : "#8a8070", 2.3);
    ctx.fillStyle = core === "ore" ? "#d4a84a" : "#b0a890";
    ctx.beginPath();
    ctx.moveTo(40, 36);
    ctx.lineTo(54, 30);
    ctx.lineTo(58, 44);
    ctx.lineTo(42, 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,240,0.35)";
    ctx.beginPath();
    ctx.moveTo(34, 32);
    ctx.lineTo(46, 24);
    ctx.lineTo(44, 36);
    ctx.fill();
    return;
  }
  if (core === "hide") {
    ctx.beginPath();
    ctx.moveTo(28, 16);
    ctx.quadraticCurveTo(18, 28, 22, 42);
    ctx.lineTo(16, 58);
    ctx.quadraticCurveTo(22, 80, 40, 84);
    ctx.quadraticCurveTo(48, 70, 56, 84);
    ctx.quadraticCurveTo(76, 78, 80, 56);
    ctx.lineTo(74, 40);
    ctx.quadraticCurveTo(80, 26, 68, 16);
    ctx.quadraticCurveTo(48, 24, 28, 16);
    fillStroke(ctx, "#8a5a34", 2.2);
    ctx.strokeStyle = "#5a381c";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(34, 40);
    ctx.quadraticCurveTo(48, 50, 64, 38);
    ctx.stroke();
    return;
  }
  if (core === "cloth") {
    ctx.beginPath();
    ctx.moveTo(20, 28);
    ctx.quadraticCurveTo(36, 18, 50, 26);
    ctx.quadraticCurveTo(70, 16, 78, 30);
    ctx.lineTo(74, 74);
    ctx.quadraticCurveTo(50, 84, 24, 72);
    ctx.closePath();
    fillStroke(ctx, "#c4b48a", 2.2);
    ctx.strokeStyle = "#8a7850";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(30, 40);
    ctx.quadraticCurveTo(48, 48, 66, 38);
    ctx.moveTo(28, 56);
    ctx.quadraticCurveTo(48, 64, 68, 54);
    ctx.stroke();
    return;
  }
  if (core === "crystal") {
    ctx.beginPath();
    ctx.moveTo(48, 12);
    ctx.lineTo(70, 40);
    ctx.lineTo(60, 82);
    ctx.lineTo(34, 80);
    ctx.lineTo(24, 42);
    ctx.closePath();
    fillStroke(ctx, "#7ec0d0", 2.3);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(48, 18);
    ctx.lineTo(58, 40);
    ctx.lineTo(46, 44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(28, 50);
    ctx.lineTo(40, 22);
    ctx.lineTo(36, 70);
    ctx.closePath();
    fillStroke(ctx, "#5a98b0", 1.8);
    return;
  }
  if (core === "feather") {
    ctx.save();
    ctx.translate(48, 50);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.quadraticCurveTo(-16, 8, -4, -36);
    ctx.quadraticCurveTo(18, 4, 0, 38);
    fillStroke(ctx, "#d8c8a0", 2.1);
    ctx.strokeStyle = "#6a5438";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.lineTo(-2, -32);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (core === "root") {
    ctx.strokeStyle = "#6a4424";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(48, 18);
    ctx.quadraticCurveTo(40, 40, 50, 58);
    ctx.quadraticCurveTo(62, 74, 40, 84);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(50, 50);
    ctx.quadraticCurveTo(30, 58, 22, 74);
    ctx.moveTo(52, 62);
    ctx.quadraticCurveTo(70, 66, 76, 80);
    ctx.stroke();
    ink(ctx, 1.4);
    ctx.beginPath();
    ctx.moveTo(48, 18);
    ctx.quadraticCurveTo(40, 40, 50, 58);
    ctx.stroke();
    return;
  }
  if (core === "mushroom") {
    ctx.beginPath();
    ctx.roundRect(40, 48, 16, 30, 4);
    fillStroke(ctx, "#efe0c0", 2);
    ctx.beginPath();
    ctx.moveTo(18, 50);
    ctx.quadraticCurveTo(20, 18, 48, 16);
    ctx.quadraticCurveTo(76, 18, 78, 50);
    ctx.quadraticCurveTo(48, 58, 18, 50);
    fillStroke(ctx, "#b04038", 2.2);
    ctx.fillStyle = "#f0d8c0";
    ellipse(ctx, 36, 34, 5, 4);
    ctx.fill();
    ellipse(ctx, 56, 30, 4, 3.2);
    ctx.fill();
    ellipse(ctx, 48, 42, 3.4, 2.6);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(48, 50);
  ctx.rotate(-0.4);
  ctx.beginPath();
  ctx.roundRect(-6, -28, 12, 56, 5);
  fillStroke(ctx, "#efe4cc", 2.1);
  ellipse(ctx, 0, -30, 10, 8);
  fillStroke(ctx, "#efe4cc", 2);
  ellipse(ctx, 0, 30, 10, 8);
  fillStroke(ctx, "#efe4cc", 2);
  ctx.restore();
}

function drawTrinket(ctx: Ctx, id: number, name: string): void {
  const core = firstWord(name, ["ring", "amulet", "coin", "die", "quill", "mirror", "key", "doll"], true)
    ?? ["ring", "amulet", "key", "mirror"][Math.abs(id) % 4]!;
  const metal = metalTone(name, id);

  if (core === "ring") {
    ellipse(ctx, 48, 52, 24, 24);
    fillStroke(ctx, metal.fill, 3);
    ellipse(ctx, 48, 52, 14, 14);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ink(ctx, 2);
    ctx.stroke();
    ellipse(ctx, 48, 28, 8, 7);
    fillStroke(ctx, hasWord(name, "holy") ? "#e8d070" : "#6ab0c8", 1.8);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ellipse(ctx, 45, 26, 2.4, 1.8);
    ctx.fill();
    return;
  }
  if (core === "amulet") {
    ctx.strokeStyle = metal.fill;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(48, 28, 16, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ink(ctx, 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, 40);
    ctx.lineTo(66, 58);
    ctx.lineTo(48, 82);
    ctx.lineTo(30, 58);
    ctx.closePath();
    fillStroke(ctx, metal.fill, 2.2);
    ellipse(ctx, 48, 60, 8, 8);
    fillStroke(ctx, "#7a4aa0", 1.6);
    return;
  }
  if (core === "coin") {
    ellipse(ctx, 48, 50, 28, 28);
    fillStroke(ctx, "#d4a84a", 2.4);
    ellipse(ctx, 48, 50, 20, 20);
    ink(ctx, 1.6);
    ctx.stroke();
    ctx.fillStyle = "#8a6420";
    ctx.font = "bold 22px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✦", 48, 52);
    return;
  }
  if (core === "die") {
    ctx.beginPath();
    ctx.moveTo(28, 34);
    ctx.lineTo(52, 20);
    ctx.lineTo(76, 34);
    ctx.lineTo(52, 48);
    ctx.closePath();
    fillStroke(ctx, "#efe4cc", 2);
    ctx.beginPath();
    ctx.moveTo(28, 34);
    ctx.lineTo(52, 48);
    ctx.lineTo(52, 78);
    ctx.lineTo(28, 64);
    ctx.closePath();
    fillStroke(ctx, "#d8c8a4", 2);
    ctx.beginPath();
    ctx.moveTo(76, 34);
    ctx.lineTo(52, 48);
    ctx.lineTo(52, 78);
    ctx.lineTo(76, 64);
    ctx.closePath();
    fillStroke(ctx, "#c4b08a", 2);
    ctx.fillStyle = INK;
    ellipse(ctx, 40, 52, 2.4, 2.4);
    ctx.fill();
    ellipse(ctx, 40, 62, 2.4, 2.4);
    ctx.fill();
    ellipse(ctx, 64, 50, 2.4, 2.4);
    ctx.fill();
    return;
  }
  if (core === "quill") {
    ctx.save();
    ctx.translate(48, 50);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.quadraticCurveTo(-14, 4, -2, -36);
    ctx.quadraticCurveTo(16, 2, 0, 36);
    fillStroke(ctx, "#efe6d0", 2.1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(-1, -32);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (core === "mirror") {
    ellipse(ctx, 48, 46, 26, 30);
    fillStroke(ctx, metal.fill, 2.4);
    ellipse(ctx, 48, 46, 18, 22);
    fillStroke(ctx, "#b8d0dc", 1.8);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(38, 30);
    ctx.quadraticCurveTo(34, 46, 40, 58);
    ctx.quadraticCurveTo(44, 44, 42, 30);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(44, 74, 8, 12, 2);
    fillStroke(ctx, metal.shade, 1.6);
    return;
  }
  if (core === "key") {
    ctx.save();
    ctx.translate(48, 50);
    ctx.rotate(-0.5);
    ellipse(ctx, 0, -22, 14, 14);
    fillStroke(ctx, metal.fill, 2.2);
    ellipse(ctx, 0, -22, 6, 6);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ink(ctx, 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-3.4, -10, 6.8, 42);
    fillStroke(ctx, metal.fill, 2);
    ctx.fillRect(3, 18, 10, 5);
    ctx.fillRect(3, 26, 8, 5);
    ink(ctx, 1.6);
    ctx.strokeRect(3, 18, 10, 5);
    ctx.strokeRect(3, 26, 8, 5);
    ctx.restore();
    return;
  }
  ellipse(ctx, 48, 30, 14, 14);
  fillStroke(ctx, "#e8c8a0", 2.1);
  ctx.fillStyle = INK;
  ellipse(ctx, 43, 28, 1.8, 2.2);
  ctx.fill();
  ellipse(ctx, 53, 28, 1.8, 2.2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(32, 46);
  ctx.quadraticCurveTo(48, 42, 64, 46);
  ctx.lineTo(70, 80);
  ctx.lineTo(26, 80);
  ctx.closePath();
  fillStroke(ctx, "#8a4a58", 2.1);
  ctx.strokeStyle = "#e8c8a0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 58);
  ctx.lineTo(18, 70);
  ctx.moveTo(68, 58);
  ctx.lineTo(78, 70);
  ctx.stroke();
}

function drawGold(ctx: Ctx, id: number): void {
  const coin = (x: number, y: number, rx: number, ry: number) => {
    ellipse(ctx, x, y, rx, ry);
    fillStroke(ctx, "#d4a84a", 2);
    ellipse(ctx, x, y - 1, rx * 0.62, ry * 0.55);
    ctx.strokeStyle = "#8a6420";
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 236, 170, 0.55)";
    ellipse(ctx, x - rx * 0.25, y - ry * 0.3, rx * 0.22, ry * 0.16);
    ctx.fill();
  };
  coin(34, 62, 18, 12);
  coin(60, 64, 18, 12);
  coin(46, 50, 20, 13);
  coin(38, 38, 16, 11);
  coin(58, 36, 16, 11);
  coin(48, 24, 15, 10);
  void id;
}

export function paintItemArt(ctx: Ctx, kind: string, id: number, rarity?: string, name = "", element?: string): void {
  const size = ctx.canvas.width;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, size, size);
  ctx.scale(size / 96, size / 96);

  paper(ctx, id, rarity);
  const label = name || kind;
  if (kind === "gold") drawGold(ctx, id);
  else if (kind === "weapon") drawWeapon(ctx, id, label);
  else if (kind === "armor") drawArmor(ctx, id, label);
  else if (kind === "potion") drawPotion(ctx, id, label);
  else if (kind === "poison") drawPoison(ctx, id, label);
  else if (kind === "scroll") drawScroll(ctx, id, label + (element ? ` of ${element}` : ""));
  else if (kind === "trinket") drawTrinket(ctx, id, label);
  else drawMaterial(ctx, id, label);

  rarityFrame(ctx, rarity);
  ctx.restore();
}
