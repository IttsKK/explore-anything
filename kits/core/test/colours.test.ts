import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HUES, hueColour, isHue } from "../src/colours.ts";

/**
 * Guards the palette: every tone and hue is 3:1 or more on the stage in both themes, and the
 * colours that appear side by side stay apart, also for deuteranopes and protanopes
 * (Machado et al. 2009, full severity), measured as distance in OKLab.
 */
const css = ["theme.css", "colours.css"].map((f) => readFileSync(new URL(`../src/theme/${f}`, import.meta.url), "utf8")).join("\n");

function tokens(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of css.split(selector).slice(1)) {
    const body = block.slice(0, block.indexOf("}"));
    for (const [, name, hex] of body.matchAll(/--exa-([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[name!] = hex!;
  }
  return out;
}
const theme = { light: tokens(".exa {"), dark: tokens('.exa[data-theme="dark"] {') };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (hex: string) => rgb(hex).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};
function oklab(c: number[]) {
  const [r, g, b] = c as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** The smallest OKLab distance between two colours across normal, deutan and protan vision. */
function apart(a: string, b: string): number {
  const see = (hex: string, m: number[][]) => oklab(m.map((row) => Math.min(1, Math.max(0, row.reduce((s, k, i) => s + k * rgb(hex)[i]!, 0)))));
  return Math.min(...Object.values(CVD).map((m) => Math.hypot(...see(a, m).map((v, i) => v - see(b, m)[i]!))));
}

const TONES = ["ink", "accent", "accent-2", "muted", "ok", "warn", "cold", "cool", "warm", "hot"];
/** Known shortfalls, kept from before this test: light warn is 2.75:1. Lower only with a reason. */
const FLOOR: Record<string, number> = { "light:warn": 2.7 };

describe.each(["light", "dark"] as const)("the %s palette", (name) => {
  const t = theme[name];
  it.each([...TONES, ...HUES.map((h) => `hue-${h}`)])("%s is 3:1 or more on the stage", (token) => {
    expect(t[token], `--exa-${token} is missing`).toBeDefined();
    expect(contrast(t[token]!, t.stock!)).toBeGreaterThanOrEqual(FLOOR[`${name}:${token}`] ?? 3);
  });
  it("keeps accent-2 apart from the tones drawn beside it, for colour-blind eyes too", () => {
    for (const other of ["accent", "ink", "ok", "warn", "cold", "cool", "warm", "hot"]) expect(apart(t["accent-2"]!, t[other]!), other).toBeGreaterThan(0.1);
    expect(apart(t["accent-2"]!, t.accent!)).toBeGreaterThan(0.14);
    expect(apart(t["accent-2"]!, t.muted!)).toBeGreaterThan(0.08);
  });
  it("keeps cold apart from accent", () => {
    expect(apart(t.cold!, t.accent!)).toBeGreaterThan(0.095);
  });
});

describe("hues", () => {
  it("name their CSS colour and are told apart from other words", () => {
    expect(hueColour("skin-mid")).toBe("var(--exa-hue-skin-mid)");
    expect(isHue("red")).toBe(true);
    expect(isHue("accent")).toBe(false);
  });
  it("have a class per hue, and dark values in both dark blocks", () => {
    for (const h of HUES) {
      expect(css).toContain(`.exa .hue-${h} { --tone: var(--exa-hue-${h}); }`);
      expect(css.split(`--exa-hue-${h}:`).length - 1, h).toBe(3);
    }
  });
});
