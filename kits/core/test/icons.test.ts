import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findIcons, heatColour, ICON_NAMES, ICON_SYNONYMS, isIcon, unknownIcon } from "../src/index.ts";

const shards = join(import.meta.dirname, "../src/icons/shards");

describe("icons", () => {
  it("has a drawing for every name, in its letter's shard, and no more", () => {
    const drawn = new Set<string>();
    for (const file of readdirSync(shards)) {
      const part = JSON.parse(readFileSync(join(shards, file), "utf8")) as Record<string, string | string[]>;
      for (const [name, d] of Object.entries(part)) {
        expect(name[0], name).toBe(file[0]);
        expect(typeof d === "string" ? d : d.join("")).toMatch(/^M/);
        drawn.add(name);
      }
    }
    expect([...drawn].sort()).toEqual([...ICON_NAMES]);
  });
  it("ships real things, not screens, logos or badge variants", () => {
    for (const name of ["gas-flame", "radiator", "valve", "water-heater", "fan", "truck", "lungs", "engine", "snowflake"]) expect(isIcon(name), name).toBe(true);
    for (const name of ["file-check", "chart-grow", "kubernetes-wheel", "bitcoin", "snowflake-off", "yaml-file"]) expect(isIcon(name), name).toBe(false);
  });
  it("finds names from the words an agent uses", () => {
    expect(findIcons("valve")[0]).toBe("valve");
    expect(findIcons("Boiler")).toContain("water-heater");
    expect(findIcons("water pump")[0]).toBe("water-pump-farm");
    expect(findIcons("radiators")[0]).toBe("radiator");
    expect(findIcons("pump").length).toBe(10);
    expect(findIcons("  ")).toEqual([]);
  });
  it("points every helper word at icons that exist", () => {
    for (const [word, names] of Object.entries(ICON_SYNONYMS)) for (const name of names) expect(isIcon(name), `${word} → ${name}`).toBe(true);
  });
  it("says what to use for a name that isn't there", () => {
    expect(unknownIcon("boiler")).toMatch(/^No icon "boiler"; close: water-heater.*list_kits\(\{ icons: "boiler" \}\)/);
  });
});

describe("heat colour", () => {
  it("runs cold to hot through the theme's tokens, clamped", () => {
    expect(heatColour(0)).toBe("var(--exa-cold)");
    expect(heatColour(-3)).toBe("var(--exa-cold)");
    expect(heatColour(1)).toBe("var(--exa-hot)");
    expect(heatColour(2)).toBe("var(--exa-hot)");
    expect(heatColour(0.5)).toBe("color-mix(in oklab, var(--exa-warm) 50.0%, var(--exa-cool))");
    expect(heatColour(Number.NaN)).toBe("var(--exa-muted)");
  });
});
