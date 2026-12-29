import type { Host } from "@explore/workspace";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./launch.ts";
import { inPieces } from "./pieces.ts";

type Clip = NonNullable<Host["clip"]>;

/** Pictures no wider than this: a clip is 1280 wide, and smaller ones are quicker to take. */
const WIDTH = 1500;

/** The Mac app photographs its own window: no permission to ask for, and nothing else on screen can be in it. */
const appClip: Clip = {
  start: async () => ({
    grab: async () => new Blob([await invoke<ArrayBuffer>("snap", { width: WIDTH })], { type: "image/jpeg" }),
    stop: () => {},
  }),
  save: (name, file) => inPieces(file, async (piece, first) => invoke<string>("save_clip", new Uint8Array(await piece.arrayBuffer()), { headers: { name, first: first ? "1" : "0" } })),
  reveal: (path) => void invoke("reveal_clip", { path }).catch((e) => console.warn("[exa] couldn't show the clip:", e)),
};

/** In a browser the learner shares this tab with itself: the browser asks them first. */
const tabClip: Clip = {
  async start() {
    const options = { video: { frameRate: 30, cursor: "never", displaySurface: "browser" }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" };
    const stream = await navigator.mediaDevices.getDisplayMedia(options as DisplayMediaStreamOptions).catch(() => {
      throw new Error("Recording needs your OK to see this tab.");
    });
    const stop = () => stream.getTracks().forEach((t) => t.stop());
    const video = Object.assign(document.createElement("video"), { srcObject: stream, muted: true, playsInline: true });
    await video.play();
    // A whole screen or another window has more in it than the lesson, and we couldn't tell where the lesson is.
    const [w, h] = [video.videoWidth, video.videoHeight];
    const { displaySurface } = stream.getVideoTracks()[0]!.getSettings() as { displaySurface?: string };
    if (displaySurface ? displaySurface !== "browser" : Math.abs(w / h - innerWidth / innerHeight) > 0.03) {
      console.info("[exa] shared:", displaySurface, w, h);
      stop();
      throw new Error("Pick this tab when the browser asks what to share.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(w, WIDTH);
    canvas.height = Math.round((h * canvas.width) / w);
    const g = canvas.getContext("2d")!;
    return {
      grab: () => {
        g.drawImage(video, 0, 0, canvas.width, canvas.height);
        return new Promise<Blob | undefined>((r) => canvas.toBlob((b) => r(b ?? undefined), "image/jpeg", 0.94));
      },
      stop,
    };
  },
  async save(name, file) {
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "your downloads";
  },
};

/** How this window records itself, where it can: phones' browsers can't. */
export const clip: Clip | undefined = isTauri() ? appClip : typeof navigator !== "undefined" && navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices ? tabClip : undefined;
