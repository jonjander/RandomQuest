import { isSaveBlob } from "./save";
import type { SaveBlob } from "./types";

export const PROGRESS_PREFIX = "RQ1";
export const PROGRESS_CHUNK = 850;

export type ProgressPart = {
  token: string;
  part: number;
  total: number;
  chunk: string;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const value of bytes) binary += String.fromCharCode(value);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(text: string): Uint8Array {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function tokenFor(packed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < packed.length; i++) {
    hash ^= packed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function formatProgressPart(token: string, part: number, total: number, chunk: string): string {
  return `${PROGRESS_PREFIX}.${token}.${part}.${total}.${chunk}`;
}

export function parseProgressPart(raw: string): ProgressPart | null {
  const text = raw.trim();
  const match = /^RQ1\.([0-9a-f]{8})\.(\d+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(text);
  if (!match) return null;
  const part = Number(match[2]);
  const total = Number(match[3]);
  if (!Number.isInteger(part) || !Number.isInteger(total) || part < 1 || total < 1 || part > total) return null;
  return { token: match[1]!, part, total, chunk: match[4]! };
}

export async function packProgress(save: SaveBlob): Promise<{ text: string; parts: string[]; token: string }> {
  const json = JSON.stringify(save);
  const packed = bytesToBase64Url(await gzipBytes(new TextEncoder().encode(json)));
  const token = tokenFor(packed);
  const chunks: string[] = [];
  for (let i = 0; i < packed.length; i += PROGRESS_CHUNK) chunks.push(packed.slice(i, i + PROGRESS_CHUNK));
  if (chunks.length === 0) chunks.push("");
  const parts = chunks.map((chunk, index) => formatProgressPart(token, index + 1, chunks.length, chunk));
  return { text: parts.join("\n"), parts, token };
}

export async function unpackProgressPayload(packed: string): Promise<SaveBlob | null> {
  try {
    const json = new TextDecoder().decode(await gunzipBytes(base64UrlToBytes(packed)));
    const parsed = JSON.parse(json) as unknown;
    return isSaveBlob(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export class ProgressCollector {
  token = "";
  total = 0;
  private chunks = new Map<number, string>();

  reset(): void {
    this.token = "";
    this.total = 0;
    this.chunks.clear();
  }

  get received(): number {
    return this.chunks.size;
  }

  missing(): number[] {
    const missing: number[] = [];
    for (let part = 1; part <= this.total; part++) {
      if (!this.chunks.has(part)) missing.push(part);
    }
    return missing;
  }

  add(raw: string): { ok: boolean; complete: boolean; message: string } {
    const lines = raw.split(/\s+/).map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) return { ok: false, complete: false, message: "No progress text found." };
    let added = 0;
    for (const line of lines) {
      const parsed = parseProgressPart(line);
      if (!parsed) {
        if (lines.length === 1) return { ok: false, complete: false, message: "That text is not a Random Quest progress code." };
        continue;
      }
      if (this.token && (parsed.token !== this.token || parsed.total !== this.total)) {
        this.reset();
      }
      this.token = parsed.token;
      this.total = parsed.total;
      this.chunks.set(parsed.part, parsed.chunk);
      added += 1;
    }
    if (added === 0) return { ok: false, complete: false, message: "That text is not a Random Quest progress code." };
    const complete = this.total > 0 && this.chunks.size === this.total;
    if (complete) return { ok: true, complete: true, message: `All ${this.total} part${this.total === 1 ? "" : "s"} collected.` };
    return {
      ok: true,
      complete: false,
      message: `Collected ${this.chunks.size} of ${this.total}. Still need part ${this.missing().join(", ")}.`,
    };
  }

  async finish(): Promise<SaveBlob | null> {
    if (this.total < 1 || this.chunks.size !== this.total) return null;
    let packed = "";
    for (let part = 1; part <= this.total; part++) {
      const chunk = this.chunks.get(part);
      if (!chunk) return null;
      packed += chunk;
    }
    if (tokenFor(packed) !== this.token) return null;
    return unpackProgressPayload(packed);
  }
}

export async function unpackProgressText(text: string): Promise<SaveBlob | null> {
  const collector = new ProgressCollector();
  const added = collector.add(text);
  if (!added.complete) return null;
  return collector.finish();
}
