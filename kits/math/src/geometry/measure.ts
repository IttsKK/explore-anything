import { angleDeg, distance, polygonArea, type XY } from "./geometry.ts";
import { angleId, segmentId, type GeometryState } from "./spec.ts";

/** Every checkable value for the current geometry state. */
export function measure(state: GeometryState): Record<string, number> {
  const pts = new Map<string, XY>(state.points.map((p) => [p.id, p]));
  const out: Record<string, number> = {};
  for (const p of state.points) {
    out[`points.${p.id}.x`] = p.x;
    out[`points.${p.id}.y`] = p.y;
  }
  for (const s of state.segments) {
    const a = pts.get(s.from);
    const b = pts.get(s.to);
    if (a && b) out[`segments.${segmentId(s)}.length`] = distance(a, b);
  }
  for (const a of state.angles) {
    const at = pts.get(a.at);
    const from = pts.get(a.from);
    const to = pts.get(a.to);
    if (!at || !from || !to) continue;
    const deg = angleDeg(at, from, to);
    out[`angles.${angleId(a)}.degrees`] = deg;
    out[`angles.${angleId(a)}.radians`] = (deg * Math.PI) / 180;
  }
  for (const g of state.polygons) {
    const ps = g.points.map((id) => pts.get(id)).filter((p): p is XY => !!p);
    if (ps.length === g.points.length) out[`polygons.${g.id}.area`] = polygonArea(ps);
  }
  return out;
}
