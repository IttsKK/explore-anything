import { routeKey, sharedHops, type TokenRoute } from "./route.ts";
import type { ChartToken } from "./spec.ts";
import { instances, type Geometry, type Ghost } from "./tokens.ts";

let made = 0;

/**
 * When a route changes under a stream (a link cut, a cost changed), packets already
 * past the part the old and new routes share are lost where they are: they flash and
 * fade (ghosts), and stay hidden until they'd be sent again. Nothing teleports onto
 * the new path. Returns the new ghosts and the hidden tokens, by key, with how many
 * shared hops they must fall back within to show again. A stream that isn't moving
 * (a jump: undo, reset, a new step) loses nothing; it's listed in `jumped`.
 */
export function lostIn(tokens: ChartToken[], before: Record<string, TokenRoute>, after: Record<string, TokenRoute>, g: Geometry, lost: Record<string, number>, moving: (token: string) => boolean = () => true): { ghosts: Ghost[]; lost: Record<string, number>; jumped: string[] } {
  let next = lost;
  const ghosts: Ghost[] = [];
  const jumped: string[] = [];
  const hide = (key: string, d: number) => {
    if (next === lost) next = { ...lost };
    next[key] = d;
  };
  for (const t of tokens) {
    const a = before[t.id];
    const b = after[t.id];
    if (!a || !b || t.shape === "tag" || routeKey(a) === routeKey(b)) continue;
    if (!moving(t.id)) {
      jumped.push(t.id);
      continue;
    }
    const d = Math.min(sharedHops(a, b), a.reach, b.reach);
    for (const inst of instances(t, a, g)) {
      if (inst.p <= d + 1e-6 || inst.p >= a.reach - 1e-6 || inst.opacity < 0.1) continue;
      ghosts.push({ key: `ghost${++made}`, x: inst.x, y: inst.y });
      hide(inst.key, d);
    }
    // A stream whose route comes back is sent again from the start, not dropped mid-way.
    if (a.hops.length === 0 && t.repeat) for (const inst of instances(t, b, g)) if (inst.p > 0.2) hide(inst.key, 0);
  }
  return { ghosts, lost: next, jumped };
}

/** How recently (ms) a stream must have moved forward, or the learner cut a link, for a route change to lose packets. */
const RECENT = 350;

/**
 * Tells a route change that happens to moving packets (played forward, or a link the
 * learner just cut) from a jump (undo, reset, a new step): only the first loses packets
 * in transit. After a jump, a stream simply shows where it now is.
 */
export class Motion {
  private was: Record<string, number> = {};
  private forward: Record<string, number> = {};
  private toggled = -Infinity;

  /** Notes each token's value; returns the tokens wound back since last time. */
  note(tokens: { id: string; at: number }[], now: number): string[] {
    const back: string[] = [];
    for (const t of tokens) {
      const was = this.was[t.id];
      if (was !== undefined && t.at > was + 1e-9) this.forward[t.id] = now;
      if (was !== undefined && t.at < was - 1e-9) back.push(t.id);
      this.was[t.id] = t.at;
    }
    return back;
  }

  /** The learner cut or mended something here. */
  toggle(now: number): void {
    this.toggled = now;
  }

  moving(id: string, now: number): boolean {
    return now - (this.forward[id] ?? -Infinity) < RECENT || now - this.toggled < RECENT;
  }
}

/** Lost tokens of these streams, dropped: they show again. */
export function forget(lost: Record<string, number>, tokens: string[]): Record<string, number> {
  const keys = Object.keys(lost).filter((k) => tokens.some((id) => k.startsWith(`${id}:`)));
  if (!keys.length) return lost;
  const next = { ...lost };
  for (const k of keys) delete next[k];
  return next;
}
