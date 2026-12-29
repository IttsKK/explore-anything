import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Body { box: number[]; far(x: number, y: number): number; at?(x: number, y: number): number[]; grip?: number }
interface Flow {
  nx: number; ny: number; sx: number; cx: number; cy: number;
  u: Float32Array; v: Float32Array; heat?: Float32Array; shut: boolean;
  push?: (dt: number) => void;
  shape(bodies?: Body[]): void; step(dt: number, rounds?: number): void; warm(): Float32Array;
  force(body: Body): [number, number]; uAt(x: number, y: number): number; vAt(x: number, y: number): number;
}
const source = readFileSync(new URL("../src/live/runtime/flow.js", import.meta.url), "utf8");
const page: { __EXA_FLOW__?: new (o: object) => Flow } = {};
new Function("window", source)(page);
const Flow = page.__EXA_FLOW__!;

const tunnel = (o = {}) => new Flow({ w: 800, h: 400, cell: 8, open: { left: true, right: true }, wind: [160, 0], ...o });
const run = (f: Flow, seconds: number, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { f.step(1 / 30); each(); } };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** A wing's outline, nose left, tilted nose up. */
function wing(degrees: number, long = 200): Body {
  const [up, low]: number[][][] = [[], []];
  for (let i = 0; i <= 36; i++) {
    const x = (1 - Math.cos((Math.PI * i) / 36)) / 2;
    const t = 0.65 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const c = x < 0.4 ? 0.1875 * (0.8 * x - x * x) : (0.03 / 0.36) * (0.2 + 0.8 * x - x * x);
    up!.push([(x - 0.35) * long, -(c + t) * long]);
    low!.push([(x - 0.35) * long, -(c - t) * long]);
  }
  const a = (degrees * Math.PI) / 180;
  const pts = [...up!, ...low!.reverse().slice(1, -1)].map(([x, y]) => [320 + x! * Math.cos(a) - y! * Math.sin(a), 200 + x! * Math.sin(a) + y! * Math.cos(a)] as const);
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return {
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    far(x, y) {
      let best = 1e9;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [[ax, ay], [bx, by]] = [pts[j]!, pts[i]!];
        const [ex, ey] = [bx - ax, by - ay];
        const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
        best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
        if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
      }
      return inside ? -best : best;
    },
  };
}
/** Lift and drag as shares of the wind's own push on the wing's length, as engineers quote them. */
function measure(body: Body, size: number) {
  // The cells a learner's picture has.
  const f = tunnel({ cell: 5 });
  f.shape([body]);
  run(f, 4);
  const [lift, drag]: number[][] = [[], []];
  run(f, 3, () => { const [x, y] = f.force(body); lift!.push(-y); drag!.push(x); });
  const q = 0.5 * 160 ** 2 * size;
  return { lift: mean(lift!) / q, drag: mean(drag!) / q };
}
const ball = (spin = 0, grip = 1): Body => ({ box: [215, 165, 285, 235], grip, far: (x, y) => Math.hypot(x - 250, y - 200) - 35, at: (x, y) => [-spin * (y - 200), spin * (x - 250)] });
const block = (x1: number, y1: number, x2: number, y2: number): Body => ({ box: [x1, y1, x2, y2], far: (x, y) => { const [dx, dy] = [Math.max(x1 - x, x - x2), Math.max(y1 - y, y - y2)]; return Math.max(dx, dy) > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : Math.max(dx, dy); } });
/** How much passes a line across the stream. */
const passing = (f: Flow, x: number) => { let sum = 0; for (let y = 1; y < 400; y += 2) sum += 2 * Math.max(-1e9, f.uAt(x, y)); return sum; };

describe("flow", () => {
  it("leaves an empty stream alone", () => {
    const f = tunnel();
    run(f, 1);
    for (const x of [100, 400, 700]) expect(f.uAt(x, 200)).toBeCloseTo(160, 0);
    expect(Math.abs(f.vAt(400, 200))).toBeLessThan(0.5);
  });

  it("lifts a wing more the more it tilts, about as much as a real one, then stalls", () => {
    const [flat, eight, twenty] = [0, 8, 20].map((a) => measure(wing(a), 200));
    expect(flat!.lift).toBeGreaterThan(0.1);
    expect(flat!.lift).toBeLessThan(0.6);
    expect(eight!.lift).toBeGreaterThan(flat!.lift + 0.4);
    expect(eight!.lift).toBeLessThan(1.6);
    expect(eight!.drag).toBeLessThan(0.15);
    // Stalled: drag jumps out of all proportion to the tilt.
    expect(twenty!.drag).toBeGreaterThan(eight!.drag * 4);
  }, 30_000);

  it("pushes a wing tilted down downwards", () => expect(measure(wing(-6), 200).lift).toBeLessThan(-0.2), 30_000);

  it("curves a spinning ball towards the side that turns with the wind", () => {
    const [clockwise, other] = [measure(ball(8), 70), measure(ball(-8), 70)];
    // Clockwise, its top moves with a wind from the left.
    expect(clockwise.lift).toBeGreaterThan(0.8);
    expect(other.lift).toBeLessThan(-0.8);
  }, 30_000);

  it("speeds up through a gap, and loses none on the way", () => {
    const f = tunnel();
    f.shape([block(350, -10, 450, 100), block(350, 300, 450, 410)]);
    run(f, 3);
    expect(f.uAt(400, 200)).toBeGreaterThan(250);
    const before = passing(f, 100);
    expect(passing(f, 600) / before).toBeCloseTo(1, 1);
  });

  it("stops when its way out is closed off, and starts again when it opens", () => {
    const f = tunnel();
    f.shape([block(390, -10, 410, 410)]);
    expect(f.shut).toBe(true);
    run(f, 3);
    expect(Math.abs(passing(f, 100)) / 400).toBeLessThan(10);
    f.shape([block(390, -10, 410, 200)]);
    expect(f.shut).toBe(false);
    run(f, 2);
    expect(passing(f, 100) / 400).toBeGreaterThan(140);
  });

  it("carries hot fluid up and cold down", () => {
    const rise = (heat: number) => {
      const f = new Flow({ w: 300, h: 300, cell: 6 });
      const T = f.warm();
      f.push = () => { for (let i = 22; i < 28; i++) for (let j = 23; j < 27; j++) T[j * f.sx + i] = heat; };
      run(f, 1.5);
      return f.vAt(150, 150);
    };
    expect(rise(1)).toBeLessThan(-30);
    expect(rise(-1)).toBeGreaterThan(30);
  });

  it("stays finite whatever is thrown at it", () => {
    const f = tunnel();
    for (let i = 0; i < 90; i++) {
      const x = 200 + 300 * Math.abs(Math.sin(i));
      f.shape([block(x, 20 * (i % 9), x + 120, 260)]);
      f.step(1 / 20);
    }
    expect(f.u.every(Number.isFinite) && f.v.every(Number.isFinite)).toBe(true);
  });
});
