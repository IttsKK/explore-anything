import type { Pt } from "./geometry.ts";
import type { Placed } from "./shapes.ts";

/**
 * A self-loop (a state that stays put): a small loop on the side away from the
 * flow, from the node's centre and back, for clipping to its outline.
 */
export function selfLoop(n: Placed, dir: "right" | "down" | "ring", centre: Pt, s: number): Pt[] {
  let a: number;
  if (dir === "ring") a = Math.atan2(n.y - centre.y, n.x - centre.x);
  else a = dir === "right" ? -Math.PI / 2 : 0;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  // How far the outline reaches that way, then a loop just beyond it.
  const reach = Math.abs(ux) * (n.w / 2) + Math.abs(uy) * (n.h / 2);
  const r = 13 * Math.max(0.85, s);
  const c = { x: n.x + ux * (reach + r * 0.35), y: n.y + uy * (reach + r * 0.35) };
  const out: Pt[] = [{ x: n.x, y: n.y }];
  // Leave on one side of the loop, come back on the other.
  for (let k = 0; k <= 24; k++) {
    const t = a + Math.PI - 1.05 - ((2 * Math.PI - 2.1) * k) / 24;
    out.push({ x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r });
  }
  out.push({ x: n.x, y: n.y });
  return out;
}
