import { conceptKit, conceptPages } from "@explore/protocol/concept";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./find.ts";
import { withConcept } from "../../server/src/concept.ts";

/**
 * Concept kits (kits/<id>/idea/kit.json): fresh agents in the studio teach with them
 * before a kit is built, so each must load, point at pages
 * that exist, and reject value names the page doesn't read.
 */
const concepts = readdirSync(join(ROOT, "kits")).filter((id) => existsSync(join(ROOT, "kits", id, "idea", "kit.json")));

describe.each(concepts)("concept kit %s", (id) => {
  const file: unknown = JSON.parse(readFileSync(join(ROOT, "kits", id, "idea", "kit.json"), "utf8"));
  const kit = conceptKit(id, file);

  it("points at prototype pages that exist", () => {
    for (const src of Object.values(conceptPages(id, file))) expect(existsSync(join(ROOT, "kits", src.replace(`${id}/`, `${id}/idea/`))), src).toBe(true);
  });

  it("takes its own example, with live formulas as numbers, and rejects unknown values", () => {
    for (const c of kit.components) {
      const values = Object.fromEntries(Object.entries((c.example as { values: Record<string, unknown> }).values).map(([k, v]) => [k, typeof v === "object" ? 1 : v]));
      expect(c.state.safeParse({ values }).success, c.type).toBe(true);
      expect(c.state.safeParse({ values: { notAValue: 1 } }).success, c.type).toBe(false);
    }
  });
});

describe("fresh-agent kit swaps", () => {
  const kits = [{ id: "math" }, { id: "camera" }] as never[];
  it("leaves a kit out, to see how agents teach without it", () => {
    expect(withConcept(kits, undefined, "camera").map((k: { id: string }) => k.id)).toEqual(["math"]);
  });
  it.skipIf(!concepts.includes("camera"))("swaps a kit for its concept", () => {
    const out = withConcept(kits, join(ROOT, "kits", "camera"), undefined) as { id: string; name?: string }[];
    expect(out.map((k) => k.id)).toEqual(["math", "camera"]);
    expect(out[1]).not.toBe(kits[1]);
  });
});
