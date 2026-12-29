/// <reference path="./gifenc.d.ts" />
import { Composer, type Dress } from "./compose.ts";
import type { Clip } from "./recorder.svelte.ts";

/** How far along, 0 to 1. Throwing from it stops the work. */
type Progress = (done: number) => void;

const VIDEO_WIDTH = 1280;
const FPS = 30;

/** An MP4 (H.264, what every site takes), or WebM in a browser that can't write one. */
export async function toVideo(clip: Clip, dress: Dress, progress: Progress): Promise<Blob> {
  const { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } = await import("mediabunny");
  const composer = new Composer(clip, dress, VIDEO_WIDTH);
  const { width, height } = composer.canvas;
  const mp4 = await canEncodeVideo("avc", { width, height, bitrate: QUALITY_HIGH });
  if (!mp4 && !(await canEncodeVideo("vp9", { width, height, bitrate: QUALITY_HIGH }))) throw new Error("This browser can't make videos. A GIF works everywhere.");
  const target = new BufferTarget();
  const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target });
  const source = new CanvasSource(composer.canvas, { codec: mp4 ? "avc" : "vp9", bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: FPS });
  try {
    await output.start();
    const n = Math.max(1, Math.round((clip.ms / 1000) * FPS));
    for (let i = 0; i < n; i++) {
      await composer.draw(composer.at((i * 1000) / FPS));
      await source.add(i / FPS, 1 / FPS);
      progress((i + 1) / n);
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    composer.close();
  }
  return new Blob([target.buffer!], { type: mp4 ? "video/mp4" : "video/webm" });
}

/** GitHub shows images up to 10 MB. */
const GIF_BYTES = 9_500_000;

/** A GIF that loops, for a README, where a video in the repo wouldn't play. Smaller and slower if it has to be, to stay under GitHub's limit. */
export async function toGif(clip: Clip, dress: Dress, progress: Progress): Promise<Blob> {
  const sizes = [[800, 12], [640, 10], [480, 8]] as const;
  for (const [i, [width, fps]] of sizes.entries()) {
    const bytes = await gif(clip, dress, width, fps, i === sizes.length - 1 ? Infinity : GIF_BYTES, progress);
    if (bytes) return new Blob([bytes], { type: "image/gif" });
  }
  throw new Error("Couldn't make a GIF of this.");
}

/**
 * Up to 255 colours: the flat ones that fill a lesson's window exactly as they are (rounded, a grey
 * panel turns faintly lilac), and the rest chosen to suit everything else.
 */
export function coloursIn(rgba: Uint8ClampedArray, quantize: (rgba: Uint8ClampedArray, n: number, o: { format: "rgb565" }) => number[][]): { palette: number[][]; /** How many of them, from the first, are the flat ones. */ flat: number } {
  const seen = new Map<number, number>();
  for (const c of new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4)) seen.set(c, (seen.get(c) ?? 0) + 1);
  const far = (a: number[], b: number[]) => Math.max(Math.abs(a[0]! - b[0]!), Math.abs(a[1]! - b[1]!), Math.abs(a[2]! - b[2]!)) > 6;
  const flat: number[][] = [];
  for (const [c, n] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 200)) {
    const rgb = [c & 255, (c >> 8) & 255, (c >> 16) & 255];
    if (flat.length < 24 && n > rgba.length / 4 / 2000 && flat.every((f) => far(f, rgb))) flat.push(rgb);
  }
  const rest = quantize(rgba, 255 - flat.length, { format: "rgb565" }).map((c) => c.slice(0, 3));
  return { palette: [...flat, ...rest.filter((c) => flat.every((f) => far(f, c)))], flat: flat.length };
}

/** Finds each pixel's colour. One that's almost a flat colour is that colour: what's between is noise from taking the picture, and shows as speckle. */
function matcher(palette: number[][], flat: number): (rgba: Uint8ClampedArray) => Uint8Array {
  const known = new Int16Array(1 << 24).fill(-1);
  const NEAR = 10;
  const find = (r: number, g: number, b: number) => {
    let [best, least] = [0, Infinity];
    for (const [i, c] of palette.entries()) {
      const [dr, dg, db] = [r - c[0]!, g - c[1]!, b - c[2]!];
      if (i < flat && Math.abs(dr) <= NEAR && Math.abs(dg) <= NEAR && Math.abs(db) <= NEAR && dr * dr + dg * dg + db * db < 150) {
        // Two flat colours can both be near: the nearer one.
        const d = dr * dr + dg * dg + db * db - 1000;
        if (d < least) [best, least] = [i, d];
        continue;
      }
      const d = dr * dr + dg * dg + db * db;
      if (d < least) [best, least] = [i, d];
    }
    return best;
  };
  return (rgba) => {
    const out = new Uint8Array(rgba.length / 4);
    for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
      const key = (rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!;
      let at = known[key]!;
      if (at < 0) at = known[key] = find(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
      out[p] = at;
    }
    return out;
  };
}

async function gif(clip: Clip, dress: Dress, width: number, fps: number, limit: number, progress: Progress): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const { GIFEncoder, quantize } = await import("gifenc");
  const composer = new Composer(clip, dress, width);
  const { width: w, height: h } = composer.canvas;
  const g = composer.canvas.getContext("2d")!;
  const n = Math.max(1, Math.round((clip.ms / 1000) * fps));
  const pixels = async (i: number) => {
    await composer.draw(composer.at((i * 1000) / fps));
    return g.getImageData(0, 0, w, h).data;
  };
  try {
    // One set of colours for the whole clip, from moments across it, so nothing shimmers between frames.
    const looks = 6;
    const some = new Uint8ClampedArray(Math.ceil((w * h) / 4) * 4 * looks);
    for (let k = 0; k < looks; k++) {
      const from = new Uint32Array((await pixels(Math.floor((k * (n - 1)) / (looks - 1 || 1)))).buffer);
      const to = new Uint32Array(some.buffer, (some.length / looks) * k, some.length / looks / 4);
      for (let i = 0, j = k % 4; j < from.length && i < to.length; i++, j += 4) to[i] = from[j]!;
    }
    const { palette, flat } = coloursIn(some, quantize);
    const index = matcher(palette, flat);
    const clear = palette.length;
    const out = GIFEncoder();
    let before: Uint8Array | undefined;
    for (let i = 0; i < n; i++) {
      const now = index(await pixels(i));
      // Only what changed since the last frame: a still background costs almost nothing.
      const drawn = before ? now.map((c, p) => (c === before![p] ? clear : c)) : now;
      out.writeFrame(drawn, w, h, { ...(i === 0 ? { palette: [...palette, [0, 0, 0]], repeat: 0 } : {}), delay: 1000 / fps, transparent: i > 0, transparentIndex: clear, dispose: 1 });
      before = now;
      if (out.bytesView().length > limit) return undefined;
      progress((i + 1) / n);
      // Lets the window draw how far along it is.
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
    out.finish();
    return new Uint8Array(out.bytes());
  } finally {
    composer.close();
  }
}
