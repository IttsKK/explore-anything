import { appendFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { paths } from "../paths.ts";

/**
 * Lessons, their pictures and settings on disk, exactly as the desktop app keeps them
 * (app/src-tauri/src/store.rs and thumbs.rs): the same files, so someone can move between
 * the two and find everything where they left it.
 */
type Json = Record<string, unknown>;

/** Ids come from a page: plain names only, so a path can't escape the folder. */
export function safeId(id: unknown): string {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error("invalid lesson id");
  return id;
}

const file = (id: unknown) => join(paths.workspaces(), `${safeId(id)}.json`);

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

/** Through a temporary file, so a crash never leaves half of one. */
export function writeAtomic(path: string, contents: string | Uint8Array, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, contents, mode === undefined ? {} : { mode });
  renameSync(tmp, path);
}

const names = (): string[] => {
  try {
    return readdirSync(paths.workspaces());
  } catch {
    return [];
  }
};

export const store = {
  exists: (id: string): boolean => {
    try {
      return statSync(file(id)).isFile();
    } catch {
      return false;
    }
  },
  load: (id: unknown): unknown => readJson(file(id)),
  save(doc: unknown): void {
    const id = ((doc as Json | null)?.workspace as Json | undefined)?.id;
    writeAtomic(file(id), JSON.stringify(doc));
  },
  list: (): unknown[] => names().filter((f) => f.endsWith(".json")).map((f) => readJson(join(paths.workspaces(), f))).filter((d) => d !== undefined),
  remove(id: unknown): void {
    rmSync(file(id));
    for (const t of THEMES) for (const k of KINDS) rmSync(thumbFile(safeId(id), t, k), { force: true });
  },
  settings: (): unknown => {
    const saved = readJson(paths.settings());
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  },
  saveSettings(settings: unknown): void {
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("settings must be an object");
    writeAtomic(paths.settings(), JSON.stringify(settings));
  },
};

/** Tens of seconds of small pictures; anything past this is a mistake. */
const MAX_RECORDING = 120_000_000;

/** Something the learner chose to keep, in ~/.explore-anything/recordings: written in pieces, readable only by them. Returns where it is. */
export function keepRecording(name: unknown, piece: Uint8Array, first: boolean): string {
  const path = join(paths.recordings(), `${safeId(name)}.rec`);
  mkdirSync(dirname(path), { recursive: true });
  if (first) writeFileSync(path, piece, { mode: 0o600 });
  else {
    if (statSync(path).size + piece.length > MAX_RECORDING) throw new Error("recording too large");
    appendFileSync(path, piece);
  }
  return path;
}

const THEMES = ["light", "dark"] as const;
const KINDS = ["webp", "jpg", "png"] as const;
const SUFFIX = ".thumb.";
const MAX_THUMB = 512 * 1024;
const thumbFile = (id: string, theme: string, kind: string) => join(paths.workspaces(), `${id}${SUFFIX}${theme}.${kind}`);

function themeOf(theme: unknown): string {
  if (!THEMES.includes(theme as "light")) throw new Error("unknown theme");
  return theme as string;
}

/** What the bytes are, from their first few: only the kinds of image a page makes. */
function kindOf(b: Uint8Array): (typeof KINDS)[number] | undefined {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  return text(1, 4) === "PNG" ? "png" : undefined;
}

export const thumbs = {
  save(id: unknown, theme: unknown, bytes: Uint8Array): void {
    const [lesson, look] = [safeId(id), themeOf(theme)];
    const kind = kindOf(bytes);
    if (bytes.length > MAX_THUMB || !kind || !store.exists(lesson)) throw new Error("not a lesson picture");
    writeAtomic(thumbFile(lesson, look, kind), bytes);
    for (const other of KINDS) if (other !== kind) rmSync(thumbFile(lesson, look, other), { force: true });
  },
  load(id: unknown, theme: unknown): Uint8Array | undefined {
    const [lesson, look] = [safeId(id), themeOf(theme)];
    for (const kind of KINDS) {
      try {
        return readFileSync(thumbFile(lesson, look, kind));
      } catch {
        // Not this kind.
      }
    }
    return undefined;
  },
  list: () =>
    names().flatMap((name) => {
      const [, id, theme] = /^([A-Za-z0-9_-]+)\.thumb\.(light|dark)\.(?:webp|jpg|png)$/.exec(name) ?? [];
      return id && theme && store.exists(id) ? [{ id, theme, saved: Math.floor(statSync(join(paths.workspaces(), name)).mtimeMs) }] : [];
    }),
};
