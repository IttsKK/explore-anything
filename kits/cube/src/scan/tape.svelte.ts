/**
 * The last minute or so of a scan, so one that went wrong can be looked at afterwards. It stays in
 * memory and goes with the window, unless the learner presses the button that saves it as a file.
 *
 * The file is one line of JSON, then the pictures one after another (JPEG): each frame says how long its own is.
 */
export interface Frame { t: number; bytes: number; [seen: string]: unknown }
export interface TapeHead { kind: "exa-cube-scan"; version: 2; made: string; frames: Frame[]; events: { t: number; [what: string]: unknown }[] }

/** The picture's shorter side. Bigger than what's read, so a better reader can be tried on it later. */
const SIZE = 560;
const LONGEST = 100_000;
const MOST = 48_000_000;

export class Tape {
  private frames: (Frame & { picture: Blob })[] = [];
  private events: TapeHead["events"] = [];
  private total = 0;
  private busy = false;
  private from = performance.now();
  private canvas = document.createElement("canvas");
  private pen = this.canvas.getContext("2d")!;
  private now = () => Math.round(performance.now() - this.from);

  /** Something to save. */
  some = $state(false);

  /** What was in the picture, and what it made of it. Skips a frame rather than fall behind. */
  add(video: HTMLVideoElement, crop: { x: number; y: number; w: number; h: number }, seen: Record<string, unknown>): void {
    if (this.busy) return;
    this.busy = true;
    const t = this.now();
    const k = SIZE / Math.min(crop.w, crop.h);
    const [w, h] = [Math.round(crop.w * k), Math.round(crop.h * k)];
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    this.pen.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    this.canvas.toBlob((picture) => {
      this.busy = false;
      if (!picture) return;
      this.frames.push({ t, bytes: picture.size, ...seen, picture });
      this.total += picture.size;
      this.some = true;
      while (this.frames.length > 1 && (this.total > MOST || t - this.frames[0]!.t > LONGEST)) this.total -= this.frames.shift()!.bytes;
    }, "image/jpeg", 0.85);
  }
  /** Something that happened: a side taken, a cube worked out, a square put right by hand. */
  note(what: Record<string, unknown>): void {
    this.events.push({ t: this.now(), ...what });
    if (this.events.length > 400) this.events.shift();
  }
  file(): Blob {
    const head: TapeHead = { kind: "exa-cube-scan", version: 2, made: new Date().toISOString(), frames: this.frames.map(({ picture: _, ...f }) => f), events: this.events };
    return new Blob([JSON.stringify(head), "\n", ...this.frames.map((f) => f.picture)]);
  }
}
