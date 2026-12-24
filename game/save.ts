import type { SaveBlob } from "./types";

const COOKIE = "idle_quest";
const LOCAL = "idle_quest_full";

function encode(save: SaveBlob): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

function decode(raw: string): SaveBlob | null {
  try {
    const json = decodeURIComponent(escape(atob(raw)));
    const parsed = JSON.parse(json) as SaveBlob;
    if (parsed?.version !== 1 || !parsed.hero || typeof parsed.hero.x !== "number" || typeof parsed.worldSeed !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function readCookie(name: string): string | null {
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    if (part.startsWith(`${name}=`)) return decodeURIComponent(part.slice(name.length + 1));
  }
  return null;
}

function cookiePath(): string {
  const path = window.location.pathname;
  if (path.endsWith("/")) return path;
  const slash = path.lastIndexOf("/");
  return slash <= 0 ? "/" : path.slice(0, slash + 1);
}

export function loadLocalSave(): SaveBlob | null {
  const cookie = readCookie(COOKIE);
  if (cookie) {
    const fromCookie = decode(cookie);
    if (fromCookie) return fromCookie;
    if (cookie === "stored") {
      const full = localStorage.getItem(LOCAL);
      if (full) return decode(full);
    }
  }
  const full = localStorage.getItem(LOCAL);
  if (full) return decode(full);
  return null;
}

export function writeLocalSave(save: SaveBlob): void {
  const packed = encode(save);
  localStorage.setItem(LOCAL, packed);
  const cookieValue = packed.length < 3500 ? packed : "stored";
  document.cookie = `${COOKIE}=${encodeURIComponent(cookieValue)}; path=${cookiePath()}; max-age=31536000; samesite=lax`;
}

export type LeaderRow = {
  displayName: string;
  heroName: string;
  race: string;
  classId: string;
  level: number;
  xp: number;
  you: boolean;
};

export function localLeaderboard(): LeaderRow[] {
  const save = loadLocalSave();
  if (!save) return [];
  return [{
    displayName: "You",
    heroName: save.hero.name,
    race: save.hero.race,
    classId: save.hero.classId,
    level: save.hero.level,
    xp: save.hero.xp,
    you: true,
  }];
}
