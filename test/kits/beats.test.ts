import { BEAT_VERBS } from "@explore/protocol";
import { describeKits } from "@explore/engine";
import { describe, expect, it } from "vitest";
import { findKits } from "./find.ts";

/** Beats work in every kit: each built kit names parts its examples have, with real verbs, and says so to the AI. */
const kits = await findKits();

describe("beat parts", () => {
  const built = ["flow", "math", "sketch", "diagram", "physics", "camera"];
  it.each(built)("%s exposes parts for beats", (id) => {
    const kit = kits.find((k) => k.id === id)!;
    expect(kit.manifest.components.some((c) => c.beats)).toBe(true);
  });

  for (const kit of kits) {
    for (const c of kit.manifest.components.filter((x) => x.beats)) {
      it(`${kit.id}.${c.type}: parts from its example, with known verbs`, () => {
        const parts = c.beats!.parts(c.state.parse(c.example) as Record<string, unknown>);
        expect(Object.keys(parts).length).toBeGreaterThan(0);
        for (const verbs of Object.values(parts)) for (const v of verbs) expect(BEAT_VERBS).toContain(v);
        expect(c.beats!.describe.length).toBeLessThan(220);
      });
    }
  }

  it("list_kits shows each component's beat parts in a line", () => {
    const out = describeKits(kits.map((k) => k.manifest), "full", ["flow.chart"]);
    expect(out[0]!.components[0]).toMatchObject({ beats: expect.stringMatching(/Edges by id/) });
  });
});
