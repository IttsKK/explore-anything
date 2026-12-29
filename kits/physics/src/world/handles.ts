import type { ComponentContext, Obstacles } from "@explore/kit-core";
import type { Setup } from "./setup.ts";
import type { WorldState } from "./spec.ts";
import type { Mapper } from "./view.ts";

/** The handles a world shows: only where the drag would stick (the field is the learner's to change). */
export function handlesOf(s: WorldState, ctx: Pick<ComponentContext, "writable">) {
  const writable = (paths: string[]) => paths.every((p) => ctx.writable(p));
  return {
    launchers: s.bodies.filter((b) => b.drag === "launch" && writable([`bodies.${b.id}.vx`, `bodies.${b.id}.vy`])),
    placers: s.bodies.filter((b) => b.drag === "place" && writable(b.on ? [`bodies.${b.id}.at`] : [`bodies.${b.id}.x`, `bodies.${b.id}.y`])),
    tilters: s.surfaces.filter((f) => f.drag === "angle" && f.angle !== undefined && writable([`surfaces.${f.id}.angle`])),
  };
}

/** Where a launch arrow runs, in px: from the body's start to the handle at its tip. */
export function launchArrow(setup: Setup, id: string, vx: number, vy: number, m: Mapper, perV: number) {
  const b = setup.bodies.find((x) => x.id === id)!;
  return { x0: m.px(b.x), y0: m.py(b.y), x1: m.px(b.x) + vx * perV, y1: m.py(b.y) - vy * perV };
}

/** What labels keep off: the launch arrows and every handle's ring. */
export function handleObstacles(s: WorldState, setup: Setup, ctx: Pick<ComponentContext, "writable">, m: Mapper, perV: number): Required<Pick<Obstacles, "segments" | "dots">> {
  const { launchers, tilters } = handlesOf(s, ctx);
  const segments: [{ x: number; y: number }, { x: number; y: number }][] = [];
  const dots: { x: number; y: number; r: number }[] = [];
  for (const w of launchers) {
    const a = launchArrow(setup, w.id, w.vx, w.vy, m, perV);
    segments.push([{ x: a.x0, y: a.y0 }, { x: a.x1, y: a.y1 }]);
    dots.push({ x: a.x1, y: a.y1, r: 14 });
  }
  for (const f of tilters) {
    const e = setup.surfaces.find((x) => x.id === f.id)!;
    dots.push({ x: m.px(e.bx), y: m.py(e.by), r: 14 });
  }
  return { segments, dots };
}
