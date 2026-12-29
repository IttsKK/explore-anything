/**
 * Film-like grain: one tile of seeded grey noise, made once and laid over the photo
 * with `overlay`, which leaves clipped white and black clean (as shot noise does).
 * It's static, so it never flickers; only its strength follows the settings.
 */
let tile: string | undefined;

/** A small seeded PRNG (mulberry32), so the grain is the same every time. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function grainTile(size = 160): string | undefined {
  if (tile !== undefined || typeof document === "undefined") return tile;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return undefined;
  const img = g.createImageData(size, size);
  const rand = prng(7);
  for (let i = 0; i < size * size; i++) {
    // Roughly Gaussian: the sum of three uniforms, centred on middle grey.
    const v = 128 + (rand() + rand() + rand() - 1.5) * 150;
    const c = Math.max(0, Math.min(255, v));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = c;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  tile = canvas.toDataURL();
  return tile;
}

/** How strongly the grain shows for a relative noise in %, capped so shapes stay readable. */
export const grainOpacity = (noise: number): number => Math.min(0.62, Math.max(0, (noise - 0.4) / 12));
