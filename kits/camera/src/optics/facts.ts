import type { Scalar } from "@explore/protocol";
import { angleOfView, isSharp, spot, type DepthOfField, type Lens } from "../shared/optics.ts";
import type { SubjectState } from "../shared/schema.ts";

const r = (v: number, digits = 3) => Number(v.toFixed(digits));

/** What the ray diagram publishes for goals, readouts and the AI. */
export function opticsFacts(L: Lens, subjects: SubjectState[], dof: DepthOfField): Record<string, Scalar | null> {
  const out: Record<string, Scalar | null> = {
    imageDistance: r(L.v, 2),
    extension: r(L.v - L.f, 2),
    angle: r(angleOfView(L), 2),
    "dof.near": r(dof.near),
    "dof.far": Number.isFinite(dof.far) ? r(dof.far) : null,
    "dof.depth": Number.isFinite(dof.depth) ? r(dof.depth) : null,
    "dof.toInfinity": !Number.isFinite(dof.far),
    focusClamped: L.clamped,
    sharpLimit: r(L.coc, 4),
  };
  for (const s of subjects) {
    out[`subjects.${s.id}.spot`] = r(spot(L, s.distance), 4);
    out[`subjects.${s.id}.sharp`] = isSharp(L, s.distance);
  }
  return out;
}
