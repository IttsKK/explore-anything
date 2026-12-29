import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/**
 * A small picture of the lesson's visual for home's grid, saved through the
 * host beside the lesson. It's taken from the page itself (modern-screenshot
 * copies the visual's DOM, SVG, canvases and fonts into an image), so every kit
 * and figure sets work without anything kit-specific. Taken once the window
 * has been quiet for a moment after a change, and when the learner goes back to
 * their lessons; never while something moves. Failing just leaves the old one
 * (or none: home shows a plain tile).
 */

/** Pixels: a 16:10 tile, sharp on a grid card at 2x. */
export const THUMB_W = 512;
export const THUMB_H = 320;
/** Quiet this long after a change before taking one. */
const QUIET_MS = 1500;
/** Leaving waits at most this long for it. */
const LEAVE_MS = 700;
const TAKE_MS = 4000;

export class Thumbnails {
  /** The visual's element, while it's on screen (StagePanel registers it). */
  el: HTMLElement | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What the last picture showed: nothing new, no new picture (marking a step seen changes nothing on screen). */
  private taken = "";
  private running: Promise<void> | undefined;

  constructor(private readonly rt: WorkspaceRuntime) {}

  /** The lesson changed: take a picture once things settle. */
  schedule(): void {
    if (!this.rt.host.thumbnail) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.take(), QUIET_MS);
  }

  /** Before the window goes (back to the learner's lessons): one last picture, briefly. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    // Leaving mid-beat: the picture is taken of the finished step.
    if (this.rt.beats.running) {
      this.rt.beats.finish();
      await new Promise((r) => requestAnimationFrame(r));
    }
    await Promise.race([this.take(), wait(LEAVE_MS)]);
  }

  private take(): Promise<void> {
    this.running ??= this.capture().finally(() => (this.running = undefined));
    return this.running;
  }

  private async capture(): Promise<void> {
    const { rt, el } = this;
    const save = rt.host.thumbnail;
    const ws = rt.workspace;
    const theme = themeOf(el);
    const shows = `${ws.id} ${ws.at} ${ws.steps[ws.at]?.revision} ${ws.activity.at(-1)?.seq} ${rt.stage.items.length} ${theme}`;
    if (!save || !el?.isConnected || shows === this.taken || !ws.id || !rt.stage.items.length) return;
    // Mid-drag or mid-play the picture would catch a moment, and the copy costs a frame or two.
    if (rt.dragging.size || rt.playing || rt.beats.running) return this.schedule();
    const image = await Promise.race([picture(el), wait(TAKE_MS)]).catch(() => undefined);
    if (!image) return;
    this.taken = shows;
    await Promise.resolve(save(ws.id, image, theme)).catch(() => undefined);
  }
}

/** The theme the visual is drawn in: the window's own setting, else the system's. */
function themeOf(el: HTMLElement | undefined): "light" | "dark" {
  const set = el?.closest("[data-theme]")?.getAttribute("data-theme");
  if (set === "light" || set === "dark") return set;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const wait = (ms: number) => new Promise<undefined>((r) => setTimeout(() => r(undefined), ms));

/**
 * The visual as a THUMB_W×THUMB_H image on its own background: what's drawn on it
 * (its components, not the empty panel around them), whole and centred. WebP, or
 * JPEG where WebP can't be made (WebKit).
 */
export async function picture(el: HTMLElement): Promise<Blob | undefined> {
  const crop = drawnArea(el);
  if (crop.w < 40 || crop.h < 40) return undefined;
  const { domToCanvas } = await import("modern-screenshot");
  const background = getComputedStyle(el.closest(".stage") ?? el).backgroundColor;
  // Drawn straight at the size it's shown, not at the screen's density and scaled down after.
  const scale = Math.min(THUMB_W / crop.w, THUMB_H / crop.h, 2);
  const drawn = await domToCanvas(el, { scale, backgroundColor: background, timeout: 2000 });
  const out = document.createElement("canvas");
  out.width = THUMB_W;
  out.height = THUMB_H;
  const ctx = out.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  const [sx, sy, sw, sh] = [crop.x, crop.y, crop.w, crop.h].map((v) => Math.round(v * scale)) as [number, number, number, number];
  ctx.drawImage(drawn, sx, sy, sw, sh, Math.round((THUMB_W - sw) / 2), Math.round((THUMB_H - sh) / 2), sw, sh);
  const webp = await blob(out, "image/webp", 0.82);
  return webp?.type === "image/webp" ? webp : blob(out, "image/jpeg", 0.86);
}

/** Where the visual's components are, within its visible box (px from its top left), with a little room around. */
function drawnArea(el: HTMLElement): { x: number; y: number; w: number; h: number } {
  const box = el.getBoundingClientRect();
  const PAD = 8;
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of el.querySelectorAll<HTMLElement>("[data-item]")) {
    const at = f.getBoundingClientRect();
    if (!at.width || !at.height) continue;
    [l, t, r, b] = [Math.min(l, at.left), Math.min(t, at.top), Math.max(r, at.right), Math.max(b, at.bottom)];
  }
  if (l === Infinity) return { x: 0, y: 0, w: el.clientWidth, h: el.clientHeight };
  const x = Math.max(0, l - box.left - PAD);
  const y = Math.max(0, t - box.top - PAD);
  return { x, y, w: Math.min(el.clientWidth, r - box.left + PAD) - x, h: Math.min(el.clientHeight, b - box.top + PAD) - y };
}

const blob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | undefined>((r) => canvas.toBlob((b) => r(b ?? undefined), type, quality));
