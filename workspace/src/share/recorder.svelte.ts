import type { Host } from "../host.ts";

/** One picture of the window, when it was taken (ms from the start), and where the pointer was (px in the page). */
export interface Frame {
  at: number;
  image: Blob;
  pointer?: { x: number; y: number; down: boolean };
}
/** What a recording holds: its pictures, and which part of the page the lesson fills. */
export interface Clip {
  frames: Frame[];
  ms: number;
  /** The page's width when it was recorded: pictures may have more or fewer pixels than that. */
  page: number;
  area: { x: number; y: number; w: number; h: number };
}

/** Long enough to play with something, short enough that people watch it to the end. */
export const MAX_MS = 15_000;
const STEP_MS = 33;
/** The window's hairline edge isn't part of the lesson. */
const EDGE = 2;

/**
 * Records the lesson being played with, as a run of pictures the host takes of the window. Nothing is
 * encoded until the learner has seen it and chosen how to keep it, so its title can still change.
 */
export class Recorder {
  state = $state<"idle" | "starting" | "recording" | "done">("idle");
  elapsed = $state(0);
  problem = $state("");
  clip = $state.raw<Clip>();
  private on = false;
  private pointer: Frame["pointer"];

  constructor(private readonly source: NonNullable<Host["clip"]>) {}

  async start(area: () => HTMLElement | null | undefined): Promise<void> {
    if (this.on) return;
    this.on = true;
    this.problem = "";
    this.clip = undefined;
    this.elapsed = 0;
    this.pointer = undefined;
    this.state = "starting";
    let camera: Awaited<ReturnType<typeof this.source.start>> | undefined;
    const stop = this.follow();
    try {
      camera = await this.source.start();
      // The panel that started this fades out first.
      await wait(350);
      const box = area()?.getBoundingClientRect();
      if (!box) throw new Error("There's no lesson on screen to record.");
      const frames: Frame[] = [];
      const t0 = performance.now();
      this.state = "recording";
      while (this.on && this.elapsed < MAX_MS) {
        const began = performance.now();
        const image = await camera.grab();
        const pointer = this.pointer as Frame["pointer"];
        if (image) frames.push({ at: began - t0, image, ...(pointer ? { pointer } : {}) });
        this.elapsed = performance.now() - t0;
        await wait(STEP_MS - (performance.now() - began));
      }
      if (frames.length < 5) throw new Error("That was too short to make a clip.");
      this.clip = { frames, ms: this.elapsed, page: innerWidth, area: { x: box.x + EDGE, y: box.y + EDGE, w: box.width - EDGE * 2, h: box.height - EDGE * 2 } };
      this.state = "done";
    } catch (e) {
      this.problem = (e as Error).message || "Couldn't record this window.";
      this.state = "idle";
    } finally {
      this.on = false;
      camera?.stop();
      stop();
    }
  }

  stop(): void {
    this.on = false;
  }

  clear(): void {
    this.on = false;
    this.clip = undefined;
    this.state = "idle";
  }

  /** Pictures of a window don't have the pointer in them, so we keep track of it. Scenes run in frames of their own and say where it is there. */
  private follow(): () => void {
    const seen = (e: PointerEvent) => (this.pointer = { x: e.clientX, y: e.clientY, down: e.buttons > 0 });
    const within = (e: Event) => (this.pointer = (e as CustomEvent<Frame["pointer"]>).detail);
    const KINDS = ["pointermove", "pointerdown", "pointerup"] as const;
    for (const k of KINDS) addEventListener(k, seen, true);
    addEventListener("exa:pointer", within);
    document.documentElement.dataset.exaFilming = "1";
    dispatchEvent(new CustomEvent("exa:filming", { detail: true }));
    return () => {
      for (const k of KINDS) removeEventListener(k, seen, true);
      removeEventListener("exa:pointer", within);
      delete document.documentElement.dataset.exaFilming;
      dispatchEvent(new CustomEvent("exa:filming", { detail: false }));
    };
  }
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));
