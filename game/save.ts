import type { SaveBlob } from "./types";

const COOKIE = "idle_quest";
const LOCAL = "idle_quest_full";

function encode(save: SaveBlob): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

export function isSaveBlob(value: unknown): value is SaveBlob {
  const parsed = value as SaveBlob;
  return Boolean(parsed && parsed.version === 1 && parsed.hero && typeof parsed.hero.x === "number" && typeof parsed.worldSeed === "number");
}

function decode(raw: string): SaveBlob | null {
  try {
    const json = decodeURIComponent(escape(atob(raw)));
    const parsed = JSON.parse(json) as SaveBlob;
    return isSaveBlob(parsed) ? parsed : null;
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

function readLocal(): SaveBlob | null {
  try {
    const full = localStorage.getItem(LOCAL);
    if (full) return decode(full);
  } catch {
    return null;
  }
  return null;
}

function saveStamp(save: SaveBlob): number {
  return save.savedAt ?? save.createdAt ?? 0;
}

function richerSave(local: SaveBlob, cookie: SaveBlob): SaveBlob {
  const localStamp = saveStamp(local);
  const cookieStamp = saveStamp(cookie);
  if (localStamp !== cookieStamp) return localStamp > cookieStamp ? local : cookie;
  if (Boolean(local.explored) !== Boolean(cookie.explored)) return local.explored ? local : cookie;
  if (local.hero.x !== cookie.hero.x || local.hero.y !== cookie.hero.y) return local;
  return local;
}

export function loadLocalSave(): SaveBlob | null {
  const fromLocal = readLocal();
  const cookie = readCookie(COOKIE);
  const fromCookie = cookie && cookie !== "stored" ? decode(cookie) : null;
  if (fromLocal && fromCookie) return richerSave(fromLocal, fromCookie);
  if (fromLocal) return fromLocal;
  if (fromCookie) return fromCookie;
  if (cookie === "stored") return readLocal();
  return null;
}

export function writeLocalSave(save: SaveBlob): void {
  save.savedAt = Date.now();
  const packed = encode(save);
  try {
    localStorage.setItem(LOCAL, packed);
  } catch {
    // Keep going so a cookie fallback can still store a small save.
  }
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
