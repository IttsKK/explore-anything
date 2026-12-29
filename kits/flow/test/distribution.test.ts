import { describe, expect, it } from "vitest";
import { estimate } from "../src/chart/shapes.ts";
import { dotsAt, layout, levelY } from "../src/distribution/layout.ts";
import { columnScale, frame, holds, normalise, plan, progress, total } from "../src/distribution/model.ts";
import { distribution } from "../src/distribution/spec.ts";
import { columnDivider, moveDivider } from "../src/distribution/split.ts";
import { published, splitSummary } from "../src/distribution/words.ts";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const base = { pool: 100, shares: [50, 50], spend: [0.9, 0.4], earns: [1, 1], rounds: 4 };
const conserved = (p: ReturnType<typeof plan>, at: number) => {
  const f = frame(p, at);
  return sum(f.poolLeft) + sum(holds(f)) + f.inTransit;
};

describe("flow.distribution model", () => {
  it("conserves the pool in every frame, mid-flight included", () => {
    const p = plan(base);
    for (let at = 0; at <= 5; at += 0.013) expect(conserved(p, at)).toBeCloseTo(100, 6);
    const q = plan({ ...base, shares: [7, 0, 3], spend: [1, 0.5, 0], earns: [0, 2, 1] });
    for (let at = 0; at <= 5; at += 0.05) expect(conserved(q, at)).toBeCloseTo(100, 6);
  });

  it("starts full and hands out by share", () => {
    const p = plan({ ...base, shares: [70, 30] });
    const start = frame(p, 0);
    expect(start.poolLeft).toEqual([70, 30]);
    expect(sum(holds(start))).toBe(0);
    const out = frame(p, 1);
    expect(sum(out.poolLeft)).toBe(0);
    expect(holds(out)[0]).toBeCloseTo(70);
    expect(holds(out)[1]).toBeCloseTo(30);
    expect(total(out)).toBeCloseTo(100);
  });

  it("multiplies: one spend rate gives pool × (1 − s^(k+1)) ÷ (1 − s) after k rounds, and pool ÷ (1 − s) in the limit", () => {
    const p = plan({ pool: 100, shares: [1, 1, 1], spend: [0.8, 0.8, 0.8], earns: [1, 1, 1], rounds: 3 });
    expect(p.end).toBeCloseTo((100 * (1 - 0.8 ** 4)) / 0.2);
    expect(p.limit).toBeCloseTo(500);
    expect(total(frame(p, 2))).toBeCloseTo(180);
    expect(frame(p, 2).spent).toBeCloseTo(80);
  });

  it("gives more to whoever spends more: the split matters only when spend rates differ", () => {
    const toLow = plan({ ...base, shares: [100, 0] });
    const toHigh = plan({ ...base, shares: [0, 100] });
    expect(toLow.limit!).toBeGreaterThan(toHigh.limit!);
    const same = { ...base, spend: [0.6, 0.6] };
    expect(plan({ ...same, shares: [100, 0] }).limit).toBeCloseTo(plan({ ...same, shares: [0, 100] }).limit!);
  });

  it("settles what each keeps: after the last round the rest is still new, and everything ends kept in the limit", () => {
    const p = plan({ pool: 100, shares: [1, 1], spend: [0.5, 0.5], earns: [1, 1], rounds: 10 });
    const f = frame(p, 11);
    expect(sum(f.kept)).toBeCloseTo(100 - 100 * 0.5 ** 10, 4);
    expect(sum(f.fresh)).toBeCloseTo(100 * 0.5 ** 10, 4);
  });

  it("never runs money backwards while a hop plays", () => {
    const p = plan(base);
    let prev = -1;
    for (let at = 0; at <= 5; at += 0.01) {
      const t = total(frame(p, at));
      expect(t).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = t;
    }
  });

  it("handles extremes: empty pool, all shares zero, nothing passed on, a playhead out of range", () => {
    expect(conserved(plan({ ...base, pool: 0 }), 2.5)).toBe(0);
    const none = plan({ ...base, shares: [0, 0] });
    expect(frame(none, 3).poolLeft).toEqual([0, 0]);
    expect(normalise([0, 0])).toEqual([0, 0]);
    const keep = plan({ ...base, spend: [0, 0] });
    expect(keep.end).toBeCloseTo(100);
    expect(keep.limit).toBeCloseTo(100);
    expect(plan({ ...base, spend: [1, 1] }).limit).toBeNull();
    expect(frame(plan(base), -3).at).toBe(0);
    expect(frame(plan(base), 99).at).toBe(5);
    expect(frame(plan(base), Number.NaN).at).toBe(5);
  });

  it("scales the columns to the pool alone, so moving the split never rescales them", () => {
    // Regression: the scale was fit to the fullest column and glided after it, so columns kept
    // moving (and overflowed) after the learner let go of a slider. It must not depend on the split
    // or spending: then a drag moves only the columns, in the same frame, and nothing settles after.
    const scales = new Set<number>();
    for (const a of [0, 5, 30, 50, 85, 100])
      for (const spend of [[0.3, 0.7], [0.9, 0.1], [0, 1]])
        for (const rounds of [0, 1, 4]) scales.add(columnScale(plan({ ...base, shares: [a, 100 - a], spend, rounds })));
    expect([...scales]).toEqual([100]);
    expect(columnScale(plan({ ...base, pool: 12000 }))).toBe(12000);
  });

  it("fits every column at every frame: nothing holds more than the pool", () => {
    for (const shares of [[100, 0], [0, 100], [50, 50]])
      for (const spend of [[1, 1], [0.9, 0.4]]) {
        const p = plan({ ...base, shares, spend, earns: [1, 0] });
        for (let at = 0; at <= 5; at += 0.05) for (const v of holds(frame(p, at))) expect(v).toBeLessThanOrEqual(columnScale(p) + 1e-9);
      }
  });

  it("moves each stream smoothly: what leaves never trails what lands", () => {
    for (const dots of [0, 1, 5, 10]) {
      let last = { left: 0, landed: 0 };
      for (let f = 0; f <= 1.0001; f += 0.01) {
        const p = progress(f, dots);
        expect(p.left).toBeGreaterThanOrEqual(p.landed - 1e-12);
        expect(p.left).toBeGreaterThanOrEqual(last.left - 1e-12);
        expect(p.landed - last.landed).toBeLessThan(0.25);
        last = p;
      }
      expect(last).toEqual({ left: 1, landed: 1 });
    }
  });
});

describe("flow.distribution layout", () => {
  const L = layout({ w: 315, h: 300, labels: ["Low-income households", "High-income"], via: "Shops", measure: estimate });

  it("fits the narrow panel: hub between the bar and columns, labels inside", () => {
    expect(L.hub!.y).toBeGreaterThan(L.bar.y + L.bar.h + 10);
    expect(L.hub!.y).toBeLessThan(L.top - 30);
    expect(L.bottom - L.top).toBeGreaterThan(60);
    expect(L.cols[0]!.lines.length).toBe(2);
    expect(L.legendY).toBeLessThan(300);
    for (const c of L.cols) expect(c.x).toBeGreaterThanOrEqual(12);
  });

  it("keeps every dot inside the panel", () => {
    const p = plan(base);
    for (let at = 0; at < 5; at += 0.05) {
      const f = frame(p, at);
      const lv = holds(f).map((v) => levelY(L, v, p.pool));
      for (const d of dotsAt(L, p, f, lv)) {
        expect(d.x).toBeGreaterThan(0);
        expect(d.x).toBeLessThan(315);
        expect(d.y).toBeGreaterThan(0);
        expect(d.y).toBeLessThan(300);
      }
    }
  });
});

describe("flow.distribution divider", () => {
  it("moves weight between both sides when both can be written", () => {
    expect(moveDivider(0.7, 0, { w: 50, writable: true, live: true }, { w: 50, writable: true, live: true }, 100)).toEqual({ a: 70, b: 30 });
  });
  it("writes p alone beside 100 − p", () => {
    expect(moveDivider(0.25, 0, { w: 50, writable: true, live: true }, { w: 50, writable: false, live: true }, 100)).toEqual({ a: 25 });
  });
  it("solves for the total beside a fixed number", () => {
    const r = moveDivider(0.75, 0, { w: 1, writable: true, live: false }, { w: 1, writable: false, live: false }, 2);
    expect(r.a! / (r.a! + 1)).toBeCloseTo(0.75, 2);
  });
});

describe("flow.distribution column drag", () => {
  it("puts the divider where the dragged column gets its target, moving money only within the pair", () => {
    expect(columnDivider(0.7, "a", 0, 100, 100)).toBeCloseTo(0.7);
    expect(columnDivider(0.7, "b", 0, 100, 100)).toBeCloseTo(0.3);
    // Clamped to what the pair has between them.
    expect(columnDivider(1.4, "a", 0, 100, 100)).toBe(1);
    expect(columnDivider(-1, "b", 0, 100, 100)).toBe(1);
    expect(columnDivider(0.5, "a", 0, 0, 0)).toBe(0);
  });
  it("conserves the pair when written through the divider, p beside 100 − p included", () => {
    const x = columnDivider(0.65, "b", 0, 2, 2);
    const both = moveDivider(x, 0, { w: 1, writable: true, live: false }, { w: 1, writable: true, live: false }, 2);
    expect(both.b! / (both.a! + both.b!)).toBeCloseTo(0.65, 2);
    expect(moveDivider(columnDivider(0.2, "a", 0, 100, 100), 0, { w: 50, writable: true, live: true }, { w: 50, writable: false, live: true }, 100)).toEqual({ a: 20 });
  });
});

describe("flow.distribution spec", () => {
  it("parses the example with simple defaults, and says what's wrong in words", () => {
    const s = distribution.state.parse({ recipients: [{ id: "a", label: "A" }, { id: "b", label: "B" }] });
    expect(s).toMatchObject({ pool: 100, rounds: 0, spend: 0.8, label: "Pool" });
    const r = distribution.state.safeParse({ recipients: [{ id: "a", label: "A" }, { id: "a", label: "B" }] });
    expect(r.error!.issues[0]!.message).toMatch(/Two recipients are called "a"/);
  });
  it("publishes every property it promises", () => {
    const s = distribution.state.parse(distribution.example);
    const p = plan({ pool: s.pool, shares: s.recipients.map((r) => r.share), spend: s.recipients.map((r) => r.spend ?? s.spend), earns: s.recipients.map((r) => r.earns), rounds: s.rounds });
    const v = published(s, p, frame(p, s.at!));
    expect(Object.keys(v)).toEqual(expect.arrayContaining(["at", "round", "left", "total", "spent", "multiplier", "end", "limit", "recipients.low.share", "recipients.high.received"]));
    expect(v.round).toBe(1);
    expect(splitSummary(s, p)).toMatch(/^Set the split: Low-income 50%, High-income 50%; \$\d+ received in all after 4 rounds$/);
  });
});
