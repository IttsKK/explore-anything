import type { Marker } from "./tokens.ts";

/** Tokens closer than this (px) are on the same spot. */
const SAME = 7;
/** Side by side, tokens of different streams sit this far apart across the line. */
const LANE = 12;
/** They start easing apart this close (px). */
const NEAR = 18;

export type Crowded = Marker & { count: number };

/**
 * Keeps tokens on one spot readable. Copies of one stream on the same spot become one
 * token. Only copies held up together (packets queued before a cut) show how many: a
 * stream passing through, or arriving at the end of its route, overlaps for a moment and
 * a number there would read as part of the picture. Tokens of different streams near
 * one spot ease apart across the line, like lanes.
 */
export function uncrowd(markers: Marker[]): Crowded[] {
  const out: Crowded[] = [];
  for (const m of markers) {
    const twin = out.find((o) => o.token === m.token && Math.hypot(o.x - m.x, o.y - m.y) < SAME);
    if (twin) {
      if (twin.stuck && m.stuck) twin.count++;
      twin.opacity = Math.max(twin.opacity, m.opacity);
      twin.lead ||= m.lead;
      continue;
    }
    out.push({ ...m, count: 1 });
  }
  // Different streams ease apart across the line as they near each other, so nothing pops.
  const shift = out.map(() => ({ x: 0, y: 0 }));
  out.forEach((a, i) => {
    out.forEach((b, j) => {
      if (j <= i || a.token === b.token) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= NEAR) return;
      const by = (LANE / 2) * (1 - d / NEAR);
      const nx = -Math.sin(a.angle);
      const ny = Math.cos(a.angle);
      shift[i]!.x -= nx * by;
      shift[i]!.y -= ny * by;
      shift[j]!.x += nx * by;
      shift[j]!.y += ny * by;
    });
  });
  out.forEach((m, i) => {
    m.x += shift[i]!.x;
    m.y += shift[i]!.y;
  });
  return out;
}
