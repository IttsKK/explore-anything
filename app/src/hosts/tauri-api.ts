import { invoke } from "@tauri-apps/api/core";
import { inPieces } from "../lib/pieces.ts";
import type { Api, ThumbInfo } from "../lib/api.ts";

export const tauriApi: Api = {
  loadWorkspace: (id) => invoke("load_workspace", { id }).catch(() => undefined) as never,
  saveWorkspace: (document) => invoke("save_workspace", { document }),
  listWorkspaces: () => invoke("list_workspaces"),
  deleteWorkspace: (id) => invoke("delete_workspace", { id }),
  // A few kilobytes: sent as a plain array of bytes, read back raw.
  saveThumbnail: async (id, theme, image) => invoke("save_thumbnail", { id, theme, image: Array.from(new Uint8Array(await image.arrayBuffer())) }),
  loadThumbnail: (id, theme) => invoke<ArrayBuffer>("load_thumbnail", { id, theme }).then((bytes) => new Blob([bytes]), () => undefined),
  listThumbnails: () => invoke<ThumbInfo[]>("list_thumbnails").catch(() => []),
  // Raw bytes, so tens of megabytes don't become text on the way.
  keepRecording: (name, data) => inPieces(data, async (piece, first) => invoke<string>("keep_recording", new Uint8Array(await piece.arrayBuffer()), { headers: { name, first: first ? "1" : "0" } })),
  loadSettings: () => invoke("load_settings").catch(() => ({})),
  saveSettings: (settings) => invoke("save_settings", { settings }),
  openLesson: (id) => invoke("open_from_home", { id }),
  goHome: () => invoke("go_home"),
  homeReady: () => invoke("home_ready"),
};
