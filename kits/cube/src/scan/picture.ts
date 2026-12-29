/** A camera picture, as canvas gives it. */
export interface Picture { data: Uint8ClampedArray | Uint8Array; width: number; height: number }

/** The picture at half the size, as red, green and blue: a quarter of the work, and less noise. */
export function half(pic: Picture): { small: Float32Array; width: number; height: number } {
  const [w, h] = [pic.width >> 1, pic.height >> 1];
  const small = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const k = (y * 2 * pic.width + x * 2) * 4 + c;
    small[(y * w + x) * 3 + c] = (pic.data[k]! + pic.data[k + 4]! + pic.data[k + pic.width * 4]! + pic.data[k + pic.width * 4 + 4]!) / 4;
  }
  return { small, width: w, height: h };
}
