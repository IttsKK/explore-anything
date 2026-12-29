import { inPieces } from "../lib/pieces.ts";
import type { Api, ThumbInfo } from "../lib/api.ts";

/** The app's API over HTTP, for lessons in a browser (server/src/browser/host.ts), kept in the same files. */
async function call<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`/api/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${name}: ${await res.text()}`);
  return (await res.json()) as T;
}

async function base64(image: Blob): Promise<string> {
  let binary = "";
  for (const byte of new Uint8Array(await image.arrayBuffer())) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export const webApi: Api = {
  loadWorkspace: async (id) => (await call<never>("loadWorkspace", { id })) ?? undefined,
  saveWorkspace: (document) => call("saveWorkspace", { document }),
  listWorkspaces: () => call("listWorkspaces"),
  deleteWorkspace: (id) => call("deleteWorkspace", { id }),
  saveThumbnail: async (id, theme, image) => call("saveThumbnail", { id, theme, image: await base64(image) }),
  loadThumbnail: async (id, theme) => {
    const image = await call<string | null>("loadThumbnail", { id, theme });
    return image ? new Blob([Uint8Array.from(atob(image), (c) => c.charCodeAt(0))]) : undefined;
  },
  listThumbnails: () => call<ThumbInfo[]>("listThumbnails").catch(() => []),
  keepRecording: (name, data) => inPieces(data, async (piece, first) => call("keepRecording", { name, first, piece: await base64(piece) })),
  loadSettings: () => call("loadSettings"),
  saveSettings: (settings) => call("saveSettings", { settings }),
  openLesson: async (id) => location.assign(`/open?workspace=${encodeURIComponent(id)}`),
  goHome: async () => location.assign("/home"),
  homeReady: async () => {},
};
