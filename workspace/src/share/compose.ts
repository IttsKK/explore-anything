import type { Clip, Frame } from "./recorder.svelte.ts";

/** How a clip is dressed: the question over the lesson, and where it came from under it (the learner can turn that off). */
export interface Dress {
  title: string;
  from?: string | undefined;
  colours: { surface: string; text: string; muted: string };
}

export const coloursOf = (el: Element): Dress["colours"] => {
  const css = getComputedStyle(el);
  const of = (name: string) => css.getPropertyValue(`--exa-${name}`).trim();
  return { surface: of("surface") || "#fff", text: of("text") || "#1d2027", muted: of("muted") || "#6c727e" };
};

/** The tallest a clip gets, for its asked width. */
const TALLEST = 1.25;

const even = (n: number) => Math.round(n / 2) * 2;

/** Draws a clip's frames at one width: the same drawing for the preview, the video and the GIF. */
export class Composer {
  readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D;
  private lines: string[] = [];
  private top = 0;
  private body = 0;
  private side = 0;
  private last?: { frame: Frame; image: ImageBitmap };

  constructor(private readonly clip: Clip, private dress: Dress, private width: number) {
    this.g = this.canvas.getContext("2d", { willReadFrequently: width <= 900 })!;
    this.lay();
    // A tall window makes a tall clip: narrower, so it isn't more pixels than a site will show.
    const most = width * TALLEST;
    if (this.canvas.height > most) {
      this.width = Math.round((width * most) / this.canvas.height);
      this.lay();
    }
  }

  redress(dress: Dress): void {
    this.dress = dress;
    this.lay();
  }

  private font(size: number, weight: number) {
    return `${weight} ${size}px "Figtree Variable", system-ui, sans-serif`;
  }

  private lay(): void {
    const { g, width: w, clip } = this;
    const size = this.size();
    g.font = this.font(size, 720);
    this.lines = wrap(this.dress.title.trim(), (t) => g.measureText(t).width, w * 0.9, 2);
    this.side = Math.round(w * 0.012);
    this.top = Math.round(this.lines.length ? this.lines.length * size * 1.2 + size * 1.15 : this.side);
    this.body = Math.round(((w - this.side * 2) * clip.area.h) / clip.area.w);
    this.canvas.width = even(w);
    this.canvas.height = even(this.top + this.body + (this.dress.from ? size * 1.35 : this.side));
  }

  /** The title's size: bigger for its width in a tall clip, which is shown narrower. */
  private size = () => Math.round(Math.max(15, this.width / (this.clip.area.h > this.clip.area.w ? 20 : 30)));

  /** The frame on screen `ms` into the clip. */
  at(ms: number): Frame {
    const { frames } = this.clip;
    let lo = 0;
    for (let hi = frames.length - 1; lo < hi; ) {
      const mid = Math.ceil((lo + hi) / 2);
      if (frames[mid]!.at <= ms) lo = mid;
      else hi = mid - 1;
    }
    return frames[lo]!;
  }

  async draw(frame: Frame): Promise<void> {
    if (this.last?.frame !== frame) {
      const image = await createImageBitmap(frame.image);
      this.last?.image.close();
      this.last = { frame, image };
    }
    const { g, canvas, clip, dress, top, side, body } = this;
    const { image } = this.last;
    const size = this.size();
    g.fillStyle = dress.colours.surface;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = dress.colours.text;
    g.font = this.font(size, 720);
    this.lines.forEach((line, i) => g.fillText(line, canvas.width / 2, size * 0.7 + size * 1.2 * (i + 0.5)));
    // The window's own rounded corners aren't part of the lesson.
    const w = canvas.width - side * 2;
    g.save();
    g.beginPath();
    g.roundRect(side, top, w, body, w * 0.018);
    g.clip();
    g.imageSmoothingQuality = "high";
    const px = image.width / clip.page;
    g.drawImage(image, clip.area.x * px, clip.area.y * px, clip.area.w * px, clip.area.h * px, side, top, w, body);
    if (frame.pointer) this.point(frame.pointer, w / clip.area.w);
    g.restore();
    if (dress.from) {
      g.fillStyle = dress.colours.muted;
      g.font = this.font(Math.round(size * 0.52), 600);
      g.fillText(dress.from, canvas.width / 2, top + body + size * 0.64);
    }
  }

  /** A soft round pointer, smaller while it's pressed: easier to follow in a small video than an arrow. */
  private point(p: NonNullable<Frame["pointer"]>, k: number): void {
    const { g, clip, side, top } = this;
    const r = (p.down ? 9 : 12) * k;
    g.beginPath();
    g.arc(side + (p.x - clip.area.x) * k, top + (p.y - clip.area.y) * k, r, 0, Math.PI * 2);
    g.fillStyle = p.down ? "rgb(29 32 39 / 0.55)" : "rgb(29 32 39 / 0.3)";
    g.fill();
    g.lineWidth = 2 * k;
    g.strokeStyle = "#fff";
    g.stroke();
  }

  close(): void {
    this.last?.image.close();
    delete this.last;
  }
}

/** Up to `most` lines, the last cut short if there's more. */
export function wrap(text: string, measure: (t: string) => number, width: number, most: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(next) <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  if (lines.length > most) {
    lines.length = most;
    lines[most - 1] += "…";
  }
  return lines.map((line) => {
    if (measure(line) <= width) return line;
    let t = line.replace(/…$/, "");
    while (t && measure(`${t}…`) > width) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  });
}
