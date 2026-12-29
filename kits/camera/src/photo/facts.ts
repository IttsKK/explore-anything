import type { Scalar } from "@explore/protocol";
import { angleOfView, depthOfField, exposure, noise, type CameraSettings, type Lens } from "../shared/optics.ts";
import type { SubjectState } from "../shared/schema.ts";
import { meet, subjectFacts, type Box, type Placed } from "./project.ts";

const r = (v: number, digits = 3) => Number(v.toFixed(digits));

/** Everything the photo publishes for goals, readouts and the AI, from one model. */
export function photoFacts(L: Lens, camera: CameraSettings, light: number, subjects: SubjectState[], placed: Placed[], frame: Box): Record<string, Scalar | null> {
  const E = exposure(camera, light);
  const dof = depthOfField(L);
  const out: Record<string, Scalar | null> = {
    exposure: r(E, 2),
    highlightsClipped: E > 1,
    shadowsCrushed: E < -3,
    noise: r(noise(camera, light), 2),
    "dof.near": r(dof.near),
    "dof.far": Number.isFinite(dof.far) ? r(dof.far) : null,
    "dof.depth": Number.isFinite(dof.depth) ? r(dof.depth) : null,
    "dof.toInfinity": !Number.isFinite(dof.far),
    fov: r(angleOfView(L), 2),
    cropFactor: r(L.crop, 2),
    hyperfocal: r(dof.hyperfocal),
  };
  subjects.forEach((s, i) => {
    const f = subjectFacts(L, camera, s, Boolean(placed[i] && meet(placed[i].box, frame)));
    out[`subjects.${s.id}.blur`] = r(f.blur);
    out[`subjects.${s.id}.sharp`] = f.sharp;
    out[`subjects.${s.id}.smear`] = r(f.smear);
    out[`subjects.${s.id}.frozen`] = f.frozen;
    out[`subjects.${s.id}.fills`] = r(f.fills, 1);
    out[`subjects.${s.id}.inFrame`] = f.inFrame;
    out[`subjects.${s.id}.topInFrame`] = Boolean(placed[i] && f.inFrame && placed[i].box.t >= frame.t);
  });
  return out;
}
