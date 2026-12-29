import type { NamePlace } from "./layout.ts";

export type Shape = "dot" | "person" | "coin" | "square" | "card" | "star";

/**
 * How far each glyph reaches from its centre, in item sizes: links stop at
 * the edge, and the newest link's ring sits just outside it.
 */
export const REACH: Record<Shape, number> = { dot: 0.36, person: 0.44, coin: 0.43, square: 0.4, card: 0.42, star: 0.44 };

/**
 * A name fits on a plain token; a person or star carries it underneath (beside
 * it in a column, where links run between neighbours), and a ring outside.
 */
export function namePlace(shape: Shape, layout: string, names: boolean): NamePlace {
  if (!names || layout === "pile") return "none";
  if (layout === "circle") return "outside";
  if (shape !== "person" && shape !== "star") return "inside";
  return layout === "column" ? "side" : "below";
}

/** A rounded five-pointed star of radius `r`, point up. */
export function starPath(r: number): string {
  const inner = r * 0.45;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? inner : r;
    pts.push(`${(d * Math.cos(a)).toFixed(2)} ${(d * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** Head and shoulders, centred in a box of size `s`. */
export function personPath(s: number): { head: { cy: number; r: number }; body: string } {
  const w = 0.36 * s;
  const top = 0.04 * s;
  const bottom = 0.44 * s;
  const f = (n: number) => n.toFixed(2);
  return {
    head: { cy: -0.2 * s, r: 0.165 * s },
    body: `M${f(-w)} ${f(bottom)}V${f(top + w * 0.55)}Q${f(-w)} ${f(top)} 0 ${f(top)}Q${f(w)} ${f(top)} ${f(w)} ${f(top + w * 0.55)}V${f(bottom)}Z`,
  };
}
