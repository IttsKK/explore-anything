import type { WorkspaceDocument } from "@explore/protocol";
import type { Api, Theme, ThumbInfo } from "../lib/api.ts";

/** Browser stand-in for the desktop app (dev only): workspaces and settings live in localStorage. */
const KEY = "exa:dev:docs";
const SETTINGS = "exa:dev:settings";
const THUMBS = "exa:dev:thumbs";

/** Dev thumbnails, as data URLs by "<id> <theme>". Shared with home's fixtures, so a fixture lesson can show a real picture. */
export const devThumbs = {
  all: () => read<Record<string, { data: string; saved: number }>>(THUMBS, {}),
  async save(id: string, theme: Theme, image: Blob): Promise<void> {
    const data = await new Promise<string>((r) => {
      const reader = new FileReader();
      reader.onload = () => r(String(reader.result));
      reader.readAsDataURL(image);
    });
    // The newest few only: localStorage is small, and lessons share it.
    const kept = Object.entries({ ...devThumbs.all(), [`${id} ${theme}`]: { data, saved: Date.now() } }).sort((a, b) => b[1].saved - a[1].saved);
    write(THUMBS, Object.fromEntries(kept.slice(0, 30)));
  },
  async load(id: string, theme: Theme): Promise<Blob | undefined> {
    const data = devThumbs.all()[`${id} ${theme}`]?.data;
    return data ? fetch(data).then((r) => r.blob()) : undefined;
  },
  list: async (): Promise<ThumbInfo[]> =>
    Object.entries(devThumbs.all()).map(([key, t]) => {
      const [id, theme] = key.split(" ") as [string, Theme];
      return { id, theme, saved: t.saved };
    }),
  drop(id: string): void {
    write(THUMBS, Object.fromEntries(Object.entries(devThumbs.all()).filter(([key]) => !key.startsWith(`${id} `))));
  },
};

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: dev only, ignore */
  }
}

const docs = () => read<Record<string, WorkspaceDocument>>(KEY, {});

/** Moves this tab to another view, keeping dev parameters (theme, embed). */
function go(params: Record<string, string>): void {
  const url = new URL(location.href);
  for (const key of ["view", "workspace", "hub", "fixture"]) url.searchParams.delete(key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  location.assign(url);
}

export const browserApi: Api = {
  async loadWorkspace(id) {
    return docs()[id];
  },
  async saveWorkspace(doc) {
    write(KEY, { ...docs(), [doc.workspace.id]: doc });
  },
  async listWorkspaces() {
    return Object.values(docs());
  },
  async deleteWorkspace(id) {
    const { [id]: _gone, ...rest } = docs();
    write(KEY, rest);
    devThumbs.drop(id);
  },
  // Only for a saved lesson, as in the app: demo and studio lessons aren't saved, and would fill storage.
  saveThumbnail: async (id, theme, image) => (id in docs() ? devThumbs.save(id, theme, image) : undefined),
  loadThumbnail: (id, theme) => devThumbs.load(id, theme),
  async listThumbnails() {
    const saved = docs();
    return (await devThumbs.list()).filter((t) => t.id in saved);
  },
  // Dev has no folder to write to: it comes down as a file.
  async keepRecording(name, data) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data), download: `${name}.rec` });
    a.click();
    return `Downloads/${name}.rec`;
  },
  async loadSettings() {
    return read(SETTINGS, {});
  },
  async saveSettings(settings) {
    write(SETTINGS, settings);
  },
  async openLesson(id) {
    go({ view: "workspace", workspace: id });
  },
  async goHome() {
    go({ view: "home" });
  },
  async homeReady() {},
};
