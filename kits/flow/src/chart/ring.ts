import { extentOf } from "./extent.ts";
import type { Pt } from "./geometry.ts";
import { edgeId, type EdgeLike } from "./graph.ts";
import type { RawLayout, Sized } from "./layered.ts";

/** Room kept between boxes, and between a box and the ring's line. */
const CLEAR = 12;
/** A satellite's link is at least this long, so its arrow reads. */
const LINK = 22;
/** Turns (radians round the centre) a satellite may sit from its node, best first: into a corner, then straight out. */
const TURNS = [0.62, -0.62, 0.95, -0.95, 0];

interface Box extends Pt {
  w: number;
  h: number;
}

const hits = (a: Box, b: Box, pad: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad;
const covers = (a: Box, p: Pt, pad: number) => Math.abs(a.x - p.x) < a.w / 2 + pad && Math.abs(a.y - p.y) < a.h / 2 + pad;

/**
 * Nodes on a ring, in list order, clockwise from the top: a cycle reads as a cycle.
 * A node with a single link (food beside the evaporator) is a satellite: it sits
 * outside the ring, in the empty corner nearest its node, so it takes room the ring
 * leaves free rather than squeezing it. The ring and everything round it (arcs,
 * words, loops) fit the room it's given where they can.
 */
export function ring(nodes: Sized[], edges: EdgeLike[], room: { w: number; h: number }, words: Record<string, { w: number; h: number }> = {}): RawLayout {
  const links = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]));
  for (const e of edges) {
    if (e.from === e.to) continue;
    links.get(e.from)?.add(e.to);
    links.get(e.to)?.add(e.from);
  }
  const loners = nodes.filter((n) => links.get(n.id)!.size === 1);
  const satellites = new Map<string, string>();
  if (nodes.length - loners.length >= 3) {
    for (const n of loners) {
      const anchor = [...links.get(n.id)!][0]!;
      if (links.get(anchor)!.size > 1) satellites.set(n.id, anchor);
    }
  }
  const members = nodes.filter((n) => !satellites.has(n.id));
  const sats = nodes.filter((n) => satellites.has(n.id));
  const m = members.length;
  const angle = new Map<string, number>(members.map((n, i) => [n.id, -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, m)]));
  const mw = Math.max(0, ...members.map((n) => n.w));
  const mh = Math.max(0, ...members.map((n) => n.h));
  const linkWords = (id: string) => {
    const e = edges.find((x) => (x.from === id || x.to === id) && x.from !== x.to);
    return e ? words[edgeId(e)] : undefined;
  };

  // Start from the room, less a share for satellites; then keep the ring from getting too flat.
  const share = sats.length ? 0.74 : 1;
  let rx = Math.max(20, ((room.w - mw) / 2) * share);
  let ry = Math.max(20, ((room.h - mh) / 2) * share);
  rx = Math.min(rx, ry * 1.45);
  ry = Math.min(ry, rx * 1.6);

  const onRing = (): Record<string, Pt> => Object.fromEntries(members.map((n) => [n.id, m === 1 ? { x: 0, y: 0 } : { x: rx * Math.cos(angle.get(n.id)!), y: ry * Math.sin(angle.get(n.id)!) }]));
  const membersTouch = () => {
    const at = onRing();
    return members.some((a, i) => members.slice(i + 1).some((b) => hits({ ...at[a.id]!, w: a.w, h: a.h }, { ...at[b.id]!, w: b.w, h: b.h }, CLEAR + 2)));
  };
  /** Nodes never touch: grow the ring along whichever axis parts each touching pair sooner. */
  const grow = () => {
    for (let k = 0; k < 80; k++) {
      const at = onRing();
      let fx = 1;
      let fy = 1;
      members.forEach((a, i) =>
        members.slice(i + 1).forEach((b) => {
          const p = at[a.id]!;
          const q = at[b.id]!;
          if (!hits({ ...p, w: a.w, h: a.h }, { ...q, w: b.w, h: b.h }, CLEAR + 2)) return;
          const needX = (a.w + b.w) / 2 + CLEAR + 3;
          const needY = (a.h + b.h) / 2 + CLEAR + 3;
          const gx = Math.abs(p.x - q.x) > 1 ? needX / Math.abs(p.x - q.x) : Infinity;
          const gy = Math.abs(p.y - q.y) > 1 ? needY / Math.abs(p.y - q.y) : Infinity;
          if (gx <= gy) fx = Math.max(fx, Math.min(gx, 1.08));
          else fy = Math.max(fy, Math.min(gy, 1.08));
        }),
      );
      if (fx === 1 && fy === 1) return;
      rx *= fx;
      ry *= fy;
    }
  };

  /** Satellites: each in the clear spot nearest its node, pushed out from the centre until nothing's in the way. */
  const place = (): Record<string, Pt> => {
    const at = onRing();
    const ringLine: Pt[] = m > 2 ? Array.from({ length: 96 }, (_, k) => ({ x: rx * Math.cos((k / 96) * 2 * Math.PI), y: ry * Math.sin((k / 96) * 2 * Math.PI) })) : [];
    const taken: Box[] = members.map((n) => ({ ...at[n.id]!, w: n.w, h: n.h }));
    for (const n of sats) {
      const anchor = satellites.get(n.id)!;
      const a0 = angle.get(anchor)!;
      const base = taken.find((b) => b.x === at[anchor]!.x && b.y === at[anchor]!.y)!;
      const said = linkWords(n.id);
      let best: { p: Pt; score: number } | undefined;
      for (const turn of TURNS) {
        const a = a0 + turn;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        for (let d = 0; d < 400; d += 4) {
          const p = { x: (rx + d) * ux, y: (ry + d) * uy };
          const box = { ...p, w: n.w, h: n.h };
          const gap = LINK + (said ? Math.abs(ux) * said.w + Math.abs(uy) * said.h : 0);
          if (hits(box, base, gap) || taken.some((t) => t !== base && hits(box, t, CLEAR)) || ringLine.some((q) => covers(box, q, CLEAR))) continue;
          // How far it reaches, against the room: the corner that costs least room wins.
          const score = Math.max((Math.abs(p.x) + n.w / 2) / room.w, (Math.abs(p.y) + n.h / 2) / room.h) + Math.abs(turn) * 0.01;
          if (!best || score < best.score) best = { p, score };
          break;
        }
      }
      at[n.id] = best?.p ?? { x: at[anchor]!.x * 1.6, y: at[anchor]!.y * 1.6 };
      taken.push({ ...at[n.id]!, w: n.w, h: n.h });
    }
    return at;
  };

  const paths = (at: Record<string, Pt>): Record<string, Pt[]> => {
    const index = new Map(members.map((n, i) => [n.id, i]));
    const out: Record<string, Pt[]> = {};
    for (const e of edges) {
      if (e.from === e.to) continue;
      const i = index.get(e.from);
      const j = index.get(e.to);
      let path: Pt[] = [{ ...at[e.from]! }, { ...at[e.to]! }];
      if (i !== undefined && j !== undefined && m > 2 && ((i + 1) % m === j || (j + 1) % m === i)) {
        // Neighbours follow the ring itself.
        const t0 = angle.get(e.from)!;
        let t1 = angle.get(e.to)!;
        const forward = (i + 1) % m === j;
        if (forward && t1 <= t0) t1 += 2 * Math.PI;
        if (!forward && t1 >= t0) t1 -= 2 * Math.PI;
        path = Array.from({ length: 17 }, (_, k) => {
          const t = t0 + ((t1 - t0) * k) / 16;
          return { x: rx * Math.cos(t), y: ry * Math.sin(t) };
        });
      }
      out[edgeId(e)] = path;
    }
    return out;
  };

  const size = Object.fromEntries(nodes.map((n) => [n.id, { w: n.w, h: n.h }]));
  const measure = () => {
    const at = place();
    const p = paths(at);
    return { at, p, b: extentOf(nodes.map((n) => n.id), { at, size, paths: p, edges, words, loops: { x: 0, y: 0 } }) };
  };
  grow();
  let made = measure();
  // Too big for the room (arcs bulge, satellites reach out): draw the ring in along the axis that overflows, while its boxes stay clear.
  for (let k = 0; k < 6; k++) {
    const fx = room.w / (made.b.x1 - made.b.x0);
    const fy = room.h / (made.b.y1 - made.b.y0);
    if (fx >= 1 && fy >= 1) break;
    const [wx, wy] = [rx, ry];
    rx *= Math.max(0.6, Math.min(1, fx * 0.985));
    ry *= Math.max(0.6, Math.min(1, fy * 0.985));
    if (membersTouch()) {
      [rx, ry] = [wx, wy];
      break;
    }
    made = measure();
  }

  const { at, p, b } = made;
  const shift = (q: Pt) => ({ x: q.x - b.x0, y: q.y - b.y0 });
  return {
    nodes: Object.fromEntries(Object.entries(at).map(([id, q]) => [id, shift(q)])),
    edges: Object.fromEntries(Object.entries(p).map(([id, path]) => [id, path.map(shift)])),
    width: b.x1 - b.x0,
    height: b.y1 - b.y0,
    centre: shift({ x: 0, y: 0 }),
  };
}
