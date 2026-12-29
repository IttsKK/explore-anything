/** How wide words are on screen, in the theme's UI font; an estimate where there's no canvas (tests). */

let ctx: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

export function measure(text: string, size: number, bold: boolean): number {
  if (ctx === undefined) ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * size * (bold ? 0.58 : 0.54);
  const key = `${bold ? 1 : 0}|${size}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  ctx.font = `${bold ? 600 : 500} ${size}px "Figtree Variable", system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  // Only keep widths taken once the font has loaded; earlier ones are a fallback font's.
  if (document.fonts?.status === "loaded") cache.set(key, w);
  return w;
}
