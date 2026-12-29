import { describe, expect, it } from "vitest";
import { stepOf } from "@explore/protocol";
import { formatNumber, parseText, renderPlain, sampleScopes, ScopeModel, widestLive } from "../src/index.ts";
import { issues } from "./helpers.ts";

const market = () =>
  new ScopeModel(
    { p: { value: 5, min: 1, max: 8, format: "$0.00" }, s: { value: 0, min: -40, max: 50 } },
    { gap: "qs - qd", qd: { expr: "100 + s - 10*p", format: "0 apples" }, qs: "10*p" },
  );

describe("scope", () => {
  it("works formulas out in dependency order, whatever order they're written in", () => {
    const scope = market().evaluate({ p: 3 });
    expect(scope).toMatchObject({ p: 3, s: 0, qd: 70, qs: 30, gap: -40 });
  });

  it("explains bad names, unknown names and loops", () => {
    expect(issues(() => new ScopeModel({ pi: { value: 1, min: 0, max: 2 } }, {}))).toMatch(/"pi" already means something/);
    expect(issues(() => new ScopeModel({}, { a: "b + 1" }))).toMatch(/formula a: "b" isn't defined/);
    expect(issues(() => new ScopeModel({}, { a: "b + 1", b: "a * 2" }))).toMatch(/loop: (a → b → a|b → a → b)/);
  });

  it("samples the ranges of the values the learner can move", () => {
    const samples = sampleScopes(market(), ["p"]);
    expect(samples).toHaveLength(41);
    expect(Math.min(...samples.map((s) => s.qd!))).toBe(20);
    expect(samples.every((s) => s.s === 0)).toBe(true);
  });
});

describe("numbers and text", () => {
  it("formats with small patterns", () => {
    expect(formatNumber(4.5, "$0.00")).toBe("$4.50");
    expect(formatNumber(44.6, "0 apples")).toBe("45 apples");
    expect(formatNumber(-3, "+0")).toBe("−3");
    expect(formatNumber(3, "+0")).toBe("+3");
    expect(formatNumber(-147, "+$0")).toBe("−$147");
    expect(formatNumber(-5, "$0.00")).toBe("−$5.00");
    expect(formatNumber(4, "0.0'%'")).toBe("4.0%");
  });

  it("steps a slider by what its format shows, so the number on screen is the value used", () => {
    expect(stepOf({ min: 1, max: 49, format: "0" })).toBe(1);
    expect(stepOf({ min: 0, max: 10, format: "$0.00" })).toBeUndefined();
    expect(stepOf({ min: 0, max: 2.5, format: "0.0 s", play: {} })).toBeUndefined();
    expect(stepOf({ min: 0, max: 10, step: 0.5, format: "0" })).toBe(0.5);
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(-0.001, "0.00")).toBe("0.00");
  });

  it("reads paragraphs, bold and live numbers, and nothing else", () => {
    expect(parseText("At {p}, **buyers want {qd}**.\n\n<b>Hi</b>")).toEqual([
      [{ text: "At " }, { expr: "p" }, { text: ", " }, { text: "buyers want ", bold: true }, { expr: "qd", bold: true }, { text: "." }],
      [{ text: "<b>Hi</b>" }],
    ]);
    const m = market();
    expect(renderPlain("At {p}, buyers want {qd}; gap {abs(gap)}.", m.evaluate({ p: 3 }), m)).toBe("At $3.00, buyers want 70 apples; gap 40.");
  });

  it("finds the widest each live number gets, to size text before it changes", () => {
    const m = market();
    expect(widestLive("{qd} and {p}", sampleScopes(m, ["p"]), m)).toEqual({ qd: "90 apples", p: "$1.00" });
  });
});
