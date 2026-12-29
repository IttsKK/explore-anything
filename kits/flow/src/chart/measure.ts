import { estimate, type Measure } from "./shapes.ts";

/** Measures words in the stage's own font; falls back to an estimate where there's no canvas. */
export function canvasMeasure(): Measure {
  const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!ctx) return estimate;
  const cache = new Map<string, number>();
  return (text, px, weight) => {
    const key = `${weight}|${px}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = `${weight} ${px}px "Figtree Variable", system-ui, sans-serif`;
      w = ctx.measureText(text).width;
      cache.set(key, w);
    }
    return w;
  };
}
