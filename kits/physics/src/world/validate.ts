import type { z } from "zod";
import { BODY_MEASURES, WORLD_MEASURES } from "./fields.ts";
import { lowest } from "./sample.ts";
import { resolveSetup, type BodySetup, type Setup } from "./setup.ts";
import { fitBounds } from "./view.ts";
import type { WorldState } from "./spec.ts";

/**
 * Checks a world makes sense before it runs, with messages that say what to do:
 * unknown ids (naming the real ones), bodies starting inside things, and
 * fields that don't go together.
 */
export function validate(s: WorldState, ctx: z.RefinementCtx): void {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const names = (list: { id: string }[]) => (list.length ? list.map((x) => `'${x.id}'`).join(", ") : "none");
  const ids = [...s.bodies, ...s.surfaces, ...s.attractors].map((x) => x.id);
  for (const d of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) issue([], `Two things are called '${d}'; bodies, surfaces and attractors each need their own id`);

  if (s.gravity !== undefined && s.attractors.length) issue(["gravity"], "Leave gravity out with attractors: each attractor's 'pull' is the gravity at its surface");

  s.surfaces.forEach((f, i) => {
    const polar = f.angle !== undefined || f.length !== undefined;
    if (f.to && polar) issue(["surfaces", i], `Surface '${f.id}': give 'to', or 'angle' and 'length', not both`);
    if (!f.to && (f.angle === undefined || f.length === undefined)) issue(["surfaces", i], `Surface '${f.id}' needs 'to': [x, y], or 'angle' and 'length'`);
    if (f.drag === "angle" && f.angle === undefined) issue(["surfaces", i, "drag"], `Surface '${f.id}': drag 'angle' needs it written as 'angle' and 'length', so the tilt has somewhere to go`);
    if (f.sliding !== undefined && f.sliding > f.friction) issue(["surfaces", i, "sliding"], `Surface '${f.id}': 'sliding' (${f.sliding}) can't be more than 'friction' (${f.friction}); things grip hardest before they start to slide`);
  });

  s.bodies.forEach((b, i) => {
    if (b.on !== undefined && !s.surfaces.some((f) => f.id === b.on)) issue(["bodies", i, "on"], `No surface '${b.on}'; surfaces are ${names(s.surfaces)}`);
    if (b.at !== undefined && b.on === undefined) issue(["bodies", i, "at"], `'at' goes with 'on': give body '${b.id}' a surface to sit on`);
  });

  const ghost = s.ghost;
  for (const id of Object.keys(ghost?.bodies ?? {})) if (!s.bodies.some((b) => b.id === id)) issue(["ghost", "bodies", id], `The ghost changes body '${id}', but bodies are ${names(s.bodies)}`);
  for (const id of Object.keys(ghost?.surfaces ?? {})) if (!s.surfaces.some((f) => f.id === id)) issue(["ghost", "surfaces", id], `The ghost changes surface '${id}', but surfaces are ${names(s.surfaces)}`);

  s.graph?.plot.forEach((p, i) => {
    if ((WORLD_MEASURES as readonly string[]).includes(p.of)) return;
    const [id, m] = p.of.split(".");
    if (!s.bodies.some((b) => b.id === id)) issue(["graph", "plot", i, "of"], `'${p.of}' needs a body id first, e.g. '${s.bodies[0]!.id}.y'; bodies are ${names(s.bodies)}, or plot ${WORLD_MEASURES.join(", ")}`);
    else if (!(BODY_MEASURES as readonly string[]).includes(m ?? "")) issue(["graph", "plot", i, "of"], `'${p.of}': a body's measures are ${BODY_MEASURES.join(", ")}`);
  });

  if (issueCount(s) > 0) return;
  overlaps(s, issue);
  crowded(s, issue);
}

/** Only check placements once the ids all resolve. */
const issueCount = (s: WorldState) =>
  s.bodies.filter((b) => b.on !== undefined && !s.surfaces.some((f) => f.id === b.on)).length +
  s.surfaces.filter((f) => !f.to && (f.angle === undefined || f.length === undefined)).length;

/** How far a body reaches from its centre, at least: its inner circle. */
const inner = (b: BodySetup) => Math.min(b.w, b.h) / 2;
const SLACK = 0.005;
const r2 = (n: number) => Math.round(n * 100) / 100;

function overlaps(s: WorldState, issue: (path: (string | number)[], message: string) => void): void {
  const setup = resolveSetup(s);
  setup.bodies.forEach((b, i) => {
    const written = s.bodies[i]!;
    if (setup.ground && written.on === undefined) {
      const under = setup.ground.y - lowest(b, b.y, b.angle);
      if (under > SLACK) issue(["bodies", i, "y"], `'${b.id}' starts ${r2(under)} m below the ground; raise y to at least ${r2(b.y + under)}`);
    }
    for (const f of setup.surfaces) {
      if (written.on === f.id) continue;
      const d = distanceToSegment(b.x, b.y, f.ax, f.ay, f.bx, f.by);
      const into = inner(b) - d;
      if (into > SLACK) issue(["bodies", i], `'${b.id}' starts inside '${f.id}'; move it ${r2(into)} m clear, or use on: '${f.id}'`);
    }
    for (const a of setup.attractors) {
      const into = a.radius + inner(b) - Math.hypot(b.x - a.x, b.y - a.y);
      if (into > SLACK) issue(["bodies", i], `'${b.id}' starts inside '${a.id}'; move it ${r2(into)} m further from its centre`);
    }
    for (let j = 0; j < i; j++) {
      const o = setup.bodies[j]!;
      const into = inner(b) + inner(o) - Math.hypot(b.x - o.x, b.y - o.y);
      if (into > SLACK) issue(["bodies", i], `'${b.id}' starts inside '${o.id}'; move it ${r2(into)} m away`);
    }
  });
}

/**
 * Bodies too close to tell apart at the scene's scale. A world is drawn to one scale both ways, so in
 * a 50 m drop a metre is a few px: two balls 1.6 m apart are drawn grown to stay readable, one on top
 * of the other, and their labels fight for the same spot. Clear by CROWD of the scene's size, they
 * stay apart in any panel the stage gives a world.
 */
const CROWD = 0.04;
/** A panel is about this much wider than tall, so a wide scene is drawn smaller per metre than a tall one. */
const PANEL_ASPECT = 1.4;

function crowded(s: WorldState, issue: (path: (string | number)[], message: string) => void): void {
  const setup = resolveSetup(s);
  const span = sceneSpan(s, setup);
  const need = CROWD * span;
  setup.bodies.forEach((b, i) => {
    for (let j = 0; j < i; j++) {
      const o = setup.bodies[j]!;
      // Touching on purpose (a stack, a ball on a block) is drawn touching.
      const gap = Math.hypot(b.x - o.x, b.y - o.y) - inner(b) - inner(o);
      if (gap <= SLACK || gap >= need) continue;
      const side = Math.abs(b.x - o.x) >= Math.abs(b.y - o.y);
      const apart = r2(2 * need + inner(b) + inner(o));
      const mid = r2(side ? (b.x + o.x) / 2 : (b.y + o.y) / 2);
      const axis = side ? "x" : "y";
      issue(["bodies", i], `'${o.id}' and '${b.id}' start ${r2(gap)} m apart in a scene about ${r2(span)} m across: drawn to one scale both ways, they'd sit on top of each other and their labels collide. Put them at least ${apart} m apart (e.g. ${axis}: ${r2(mid - apart / 2)} and ${r2(mid + apart / 2)}), or use a smaller scene`);
      return;
    }
  });
}

/** How big the scene is drawn, in metres: its taller side, or its width over a panel's shape when wider. */
function sceneSpan(s: WorldState, setup: Setup): number {
  const v = s.view;
  if (v) return Math.max(Math.abs(v.y[1] - v.y[0]), Math.abs(v.x[1] - v.x[0]) / PANEL_ASPECT);
  const bx = fitBounds(setup, [], s.until);
  return Math.max(bx.t - bx.b, (bx.r - bx.l) / PANEL_ASPECT, 1);
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - k * dx, py - ay - k * dy);
}
