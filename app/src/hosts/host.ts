import type { Host } from "@explore/workspace";
import { invoke } from "@tauri-apps/api/core";
import type { Api } from "../lib/api.ts";
import { copyText } from "../home/copy.ts";
import { clip } from "../lib/clip.ts";
import { canShare, copyLink } from "../lib/share.ts";
import { isTauri } from "../lib/launch.ts";

/**
 * The renderer's host, backed by the app API (Tauri or browser). `home`: offer the way back to the learner's
 * lessons. `thumbnails`: keep a picture of the visual for home (not for dev demos, which aren't lessons).
 */
export function createHost(api: Api, { home = isTauri(), thumbnails = true }: { home?: boolean; thumbnails?: boolean } = {}): Host {
  return {
    ...(home ? { home: () => void api.goHome().catch((e) => console.error("[exa] couldn't go home:", e)) } : {}),
    save: (doc) => void api.saveWorkspace(doc).catch((e) => console.error("[exa] save failed:", e)),
    ...(canShare ? { share: copyLink } : {}),
    copy: copyText,
    ...(clip ? { clip } : {}),
    load: (id) => api.loadWorkspace(id),
    keepRecording: (name, data) => api.keepRecording(name, data),
    ...(thumbnails ? { thumbnail: (id: string, image: Blob, theme: "light" | "dark") => api.saveThumbnail(id, theme, image).catch((e) => console.warn("[exa] thumbnail not saved:", e)) } : {}),
    // The window's own close, minimise and zoom buttons, faded in with the header.
    ...(isTauri() ? { controls: { inset: 94, show: (shown, centre) => invoke<number | null>("window_controls", { shown, centre }).catch(() => undefined) } } : {}),
  };
}
