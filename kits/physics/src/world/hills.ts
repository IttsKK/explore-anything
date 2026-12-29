import type { Setup, SurfaceSetup } from "./setup.ts";

/**
 * Solid ground made of surfaces: slopes joined end to end whose two free ends
 * rest on the ground or on a planet (a hill, a mountain on a planet, a bump).
 * They're drawn filled like the ground they stand on, with no hatch: a hatch
 * marks the underside of a free-standing surface, and under a hill there's no
 * underside to see.
 */

export interface Hill {
  /** The outline in metres: the chain's corners, closed by a straight line under the ground. */
  points: [number, number][];
  /** The surfaces it's made of. */
  ids: string[];
}

/** How close (m) two ends must be to count as joined, or an end to count as resting on something. */
const NEAR = 0.05;

export function hillsOf(setup: Setup): Hill[] {
  const restsAt = (x: number, y: number) =>
    (setup.ground !== null && y <= setup.ground.y + NEAR) || setup.attractors.some((a) => Math.hypot(x - a.x, y - a.y) <= a.radius + NEAR);
  const used = new Set<string>();
  const out: Hill[] = [];
  for (const first of setup.surfaces) {
    if (used.has(first.id)) continue;
    // Grow a chain both ways from this surface through shared ends.
    const chain: SurfaceSetup[] = [first];
    let pts: [number, number][] = [
      [first.ax, first.ay],
      [first.bx, first.by],
    ];
    const taken = new Set([first.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const s of setup.surfaces) {
        if (taken.has(s.id)) continue;
        const ends: [number, number][] = [
          [s.ax, s.ay],
          [s.bx, s.by],
        ];
        const [head, tail] = [pts[0]!, pts[pts.length - 1]!];
        const near = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= NEAR;
        if (near(ends[0]!, tail)) pts = [...pts, ends[1]!];
        else if (near(ends[1]!, tail)) pts = [...pts, ends[0]!];
        else if (near(ends[1]!, head)) pts = [ends[0]!, ...pts];
        else if (near(ends[0]!, head)) pts = [ends[1]!, ...pts];
        else continue;
        taken.add(s.id);
        chain.push(s);
        grew = true;
      }
    }
    if (chain.length < 2) continue;
    const [head, tail] = [pts[0]!, pts[pts.length - 1]!];
    if (!restsAt(head[0], head[1]) || !restsAt(tail[0], tail[1])) continue;
    for (const s of chain) used.add(s.id);
    out.push({ points: pts, ids: chain.map((s) => s.id) });
  }
  return out;
}
