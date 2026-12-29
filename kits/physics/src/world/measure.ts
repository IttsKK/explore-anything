import { DT, type Run } from "./run.ts";
import { heightAt } from "./sample.ts";

/**
 * What a body does over a whole run: when it lands, how high it goes, when it
 * stops, how far round its planet it gets. Times are interpolated within a
 * step. Anything that doesn't happen is null, with a 0/1 flag beside it, so a
 * goal can check the flag (a bound value keeps its last number on null).
 */
export interface Measures {
  /** First landing on the ground or a planet after being in the air, s. */
  lands: number | null;
  landed: 0 | 1;
  landX: number | null;
  landSpeed: number | null;
  /** Highest its centre gets: y, or height above the planet's surface. */
  peak: number;
  /** Speed as it arrives at its lowest point (the fastest on the way down). */
  bottomSpeed: number;
  /** Comes to rest after moving, s. */
  stops: number | null;
  stopped: 0 | 1;
  stopX: number | null;
  /** Moves more than 1 cm from where it started. */
  moved: 0 | 1;
  /** One full lap of its planet, or from the first bounce to the second, s. */
  period: number | null;
  /** Degrees round its planet when it lands, or at the end. */
  around: number | null;
  /** Goes all the way round its planet without landing. */
  orbits: 0 | 1;
  vxEnd: number;
  vyEnd: number;
}

/** Counts as touching within this gap, m. */
const TOUCH = 0.002;
/** In the air once this far up, m. */
const AIRBORNE = 0.01;
const REST_SPEED = 0.02;
const REST_FOR = 0.25;

export function measure(run: Run, i: number, until: number): Measures {
  const { setup } = run;
  const b = setup.bodies[i]!;
  const last = Math.min(run.frames - 1, Math.round(until / DT));
  const x = (f: number) => run.at(f, i, 0);
  const y = (f: number) => run.at(f, i, 1);
  const speed = (f: number) => Math.hypot(run.at(f, i, 3), run.at(f, i, 4));
  const height = (f: number) => heightAt(setup, b, x(f), y(f), run.at(f, i, 2));
  const canLand = Boolean(setup.ground || setup.attractors.length);
  const planet = setup.attractors.length
    ? setup.attractors.reduce((best, a) => (Math.hypot(x(0) - a.x, y(0) - a.y) - a.radius < Math.hypot(x(0) - best.x, y(0) - best.y) - best.radius ? a : best))
    : undefined;

  const landings: number[] = [];
  let airborne = false;
  let prevH = height(0);
  // Heights two and three frames back: a fast body can hit and bounce within one step, so its
  // recorded height never gets within TOUCH of the ground. It landed if it turned round within
  // one step's fall of the ground.
  let prevH2 = prevH;
  let prevH3 = prevH;
  let peak = -Infinity;
  let low = Infinity;
  let lowF = 0;
  let fastest = 0;
  let bottomSpeed = speed(0);
  let movedFar = false;
  let restSince: number | null = null;
  let stops: number | null = null;
  let stopX: number | null = null;
  let landF = -1;
  let turned = 0;
  let lapAt: number | null = null;
  let angle = planet ? Math.atan2(y(0) - planet.y, x(0) - planet.x) : 0;
  let aroundAtLanding: number | null = null;

  for (let f = 0; f <= last; f++) {
    const h = f === 0 ? prevH : height(f);
    const centre = planet ? Math.hypot(x(f) - planet.x, y(f) - planet.y) - planet.radius : y(f);
    peak = Math.max(peak, centre);
    fastest = Math.max(fastest, speed(f));
    // The speed it arrives at the bottom with: the fastest it went on the way down, before any knock at the bottom.
    if (y(f) < low - 1e-3) {
      low = y(f);
      lowF = f;
      bottomSpeed = fastest;
    }
    if (!movedFar && Math.hypot(x(f) - x(0), y(f) - y(0)) > 0.01) movedFar = true;
    if (canLand) {
      if (!airborne && h > AIRBORNE) airborne = true;
      else if (airborne && h <= TOUCH && f > 0) {
        const k = prevH - h > 1e-12 ? (prevH - TOUCH) / (prevH - h) : 1;
        landings.push((f - 1 + Math.min(1, Math.max(0, k))) * DT);
        if (landF < 0) landF = f;
        airborne = false;
      } else if (airborne && f > 1 && h > prevH && prevH < prevH2 && prevH - TOUCH <= prevH2 - prevH) {
        // Bounced between frames f-2 and f-1. Falling at the rate it had before the bounce, it
        // touched (prevH2 - TOUCH) / rate frames after f-2.
        const rate = f > 2 && prevH3 > prevH2 ? prevH3 - prevH2 : prevH2 - prevH;
        const k = rate > 1e-12 ? (prevH2 - TOUCH) / rate : 1;
        landings.push((f - 2 + Math.min(1, Math.max(0, k))) * DT);
        if (landF < 0) landF = f - 1;
        airborne = false;
      }
    }
    if (planet && f > 0) {
      const a = Math.atan2(y(f) - planet.y, x(f) - planet.x);
      let d = a - angle;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      turned += d;
      angle = a;
      if (lapAt === null && Math.abs(turned) >= 2 * Math.PI) {
        const over = (Math.abs(turned) - 2 * Math.PI) / Math.max(1e-12, Math.abs(d));
        lapAt = (f - Math.min(1, over)) * DT;
      }
      if (landF >= 0 && aroundAtLanding === null) aroundAtLanding = (Math.abs(turned) * 180) / Math.PI;
    }
    if (movedFar && stops === null) {
      if (speed(f) < REST_SPEED) {
        restSince ??= f;
        if ((f - restSince) * DT >= REST_FOR) {
          stops = restSince * DT;
          stopX = x(restSince);
        }
      } else restSince = null;
    }
    prevH3 = prevH2;
    prevH2 = prevH;
    prevH = h;
  }

  const lands = landings[0] ?? null;
  const landedFirst = landF >= 0 && (lapAt === null || landings[0]! < lapAt);
  const period = planet ? (landedFirst ? null : lapAt) : landings.length >= 2 ? landings[1]! - landings[0]! : null;
  return {
    lands,
    landed: lands === null ? 0 : 1,
    landX: landF >= 0 ? x(landF) : null,
    landSpeed: landF >= 0 ? speed(landF - 1) : null,
    peak,
    bottomSpeed,
    stops,
    stopped: stops === null ? 0 : 1,
    stopX,
    moved: movedFar ? 1 : 0,
    period,
    around: planet ? (aroundAtLanding ?? (Math.abs(turned) * 180) / Math.PI) : null,
    orbits: planet && lapAt !== null && !landedFirst ? 1 : 0,
    vxEnd: run.at(last, i, 3),
    vyEnd: run.at(last, i, 4),
  };
}
