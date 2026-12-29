import type { BiomeId } from "./types";

export type RegionId = "meadow" | "deepwood" | "mire" | "stonepass" | "frostmarch" | "sunwaste";

export type HouseSpec = {
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  style: number;
};

export type RegionDef = {
  id: RegionId;
  name: string;
  biome: BiomeId;
  danger: number;
  villageName: string;
  villageX: number;
  villageY: number;
  gateX: number;
  houses: HouseSpec[];
};

export const REGIONS: RegionDef[] = [
  {
    id: "meadow",
    name: "Hearth Meadow",
    biome: "plains",
    danger: 0,
    villageName: "Hearthwick",
    villageX: 48,
    villageY: 48,
    gateX: 117,
    houses: [
      { x: -6, y: -7, w: 5, h: 4, doorX: -4, doorY: -4, style: 0 },
      { x: 2, y: -7, w: 5, h: 4, doorX: 4, doorY: -4, style: 1 },
      { x: -6, y: 3, w: 5, h: 4, doorX: -4, doorY: 6, style: 2 },
      { x: 2, y: 3, w: 5, h: 4, doorX: 4, doorY: 6, style: 3 },
    ],
  },
  {
    id: "deepwood",
    name: "Deepwood",
    biome: "forest",
    danger: 2,
    villageName: "Oakrest",
    villageX: 185,
    villageY: 62,
    gateX: 250,
    houses: [
      { x: -7, y: -6, w: 6, h: 4, doorX: -4, doorY: -3, style: 2 },
      { x: 2, y: -5, w: 5, h: 5, doorX: 4, doorY: -1, style: 2 },
      { x: -3, y: 3, w: 6, h: 4, doorX: 0, doorY: 6, style: 1 },
    ],
  },
  {
    id: "mire",
    name: "Reed Mire",
    biome: "swamp",
    danger: 4,
    villageName: "Reedhaven",
    villageX: 315,
    villageY: 38,
    gateX: 380,
    houses: [
      { x: -7, y: -5, w: 4, h: 4, doorX: -5, doorY: -2, style: 0 },
      { x: 3, y: -6, w: 4, h: 4, doorX: 5, doorY: -3, style: 0 },
      { x: -6, y: 3, w: 4, h: 4, doorX: -4, doorY: 6, style: 2 },
      { x: 2, y: 4, w: 4, h: 3, doorX: 4, doorY: 6, style: 2 },
    ],
  },
  {
    id: "stonepass",
    name: "Stonepass",
    biome: "mountain",
    danger: 6,
    villageName: "Highcairn",
    villageX: 445,
    villageY: 70,
    gateX: 510,
    houses: [
      { x: -7, y: -6, w: 6, h: 5, doorX: -4, doorY: -2, style: 3 },
      { x: 2, y: -6, w: 6, h: 5, doorX: 5, doorY: -2, style: 3 },
      { x: -3, y: 3, w: 6, h: 4, doorX: 0, doorY: 6, style: 3 },
    ],
  },
  {
    id: "frostmarch",
    name: "Frostmarch",
    biome: "tundra",
    danger: 8,
    villageName: "Whitebarrow",
    villageX: 575,
    villageY: 34,
    gateX: 640,
    houses: [
      { x: -6, y: -6, w: 5, h: 4, doorX: -4, doorY: -3, style: 3 },
      { x: 2, y: -6, w: 5, h: 4, doorX: 4, doorY: -3, style: 1 },
      { x: -2, y: 3, w: 5, h: 4, doorX: 0, doorY: 6, style: 3 },
    ],
  },
  {
    id: "sunwaste",
    name: "Sunwaste",
    biome: "desert",
    danger: 10,
    villageName: "Dunewatch",
    villageX: 705,
    villageY: 56,
    gateX: 9999,
    houses: [
      { x: -6, y: -5, w: 5, h: 4, doorX: -4, doorY: -2, style: 0 },
      { x: 2, y: 2, w: 5, h: 4, doorX: 4, doorY: 5, style: 0 },
    ],
  },
];

export function regionIndexAt(x: number, _y: number): number {
  for (let i = 0; i < REGIONS.length; i++) {
    if (x < REGIONS[i]!.gateX) return i;
  }
  return REGIONS.length - 1;
}

export function regionAt(x: number, y: number): RegionDef {
  return REGIONS[regionIndexAt(x, y)]!;
}

export function regionByVillageId(id: number): RegionDef {
  return REGIONS[Math.max(0, Math.min(REGIONS.length - 1, id))]!;
}

export function nextRegion(index: number): RegionDef | null {
  return REGIONS[index + 1] ?? null;
}
