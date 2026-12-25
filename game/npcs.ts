import { findNearestWalkable, inVillage, walkable, type WorldMap } from "./world";
import { REGIONS } from "./regions";

export type WildNpc = {
  id: string;
  name: string;
  x: number;
  y: number;
  region: number;
  kind: "kill" | "fetch";
  cloak: string;
  hood: string;
};

const WILD_NPC_SPECS: Array<Omit<WildNpc, "x" | "y"> & { x: number; y: number }> = [
  { id: "lina", name: "Lina the Scout", x: 74, y: 54, region: 0, kind: "kill", cloak: "#3d6a38", hood: "#c4a060" },
  { id: "pell", name: "Pell the Hermit", x: 146, y: 52, region: 1, kind: "fetch", cloak: "#5a3c22", hood: "#8a6238" },
  { id: "sera", name: "Sera of the Reeds", x: 214, y: 50, region: 2, kind: "kill", cloak: "#3d5a48", hood: "#8fbf4a" },
  { id: "bram", name: "Bram the Climber", x: 286, y: 58, region: 3, kind: "fetch", cloak: "#6d7380", hood: "#c5ced8" },
  { id: "yara", name: "Yara Frost-Eye", x: 356, y: 46, region: 4, kind: "kill", cloak: "#d5d2c8", hood: "#6a8aaa" },
  { id: "omar", name: "Omar the Dune Guide", x: 392, y: 50, region: 5, kind: "fetch", cloak: "#c2a15a", hood: "#8a3028" },
];

function wildSpot(world: WorldMap, x: number, y: number): { x: number; y: number } {
  const start = findNearestWalkable(world, x, y);
  if (!inVillage(world, start.x, start.y) && walkable(world, start.x, start.y)) return start;
  for (let r = 1; r < 20; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!walkable(world, nx, ny) || inVillage(world, nx, ny)) continue;
        return { x: nx, y: ny };
      }
    }
  }
  return start;
}

export function wildNpcs(world: WorldMap): WildNpc[] {
  return WILD_NPC_SPECS.map((spec) => {
    const spot = wildSpot(world, spec.x, spec.y);
    return { ...spec, x: spot.x, y: spot.y };
  });
}

export function wildNpcByName(world: WorldMap, name: string): WildNpc | null {
  return wildNpcs(world).find((npc) => npc.name === name) ?? null;
}

export function wildNpcAt(world: WorldMap, x: number, y: number, radius = 1): WildNpc | null {
  for (const npc of wildNpcs(world)) {
    if (Math.abs(npc.x - x) + Math.abs(npc.y - y) <= radius) return npc;
  }
  return null;
}

export function wildNpcOnTile(world: WorldMap, x: number, y: number): boolean {
  return wildNpcs(world).some((npc) => npc.x === x && npc.y === y);
}

export function regionNpc(world: WorldMap, region: number): WildNpc {
  const npcs = wildNpcs(world);
  return npcs[Math.max(0, Math.min(npcs.length - 1, region))]!;
}

export function villageNpcNames(): string[] {
  return ["Brynja the Smith", "Holm the Hunter", "Disa the Herbalist", "Sten the Guard"];
}

export function isWildNpcName(name: string): boolean {
  return WILD_NPC_SPECS.some((npc) => npc.name === name);
}

export function onwardHint(region: number): string {
  const next = REGIONS[region + 1];
  if (!next) return "The far road still holds more country to walk.";
  return `The road onward leads to ${next.villageName} in ${next.name}.`;
}
